/**
 * Stateless HMAC-SHA256 authentication helpers for Bea Luxe NG Admin.
 * Reads ADMIN_EMAIL, ADMIN_PASSWORD, and ADMIN_SESSION_SECRET from environment.
 */

const crypto = require('crypto');
const { parseCookies } = require('./http');

const COOKIE_NAME = 'bea_luxe_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function safeEqualText(a, b) {
  return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function getAuthConfig(env = process.env) {
  const email = (env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = env.ADMIN_PASSWORD || '';
  const secret = env.ADMIN_SESSION_SECRET || '';
  const missing = [];

  if (!email) missing.push('ADMIN_EMAIL');
  if (!password) missing.push('ADMIN_PASSWORD');
  if (!secret || secret.length < 16) missing.push('ADMIN_SESSION_SECRET (min 16 chars)');

  return {
    configured: missing.length === 0,
    missing,
    email,
    password,
    secret
  };
}

function verifyCredentials(inputEmail, inputPassword, env = process.env) {
  const cfg = getAuthConfig(env);
  if (!cfg.configured) {
    return {
      ok: false,
      statusCode: 500,
      error: `Admin authentication is not configured. Missing environment variables: ${cfg.missing.join(', ')}.`
    };
  }

  const normalizedEmail = String(inputEmail || '').trim().toLowerCase();
  const rawPassword = String(inputPassword || '');

  const emailMatch = safeEqualText(normalizedEmail, cfg.email);
  const passwordMatch = safeEqualText(rawPassword, cfg.password);

  if (!emailMatch || !passwordMatch) {
    return { ok: false, statusCode: 401, error: 'Invalid email or password.' };
  }

  return { ok: true, email: cfg.email };
}

function signSessionToken(email, secret, nowSec = Math.floor(Date.now() / 1000)) {
  const payload = {
    email,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifySessionToken(token, env = process.env, nowSec = Math.floor(Date.now() / 1000)) {
  const cfg = getAuthConfig(env);
  if (!cfg.configured || !token || typeof token !== 'string') return null;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', cfg.secret).update(encodedPayload).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (!payload.email || !safeEqualText(String(payload.email).toLowerCase(), cfg.email)) return null;
    return payload;
  } catch {
    return null;
  }
}

function shouldUseSecureCookie(req, env = process.env) {
  if (env.VERCEL === '1') return true;
  const proto = req && req.headers ? req.headers['x-forwarded-proto'] : '';
  return String(proto).toLowerCase() === 'https';
}

function buildSessionCookie(token, req, maxAge = SESSION_TTL_SECONDS, env = process.env) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${maxAge}`
  ];
  if (shouldUseSecureCookie(req, env)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function getAuthenticatedAdmin(req, env = process.env) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  return verifySessionToken(token, env);
}

module.exports = {
  COOKIE_NAME,
  SESSION_TTL_SECONDS,
  getAuthConfig,
  verifyCredentials,
  signSessionToken,
  verifySessionToken,
  buildSessionCookie,
  getAuthenticatedAdmin
};
