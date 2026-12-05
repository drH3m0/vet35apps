'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || '').slice(0, 40);
  const list = await L.getApps();
  const app = list.find(function (a) { return a.id === id; });
  if (!app) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('not found'); }
  if (!app.published && !L.isAdmin(req)) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('not found'); }
  const target = app.fileUrl || app.link;
  if (!target) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('no file'); }
  await L.bumpDownload(app.id);
  res.statusCode = 302;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', target);
  res.end();
};
