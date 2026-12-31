import {
  deleteUserData,
  parseUserLanguages,
  readAuth,
  readSocial,
  readUserData,
  sanitizeUser,
  writeAuth,
  writeSocial,
  writeUserData,
} from '../store.js';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSession,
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
  'Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London',
  'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney',
]);

const attempts = new Map();
function checkRateLimit(req, bucket, limit = 40, windowMs = 60_000) {
  if (process.env.DISABLE_RATE_LIMIT === '1') return;
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').toString().split(',')[0].trim();
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const list = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) throw new HttpError(429, 'Too many attempts. Please wait a minute and try again.');
  list.push(now);
  attempts.set(key, list);
}

function buildStarterUserData(createdDate) {
  const starters = [
    { title: 'Drink 500ml water & 10m stretch', description: 'Kickstart your morning with energy.', category: 'health', priority: 'high', reminder_time: '07:00' },
    { title: 'Deep focus session (45 mins)', description: 'One distraction-free block on your top priority.', category: 'work', priority: 'high', reminder_time: '10:00' },
    { title: 'Learn something new (20 mins)', description: 'Read, code, or practice a skill.', category: 'learning', priority: 'medium', reminder_time: '18:00' },
    { title: 'Night check-in & plan tomorrow', description: 'Review today before sleeping and set tomorrow’s focus.', category: 'mind', priority: 'medium', reminder_time: '20:45' },
  ];
  const now = new Date().toISOString();
  return {
    nextTaskId: starters.length + 1,
    tasks: starters.map((s, idx) => ({
      id: idx + 1,
      title: s.title,
      description: s.description,
      category: s.category,
      priority: s.priority,
      task_type: 'habit',
      target_date: null,
      schedule_days: [0, 1, 2, 3, 4, 5, 6],
      reminder_time: s.reminder_time,
      sort_order: idx,
      is_archived: 0,
      created_date: createdDate,
      created_at: now,
      updated_at: now,
    })),
    logs: [],
    notes: [],
    freezes: [],
  };
}

function isValidTimeHHMM(val) {
  return typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val);
}

export async function handleAuthRoutes(req, res, pathname, user) {
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    if (!user) return sendJson(res, 401, { error: 'Not authenticated.' });
    return sendJson(res, 200, { user: sanitizeUser(user) });
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = extractToken(req);
    if (token) {
      try { await deleteSession(token); } catch { /* ignore */ }
    }
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie(req) });
  }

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

    const auth = await readAuth();
    if (auth.users.some((u) => u.username === username)) {
      throw new HttpError(409, 'That username is already taken. Try another one.');
    }
    if (email && auth.users.some((u) => u.email === email)) {
      throw new HttpError(409, 'An account with this email already exists. Please log in.');
    }

    const now = new Date().toISOString();
    const newUser = {
      id: auth.nextUserId++,
      username,
      email,
      password_hash: hashPassword(password),
      google_sub: null,
      display_name: displayName,
      avatar_emoji: AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)],
      avatar_color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      motto: 'Never break the chain.',
      timezone,
      checkin_time: checkinTime,
      morning_time: morningTime,
      morning_enabled: true,
      night_enabled: true,
      sound_enabled: true,
      streak_threshold: 80,
      notifications_enabled: false,
      public_leaderboard: true,
      theme,
      languages,
      text_scale: textScale,
      freeze_tokens: 1,
      freeze_earned_milestones: 0,
      created_at: now,
      updated_at: now,
    };
    auth.users.push(newUser);

    if (includeStarter) {
      await writeUserData(newUser.id, buildStarterUserData(getTodayInTimezone(timezone)));
    }
    const { token } = await createSession(newUser.id, req.headers['user-agent'] || '', auth);

    return sendJson(
      res,
      201,
      { user: sanitizeUser(newUser), token },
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

    const auth = await readAuth();
    const found = identifier.includes('@')
      ? auth.users.find((u) => u.email === identifier)
      : auth.users.find((u) => u.username === identifier);

    if (!found || !found.password_hash || !verifyPassword(password, found.password_hash)) {
      throw new HttpError(401, 'Invalid username/email or password.');
    }

    const { token } = await createSession(found.id, req.headers['user-agent'] || '', auth);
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

    const auth = await readAuth();
    let found = auth.users.find((u) => u.google_sub === gUser.sub);
    let isNew = false;

    if (!found && gUser.email) {
      const byEmail = auth.users.find((u) => u.email === gUser.email);
      if (byEmail) {
        byEmail.google_sub = gUser.sub;
        byEmail.updated_at = new Date().toISOString();
        found = byEmail;
      }
    }

    if (!found) {
      isNew = true;
      const base = (gUser.email.split('@')[0] || 'friend').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 18) || 'user';
      let candidate = base.length >= 3 ? base : `u_${base}`;
      let suffix = 1;
      while (auth.users.some((u) => u.username === candidate)) {
        candidate = `${base.slice(0, 18)}${suffix++}`;
      }
      const now = new Date().toISOString();
      found = {
        id: auth.nextUserId++,
        username: candidate,
        email: gUser.email || null,
        password_hash: null,
        google_sub: gUser.sub,
        display_name: gUser.name.slice(0, 40),
        avatar_emoji: AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)],
        avatar_color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
        motto: 'Never break the chain.',
        timezone: 'Asia/Kolkata',
        checkin_time: '21:00',
        morning_time: '07:30',
        morning_enabled: true,
        night_enabled: true,
        sound_enabled: true,
        streak_threshold: 80,
        notifications_enabled: false,
        public_leaderboard: true,
        theme: 'light',
        languages: ['en'],
        text_scale: 'normal',
        freeze_tokens: 1,
        freeze_earned_milestones: 0,
        created_at: now,
        updated_at: now,
      };
      auth.users.push(found);
      await writeUserData(found.id, buildStarterUserData(getTodayInTimezone('Asia/Kolkata')));
    }

    const { token } = await createSession(found.id, req.headers['user-agent'] || '', auth);
    return sendJson(
      res,
      isNew ? 201 : 200,
      { user: sanitizeUser(found), token, isNew },
      { 'Set-Cookie': buildSessionCookie(token, req) }
    );
  }

  if (!user) throw new HttpError(401, 'Please log in to continue.');

  if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
    const body = await readJsonBody(req);
    const auth = await readAuth();
    const target = auth.users.find((u) => Number(u.id) === Number(user.id));
    if (!target) throw new HttpError(404, 'User not found.');

    if (body.displayName !== undefined) {
      const name = String(body.displayName).trim().slice(0, 40);
      if (!name) throw new HttpError(400, 'Display name cannot be empty.');
      target.display_name = name;
    }
    if (body.username !== undefined) {
      const un = normalizeUsername(body.username);
      const err = validateUsername(un);
      if (err) throw new HttpError(400, err);
      if (auth.users.some((u) => u.username === un && u.id !== target.id)) {
        throw new HttpError(409, 'Username is already taken.');
      }
      target.username = un;
    }
    if (body.email !== undefined) {
      const em = body.email ? String(body.email).trim().toLowerCase() : null;
      const err = validateEmail(em);
      if (err) throw new HttpError(400, err);
      if (em && auth.users.some((u) => u.email === em && u.id !== target.id)) {
        throw new HttpError(409, 'Email is already in use by another account.');
      }
      target.email = em;
    }
    if (body.avatarEmoji !== undefined) target.avatar_emoji = String(body.avatarEmoji).trim().slice(0, 8) || '🔥';
    if (body.avatarColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(body.avatarColor).trim())) {
      target.avatar_color = String(body.avatarColor).trim();
    }
    if (body.motto !== undefined) target.motto = String(body.motto).trim().slice(0, 120);
    if (body.timezone !== undefined) {
      if (!VALID_TIMEZONES.has(body.timezone)) throw new HttpError(400, 'Unsupported timezone.');
      target.timezone = body.timezone;
    }
    if (body.checkinTime !== undefined) {
      if (!isValidTimeHHMM(body.checkinTime)) throw new HttpError(400, 'Check-in time must be in HH:MM format.');
      target.checkin_time = body.checkinTime;
    }
    if (body.morningTime !== undefined) {
      if (!isValidTimeHHMM(body.morningTime)) throw new HttpError(400, 'Morning time must be in HH:MM format.');
      target.morning_time = body.morningTime;
    }
    if (body.morningEnabled !== undefined) target.morning_enabled = Boolean(body.morningEnabled);
    if (body.nightEnabled !== undefined) target.night_enabled = Boolean(body.nightEnabled);
    if (body.soundEnabled !== undefined) target.sound_enabled = Boolean(body.soundEnabled);
    if (body.streakThreshold !== undefined) {
      const th = Number(body.streakThreshold);
      if (!Number.isInteger(th) || th < 50 || th > 100) throw new HttpError(400, 'Streak target must be between 50% and 100%.');
      target.streak_threshold = th;
    }
    if (body.notificationsEnabled !== undefined) target.notifications_enabled = Boolean(body.notificationsEnabled);
    if (body.publicLeaderboard !== undefined) target.public_leaderboard = Boolean(body.publicLeaderboard);
    if (body.theme !== undefined) target.theme = ['dark', 'light', 'ocean'].includes(body.theme) ? body.theme : 'light';
    if (body.languages !== undefined) target.languages = parseUserLanguages(body.languages);
    if (body.textScale !== undefined) target.text_scale = body.textScale === 'large' ? 'large' : 'normal';

    target.updated_at = new Date().toISOString();
    await writeAuth(auth);
    return sendJson(res, 200, { user: sanitizeUser(target) });
  }

  if (req.method === 'POST' && pathname === '/api/auth/password') {
    const body = await readJsonBody(req);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new HttpError(400, 'New password must be between 6 and 128 characters.');
    }
    const auth = await readAuth();
    const target = auth.users.find((u) => Number(u.id) === Number(user.id));
    if (!target) throw new HttpError(404, 'User not found.');
    if (target.password_hash && !verifyPassword(currentPassword, target.password_hash)) {
      throw new HttpError(401, 'Current password is incorrect.');
    }
    target.password_hash = hashPassword(newPassword);
    target.updated_at = new Date().toISOString();
    // Rotate all sessions for this user
    auth.sessions = auth.sessions.filter((s) => Number(s.user_id) !== Number(target.id));
    const { token } = await createSession(target.id, req.headers['user-agent'] || '', auth);
    return sendJson(
      res,
      200,
      { ok: true, user: sanitizeUser(target), token },
      { 'Set-Cookie': buildSessionCookie(token, req) }
    );
  }

  if (req.method === 'GET' && pathname === '/api/auth/export') {
    const userData = await readUserData(user.id);
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Never Break',
      user: sanitizeUser(user),
      tasks: userData.tasks,
      logs: userData.logs,
      notes: userData.notes,
      streakFreezes: userData.freezes,
    };
    const safeName = user.username.replace(/[^a-z0-9_-]/g, '');
    return sendJson(res, 200, payload, {
      'Content-Disposition': `attachment; filename="never-break-${safeName}-backup.json"`,
    });
  }

  if (req.method === 'DELETE' && pathname === '/api/auth/account') {
    const body = await readJsonBody(req);
    const auth = await readAuth();
    const target = auth.users.find((u) => Number(u.id) === Number(user.id));
    if (!target) throw new HttpError(404, 'User not found.');
    if (target.password_hash) {
      if (!verifyPassword(String(body.password || ''), target.password_hash)) {
        throw new HttpError(401, 'Password confirmation failed.');
      }
    } else if (body.confirm !== 'DELETE') {
      throw new HttpError(400, 'Please type DELETE to confirm account removal.');
    }
    auth.users = auth.users.filter((u) => Number(u.id) !== Number(user.id));
    auth.sessions = auth.sessions.filter((s) => Number(s.user_id) !== Number(user.id));
    await writeAuth(auth);
    await deleteUserData(user.id);
    const social = await readSocial();
    social.cheers = social.cheers.filter((c) => Number(c.from_user_id) !== Number(user.id) && Number(c.to_user_id) !== Number(user.id));
    await writeSocial(social);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie(req) });
  }

  return false;
}
