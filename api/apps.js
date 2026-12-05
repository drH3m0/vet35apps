'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  try {
    const admin = L.isAdmin(req);
    const [list, stats, settings] = await Promise.all([L.getApps(), L.getStats(), L.getSettings()]);
    const sorted = list.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); });
    const apps = sorted.filter(function (a) { return admin || a.published; }).map(function (a) { return L.publicApp(a, stats); });
    const body = { apps: apps, settings: settings, admin: admin, storage: L.persistent, blob: !!process.env.BLOB_READ_WRITE_TOKEN };
    if (admin) body.raw = sorted;
    return L.send(res, 200, body);
  } catch (e) {
    return L.send(res, 500, { error: 'server', message: String((e && e.message) || '') });
  }
};
