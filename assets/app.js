/* vet35apps — الواجهة العامة */
(function () {
  'use strict';

  var state = { apps: [], filter: 'all', q: '' };
  var el = {
    grid: document.getElementById('grid'),
    empty: document.getElementById('empty'),
    emptyText: document.getElementById('emptyText'),
    filters: document.getElementById('filters'),
    stats: document.getElementById('stats'),
    q: document.getElementById('q'),
    sheet: document.getElementById('sheet'),
    sheetBody: document.getElementById('sheetBody'),
    lead: document.getElementById('siteTagline'),
    foot: document.getElementById('footText'),
    word: document.querySelector('.brand .word')
  };

  var CAT = { android: 'أندرويد', web: 'ويب', file: 'ملفات', other: 'متنوع' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function size(b) {
    b = Number(b) || 0;
    if (!b) return '';
    if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 0 : 1).replace('.0', '') + ' ميجا';
    if (b >= 1024) return Math.round(b / 1024) + ' كيلو';
    return b + ' بايت';
  }

  function num(n) {
    n = Number(n) || 0;
    if (n >= 1000) return (n / 1000).toFixed(1).replace('.0', '') + ' ألف';
    return String(n);
  }

  function icon(app, big) {
    var letter = esc((app.name || '?').trim().charAt(0));
    var img = app.hasIcon
      ? '<img src="/api/icon?id=' + encodeURIComponent(app.id) + '&v=' + (app.iconVersion || 0) + '" alt="" loading="lazy" onerror="this.remove()">'
      : '';
    return '<div class="icon">' + letter + img + '</div>';
  }

  function actionLabel(app) {
    if (app.kind === 'web') return 'افتح التطبيق';
    if (app.kind === 'file') return 'تحميل الملف';
    return 'تحميل التطبيق';
  }

  function card(app) {
    var feats = (app.features || []).slice(0, 3).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    var meta = [];
    if (app.version) meta.push('<span>إصدار <b>' + esc(app.version) + '</b></span>');
    if (app.fileSize) meta.push('<span>' + esc(size(app.fileSize)) + '</span>');
    if (app.downloads) meta.push('<span>' + num(app.downloads) + ' تحميل</span>');
    meta.push('<span class="badge">' + esc(CAT[app.category] || CAT.other) + '</span>');
    var href = '/api/download?id=' + encodeURIComponent(app.id);
    var target = app.kind === 'web' ? ' target="_blank" rel="noopener"' : '';
    return '<article class="card" data-id="' + esc(app.id) + '" tabindex="0">' +
      '<div class="card-top">' + icon(app) +
        '<div class="card-titles">' +
          '<h3>' + esc(app.name) + '</h3>' +
          (app.tagline ? '<p class="tagline">' + esc(app.tagline) + '</p>' : '') +
        '</div>' +
      '</div>' +
      (feats ? '<ul class="feats">' + feats + '</ul>' : '') +
      '<div class="meta">' + meta.join('') + '</div>' +
      '<a class="btn primary card-cta" href="' + href + '"' + target + '>' + esc(actionLabel(app)) + '</a>' +
    '</article>';
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return state.apps.filter(function (a) {
      if (state.filter !== 'all' && a.category !== state.filter) return false;
      if (!q) return true;
      var hay = [a.name, a.tagline, a.description, (a.features || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function renderFilters() {
    var cats = {};
    state.apps.forEach(function (a) { cats[a.category] = (cats[a.category] || 0) + 1; });
    var items = [['all', 'الكل', state.apps.length]];
    Object.keys(CAT).forEach(function (k) { if (cats[k]) items.push([k, CAT[k], cats[k]]); });
    if (items.length < 2) { el.filters.innerHTML = ''; return; }
    el.filters.innerHTML = items.map(function (it) {
      return '<button class="chip" role="tab" data-cat="' + it[0] + '" aria-selected="' + (state.filter === it[0]) + '">' +
        esc(it[1]) + ' <span style="opacity:.6">' + it[2] + '</span></button>';
    }).join('');
  }

  function render() {
    renderFilters();
    var list = filtered();
    el.grid.innerHTML = list.map(card).join('');
    var noApps = state.apps.length === 0;
    el.empty.hidden = list.length > 0;
    el.emptyText.textContent = noApps
      ? 'لسه مفيش تطبيقات مرفوعة. أول تطبيق هيظهر هنا أول ما الأدمن يرفعه.'
      : 'مفيش نتايج للبحث ده.';
  }

  function renderStats() {
    var total = state.apps.length;
    var dl = state.apps.reduce(function (s, a) { return s + (Number(a.downloads) || 0); }, 0);
    var last = state.apps.reduce(function (s, a) { return !s || (a.updatedAt || '') > s ? a.updatedAt : s; }, '');
    var out = [];
    if (total) out.push('<span>' + total + ' تطبيق</span>');
    if (dl) out.push('<span>' + num(dl) + ' تحميل</span>');
    if (last) {
      try {
        out.push('<span>آخر تحديث ' + new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(last)) + '</span>');
      } catch (e) {}
    }
    el.stats.innerHTML = out.join('');
  }

  function openSheet(app) {
    var feats = (app.features || []).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    var meta = [];
    if (app.version) meta.push('إصدار ' + esc(app.version));
    if (app.fileSize) meta.push(esc(size(app.fileSize)));
    if (app.fileName) meta.push(esc(app.fileName));
    if (app.downloads) meta.push(num(app.downloads) + ' تحميل');
    var href = '/api/download?id=' + encodeURIComponent(app.id);
    var target = app.kind === 'web' ? ' target="_blank" rel="noopener"' : '';
    el.sheetBody.innerHTML =
      '<div class="sheet-head">' + icon(app) +
        '<div><h2>' + esc(app.name) + '</h2>' + (app.tagline ? '<p>' + esc(app.tagline) + '</p>' : '') + '</div>' +
        '<button class="close-x" aria-label="إغلاق">✕</button>' +
      '</div>' +
      (app.description ? '<p class="desc">' + esc(app.description) + '</p>' : '') +
      (feats ? '<h4>الخصائص</h4><ul class="fl">' + feats + '</ul>' : '') +
      (meta.length ? '<p class="meta" style="margin-top:18px">' + meta.join(' · ') + '</p>' : '') +
      '<div class="sheet-foot"><a class="btn primary" href="' + href + '"' + target + '>' + esc(actionLabel(app)) + '</a>' +
      '<button class="btn close-x2">إغلاق</button></div>';
    el.sheetBody.querySelector('.close-x').onclick = function () { el.sheet.close(); };
    var c2 = el.sheetBody.querySelector('.close-x2');
    if (c2) c2.onclick = function () { el.sheet.close(); };
    if (typeof el.sheet.showModal === 'function') el.sheet.showModal(); else el.sheet.setAttribute('open', '');
  }

  function find(id) {
    for (var i = 0; i < state.apps.length; i++) if (state.apps[i].id === id) return state.apps[i];
    return null;
  }

  el.grid.addEventListener('click', function (e) {
    if (e.target.closest('a')) return;
    var c = e.target.closest('.card');
    if (c) { var a = find(c.getAttribute('data-id')); if (a) openSheet(a); }
  });
  el.grid.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var c = e.target.closest('.card');
    if (!c) return;
    e.preventDefault();
    var a = find(c.getAttribute('data-id'));
    if (a) openSheet(a);
  });
  el.filters.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    state.filter = b.getAttribute('data-cat');
    render();
  });
  var t = null;
  el.q.addEventListener('input', function () {
    clearTimeout(t);
    t = setTimeout(function () { state.q = el.q.value; render(); }, 120);
  });
  el.sheet.addEventListener('click', function (e) { if (e.target === el.sheet) el.sheet.close(); });

  fetch('/api/apps', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
    .then(function (j) {
      state.apps = j.apps || [];
      var s = j.settings || {};
      if (s.tagline) el.lead.textContent = s.tagline;
      if (s.footer) el.foot.textContent = s.footer;
      if (s.title && s.title !== 'vet35apps' && el.word) {
        el.word.innerHTML = esc(s.title).replace('35', '<b>35</b>');
      }
      if (s.title) document.title = s.title + ' · تطبيقات الدراسة';
      render();
      renderStats();
    })
    .catch(function () {
      el.grid.innerHTML = '';
      el.empty.hidden = false;
      el.emptyText.textContent = 'مش قادر أحمّل قائمة التطبيقات دلوقتي. جرّب تحديث الصفحة.';
    });
})();
