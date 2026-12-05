'use strict';
const L = require('./_lib.js');
let handleUpload = null;
try { handleUpload = require('@vercel/blob/client').handleUpload; } catch (e) { handleUpload = null; }

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'method' });
  if (!L.isAdmin(req)) return L.send(res, 401, { error: 'unauthorized' });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return L.send(res, 503, { error: 'no_blob' });
  if (!handleUpload) return L.send(res, 503, { error: 'no_sdk' });
  const b = await L.body(req);
  try {
    const out = await handleUpload({
      body: b,
      request: req,
      onBeforeGenerateToken: async function () {
        if (!L.isAdmin(req)) throw new Error('unauthorized');
        return {
          maximumSizeInBytes: 200 * 1024 * 1024,
          addRandomSuffix: true,
          cacheControlMaxAge: 31536000
        };
      }
    });
    return L.send(res, 200, out);
  } catch (e) {
    return L.send(res, 400, { error: 'upload_token_failed', message: String((e && e.message) || '') });
  }
};
