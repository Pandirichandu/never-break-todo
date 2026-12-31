import crypto from 'node:crypto';
import { getDb, parseUserLanguages, sanitizeUser } from '../db.js';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSession,
  deleteAllUserSessions,
  deleteSession,
  extractToken,
  hashPassword,
  normalizeUsername,
  validateEmail,
  validateUsername,
  verifyGoogleIdToken,
  verifyPassword,
} from '../auth.js';
import { getTodayInTimezone } from '../streaks.js';
import { HttpError, readJsonBody, sendJson } from '../http.js';

const AVATAR_COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#8b5cf6', '#f43f5e', '#14b8a6'];
const AVATAR_EMOJIS = ['🔥', '⚡', '🚀', '🎯', '🌟', '🦁', '🛡️', '💎'];
const VALID_TIMEZONES = new Set([
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
]);

// Simple in-memory sliding window limiter for auth endpoints
const attempts = new Map();
function checkRateLimit(req, bucket, limit = 40, windowMs = 60_000) {
  if (process.env.DISABLE_RATE_LIMIT === '1') return;
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').toString().split(',')[0].trim();
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    throw new HttpError(429, 'Too many attempts. Please wait a minute and try again.');
  }
  list.push(now);
  attempts.set(key, list);
}

function seedStarterHabits(db, userId, createdDate) {
  const starters = [
    {
      title: 'Drink 500ml water & 10m stretch',
      description: 'Kickstart your morning with energy.',
      category: 'health',
      priority: 'high',
      reminder_time: '07:00',
    },
    {
      title: 'Deep focus session (45 mins)',
      description: 'One distraction-free block on your top priority.',
      category: 'work',
      priority: 'high',
      reminder_time: '10:00',
    },
    {
      title: 'Learn something new (20 mins)',
      description: 'Read, code, or practice a skill.',
      category: 'learning',
      priority: 'medium',
      reminder_time: '18:00',
    },
    {
      title: 'Night check-in & plan tomorrow',
      description: 'Review today before sleeping and set tomorrow’s focus.',
      category: 'mind',
      priority: 'medium',
      reminder_time: '20:45',
    },
  ];
  const stmt = db.prepare(`
    INSERT INTO tasks (user_id, title, description, category, priority, task_type, target_date, schedule_days, reminder_time, sort_order, created_date)
    VALUES (?, ?, ?, ?, ?, 'habit', NULL, '[0,1,2,3,4,5,6]', ?, ?, ?)
  `);
  starters.forEach((s, idx) => {
    stmt.run(userId, s.title, s.description, s.category, s.priority, s.reminder_time, idx, createdDate);
  });
}

function isValidTimeHHMM(val) {
  return typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val);
}

export async function handleAuthRoutes(req, res, pathname, user) {
  const db = getDb();

  if (req.method === 'POST' && pathname === '/api/auth/signup') {
    checkRateLimit(req, 'signup');
    const body = await readJsonBody(req);
    const username = normalizeUsername(body.username);
    const usernameErr = validateUsername(username);
    if (usernameErr) throw new HttpError(400, usernameErr);

    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const emailErr = validateEmail(email);
    if (emailErr) throw new HttpError(400, emailErr);

    const password = String(body.password || '');
    if (password.length < 6 || password.length > 128) {
      throw new HttpError(400, 'Password must be between 6 and 128 characters.');
    }

    const displayName = String(body.displayName || username).trim().slice(0, 40) || username;
    const timezone = VALID_TIMEZONES.has(body.timezone) ? body.timezone : 'Asia/Kolkata';
    const checkinTime = isValidTimeHHMM(body.checkinTime) ? body.checkinTime : '21:00';
    const morningTime = isValidTimeHHMM(body.morningTime) ? body.morningTime : '07:30';
    const includeStarter = body.includeStarterGoals !== false;
    const languages = parseUserLanguages(body.languages);
    const theme = ['dark', 'light', 'ocean'].includes(body.theme) ? body.theme : 'light';
    const textScale = body.textScale === 'large' ? 'large' : 'normal';

    const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existingUser) throw new HttpError(409, 'That username is already taken. Try another one.');

    if (email) {
      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) throw new HttpError(409, 'An account with this email already exists. Please log in.');
    }

    const passwordHash = hashPassword(password);
    const avatarEmoji = AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)];
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const result = db.prepare(`
      INSERT INTO users (username, email, password_hash, display_name, avatar_emoji, avatar_color, timezone, checkin_time, morning_time, theme, languages, text_scale)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(username, email, passwordHash, displayName, avatarEmoji, avatarColor, timezone, checkinTime, morningTime, theme, JSON.stringify(languages), textScale);

    const newUserId = Number(result.lastInsertRowid);
    if (includeStarter) {
      const today = getTodayInTimezone(timezone);
      seedStarterHabits(db, newUserId, today);
    }

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(newUserId);
    const { token } = createSession(newUserId, req.headers['user-agent'] || '');

    return sendJson(
      res,
      201,
      { user: sanitizeUser(created), token },
      { 'Set-Cookie': buildSessionCookie(token, req) }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    checkRateLimit(req, 'login');
    const body = await readJsonBody(req);
    const identifier = String(body.identifier || body.username || body.email || '').trim().toLowerCase().replace(/^@+/, '');
    const password = String(body.password || '');

    if (!identifier || !password) {
      throw new HttpError(400, 'Please enter your username (or email) and password.');
    }

    const found = identifier.includes('@')
      ? db.prepare('SELECT * FROM users WHERE email = ?').get(identifier)
      : db.prepare('SELECT * FROM users WHERE username = ?').get(identifier);

    if (!found || !found.password_hash) {
      throw new HttpError(401, 'Invalid username/email or password.');
    }

    const ok = verifyPassword(password, found.password_hash);
    if (!ok) {
      throw new HttpError(401, 'Invalid username/email or password.');
    }

    const { token } = createSession(found.id, req.headers['user-agent'] || '');
    return sendJson(
      res,
      200,
      { user: sanitizeUser(found), token },
      { 'Set-Cookie': buildSessionCookie(token, req) }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/google') {
    checkRateLimit(req, 'google');
    const body = await readJsonBody(req);
    const gUser = await verifyGoogleIdToken(body.idToken || body.credential);

    let found = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(gUser.sub);
    let isNew = false;

    if (!found && gUser.email) {
      const byEmail = db.prepare('SELECT * FROM users WHERE email = ?').get(gUser.email);
      if (byEmail) {
        db.prepare("UPDATE users SET google_sub = ?, updated_at = datetime('now') WHERE id = ?").run(gUser.sub, byEmail.id);
        found = db.prepare('SELECT * FROM users WHERE id = ?').get(byEmail.id);
      }
    }

    if (!found) {
      isNew = true;
      const base = (gUser.email.split('@')[0] || 'friend')
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, '')
        .slice(0, 18) || 'user';
      let candidate = base.length >= 3 ? base : `u_${base}`;
      let suffix = 1;
      while (db.prepare('SELECT id FROM users WHERE username = ?').get(candidate)) {
        candidate = `${base.slice(0, 18)}${suffix++}`;
      }
      const avatarEmoji = AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)];
      const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const result = db.prepare(`
        INSERT INTO users (username, email, password_hash, google_sub, display_name, avatar_emoji, avatar_color, timezone, checkin_time)
        VALUES (?, ?, NULL, ?, ?, ?, ?, 'Asia/Kolkata', '21:00')
      `).run(candidate, gUser.email || null, gUser.sub, gUser.name.slice(0, 40), avatarEmoji, avatarColor);

      const newUserId = Number(result.lastInsertRowid);
      seedStarterHabits(db, newUserId, getTodayInTimezone('Asia/Kolkata'));
      found = db.prepare('SELECT * FROM users WHERE id = ?').get(newUserId);
    }

    const { token } = createSession(found.id, req.headers['user-agent'] || '');
    return sendJson(
      res,
      isNew ? 201 : 200,
      { user: sanitizeUser(found), token, isNew },
      { 'Set-Cookie': buildSessionCookie(token, req) }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = extractToken(req);
    if (token) deleteSession(token);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie(req) });
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    if (!user) return sendJson(res, 401, { error: 'Not authenticated.' });
    return sendJson(res, 200, { user: sanitizeUser(user) });
  }

  // All below require authentication
  if (!user) throw new HttpError(401, 'Please log in to continue.');

  if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
    const body = await readJsonBody(req);
    const updates = [];
    const params = [];

    if (body.displayName !== undefined) {
      const name = String(body.displayName).trim().slice(0, 40);
      if (!name) throw new HttpError(400, 'Display name cannot be empty.');
      updates.push('display_name = ?');
      params.push(name);
    }
    if (body.username !== undefined) {
      const un = normalizeUsername(body.username);
      const err = validateUsername(un);
      if (err) throw new HttpError(400, err);
      const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(un, user.id);
      if (taken) throw new HttpError(409, 'Username is already taken.');
      updates.push('username = ?');
      params.push(un);
    }
    if (body.email !== undefined) {
      const em = body.email ? String(body.email).trim().toLowerCase() : null;
      const err = validateEmail(em);
      if (err) throw new HttpError(400, err);
      if (em) {
        const taken = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(em, user.id);
        if (taken) throw new HttpError(409, 'Email is already in use by another account.');
      }
      updates.push('email = ?');
      params.push(em);
    }
    if (body.avatarEmoji !== undefined) {
      updates.push('avatar_emoji = ?');
      params.push(String(body.avatarEmoji).trim().slice(0, 8) || '🔥');
    }
    if (body.avatarColor !== undefined) {
      const c = String(body.avatarColor).trim();
      if (/^#[0-9a-fA-F]{6}$/.test(c)) {
        updates.push('avatar_color = ?');
        params.push(c);
      }
    }
    if (body.motto !== undefined) {
      updates.push('motto = ?');
      params.push(String(body.motto).trim().slice(0, 120));
    }
    if (body.timezone !== undefined) {
      if (!VALID_TIMEZONES.has(body.timezone)) {
        throw new HttpError(400, 'Unsupported timezone.');
      }
      updates.push('timezone = ?');
      params.push(body.timezone);
    }
    if (body.checkinTime !== undefined) {
      if (!isValidTimeHHMM(body.checkinTime)) {
        throw new HttpError(400, 'Check-in time must be in HH:MM format (24-hour).');
      }
      updates.push('checkin_time = ?');
      params.push(body.checkinTime);
    }
    if (body.morningTime !== undefined) {
      if (!isValidTimeHHMM(body.morningTime)) {
        throw new HttpError(400, 'Morning reminder time must be in HH:MM format (24-hour).');
      }
      updates.push('morning_time = ?');
      params.push(body.morningTime);
    }
    if (body.morningEnabled !== undefined) {
      updates.push('morning_enabled = ?');
      params.push(body.morningEnabled ? 1 : 0);
    }
    if (body.nightEnabled !== undefined) {
      updates.push('night_enabled = ?');
      params.push(body.nightEnabled ? 1 : 0);
    }
    if (body.soundEnabled !== undefined) {
      updates.push('sound_enabled = ?');
      params.push(body.soundEnabled ? 1 : 0);
    }
    if (body.streakThreshold !== undefined) {
      const th = Number(body.streakThreshold);
      if (!Number.isInteger(th) || th < 50 || th > 100) {
        throw new HttpError(400, 'Streak target must be between 50% and 100%.');
      }
      updates.push('streak_threshold = ?');
      params.push(th);
    }
    if (body.notificationsEnabled !== undefined) {
      updates.push('notifications_enabled = ?');
      params.push(body.notificationsEnabled ? 1 : 0);
    }
    if (body.publicLeaderboard !== undefined) {
      updates.push('public_leaderboard = ?');
      params.push(body.publicLeaderboard ? 1 : 0);
    }
    if (body.theme !== undefined) {
      updates.push('theme = ?');
      params.push(['dark', 'light', 'ocean'].includes(body.theme) ? body.theme : 'light');
    }
    if (body.languages !== undefined) {
      const langs = parseUserLanguages(body.languages);
      updates.push('languages = ?');
      params.push(JSON.stringify(langs));
    }
    if (body.textScale !== undefined) {
      updates.push('text_scale = ?');
      params.push(body.textScale === 'large' ? 'large' : 'normal');
    }

    if (updates.length > 0) {
      updates.push("updated_at = datetime('now')");
      params.push(user.id);
      db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    return sendJson(res, 200, { user: sanitizeUser(updated) });
  }

  if (req.method === 'POST' && pathname === '/api/auth/password') {
    const body = await readJsonBody(req);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new HttpError(400, 'New password must be between 6 and 128 characters.');
    }
    if (user.password_hash) {
      if (!verifyPassword(currentPassword, user.password_hash)) {
        throw new HttpError(401, 'Current password is incorrect.');
      }
    }
    const newHash = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(newHash, user.id);
    // Rotate sessions for security and issue fresh one
    deleteAllUserSessions(user.id);
    const { token } = createSession(user.id, req.headers['user-agent'] || '');
    const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    return sendJson(
      res,
      200,
      { ok: true, user: sanitizeUser(freshUser), token },
      { 'Set-Cookie': buildSessionCookie(token, req) }
    );
  }

  if (req.method === 'GET' && pathname === '/api/auth/export') {
    const tasks = db.prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY sort_order ASC, id ASC').all(user.id);
    const logs = db.prepare('SELECT task_id, log_date, completed, completed_at FROM task_logs WHERE user_id = ? ORDER BY log_date DESC').all(user.id);
    const notes = db.prepare('SELECT note_date, content, mood, updated_at FROM daily_notes WHERE user_id = ? ORDER BY note_date DESC').all(user.id);
    const freezes = db.prepare('SELECT freeze_date FROM streak_freezes WHERE user_id = ? ORDER BY freeze_date DESC').all(user.id);

    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Never Break',
      user: sanitizeUser(user),
      tasks,
      logs,
      notes,
      streakFreezes: freezes.map((f) => f.freeze_date),
    };
    const safeName = user.username.replace(/[^a-z0-9_-]/g, '');
    return sendJson(res, 200, payload, {
      'Content-Disposition': `attachment; filename="never-break-${safeName}-backup.json"`,
    });
  }

  if (req.method === 'DELETE' && pathname === '/api/auth/account') {
    const body = await readJsonBody(req);
    if (user.password_hash) {
      if (!verifyPassword(String(body.password || ''), user.password_hash)) {
        throw new HttpError(401, 'Password confirmation failed.');
      }
    } else if (body.confirm !== 'DELETE') {
      throw new HttpError(400, 'Please type DELETE to confirm account removal.');
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie(req) });
  }

  return false;
}
