'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
  if (!(await L.guard(req, res))) return;
  const b = await L.body(req);
  const ids = Array.isArray(b.ids) ? b.ids.map(function (x) { return L.clean(x, 40); }) : [];
  if (!ids.length) return L.send(res, 400, { error: 'ids_required' });
  const list = await L.getApps();
  const pos = {};
  ids.forEach(function (id, i) { pos[id] = i + 1; });
  list.forEach(function (a) { if (pos[a.id]) a.order = pos[a.id]; });
  await L.setApps(list);
  return L.send(res, 200, { ok: true });
};
