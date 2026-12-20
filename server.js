/**
 * Bea Luxe NG Local Development Server
 * Serves static storefront assets and routes /api/* endpoints for local testing.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const PORT = process.env.PORT || 8000;

// Load optional .env file for local development (never committed)
function loadLocalEnv() {
  const envPath = path.join(DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.ico': 'image/x-icon'
};

const API_HANDLERS = {
  '/api/auth': require('./api/auth'),
  '/api/admin-state': require('./api/admin-state'),
  '/api/publish': require('./api/publish')
};

const server = http.createServer(async (req, res) => {
  const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);

  if (reqPath === '/sitemap.xml' || reqPath.startsWith('/products/')) {
    req.query = reqPath === '/sitemap.xml' ? {sitemap:'1'} : {id:reqPath.slice(10)};
    return require('./api/seo')(req, res);
  }

  if (reqPath.startsWith('/api/')) {
    const handler = API_HANDLERS[reqPath];
    if (!handler) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'API route not found' }));
      return;
    }
    try {
      await handler(req, res);
    } catch (err) {
      console.error('Local API error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
      }
    }
    return;
  }

  let safeRel = reqPath === '/' ? 'index.html' : reqPath === '/admin' ? 'admin.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(DIR, safeRel);

  // Prevent path traversal and block hidden files (.env, .git, etc.)
  if (!resolved.startsWith(DIR) || safeRel.split(/[\\/]/).some((seg) => seg.startsWith('.'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.json' ? 'no-store' : 'no-cache'
    });
    res.end(content);
  });
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bea Luxe NG Server running at http://127.0.0.1:${PORT}`);
  });
}

module.exports = server;
