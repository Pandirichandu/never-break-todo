import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resetDbForTests, getDb, toPostgresSql } from '../server/db.js';
import { createAppServer } from '../server/index.js';
import { addDays, getTodayInTimezone } from '../server/streaks.js';

let server;
let baseUrl;

function extractCookie(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (!raw.length) return '';
  return raw[0].split(';')[0];
}

async function apiReq(path, { method = 'GET', body, cookie, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { res, status: res.status, data, cookie: extractCookie(res) };
}

before(async () => {
  process.env.DISABLE_RATE_LIMIT = '1';
  process.env.NODE_ENV = 'test';
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  delete process.env.VERCEL;
  await resetDbForTests(':memory:');
  server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('Never Break API & Security Suite', () => {
  let chanduCookie = '';
  let chanduToken = '';
  let chanduId = 0;
  let raviCookie = '';
  let raviId = 0;
  let chanduPrivateTaskId = 0;
  const today = getTodayInTimezone('Asia/Kolkata');

  it('serves health, config, and static PWA assets cleanly', async () => {
    const health = await apiReq('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    // Trailing slash normalized cleanly (no proxy 404s)
    const healthSlash = await apiReq('/api/health/');
    assert.equal(healthSlash.status, 200);
    assert.equal(healthSlash.data.ok, true);

    const cfg = await apiReq('/api/config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.googleEnabled, false);
    assert.equal(cfg.data.defaultCheckinTime, '21:00');

    const manifest = await apiReq('/manifest.webmanifest');
    assert.equal(manifest.status, 200);
    assert.match(manifest.res.headers.get('content-type') || '', /manifest/);

    const icon = await fetch(`${baseUrl}/icons/icon-192.png`);
    assert.equal(icon.status, 200);
    assert.equal(icon.headers.get('content-type'), 'image/png');

    const sw = await apiReq('/sw.js');
    assert.equal(sw.status, 200);

    const trav = await fetch(`${baseUrl}/..%2Fpackage.json`);
    assert.ok(trav.status === 403 || trav.status === 404);
  });

  it('blocks unauthenticated access to protected APIs', async () => {
    const me = await apiReq('/api/auth/me');
    assert.equal(me.status, 401);
    const tasks = await apiReq('/api/tasks');
    assert.equal(tasks.status, 401);
    const ov = await apiReq('/api/analytics/overview');
    assert.equal(ov.status, 401);
  });

  it('returns clear 503 for Google auth when GOOGLE_CLIENT_ID is unset', async () => {
    const g = await apiReq('/api/auth/google', { method: 'POST', body: { idToken: 'fake' } });
    assert.equal(g.status, 503);
    assert.equal(g.data.code, 'GOOGLE_NOT_CONFIGURED');
  });

  it('registers User A (chandu) with validation & secure HttpOnly cookie', async () => {
    const badPw = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { username: 'chandu', password: '123' },
    });
    assert.equal(badPw.status, 400);

    const badUser = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { username: 'a b!', password: 'password123' },
    });
    assert.equal(badUser.status, 400);

    const ok = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: {
        displayName: 'Chandu',
        username: 'Chandu',
        email: 'Chandu@Example.com',
        password: 'StrongPassword!1',
        includeStarterGoals: true,
      },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.user.username, 'chandu');
    assert.equal(ok.data.user.email, 'chandu@example.com');
    assert.equal(ok.data.user.checkinTime, '21:00');
    assert.equal(ok.data.user.password_hash, undefined);

    const rawSetCookie = ok.res.headers.getSetCookie()[0] || '';
    assert.match(rawSetCookie, /HttpOnly/i);
    assert.match(rawSetCookie, /SameSite=Lax/i);

    // Verify X-Forwarded-Proto: https sets Secure cookie for Render/Railway proxies
    const httpsRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-Proto': 'https',
      },
      body: JSON.stringify({ identifier: 'chandu', password: 'StrongPassword!1' }),
    });
    assert.equal(httpsRes.status, 200);
    const httpsCookie = httpsRes.headers.getSetCookie()[0] || '';
    assert.match(httpsCookie, /Secure/i);

    chanduCookie = ok.cookie;
    chanduToken = ok.data.token;
    chanduId = ok.data.user.id;

    // Duplicate username & email rejected
    const dupUser = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { username: 'chandu', password: 'StrongPassword!1' },
    });
    assert.equal(dupUser.status, 409);

    const dupEmail = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: { username: 'other_user', email: 'chandu@example.com', password: 'StrongPassword!1' },
    });
    assert.equal(dupEmail.status, 409);
  });

  it('supports login by username and by email, rejecting wrong password', async () => {
    const wrong = await apiReq('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'chandu', password: 'wrong' },
    });
    assert.equal(wrong.status, 401);

    const byUsername = await apiReq('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'chandu', password: 'StrongPassword!1' },
    });
    assert.equal(byUsername.status, 200);

    const byEmail = await apiReq('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'chandu@example.com', password: 'StrongPassword!1' },
    });
    assert.equal(byEmail.status, 200);

    // Bearer token works too (for Capacitor mobile)
    const viaBearer = await apiReq('/api/auth/me', { token: chanduToken });
    assert.equal(viaBearer.status, 200);
    assert.equal(viaBearer.data.user.username, 'chandu');
  });

  it('enforces strict per-user data isolation between Chandu and Ravi', async () => {
    // Chandu adds a private task
    const add = await apiReq('/api/tasks', {
      method: 'POST',
      cookie: chanduCookie,
      body: {
        title: 'CHANDU_TOP_SECRET_GOAL',
        description: 'Only Chandu should ever see this.',
        category: 'finance',
        priority: 'high',
        taskType: 'habit',
      },
    });
    assert.equal(add.status, 201);
    chanduPrivateTaskId = add.data.task.id;

    // Register Ravi
    const ravi = await apiReq('/api/auth/signup', {
      method: 'POST',
      body: {
        displayName: 'Ravi',
        username: 'ravi_99',
        password: 'RaviPassword!9',
        includeStarterGoals: false,
      },
    });
    assert.equal(ravi.status, 201);
    raviCookie = ravi.cookie;
    raviId = ravi.data.user.id;

    // Ravi sees 0 tasks
    const raviTasks = await apiReq('/api/tasks', { cookie: raviCookie });
    assert.equal(raviTasks.status, 200);
    assert.equal(raviTasks.data.tasks.length, 0);

    // Ravi cannot toggle, patch, or delete Chandu's task
    const tryToggle = await apiReq(`/api/tasks/${chanduPrivateTaskId}/toggle`, {
      method: 'POST',
      cookie: raviCookie,
      body: { date: today },
    });
    assert.equal(tryToggle.status, 404);

    const tryPatch = await apiReq(`/api/tasks/${chanduPrivateTaskId}`, {
      method: 'PATCH',
      cookie: raviCookie,
      body: { title: 'Hacked!' },
    });
    assert.equal(tryPatch.status, 404);

    const tryDel = await apiReq(`/api/tasks/${chanduPrivateTaskId}`, {
      method: 'DELETE',
      cookie: raviCookie,
    });
    assert.equal(tryDel.status, 404);

    // Export never leaks another user's tasks
    const raviExport = await apiReq('/api/auth/export', { cookie: raviCookie });
    assert.equal(raviExport.status, 200);
    assert.ok(!JSON.stringify(raviExport.data).includes('CHANDU_TOP_SECRET_GOAL'));

    // Leaderboard never leaks private task titles or emails
    const lb = await apiReq('/api/community/leaderboard', { cookie: raviCookie });
    assert.equal(lb.status, 200);
    const lbStr = JSON.stringify(lb.data);
    assert.ok(!lbStr.includes('CHANDU_TOP_SECRET_GOAL'));
    assert.ok(!lbStr.includes('chandu@example.com'));
    assert.equal(lb.data.entries.length, 2);

    // Ravi can cheer Chandu once per day
    const cheerOn = await apiReq(`/api/community/cheer/${chanduId}`, { method: 'POST', cookie: raviCookie });
    assert.equal(cheerOn.status, 200);
    assert.equal(cheerOn.data.cheered, true);
    assert.equal(cheerOn.data.cheersToday, 1);

    const cheerOff = await apiReq(`/api/community/cheer/${chanduId}`, { method: 'POST', cookie: raviCookie });
    assert.equal(cheerOff.status, 200);
    assert.equal(cheerOff.data.cheered, false);
    assert.equal(cheerOff.data.cheersToday, 0);
  });

  it('computes streaks and Streak Freeze protection accurately', async () => {
    // Give Ravi a single habit created 4 days ago
    const startDay = addDays(today, -4);
    const h = await apiReq('/api/tasks', {
      method: 'POST',
      cookie: raviCookie,
      body: {
        title: 'Morning Run',
        taskType: 'habit',
        category: 'health',
        createdDate: startDay,
      },
    });
    assert.equal(h.status, 201);
    const habitId = h.data.task.id;

    // Complete days -4, -3, -2 (skip -1!), and today
    for (const d of [addDays(today, -4), addDays(today, -3), addDays(today, -2), today]) {
      const t = await apiReq(`/api/tasks/${habitId}/toggle`, {
        method: 'POST',
        cookie: raviCookie,
        body: { date: d, completed: true },
      });
      assert.equal(t.status, 200);
      assert.equal(t.data.completed, true);
    }

    // Cannot mark future date complete
    const future = await apiReq(`/api/tasks/${habitId}/toggle`, {
      method: 'POST',
      cookie: raviCookie,
      body: { date: addDays(today, 2), completed: true },
    });
    assert.equal(future.status, 400);

    // Without freeze: current streak is 1 (today only), longest is 3 (-4..-2)
    let ov = await apiReq('/api/analytics/overview', { cookie: raviCookie });
    assert.equal(ov.status, 200);
    assert.equal(ov.data.streaks.currentStreak, 1);
    assert.equal(ov.data.streaks.longestStreak, 3);
    assert.equal(ov.data.canFreezeYesterday, true);

    // Apply 1 Streak Freeze to yesterday (-1)
    const fr = await apiReq('/api/analytics/freeze', {
      method: 'POST',
      cookie: raviCookie,
      body: { date: addDays(today, -1) },
    });
    assert.equal(fr.status, 200);
    assert.equal(fr.data.freezeTokens, 0);
    assert.equal(fr.data.streaks.currentStreak, 5);
    assert.equal(fr.data.streaks.longestStreak, 5);

    // Double-freeze rejected (409)
    const dupFr = await apiReq('/api/analytics/freeze', {
      method: 'POST',
      cookie: raviCookie,
      body: { date: addDays(today, -1) },
    });
    assert.equal(dupFr.status, 409);

    // Converting habit -> todo without targetDate must NOT vanish (defaults to today)
    const toTodo = await apiReq(`/api/tasks/${habitId}`, {
      method: 'PATCH',
      cookie: raviCookie,
      body: { taskType: 'todo' },
    });
    assert.equal(toTodo.status, 200);
    assert.equal(toTodo.data.task.taskType, 'todo');
    assert.equal(toTodo.data.task.targetDate, today);

    // Invalid targetDate rejected (400)
    const badDate = await apiReq(`/api/tasks/${habitId}`, {
      method: 'PATCH',
      cookie: raviCookie,
      body: { targetDate: 'not-a-date' },
    });
    assert.equal(badDate.status, 400);

    // Convert back to habit -> clears targetDate
    const backHabit = await apiReq(`/api/tasks/${habitId}`, {
      method: 'PATCH',
      cookie: raviCookie,
      body: { taskType: 'habit' },
    });
    assert.equal(backHabit.status, 200);
    assert.equal(backHabit.data.task.targetDate, null);

    // Add second task & test atomic reorder
    const h2 = await apiReq('/api/tasks', {
      method: 'POST',
      cookie: raviCookie,
      body: { title: 'Evening Walk', taskType: 'habit', category: 'health' },
    });
    assert.equal(h2.status, 201);
    const reorder = await apiReq('/api/tasks/reorder', {
      method: 'PUT',
      cookie: raviCookie,
      body: { orderedIds: [h2.data.task.id, habitId] },
    });
    assert.equal(reorder.status, 200);
    const listAfter = await apiReq('/api/tasks', { cookie: raviCookie });
    assert.equal(listAfter.data.tasks[0].id, h2.data.task.id);
    assert.equal(listAfter.data.tasks[1].id, habitId);

    // Reject freezing an already-won day (today) even if tokens exist
    const dbRef = await getDb();
    await dbRef.run('UPDATE users SET freeze_tokens = 2 WHERE id = ?', [raviId]);
    const freezeWon = await apiReq('/api/analytics/freeze', {
      method: 'POST',
      cookie: raviCookie,
      body: { date: addDays(today, -2) },
    });
    assert.equal(freezeWon.status, 400);
    assert.equal((await dbRef.get('SELECT freeze_tokens FROM users WHERE id = ?', [raviId])).freeze_tokens, 2);

    // Reject freezing a rest day (0 tasks scheduled) on Chandu (created today)
    const freezeEmpty = await apiReq('/api/analytics/freeze', {
      method: 'POST',
      cookie: chanduCookie,
      body: { date: addDays(today, -1) },
    });
    assert.equal(freezeEmpty.status, 400);
    assert.equal((await dbRef.get('SELECT freeze_tokens FROM users WHERE id = ?', [chanduId])).freeze_tokens, 1);

    // Save & read daily reflection note
    const note = await apiReq('/api/notes', {
      method: 'PUT',
      cookie: raviCookie,
      body: { date: today, content: 'Felt unstoppable today!', mood: 'great' },
    });
    assert.equal(note.status, 200);
    const snap = await apiReq(`/api/analytics/day?date=${today}`, { cookie: raviCookie });
    assert.equal(snap.status, 200);
    assert.equal(snap.data.note.content, 'Felt unstoppable today!');
    assert.equal(snap.data.note.mood, 'great');
  });

  it('handles profile settings, multi-language, ocean theme, text scale, password & deletion', async () => {
    const prof = await apiReq('/api/auth/profile', {
      method: 'PATCH',
      cookie: raviCookie,
      body: {
        checkinTime: '22:30',
        morningTime: '06:45',
        morningEnabled: false,
        nightEnabled: true,
        soundEnabled: false,
        streakThreshold: 100,
        publicLeaderboard: false,
        theme: 'ocean',
        languages: ['en', 'te', 'hi', 'invalid'],
        textScale: 'large',
      },
    });
    assert.equal(prof.status, 200);
    assert.equal(prof.data.user.checkinTime, '22:30');
    assert.equal(prof.data.user.morningTime, '06:45');
    assert.equal(prof.data.user.morningEnabled, false);
    assert.equal(prof.data.user.nightEnabled, true);
    assert.equal(prof.data.user.soundEnabled, false);
    assert.equal(prof.data.user.streakThreshold, 100);
    assert.equal(prof.data.user.publicLeaderboard, false);
    assert.equal(prof.data.user.theme, 'ocean');
    assert.deepEqual(prof.data.user.languages, ['en', 'te', 'hi']);
    assert.equal(prof.data.user.textScale, 'large');

    // Dual language & fallback on empty array
    const dual = await apiReq('/api/auth/profile', {
      method: 'PATCH',
      cookie: raviCookie,
      body: { languages: ['te', 'hi'], theme: 'light' },
    });
    assert.deepEqual(dual.data.user.languages, ['te', 'hi']);
    assert.equal(dual.data.user.theme, 'light');

    const emptyLang = await apiReq('/api/auth/profile', {
      method: 'PATCH',
      cookie: raviCookie,
      body: { languages: [] },
    });
    assert.deepEqual(emptyLang.data.user.languages, ['en']);

    // Chandu should no longer see Ravi on leaderboard
    const lb = await apiReq('/api/community/leaderboard', { cookie: chanduCookie });
    assert.ok(!lb.data.entries.some((e) => e.userId === raviId));

    // Change Ravi's password
    const pwRes = await apiReq('/api/auth/password', {
      method: 'POST',
      cookie: raviCookie,
      body: { currentPassword: 'RaviPassword!9', newPassword: 'NewRaviPassword!2' },
    });
    assert.equal(pwRes.status, 200);
    raviCookie = pwRes.cookie;

    // Old password fails
    const oldLogin = await apiReq('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'ravi_99', password: 'RaviPassword!9' },
    });
    assert.equal(oldLogin.status, 401);

    // New password works
    const newLogin = await apiReq('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'ravi_99', password: 'NewRaviPassword!2' },
    });
    assert.equal(newLogin.status, 200);

    // Logout invalidates cookie session on server
    const lo = await apiReq('/api/auth/logout', { method: 'POST', cookie: newLogin.cookie });
    assert.equal(lo.status, 200);
    const afterLo = await apiReq('/api/auth/me', { cookie: newLogin.cookie });
    assert.equal(afterLo.status, 401);

    // Delete Ravi's account
    const delBad = await apiReq('/api/auth/account', {
      method: 'DELETE',
      cookie: raviCookie,
      body: { password: 'wrong' },
    });
    assert.equal(delBad.status, 401);

    const delOk = await apiReq('/api/auth/account', {
      method: 'DELETE',
      cookie: raviCookie,
      body: { password: 'NewRaviPassword!2' },
    });
    assert.equal(delOk.status, 200);

    // Verify user rows cascaded cleanly
    const db = await getDb();
    assert.equal((await db.get('SELECT COUNT(*) AS c FROM tasks WHERE user_id = ?', [raviId])).c, 0);
  });

  it('rewrites SQLite placeholders safely for PostgreSQL', () => {
    const out = toPostgresSql("SELECT * FROM users WHERE username = ? AND motto != 'why?' AND id = ?");
    assert.equal(out, "SELECT * FROM users WHERE username = $1 AND motto != 'why?' AND id = $2");
  });
});
