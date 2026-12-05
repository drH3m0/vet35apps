'use strict';
const L = require('./_lib.js');
module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || '').slice(0, 40);
  if (!id) return L.send(res, 400, { error: 'id_required' });
  const rec = await L.store.get('va:icon:' + id);
  if (!rec || !rec.data) return L.send(res, 404, { error: 'no_icon' });
  const buf = Buffer.from(rec.data, 'base64');
  res.statusCode = 200;
  res.setHeader('Content-Type', rec.type || 'image/png');
  res.setHeader('Content-Length', String(buf.length));
  res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=604800, immutable');
  res.end(buf);
};
