import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let dbInstance = null;

export function getDb(customPath) {
  if (dbInstance) return dbInstance;
  const dbPath = customPath || process.env.DB_PATH || path.resolve('data/never-break.db');
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:') {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  dbInstance = db;
  return db;
}

export function resetDbForTests(dbPath = ':memory:') {
  if (dbInstance) {
    try { dbInstance.close(); } catch { /* ignore */ }
    dbInstance = null;
  }
  return getDb(dbPath);
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT UNIQUE,
      password_hash TEXT,
      google_sub TEXT UNIQUE,
      display_name TEXT NOT NULL,
      avatar_emoji TEXT NOT NULL DEFAULT '🔥',
      avatar_color TEXT NOT NULL DEFAULT '#10b981',
      motto TEXT NOT NULL DEFAULT 'Never break the chain.',
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      checkin_time TEXT NOT NULL DEFAULT '21:00',
      morning_time TEXT NOT NULL DEFAULT '07:30',
      morning_enabled INTEGER NOT NULL DEFAULT 1,
      night_enabled INTEGER NOT NULL DEFAULT 1,
      sound_enabled INTEGER NOT NULL DEFAULT 1,
      streak_threshold INTEGER NOT NULL DEFAULT 80,
      notifications_enabled INTEGER NOT NULL DEFAULT 0,
      public_leaderboard INTEGER NOT NULL DEFAULT 1,
      theme TEXT NOT NULL DEFAULT 'dark',
      languages TEXT NOT NULL DEFAULT '["en"]',
      text_scale TEXT NOT NULL DEFAULT 'normal',
      freeze_tokens INTEGER NOT NULL DEFAULT 1,
      freeze_earned_milestones INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'personal',
      priority TEXT NOT NULL DEFAULT 'medium',
      task_type TEXT NOT NULL DEFAULT 'habit',
      target_date TEXT,
      schedule_days TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
      reminder_time TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);

    CREATE TABLE IF NOT EXISTS task_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      task_id INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(task_id, log_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_task_logs_user_date ON task_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS daily_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      note_date TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      mood TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, note_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS streak_freezes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      freeze_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, freeze_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cheers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      cheer_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(from_user_id, to_user_id, cheer_date),
      FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Safe idempotent migrations for existing databases
  const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!userCols.has('languages')) {
    db.exec(`ALTER TABLE users ADD COLUMN languages TEXT NOT NULL DEFAULT '["en"]';`);
  }
  if (!userCols.has('text_scale')) {
    db.exec(`ALTER TABLE users ADD COLUMN text_scale TEXT NOT NULL DEFAULT 'normal';`);
  }
  if (!userCols.has('morning_time')) {
    db.exec(`ALTER TABLE users ADD COLUMN morning_time TEXT NOT NULL DEFAULT '07:30';`);
  }
  if (!userCols.has('morning_enabled')) {
    db.exec(`ALTER TABLE users ADD COLUMN morning_enabled INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!userCols.has('night_enabled')) {
    db.exec(`ALTER TABLE users ADD COLUMN night_enabled INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!userCols.has('sound_enabled')) {
    db.exec(`ALTER TABLE users ADD COLUMN sound_enabled INTEGER NOT NULL DEFAULT 1;`);
  }
}

export function parseUserLanguages(raw) {
  const ALLOWED = new Set(['en', 'te', 'hi']);
  if (Array.isArray(raw)) {
    const clean = [...new Set(raw.map((x) => String(x).toLowerCase()).filter((x) => ALLOWED.has(x)))];
    return clean.length ? clean : ['en'];
  }
  try {
    const parsed = JSON.parse(raw || '["en"]');
    if (Array.isArray(parsed)) {
      const clean = [...new Set(parsed.map((x) => String(x).toLowerCase()).filter((x) => ALLOWED.has(x)))];
      if (clean.length) return clean;
    }
  } catch { /* fallback */ }
  return ['en'];
}

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email || null,
    hasPassword: Boolean(row.password_hash),
    hasGoogle: Boolean(row.google_sub),
    displayName: row.display_name,
    avatarEmoji: row.avatar_emoji,
    avatarColor: row.avatar_color,
    motto: row.motto,
    timezone: row.timezone,
    checkinTime: row.checkin_time,
    morningTime: row.morning_time || '07:30',
    morningEnabled: row.morning_enabled === undefined ? true : Boolean(row.morning_enabled),
    nightEnabled: row.night_enabled === undefined ? true : Boolean(row.night_enabled),
    soundEnabled: row.sound_enabled === undefined ? true : Boolean(row.sound_enabled),
    streakThreshold: row.streak_threshold,
    notificationsEnabled: Boolean(row.notifications_enabled),
    publicLeaderboard: Boolean(row.public_leaderboard),
    theme: ['dark', 'light', 'ocean'].includes(row.theme) ? row.theme : 'dark',
    languages: parseUserLanguages(row.languages),
    textScale: row.text_scale === 'large' ? 'large' : 'normal',
    freezeTokens: row.freeze_tokens,
    createdAt: row.created_at,
  };
}
