import crypto from 'node:crypto';
import { readAuth, writeAuth, sanitizeUser } from './store.js';

export const SESSION_COOKIE_NAME = 'nb_session';
const SESSION_TTL_DAYS = 30;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof password !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId, userAgent = '', authDoc = null) {
  const auth = authDoc || await readAuth();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000).toISOString();

  auth.sessions = (auth.sessions || []).filter((s) => s.expires_at > nowIso);
  auth.sessions.push({
    user_id: Number(userId),
    token_hash: tokenHash,
    user_agent: String(userAgent || '').slice(0, 240),
    expires_at: expiresAt,
    created_at: nowIso,
  });

  await writeAuth(auth);
  return { token: rawToken, expiresAt };
}

export async function deleteSession(rawToken) {
  if (!rawToken) return;
  const auth = await readAuth();
  const target = hashToken(rawToken);
  const before = auth.sessions.length;
  auth.sessions = auth.sessions.filter((s) => s.token_hash !== target);
  if (auth.sessions.length !== before) await writeAuth(auth);
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

export function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie || '');
  return cookies[SESSION_COOKIE_NAME] || null;
}

export async function getAuthUser(req) {
  const token = extractToken(req);
  if (!token) return null;
  const auth = await readAuth();
  const th = hashToken(token);
  const session = (auth.sessions || []).find((s) => s.token_hash === th);
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    auth.sessions = auth.sessions.filter((s) => s.token_hash !== th);
    await writeAuth(auth);
    return null;
  }
  const user = (auth.users || []).find((u) => Number(u.id) === Number(session.user_id));
  return user || null;
}

export function buildSessionCookie(token, req, maxAgeSec = SESSION_TTL_DAYS * 86400) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  const isSecure =
    process.env.COOKIE_SECURE === 'true' ||
    forwardedProto === 'https' ||
    Boolean(process.env.VERCEL) ||
    (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false');
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(req) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  const isSecure =
    process.env.COOKIE_SECURE === 'true' ||
    forwardedProto === 'https' ||
    Boolean(process.env.VERCEL) ||
    (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false');
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export async function verifyGoogleIdToken(idToken) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) {
    const err = new Error('Google Sign-In is not configured on this server yet.');
    err.status = 503;
    err.code = 'GOOGLE_NOT_CONFIGURED';
    throw err;
  }
  if (!idToken || typeof idToken !== 'string') {
    const err = new Error('Missing Google ID token.');
    err.status = 400;
    throw err;
  }
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    const err = new Error('Google token verification failed.');
    err.status = 401;
    throw err;
  }
  const payload = await res.json();
  if (payload.aud !== clientId) {
    const err = new Error('Google token audience mismatch.');
    err.status = 401;
    throw err;
  }
  if (payload.email_verified !== 'true' && payload.email_verified !== true) {
    const err = new Error('Google email must be verified.');
    err.status = 401;
    throw err;
  }
  if (Number(payload.exp || 0) * 1000 <= Date.now()) {
    const err = new Error('Google token has expired.');
    err.status = 401;
    throw err;
  }
  return {
    sub: String(payload.sub),
    email: String(payload.email || '').toLowerCase(),
    name: String(payload.name || payload.email?.split('@')[0] || 'Friend'),
  };
}

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase().replace(/^@+/, '');
}

export function validateUsername(username) {
  if (!username || username.length < 3 || username.length > 24) {
    return 'Username must be between 3 and 24 characters.';
  }
  if (!/^[a-z0-9_.-]+$/.test(username)) {
    return 'Username can only contain letters, numbers, underscores, dots, and hyphens.';
  }
  return null;
}

export function validateEmail(email) {
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function safeUser(row) {
  return sanitizeUser(row);
}
