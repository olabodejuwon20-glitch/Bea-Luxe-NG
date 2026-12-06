/**
 * Vercel Serverless Function: /api/auth
 * Handles admin login (POST), session check (GET), and logout (DELETE).
 */

const { sendJson, readJsonBody } = require('./_lib/http');
const {
  getAuthConfig,
  verifyCredentials,
  signSessionToken,
  buildSessionCookie,
  getAuthenticatedAdmin
} = require('./_lib/auth');

// Basic in-memory sliding window rate limit for login attempts
const loginAttempts = new Map();
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 10 * 60 * 1000;

function getClientIp(req) {
  const fwd = req.headers && req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function isRateLimited(ip, now = Date.now()) {
  const timestamps = (loginAttempts.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  loginAttempts.set(ip, timestamps);
  return timestamps.length >= MAX_ATTEMPTS;
}

function recordFailedAttempt(ip, now = Date.now()) {
  const timestamps = (loginAttempts.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  timestamps.push(now);
  loginAttempts.set(ip, timestamps);
}

module.exports = async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const cfg = getAuthConfig();
    if (!cfg.configured) {
      return sendJson(res, 500, {
        authenticated: false,
        configured: false,
        error: `Admin auth environment variables missing: ${cfg.missing.join(', ')}`
      });
    }

    const session = getAuthenticatedAdmin(req);
    if (!session) {
      return sendJson(res, 401, { authenticated: false, configured: true });
    }
    return sendJson(res, 200, {
      authenticated: true,
      configured: true,
      email: session.email,
      expiresAt: session.exp
    });
  }

  if (method === 'POST') {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      return sendJson(res, 429, {
        ok: false,
        error: 'Too many login attempts. Please wait a few minutes and try again.'
      });
    }

    try {
      const body = await readJsonBody(req, 32 * 1024);
      const result = verifyCredentials(body.email, body.password);

      if (!result.ok) {
        if (result.statusCode === 401) recordFailedAttempt(ip);
        return sendJson(res, result.statusCode, { ok: false, error: result.error });
      }

      const cfg = getAuthConfig();
      const token = signSessionToken(result.email, cfg.secret);
      const cookie = buildSessionCookie(token, req);

      loginAttempts.delete(ip);
      return sendJson(
        res,
        200,
        { ok: true, authenticated: true, email: result.email },
        { 'Set-Cookie': cookie }
      );
    } catch (err) {
      return sendJson(res, err.statusCode || 400, {
        ok: false,
        error: err.message || 'Invalid login request.'
      });
    }
  }

  if (method === 'DELETE') {
    const clearCookie = buildSessionCookie('', req, 0);
    return sendJson(res, 200, { ok: true, authenticated: false }, { 'Set-Cookie': clearCookie });
  }

  return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, POST, DELETE' });
};
