// Pure JSON Document Store — ZERO SQL!
// Production (Vercel): Private Vercel Blob store (per-user isolated files in Mumbai bom1)
// Local Dev: Local JSON files in ./data/store/
// Tests: In-memory Map when memory mode is enabled

import fs from 'node:fs';
import path from 'node:path';

let memoryMode = false;
let memoryMap = new Map();
let localDir = path.resolve('data/store');
let blobModPromise = null;

function isBlobMode() {
  return !memoryMode && Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function getStorageKind() {
  if (memoryMode) return 'memory';
  if (isBlobMode()) return 'vercel-blob';
  return 'local-json';
}

export function resetStoreForTests(mode = 'memory') {
  memoryMode = mode === 'memory';
  memoryMap = new Map();
}

async function getBlobMod() {
  if (!blobModPromise) blobModPromise = import('@vercel/blob');
  return blobModPromise;
}

function safeKey(key) {
  return String(key).replace(/[^a-zA-Z0-9/_.-]/g, '');
}

async function readStreamText(stream) {
  if (!stream) return '';
  if (typeof stream.getReader === 'function') {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let out = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      out += decoder.decode(value, { stream: true });
    }
    out += decoder.decode();
    return out;
  }
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readDoc(key, fallback) {
  const k = safeKey(key);

  if (memoryMode) {
    if (!memoryMap.has(k)) return structuredClone(fallback);
    return structuredClone(memoryMap.get(k));
  }

  if (isBlobMode()) {
    const { get } = await getBlobMod();
    try {
      const res = await get(k, { access: 'private', useCache: false });
      if (!res || res.statusCode !== 200 || !res.stream) return structuredClone(fallback);
      const text = await readStreamText(res.stream);
      if (!text.trim()) return structuredClone(fallback);
      return JSON.parse(text);
    } catch (err) {
      if (err?.name === 'BlobNotFoundError' || err?.status === 404 || /not found/i.test(String(err?.message))) {
        return structuredClone(fallback);
      }
      throw err;
    }
  }

  const filePath = path.join(localDir, k);
  if (!fs.existsSync(filePath)) return structuredClone(fallback);
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return structuredClone(fallback);
  }
}

export async function writeDoc(key, value) {
  const k = safeKey(key);

  if (memoryMode) {
    memoryMap.set(k, structuredClone(value));
    return;
  }

  const text = JSON.stringify(value);

  if (isBlobMode()) {
    const { put } = await getBlobMod();
    await put(k, text, {
      access: 'private',
      contentType: 'application/json',
      allowOverwrite: true,
      addRandomSuffix: false,
    });
    return;
  }

  const filePath = path.join(localDir, k);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, text, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export async function deleteDoc(key) {
  const k = safeKey(key);

  if (memoryMode) {
    memoryMap.delete(k);
    return;
  }

  if (isBlobMode()) {
    const { del } = await getBlobMod();
    try { await del(k); } catch { /* ignore if missing */ }
    return;
  }

  const filePath = path.join(localDir, k);
  if (fs.existsSync(filePath)) {
    try { fs.unlinkSync(filePath); } catch { /* ignore */ }
  }
}

// High-level document accessors
const DEFAULT_AUTH = { nextUserId: 1, users: [], sessions: [] };
const DEFAULT_USER_DATA = { nextTaskId: 1, tasks: [], logs: [], notes: [], freezes: [] };
const DEFAULT_SOCIAL = { cheers: [] };

export const AUTH_KEY = 'db/auth.json';
export const SOCIAL_KEY = 'db/social.json';
export const userDataKey = (userId) => `db/user-${Number(userId)}.json`;

export const readAuth = () => readDoc(AUTH_KEY, DEFAULT_AUTH);
export const writeAuth = (data) => writeDoc(AUTH_KEY, data);

export const readUserData = (userId) => readDoc(userDataKey(userId), DEFAULT_USER_DATA);
export const writeUserData = (userId, data) => writeDoc(userDataKey(userId), data);
export const deleteUserData = (userId) => deleteDoc(userDataKey(userId));

export const readSocial = () => readDoc(SOCIAL_KEY, DEFAULT_SOCIAL);
export const writeSocial = (data) => writeDoc(SOCIAL_KEY, data);

export function parseUserLanguages(raw) {
  const ALLOWED = new Set(['en', 'te', 'hi']);
  if (Array.isArray(raw)) {
    const clean = [...new Set(raw.map((x) => String(x).toLowerCase()).filter((x) => ALLOWED.has(x)))];
    return clean.length ? clean : ['en'];
  }
  return ['en'];
}

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    email: row.email || null,
    hasPassword: Boolean(row.password_hash),
    hasGoogle: Boolean(row.google_sub),
    displayName: row.display_name,
    avatarEmoji: row.avatar_emoji || '🔥',
    avatarColor: row.avatar_color || '#10b981',
    motto: row.motto || 'Never break the chain.',
    timezone: row.timezone || 'Asia/Kolkata',
    checkinTime: row.checkin_time || '21:00',
    morningTime: row.morning_time || '07:30',
    morningEnabled: row.morning_enabled === undefined ? true : Boolean(row.morning_enabled),
    nightEnabled: row.night_enabled === undefined ? true : Boolean(row.night_enabled),
    soundEnabled: row.sound_enabled === undefined ? true : Boolean(row.sound_enabled),
    streakThreshold: Number(row.streak_threshold || 80),
    notificationsEnabled: Boolean(row.notifications_enabled),
    publicLeaderboard: row.public_leaderboard === undefined ? true : Boolean(row.public_leaderboard),
    theme: ['dark', 'light', 'ocean'].includes(row.theme) ? row.theme : 'dark',
    languages: parseUserLanguages(row.languages),
    textScale: row.text_scale === 'large' ? 'large' : 'normal',
    freezeTokens: Number(row.freeze_tokens ?? 1),
    createdAt: row.created_at,
  };
}
