import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from './http.js';

let adapterPromise = null;
let cachedAdapter = null;

function getPostgresUrl() {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ''
  ).trim();
}

export function isPostgresMode() {
  return Boolean(getPostgresUrl());
}

// Safely convert `?` placeholders outside single-quoted string literals to `$1, $2, ...`
export function toPostgresSql(sql) {
  let out = '';
  let idx = 0;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '?' && !inSingleQuote) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

async function createPostgresAdapter(connectionString) {
  const { default: pg } = await import('pg');
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const disableSsl = /sslmode=disable/i.test(connectionString);

  if (!globalThis.__nbPgPool) {
    globalThis.__nbPgPool = new pg.Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ssl: !isLocal && !disableSsl ? { rejectUnauthorized: false } : false,
    });
  }
  const pool = globalThis.__nbPgPool;

  const makeRunner = (client) => ({
    kind: 'postgres',
    async get(sql, params = []) {
      const res = await client.query(toPostgresSql(sql), params);
      return res.rows[0];
    },
    async all(sql, params = []) {
      const res = await client.query(toPostgresSql(sql), params);
      return res.rows;
    },
    async run(sql, params = []) {
      const res = await client.query(toPostgresSql(sql), params);
      return { changes: res.rowCount || 0 };
    },
    async insert(sql, params = []) {
      const withReturn = /\breturning\b/i.test(sql) ? sql : `${sql.trim().replace(/;$/, '')} RETURNING id`;
      const res = await client.query(toPostgresSql(withReturn), params);
      return Number(res.rows[0]?.id);
    },
    async exec(sql) {
      await client.query(sql);
    },
  });

  const adapter = {
    ...makeRunner(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(makeRunner(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch { /* ignore */ }
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      // Keep global pool alive during serverless reuse
    },
  };

  await migratePostgres(adapter);
  return adapter;
}

async function migratePostgres(db) {
  // Advisory lock prevents race conditions when multiple Vercel cold starts hit a brand-new DB simultaneously
  await db.exec('SELECT pg_advisory_lock(727001);');
  try {
    await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS tasks (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);

    CREATE TABLE IF NOT EXISTS task_logs (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id BIGINT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(task_id, log_date)
    );
    CREATE INDEX IF NOT EXISTS idx_task_logs_user_date ON task_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS daily_notes (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note_date TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      mood TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, note_date)
    );

    CREATE TABLE IF NOT EXISTS streak_freezes (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      freeze_date TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, freeze_date)
    );

    CREATE TABLE IF NOT EXISTS cheers (
      id BIGSERIAL PRIMARY KEY,
      from_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cheer_date TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(from_user_id, to_user_id, cheer_date)
    );
  `);

  // Safe idempotent column additions
  await db.exec(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS languages TEXT NOT NULL DEFAULT '["en"]';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS text_scale TEXT NOT NULL DEFAULT 'normal';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS morning_time TEXT NOT NULL DEFAULT '07:30';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS morning_enabled INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS night_enabled INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS sound_enabled INTEGER NOT NULL DEFAULT 1;
  `);
  } finally {
    try { await db.exec('SELECT pg_advisory_unlock(727001);'); } catch { /* ignore */ }
  }
}

async function createSqliteAdapter(customPath) {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = customPath || process.env.DB_PATH || path.resolve('data/never-break.db');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec('PRAGMA busy_timeout = 5000;');

  const runner = {
    kind: 'sqlite',
    async get(sql, params = []) {
      return raw.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      return raw.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const r = raw.prepare(sql).run(...params);
      return { changes: Number(r.changes || 0) };
    },
    async insert(sql, params = []) {
      const r = raw.prepare(sql).run(...params);
      return Number(r.lastInsertRowid);
    },
    async exec(sql) {
      raw.exec(sql);
    },
  };

  const adapter = {
    ...runner,
    async transaction(fn) {
      raw.exec('BEGIN IMMEDIATE;');
      try {
        const result = await fn(runner);
        raw.exec('COMMIT;');
        return result;
      } catch (err) {
        try { raw.exec('ROLLBACK;'); } catch { /* ignore */ }
        throw err;
      }
    },
    async close() {
      try { raw.close(); } catch { /* ignore */ }
    },
  };

  migrateSqlite(raw);
  return adapter;
}

function migrateSqlite(db) {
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
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);

    CREATE TABLE IF NOT EXISTS task_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      task_id INTEGER NOT NULL,
      log_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 1,
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, note_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS streak_freezes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      freeze_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, freeze_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cheers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      cheer_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(from_user_id, to_user_id, cheer_date),
      FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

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

export async function getDb(customPath) {
  if (cachedAdapter) return cachedAdapter;
  if (!adapterPromise) {
    adapterPromise = (async () => {
      const pgUrl = getPostgresUrl();
      if (pgUrl) {
        cachedAdapter = await createPostgresAdapter(pgUrl);
        return cachedAdapter;
      }
      if (process.env.VERCEL && !customPath) {
        throw new HttpError(
          503,
          'Cloud database not connected yet. In Vercel Dashboard → Storage → Create/Connect Neon or Supabase Postgres (adds DATABASE_URL), then redeploy.',
          'DB_NOT_CONFIGURED'
        );
      }
      cachedAdapter = await createSqliteAdapter(customPath);
      return cachedAdapter;
    })().catch((err) => {
      adapterPromise = null;
      throw err;
    });
  }
  return adapterPromise;
}

export async function resetDbForTests(dbPath = ':memory:') {
  if (cachedAdapter) {
    await cachedAdapter.close();
    cachedAdapter = null;
  }
  adapterPromise = null;
  return getDb(dbPath);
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
    id: Number(row.id),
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
    morningEnabled: row.morning_enabled === undefined ? true : Boolean(Number(row.morning_enabled)),
    nightEnabled: row.night_enabled === undefined ? true : Boolean(Number(row.night_enabled)),
    soundEnabled: row.sound_enabled === undefined ? true : Boolean(Number(row.sound_enabled)),
    streakThreshold: Number(row.streak_threshold),
    notificationsEnabled: Boolean(Number(row.notifications_enabled)),
    publicLeaderboard: Boolean(Number(row.public_leaderboard)),
    theme: ['dark', 'light', 'ocean'].includes(row.theme) ? row.theme : 'dark',
    languages: parseUserLanguages(row.languages),
    textScale: row.text_scale === 'large' ? 'large' : 'normal',
    freezeTokens: Number(row.freeze_tokens),
    createdAt: row.created_at,
  };
}
