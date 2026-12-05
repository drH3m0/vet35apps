'use strict';
/*
  المكتبة المشتركة: التخزين، الجلسات، الحماية.
  لا تحتوي أي أسرار. كلمة السر تُقرأ من متغير البيئة ADMIN_PASSWORD على الخادم فقط.
*/
const crypto = require('crypto');

const REST_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const persistent = !!(REST_URL && REST_TOKEN);
const mem = new Map(); // احتياطي مؤقت فقط: يُفقد عند إعادة تشغيل الدالة

async function cmd(...args) {
  const r = await fetch(REST_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REST_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  if (!r.ok) throw new Error('storage_' + r.status);
  const j = await r.json();
  if (j.error) throw new Error('storage_error');
  return j.result;
}

const store = {
  persistent,
  async get(key) {
    if (persistent) {
      const v = await cmd('GET', key);
      if (v == null) return null;
      try { return JSON.parse(v); } catch (e) { return null; }
    }
    return mem.has(key) ? mem.get(key) : null;
  },
  async set(key, value) {
    if (persistent) { await cmd('SET', key, JSON.stringify(value)); return; }
    mem.set(key, value);
  },
  async del(key) {
    if (persistent) { await cmd('DEL', key); return; }
    mem.delete(key);
  }
};

/* ---------- الجلسة ---------- */
const PASSWORD = String(process.env.ADMIN_PASSWORD || '');
const COOKIE = 'va_sess';
const MAX_AGE = 8 * 3600;
const KEY = crypto.createHash('sha256').update('vet35apps|session|' + PASSWORD).digest();

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', KEY).update(body).digest('base64url');
  return body + '.' + sig;
}

function verify(token) {
  if (!token || typeof token !== 'string') return null;
  const i = token.lastIndexOf('.');
  if (i < 1) return null;
  const body = token.slice(0, i);
  const sig = token.slice(i + 1);
  const want = crypto.createHmac('sha256', KEY).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch (e) { return null; }
  if (!p || !p.exp || Date.now() > p.exp) return null;
  return p;
}

function cookies(req) {
  const out = {};
  const raw = (req.headers && req.headers.cookie) || '';
  raw.split(';').forEach(function (part) {
    const i = part.indexOf('=');
    if (i < 1) return;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function adminConfigured() { return PASSWORD.length >= 4; }

function isAdmin(req) {
  if (!adminConfigured()) return false;
  const t = cookies(req)[COOKIE];
  return !!verify(t);
}

function sessionCookie(req, maxAge) {
  const secure = /^(https|wss)$/.test(String((req.headers && req.headers['x-forwarded-proto']) || 'https'));
  return COOKIE + '=' + sign({ exp: Date.now() + maxAge * 1000, n: crypto.randomBytes(6).toString('hex') }) +
    '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secure ? '; Secure' : '');
}

function clearCookie() {
  return COOKIE + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Secure';
}

function passwordOk(input) {
  if (!adminConfigured() || typeof input !== 'string') return false;
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

/* ---------- قفل المحاولات ---------- */
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

function clientIp(req) {
  const f = String((req.headers && req.headers['x-forwarded-for']) || '');
  const ip = f.split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';
  return crypto.createHash('sha256').update('ip|' + ip).digest('hex').slice(0, 24);
}

async function lockState(ip) {
  const rec = await store.get('va:lock:' + ip);
  if (rec && rec.until && rec.until > Date.now()) return { locked: true, minutes: Math.ceil((rec.until - Date.now()) / 60000) };
  return { locked: false, minutes: 0 };
}

async function addFail(ip) {
  const rec = (await store.get('va:lock:' + ip)) || { n: 0, until: 0 };
  rec.n = (rec.n || 0) + 1;
  if (rec.n >= MAX_FAILS) { rec.until = Date.now() + LOCK_MS; rec.n = 0; }
  await store.set('va:lock:' + ip, rec);
  return Math.max(0, MAX_FAILS - rec.n);
}

async function clearFails(ip) { await store.del('va:lock:' + ip); }

/* ---------- أدوات الطلب ---------- */
function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  return await new Promise(function (resolve) {
    let data = '';
    let tooBig = false;
    req.on('data', function (c) {
      data += c;
      if (data.length > 8e6) { tooBig = true; req.destroy(); }
    });
    req.on('end', function () {
      if (tooBig) return resolve({});
      try { resolve(JSON.parse(data || '{}')); } catch (e) { resolve({}); }
    });
    req.on('error', function () { resolve({}); });
  });
}

function sameOrigin(req) {
  const origin = req.headers && req.headers.origin;
  if (!origin) return true;
  const host = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '');
  try { return new URL(origin).host === host; } catch (e) { return false; }
}

// كل أمر تعديل: جلسة أدمن + نفس الأصل + ترويسة مخصصة (حماية من CSRF)
async function guard(req, res) {
  if (!isAdmin(req)) { send(res, 401, { error: 'unauthorized' }); return false; }
  if (!sameOrigin(req)) { send(res, 403, { error: 'bad_origin' }); return false; }
  if (String((req.headers && req.headers['x-admin']) || '') !== '1') { send(res, 403, { error: 'bad_header' }); return false; }
  return true;
}

/* ---------- البيانات ---------- */
const CATEGORIES = ['android', 'web', 'file', 'other'];
const KINDS = ['apk', 'web', 'file'];

function defaults() {
  return {
    title: 'vet35apps',
    tagline: 'تطبيقات الدراسة اللي بنعملها إحنا',
    about: 'مكان واحد لكل التطبيقات اللي بتساعدنا في المذاكرة.',
    footer: 'اتعملت لدفعة ٣٥'
  };
}

async function getSettings() {
  const s = (await store.get('va:settings')) || {};
  const d = defaults();
  return {
    title: String(s.title || d.title).slice(0, 60),
    tagline: String(s.tagline || d.tagline).slice(0, 160),
    about: String(s.about || d.about).slice(0, 400),
    footer: String(s.footer || d.footer).slice(0, 120)
  };
}

async function getApps() {
  const list = await store.get('va:apps');
  return Array.isArray(list) ? list : [];
}

async function setApps(list) { await store.set('va:apps', list); }

async function getStats() {
  if (!persistent) {
    const s = mem.get('va:stats');
    return s && typeof s === 'object' ? s : {};
  }
  try {
    const h = await cmd('HGETALL', 'va:stats');
    const out = {};
    if (Array.isArray(h)) for (let i = 0; i < h.length; i += 2) out[h[i]] = Number(h[i + 1]) || 0;
    return out;
  } catch (e) { return {}; }
}

async function bumpDownload(id) {
  try {
    if (persistent) { await cmd('HINCRBY', 'va:stats', id, 1); return; }
    const s = mem.get('va:stats') || {};
    s[id] = (s[id] || 0) + 1;
    mem.set('va:stats', s);
  } catch (e) { /* العدّاد ليس حرجًا */ }
}

function clean(s, n) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
}

function safeUrl(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 500);
  if (/^\/[^\s]*$/.test(s)) return s.slice(0, 500);
  return '';
}

function publicApp(a, stats) {
  return {
    id: a.id,
    name: a.name,
    tagline: a.tagline,
    description: a.description,
    features: a.features,
    category: a.category,
    version: a.version,
    kind: a.kind,
    link: a.link,
    hasFile: !!a.fileUrl,
    fileName: a.fileName,
    fileSize: a.fileSize,
    hasIcon: !!a.hasIcon,
    iconVersion: a.iconVersion || 0,
    downloads: (stats && stats[a.id]) || 0,
    updatedAt: a.updatedAt
  };
}

module.exports = {
  store, cmd, persistent,
  sign, verify, cookies, isAdmin, adminConfigured, sessionCookie, clearCookie, passwordOk,
  clientIp, lockState, addFail, clearFails, MAX_FAILS,
  send, body, sameOrigin, guard,
  CATEGORIES, KINDS, defaults, getSettings, getApps, setApps, getStats, bumpDownload,
  clean, safeUrl, publicApp
};
