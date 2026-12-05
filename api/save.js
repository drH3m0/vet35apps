'use strict';
const L = require('./_lib.js');
const crypto = require('crypto');

function features(v) {
  if (!Array.isArray(v)) return [];
  return v.map(function (x) { return L.clean(x, 160); }).filter(Boolean).slice(0, 12);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
  if (!(await L.guard(req, res))) return;
  const b = await L.body(req);
  const input = b.app || {};
  const name = L.clean(input.name, 80);
  if (name.length < 2) return L.send(res, 400, { error: 'name_required' });

  const list = await L.getApps();
  const now = new Date().toISOString();
  const id = L.clean(input.id, 40) || 'a' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
  const idx = list.findIndex(function (a) { return a.id === id; });
  const prev = idx >= 0 ? list[idx] : null;

  const cat = L.CATEGORIES.indexOf(input.category) >= 0 ? input.category : 'android';
  const kind = L.KINDS.indexOf(input.kind) >= 0 ? input.kind : (cat === 'web' ? 'web' : cat === 'file' ? 'file' : 'apk');

  const app = {
    id: id,
    name: name,
    tagline: L.clean(input.tagline, 140),
    description: L.clean(input.description, 2000),
    features: features(input.features),
    category: cat,
    kind: kind,
    version: L.clean(input.version, 24),
    link: L.safeUrl(input.link),
    fileUrl: L.safeUrl(input.fileUrl),
    fileName: L.clean(input.fileName, 120),
    fileSize: Math.max(0, Math.min(2e9, Number(input.fileSize) || 0)),
    published: input.published !== false,
    order: prev ? prev.order : (list.length ? Math.max.apply(null, list.map(function (a) { return a.order || 0; })) + 1 : 1),
    hasIcon: prev ? !!prev.hasIcon : false,
    iconVersion: prev ? prev.iconVersion || 0 : 0,
    createdAt: prev ? prev.createdAt : now,
    updatedAt: now
  };

  // الأيقونة: تُحفظ منفصلة عن قائمة التطبيقات حتى تبقى القائمة خفيفة
  const iconData = String(input.iconData || '');
  if (iconData) {
    const m = /^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(iconData);
    if (!m) return L.send(res, 400, { error: 'bad_icon' });
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > 900 * 1024) return L.send(res, 400, { error: 'icon_too_big' });
    await L.store.set('va:icon:' + id, { type: m[1], data: m[3] });
    app.hasIcon = true;
    app.iconVersion = Date.now();
  } else if (input.removeIcon === true) {
    await L.store.del('va:icon:' + id);
    app.hasIcon = false;
    app.iconVersion = Date.now();
  }

  if (app.kind === 'web' && !app.link && !app.fileUrl) return L.send(res, 400, { error: 'link_required' });
  if (app.kind !== 'web' && !app.fileUrl && !app.link) return L.send(res, 400, { error: 'file_required' });

  if (idx >= 0) list[idx] = app; else list.push(app);
  await L.setApps(list);
  return L.send(res, 200, { ok: true, id: id, app: L.publicApp(app, await L.getStats()) });
};
