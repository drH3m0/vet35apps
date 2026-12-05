'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
  if (!L.adminConfigured()) return L.send(res, 503, { error: 'no_password' });
  if (!L.sameOrigin(req)) return L.send(res, 403, { error: 'bad_origin' });
  const ip = L.clientIp(req);
  const st = await L.lockState(ip);
  if (st.locked) return L.send(res, 429, { error: 'locked', minutes: st.minutes });
  const b = await L.body(req);
  if (!L.passwordOk(b.password)) {
    const left = await L.addFail(ip);
    return L.send(res, 401, { error: 'bad_password', left: left });
  }
  await L.clearFails(ip);
  res.setHeader('Set-Cookie', L.sessionCookie(req, 8 * 3600));
  return L.send(res, 200, { ok: true, persistent: L.persistent });
};
