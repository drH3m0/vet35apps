'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  res.setHeader('Set-Cookie', L.clearCookie());
  return L.send(res, 200, { ok: true });
};
