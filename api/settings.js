'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  if (req.method === 'GET') return L.send(res, 200, await L.getSettings());
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
  if (!(await L.guard(req, res))) return;
  const b = await L.body(req);
  const cur = await L.getSettings();
  const next = {
    title: L.clean(b.title, 60) || cur.title,
    tagline: L.clean(b.tagline, 160) || cur.tagline,
    about: L.clean(b.about, 400) || cur.about,
    footer: L.clean(b.footer, 120) || cur.footer
  };
  await L.store.set('va:settings', next);
  return L.send(res, 200, { ok: true, settings: next });
};
