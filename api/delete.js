'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
  if (!(await L.guard(req, res))) return;
  const b = await L.body(req);
  const id = L.clean(b.id, 40);
  if (!id) return L.send(res, 400, { error: 'id_required' });
  const list = await L.getApps();
  const next = list.filter(function (a) { return a.id !== id; });
  await L.setApps(next);
  await L.store.del('va:icon:' + id);
  return L.send(res, 200, { ok: true, removed: list.length - next.length });
};
