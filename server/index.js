import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from './env.js';
import { getDb, isPostgresMode } from './db.js';
import { getAuthUser } from './auth.js';
import { HttpError, sendJson } from './http.js';
import { handleAuthRoutes } from './routes/auth.js';
import { handleTaskRoutes } from './routes/tasks.js';
import { handleAnalyticsRoutes } from './routes/analytics.js';
import { handleCommunityRoutes } from './routes/community.js';

loadEnvFile();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const APK_PATH = path.join(PUBLIC_DIR, 'downloads', 'never-break.apk');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.apk': 'application/vnd.android.package-archive',
};

export function applySecurityHeaders(res, req) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }
}

export async function handleApiRequest(req, res) {
  applySecurityHeaders(res, req);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const rawPathname = urlObj.pathname;
    const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        app: 'Never Break',
        db: isPostgresMode() ? 'postgres' : (process.env.VERCEL ? 'unconfigured' : 'sqlite'),
        time: new Date().toISOString(),
      });
    }

    if (pathname === '/api/config' && req.method === 'GET') {
      const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
      const hasApk = fs.existsSync(APK_PATH);
      return sendJson(res, 200, {
        appName: 'Never Break',
        googleEnabled: Boolean(googleClientId),
        googleClientId: googleClientId || null,
        apkAvailable: hasApk,
        apkUrl: hasApk ? '/downloads/never-break.apk' : null,
        dbConfigured: isPostgresMode() || !process.env.VERCEL,
        defaultTimezone: 'Asia/Kolkata',
        defaultCheckinTime: '21:00',
      });
    }

    const user = await getAuthUser(req);

    if (pathname.startsWith('/api/auth/')) {
      const handled = await handleAuthRoutes(req, res, pathname, user);
      if (handled !== false) return;
    } else if (pathname.startsWith('/api/tasks') || pathname === '/api/notes') {
      const handled = await handleTaskRoutes(req, res, pathname, urlObj.searchParams, user);
      if (handled !== false) return;
    } else if (pathname.startsWith('/api/analytics/')) {
      const handled = await handleAnalyticsRoutes(req, res, pathname, urlObj.searchParams, user);
      if (handled !== false) return;
    } else if (pathname.startsWith('/api/community/')) {
      const handled = await handleCommunityRoutes(req, res, pathname, user);
      if (handled !== false) return;
    }

    console.warn(`[API 404] ${req.method} ${pathname}`);
    return sendJson(res, 404, { error: 'API endpoint not found.' });
  } catch (err) {
    if (err instanceof HttpError) {
      return sendJson(res, err.status, { error: err.message, code: err.code });
    }
    if (err && typeof err.status === 'number') {
      return sendJson(res, err.status, { error: err.message, code: err.code });
    }
    console.error('[server error]', err);
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
}

function serveStatic(req, res, pathname) {
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    return res.end('Bad Request');
  }

  if (cleanPath === '/') cleanPath = '/index.html';

  const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== PUBLIC_DIR) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (path.extname(cleanPath)) {
      res.writeHead(404);
      return res.end('Not found');
    }
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);

  const headers = {
    'Content-Type': mime,
    'Content-Length': stat.size,
  };

  if (ext === '.apk') {
    headers['Content-Disposition'] = 'attachment; filename="never-break.apk"';
  }
  if (filePath.endsWith('sw.js') || ext === '.html') {
    headers['Cache-Control'] = 'no-cache';
  } else if (ext === '.png' || ext === '.svg' || ext === '.woff2') {
    headers['Cache-Control'] = 'public, max-age=86400';
  } else {
    headers['Cache-Control'] = 'public, max-age=300';
  }

  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    try {
      applySecurityHeaders(res, req);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }

      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const rawPathname = urlObj.pathname;
      const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname;

      if (pathname.startsWith('/api/')) {
        return handleApiRequest(req, res);
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        return res.end('Method Not Allowed');
      }

      return serveStatic(req, res, pathname);
    } catch (err) {
      console.error('[server error]', err);
      return sendJson(res, 500, { error: 'Internal server error.' });
    }
  });
}

// Start standalone HTTP server when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  getDb()
    .then(() => {
      const server = createAppServer();
      server.listen(port, host, () => {
        console.log(`\n  🔥 Never Break is running at http://localhost:${port}`);
        console.log(`  🗄️  Database: ${isPostgresMode() ? 'PostgreSQL (cloud)' : 'SQLite (local)'}`);
        console.log(`  📱 Installable PWA ready + Google Auth: ${process.env.GOOGLE_CLIENT_ID ? 'ENABLED' : 'ready (set GOOGLE_CLIENT_ID in .env)'}`);
        console.log(`  📦 Android APK file: ${fs.existsSync(APK_PATH) ? 'AVAILABLE (/downloads/never-break.apk)' : 'build guide ready (scripts/build-apk.md)'}\n`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}
