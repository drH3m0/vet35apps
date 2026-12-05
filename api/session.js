'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  return L.send(res, 200, {
    admin: L.isAdmin(req),
    configured: L.adminConfigured(),
    persistent: L.persistent,
    blob: !!process.env.BLOB_READ_WRITE_TOKEN
  });
};
