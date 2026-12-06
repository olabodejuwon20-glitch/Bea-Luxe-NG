/**
 * Shared HTTP utilities for Vercel serverless functions and local Node dev server.
 */

const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB (under Vercel 4.5 MB limit)

/**
 * Send a JSON response with no-store caching headers for admin APIs.
 */
function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, max-age=0',
    ...extraHeaders
  });
  res.end(body);
}

/**
 * Parse Cookie header into a key/value map.
 */
function parseCookies(req) {
  const header = req.headers && req.headers.cookie;
  if (!header) return {};
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

/**
 * Safely read and parse a JSON body across both Vercel runtime and raw Node HTTP.
 */
async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        const err = new Error('Request payload exceeds maximum allowed size.');
        err.statusCode = 413;
        throw err;
      }
      return req.body.trim() ? JSON.parse(req.body) : {};
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error('Request payload exceeds maximum allowed size.');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        const err = new Error('Invalid JSON request body.');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

module.exports = {
  MAX_BODY_BYTES,
  sendJson,
  parseCookies,
  readJsonBody
};
