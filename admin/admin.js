/* لوحة تحكم vet35apps */
const $ = (id) => document.getElementById(id);

const state = {
  apps: [],
  settings: {},
  editing: null,   // التطبيق المفتوح للتعديل
  iconData: null,  // أيقونة جديدة (data URL)
  removeIcon: false,
  file: null,      // ملف جديد مختار
  fileUrl: '',
  fileName: '',
  fileSize: 0,
  busy: false
};

const CAT = { android: 'أندرويد', web: 'ويب', file: 'ملف', other: 'متنوع' };

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function size(b) {
  b = Number(b) || 0;
  if (!b) return '';
  if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 0 : 1).replace('.0', '') + ' ميجا';
  if (b >= 1024) return Math.round(b / 1024) + ' كيلو';
  return b + ' بايت';
}

async function api(path, opts = {}) {
  const o = {
    method: opts.method || 'GET',
    credentials: 'same-origin',
    headers: Object.assign({ 'X-Admin': '1' }, opts.body ? { 'Content-Type': 'application/json' } : {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined
  };
  const r = await fetch(path, o);
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && !opts.allow401) { showLogin('الجلسة انتهت. ادخل تاني.'); throw new Error('unauthorized'); }
  if (!r.ok) { const err = new Error(j.error || 'http_' + r.status); err.data = j; throw err; }
  return j;
}

/* ---------------- الدخول ---------------- */
function showLogin(msg) {
  $('loginView').hidden = false;
  $('dashView').hidden = true;
  $('logoutBtn').hidden = true;
  if (msg) $('loginMsg').textContent = msg;
  const pw = $('pw');
  if (pw) { pw.value = ''; setTimeout(() => pw.focus(), 60); }
}

async function boot() {
  try {
    const s = await fetch('/api/session', { cache: 'no-store' }).then((r) => r.json());
    state.session = s;
    if (!s.configured) { showLogin('ADMIN_PASSWORD مش مضبوط في Vercel. ضيفه في Settings ← Environment Variables.'); $('loginBtn').disabled = true; return; }
    if (s.admin) await showDash();
    else showLogin();
  } catch (e) {
    showLogin('مش قادر أوصل للسيرفر. جرّب تحديث الصفحة.');
  }
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('loginBtn');
  const msg = $('loginMsg');
  msg.textContent = '';
  btn.disabled = true;
  try {
    await api('/api/login', { method: 'POST', body: { password: $('pw').value }, allow401: true });
    await showDash();
  } catch (err) {
    const d = err.data || {};
    if (d.error === 'locked') msg.textContent = 'محاولات كتير غلط. استنى ' + (d.minutes || 15) + ' دقيقة وجرّب تاني.';
    else if (d.error === 'bad_password') msg.textContent = 'كلمة السر غلط.' + (d.left ? ' فاضل ' + d.left + ' محاولات.' : '');
    else if (d.error === 'no_password') msg.textContent = 'ADMIN_PASSWORD مش مضبوط في Vercel.';
    else msg.textContent = 'حصل خطأ. جرّب تاني.';
  } finally {
    btn.disabled = false;
  }
});

$('logoutBtn').addEventListener('click', async () => {
  try { await api('/api/logout', { method: 'POST' }); } catch (e) {}
  showLogin('خرجت.');
});

/* ---------------- اللوحة ---------------- */
async function showDash() {
  $('loginView').hidden = true;
  $('dashView').hidden = false;
  $('logoutBtn').hidden = false;
  const j = await api('/api/apps');
  state.apps = (j.raw || j.apps || []).slice();
  state.settings = j.settings || {};
  $('warnStorage').hidden = !!j.storage;
  $('warnBlob').hidden = !!j.blob;
  $('dashSub').textContent = state.apps.length ? state.apps.length + ' تطبيق على الموقع' : 'ابدأ برفع أول تطبيق';
  renderList();
}

function iconHtml(app) {
  const letter = esc((app.name || '?').trim().charAt(0));
  const img = app.hasIcon ? '<img src="/api/icon?id=' + encodeURIComponent(app.id) + '&v=' + (app.iconVersion || 0) + '" alt="" onerror="this.remove()">' : '';
  return '<div class="icon">' + letter + img + '</div>';
}

const ICONS = {
  up: '<path d="M4 10l4-4 4 4"/>',
  down: '<path d="M4 6l4 4 4-4"/>',
  eye: '<path d="M1.8 8S4.2 4 8 4s6.2 4 6.2 4-2.4 4-6.2 4S1.8 8 1.8 8Z"/><circle cx="8" cy="8" r="1.9"/>',
  off: '<path d="M2.2 2.2l11.6 11.6"/><path d="M6.6 4.3A7 7 0 0 1 8 4.2c3.8 0 6.2 3.8 6.2 3.8a11 11 0 0 1-2.1 2.5"/><path d="M4.4 5.9A11 11 0 0 0 1.8 8S4.2 11.8 8 11.8c.8 0 1.6-.2 2.3-.5"/>',
  edit: '<path d="M3 13l.6-2.8 6.8-6.8 2.2 2.2-6.8 6.8L3 13Z"/><path d="M9.6 4.4l1.9 1.9"/>',
  del: '<path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M5 4.5l.5 8.3h5l.5-8.3"/>'
};
function ico(n) {
  return '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n] + '</svg>';
}

function renderList() {
  const list = state.apps;
  $('emptyDash').hidden = list.length > 0;
  $('list').innerHTML = list.map((a, i) => {
    const meta = [CAT[a.category] || CAT.other];
    if (a.version) meta.push('v' + esc(a.version));
    if (a.fileSize) meta.push(size(a.fileSize));
    if (!a.fileUrl && !a.link) meta.push('<span style="color:#fca5a5">مفيش ملف</span>');
    return '<div class="arow' + (a.published ? '' : ' draft') + '" data-id="' + esc(a.id) + '">' +
      iconHtml(a) +
      '<div class="info"><h3>' + esc(a.name) + (a.published ? '' : ' <span class="tag-draft">مخفي</span>') + '</h3>' +
        '<p>' + meta.join(' · ') + '</p></div>' +
      '<div class="ops">' +
        '<button class="iconbtn" data-act="up" title="فوق" ' + (i === 0 ? 'disabled' : '') + '>' + ico('up') + '</button>' +
        '<button class="iconbtn" data-act="down" title="تحت" ' + (i === list.length - 1 ? 'disabled' : '') + '>' + ico('down') + '</button>' +
        '<button class="iconbtn" data-act="pub" title="' + (a.published ? 'إخفاء' : 'نشر') + '">' + ico(a.published ? 'eye' : 'off') + '</button>' +
        '<button class="iconbtn" data-act="edit" title="تعديل">' + ico('edit') + '</button>' +
        '<button class="iconbtn warn" data-act="del" title="حذف">' + ico('del') + '</button>' +
      '</div></div>';
  }).join('');
}

$('list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const row = btn.closest('.arow');
  const id = row.getAttribute('data-id');
  const i = state.apps.findIndex((a) => a.id === id);
  if (i < 0) return;
  const app = state.apps[i];
  const act = btn.getAttribute('data-act');

  if (act === 'edit') return openEditor(app);
  if (act === 'del') {
    if (!confirm('تأكيد حذف «' + app.name + '»؟')) return;
    try { await api('/api/delete', { method: 'POST', body: { id } }); state.apps.splice(i, 1); renderList(); }
    catch (err) { alert('مش قادر أحذف. جرّب تاني.'); }
    return;
  }
  if (act === 'pub') {
    try {
      await api('/api/save', { method: 'POST', body: { app: Object.assign({}, app, { published: !app.published }) } });
      app.published = !app.published;
      renderList();
    } catch (err) { alert('مش قادر أغيّر الحالة.'); }
    return;
  }
  if (act === 'up' || act === 'down') {
    const j = act === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= state.apps.length) return;
    const ids = state.apps.map((a) => a.id);
    const tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
    const arr = ids.map((x) => state.apps.find((a) => a.id === x));
    state.apps = arr;
    renderList();
    try { await api('/api/reorder', { method: 'POST', body: { ids } }); } catch (err) {}
  }
});

/* ---------------- المحرّر ---------------- */
function setIconPreview(app) {
  const box = $('iconPreview');
  if (state.iconData) { box.innerHTML = '<img src="' + state.iconData + '" alt="">'; return; }
  if (app && app.hasIcon && !state.removeIcon) {
    box.innerHTML = '<img src="/api/icon?id=' + encodeURIComponent(app.id) + '&v=' + (app.iconVersion || 0) + '" alt="">';
    return;
  }
  box.innerHTML = '<span>' + esc((($('fName').value || '؟').trim().charAt(0)) || '؟') + '</span>';
}

function openEditor(app) {
  state.editing = app || null;
  state.iconData = null;
  state.removeIcon = false;
  state.file = null;
  state.fileUrl = app ? app.fileUrl || '' : '';
  state.fileName = app ? app.fileName || '' : '';
  state.fileSize = app ? app.fileSize || 0 : 0;

  $('edTitle').textContent = app ? 'تعديل: ' + app.name : 'تطبيق جديد';
  $('fName').value = app ? app.name : '';
  $('fTagline').value = app ? app.tagline || '' : '';
  $('fCat').value = app ? app.category || 'android' : 'android';
  $('fVersion').value = app ? app.version || '' : '';
  $('fFeatures').value = app ? (app.features || []).join('\n') : '';
  $('fDesc').value = app ? app.description || '' : '';
  $('fLink').value = app ? app.link || '' : '';
  $('fPub').checked = app ? app.published !== false : true;
  $('fIcon').value = '';
  $('fFile').value = '';
  $('delBtn').hidden = !app;
  $('edMsg').textContent = '';
  $('prog').hidden = true;
  $('bar').style.width = '0%';
  $('fileHint').textContent = state.session && state.session.blob ? '' : 'الرفع المباشر مقفول لحد ما توصّل Vercel Blob. تقدر تحط رابط تحميل بدلًا منه.';
  setFileLabel();
  setIconPreview(app);
  $('editor').showModal();
}

function setFileLabel() {
  const name = state.file ? state.file.name : state.fileName;
  const s = state.file ? state.file.size : state.fileSize;
  $('fileName').textContent = name ? name + (s ? ' · ' + size(s) : '') : 'مفيش ملف مختار';
}

$('fName').addEventListener('input', () => { if (!state.iconData) setIconPreview(state.editing); });
$('pickIcon').addEventListener('click', () => $('fIcon').click());
$('clearIcon').addEventListener('click', () => {
  state.iconData = null; state.removeIcon = true; $('fIcon').value = ''; setIconPreview(state.editing);
});
$('fIcon').addEventListener('change', async () => {
  const f = $('fIcon').files && $('fIcon').files[0];
  if (!f) return;
  try {
    state.iconData = await shrinkImage(f, 256);
    state.removeIcon = false;
    setIconPreview(state.editing);
  } catch (e) { $('edMsg').textContent = 'مش قادر أقرأ الصورة دي. جرّب صورة تانية.'; }
});

function shrinkImage(file, max) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const s = Math.min(img.width, img.height);
        const sx = (img.width - s) / 2, sy = (img.height - s) / 2;
        const c = document.createElement('canvas');
        c.width = max; c.height = max;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, s, s, 0, 0, max, max);
        let out = c.toDataURL('image/png');
        if (out.length > 320 * 1024) out = c.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(url);
        resolve(out);
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

$('pickFile').addEventListener('click', () => $('fFile').click());
$('fFile').addEventListener('change', () => {
  const f = $('fFile').files && $('fFile').files[0];
  state.file = f || null;
  if (f) { state.fileName = ''; state.fileUrl = ''; }
  setFileLabel();
});
$('clearFile').addEventListener('click', () => {
  state.file = null; state.fileUrl = ''; state.fileName = ''; state.fileSize = 0; $('fFile').value = ''; setFileLabel();
});

function setProgress(pct) {
  $('prog').hidden = false;
  $('bar').style.width = Math.max(2, Math.min(100, pct)) + '%';
  $('progTxt').textContent = 'بترفع… ' + Math.round(pct) + '%';
}

async function uploadToBlob(file) {
  const mod = await import('./blob-client.js');
  const ext = (file.name.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
  const pathname = 'apps/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + ext;
  return await mod.upload(pathname, file, {
    access: 'public',
    handleUploadUrl: '/api/blob-token',
    clientPayload: JSON.stringify({ name: file.name }),
    onUploadProgress: (e) => setProgress(e.percentage || 0)
  });
}

$('editorForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.busy) return;
  const msg = $('edMsg');
  const name = $('fName').value.trim();
  if (name.length < 2) { msg.textContent = 'اكتب اسم التطبيق.'; return; }
  const link = $('fLink').value.trim();
  const cat = $('fCat').value;
  if (!state.file && !state.fileUrl && !link) { msg.textContent = 'اختار ملف التطبيق أو حط رابط تحميل.'; return; }

  state.busy = true;
  $('saveBtn').disabled = true;
  msg.textContent = '';
  try {
    let fileUrl = state.fileUrl;
    let fileName = state.fileName;
    let fileSize = state.fileSize;

    if (state.file) {
      if (!(state.session && state.session.blob)) throw Object.assign(new Error('no_blob'), { data: { error: 'no_blob' } });
      const res = await uploadToBlob(state.file);
      fileUrl = res.url;
      fileName = state.file.name;
      fileSize = state.file.size;
      $('progTxt').textContent = 'تم الرفع';
    }

    const payload = {
      id: state.editing ? state.editing.id : '',
      name,
      tagline: $('fTagline').value.trim(),
      category: cat,
      version: $('fVersion').value.trim(),
      features: $('fFeatures').value.split('\n').map((s) => s.trim()).filter(Boolean),
      description: $('fDesc').value.trim(),
      link,
      fileUrl,
      fileName,
      fileSize,
      published: $('fPub').checked
    };
    if (state.iconData) payload.iconData = state.iconData;
    if (state.removeIcon) payload.removeIcon = true;

    await api('/api/save', { method: 'POST', body: { app: payload } });
    $('editor').close();
    await showDash();
  } catch (err) {
    const d = err.data || {};
    if (d.error === 'no_blob') msg.textContent = 'رفع الملفات مقفول: وصّل Vercel Blob الأول، أو حط رابط تحميل مباشر.';
    else if (d.error === 'icon_too_big') msg.textContent = 'الأيقونة كبيرة. جرّب صورة أصغر.';
    else if (d.error === 'file_required') msg.textContent = 'لازم ملف أو رابط تحميل.';
    else if (err.message === 'unauthorized') msg.textContent = 'الجلسة انتهت. ادخل تاني.';
    else msg.textContent = 'مش قادر أحفظ: ' + (d.message || err.message || 'خطأ غير معروف');
    $('progTxt').textContent = 'فشل الرفع';
  } finally {
    state.busy = false;
    $('saveBtn').disabled = false;
  }
});

$('delBtn').addEventListener('click', async () => {
  if (!state.editing) return;
  if (!confirm('تأكيد حذف «' + state.editing.name + '»؟')) return;
  try {
    await api('/api/delete', { method: 'POST', body: { id: state.editing.id } });
    $('editor').close();
    await showDash();
  } catch (e) { $('edMsg').textContent = 'مش قادر أحذف.'; }
});

$('edClose').addEventListener('click', () => $('editor').close());
$('cancelBtn').addEventListener('click', () => $('editor').close());
$('newBtn').addEventListener('click', () => openEditor(null));

/* ---------------- الإعدادات ---------------- */
$('settingsBtn').addEventListener('click', () => {
  const s = state.settings || {};
  $('sTitle').value = s.title || '';
  $('sTagline').value = s.tagline || '';
  $('sAbout').value = s.about || '';
  $('sFooter').value = s.footer || '';
  $('setMsg').textContent = '';
  $('settingsDlg').showModal();
});
$('setClose').addEventListener('click', () => $('settingsDlg').close());
$('setCancel').addEventListener('click', () => $('settingsDlg').close());
$('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const j = await api('/api/settings', {
      method: 'POST',
      body: { title: $('sTitle').value, tagline: $('sTagline').value, about: $('sAbout').value, footer: $('sFooter').value }
    });
    state.settings = j.settings;
    $('settingsDlg').close();
  } catch (err) {
    $('setMsg').textContent = 'مش قادر أحفظ الإعدادات.';
  }
});

boot();
