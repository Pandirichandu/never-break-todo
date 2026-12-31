import { getDb } from '../db.js';
import {
  addDays,
  buildDailyStats,
  computeBadges,
  computeUserProgressSnapshot,
  getCheckinStatus,
  getDayOfWeek,
  isTaskScheduledOnDate,
  isValidDateStr,
} from '../streaks.js';
import { HttpError, readJsonBody, sendJson } from '../http.js';

export async function handleAnalyticsRoutes(req, res, pathname, searchParams, user) {
  if (!user) throw new HttpError(401, 'Please log in to continue.');
  const db = getDb();

  if (req.method === 'GET' && pathname === '/api/analytics/overview') {
    const snap = computeUserProgressSnapshot(db, user);

    // Award streak freeze tokens automatically for every new 7-day streak milestone (max 3 held)
    const milestonesEarned = Math.floor(snap.streaks.longestStreak / 7);
    let freezeTokens = user.freeze_tokens;
    if (milestonesEarned > user.freeze_earned_milestones) {
      const gained = milestonesEarned - user.freeze_earned_milestones;
      freezeTokens = Math.min(3, user.freeze_tokens + gained);
      db.prepare(
        "UPDATE users SET freeze_tokens = ?, freeze_earned_milestones = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(freezeTokens, milestonesEarned, user.id);
    }

    // Build full 182-day (26-week) heatmap aligned to weeks
    const heatStart = addDays(snap.today, -181);
    const heatmap = buildDailyStats(
      snap.tasks,
      snap.completedByDate,
      snap.freezeSet,
      heatStart,
      snap.today,
      snap.threshold
    );

    // Weekly (last 7) & Monthly (last 30)
    const last7 = heatmap.slice(-7);
    const last30 = heatmap.slice(-30);
    const active30 = last30.filter((d) => d.total > 0);
    const monthlyAvg = active30.length
      ? Math.round(active30.reduce((sum, d) => sum + (d.percent || 0), 0) / active30.length)
      : 0;

    // Category breakdown over last 30 days
    const catMap = new Map();
    for (const d of last30) {
      const dow = getDayOfWeek(d.date);
      const doneSet = snap.completedByDate.get(d.date) || new Set();
      for (const t of snap.tasks) {
        if (!isTaskScheduledOnDate(t, d.date, dow)) continue;
        if (!catMap.has(t.category)) catMap.set(t.category, { category: t.category, total: 0, done: 0 });
        const entry = catMap.get(t.category);
        entry.total++;
        if (doneSet.has(t.id)) entry.done++;
      }
    }
    const categories = [...catMap.values()]
      .map((c) => ({ ...c, percent: c.total ? Math.round((c.done / c.total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total);

    const checkin = getCheckinStatus(user);
    const badges = computeBadges(snap.streaks, snap.dailyStats, snap.freezeSet.size);

    const yesterday = addDays(snap.today, -1);
    const canFreezeYesterday = Boolean(
      freezeTokens > 0 &&
      snap.yesterdayStat &&
      snap.yesterdayStat.total > 0 &&
      !snap.yesterdayStat.won &&
      !snap.freezeSet.has(yesterday)
    );

    return sendJson(res, 200, {
      today: snap.today,
      threshold: snap.threshold,
      streaks: snap.streaks,
      todayStat: snap.todayStat,
      weekWins: snap.weekWins,
      monthlyAvg,
      freezeTokens,
      canFreezeYesterday,
      yesterdayDate: yesterday,
      checkin,
      last7,
      last30,
      heatmap,
      categories,
      badges,
    });
  }

  // POST /api/analytics/freeze — use 1 Streak Freeze on yesterday (or a missed date within last 2 days)
  if (req.method === 'POST' && pathname === '/api/analytics/freeze') {
    const body = await readJsonBody(req);
    const snap = computeUserProgressSnapshot(db, user);
    const targetDate = body.date || addDays(snap.today, -1);
    if (!isValidDateStr(targetDate)) throw new HttpError(400, 'Invalid date.');

    const earliest = addDays(snap.today, -2);
    if (targetDate > snap.today || targetDate < earliest) {
      throw new HttpError(400, 'Streak Freeze can only protect today or the last 2 days.');
    }
    if (snap.freezeSet.has(targetDate)) {
      throw new HttpError(409, 'This day is already protected by a Streak Freeze.');
    }
    const targetStat = snap.dailyStats.find((d) => d.date === targetDate);
    if (!targetStat || targetStat.total === 0) {
      throw new HttpError(400, 'No tasks scheduled on that day — no Streak Freeze needed.');
    }
    if (targetStat.won) {
      throw new HttpError(400, 'That day is already won — save your Streak Freeze for an emergency!');
    }

    let remainingTokens = 0;
    db.exec('BEGIN IMMEDIATE;');
    try {
      const dec = db.prepare(
        "UPDATE users SET freeze_tokens = freeze_tokens - 1, updated_at = datetime('now') WHERE id = ? AND freeze_tokens > 0"
      ).run(user.id);
      if (!dec.changes) {
        throw new HttpError(400, 'No Streak Freeze tokens remaining. Earn +1 every 7-day streak!');
      }
      db.prepare('INSERT INTO streak_freezes (user_id, freeze_date) VALUES (?, ?)').run(user.id, targetDate);
      const row = db.prepare('SELECT freeze_tokens FROM users WHERE id = ?').get(user.id);
      remainingTokens = row ? row.freeze_tokens : 0;
      db.exec('COMMIT;');
    } catch (err) {
      try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
      throw err;
    }

    const updated = computeUserProgressSnapshot(db, user);
    return sendJson(res, 200, {
      ok: true,
      freezeDate: targetDate,
      freezeTokens: remainingTokens,
      streaks: updated.streaks,
    });
  }

  // GET /api/analytics/day?date=YYYY-MM-DD — snapshot of a specific day (tasks + note)
  if (req.method === 'GET' && pathname === '/api/analytics/day') {
    const rawDate = searchParams.get('date');
    if (!isValidDateStr(rawDate)) throw new HttpError(400, 'Valid date parameter required.');
    const tasks = db.prepare(
      'SELECT * FROM tasks WHERE user_id = ? AND is_archived = 0 ORDER BY sort_order ASC, id ASC'
    ).all(user.id);
    const dow = getDayOfWeek(rawDate);
    const scheduled = tasks.filter((t) => isTaskScheduledOnDate(t, rawDate, dow));
    const logs = db.prepare(
      'SELECT task_id FROM task_logs WHERE user_id = ? AND log_date = ? AND completed = 1'
    ).all(user.id, rawDate);
    const doneSet = new Set(logs.map((l) => l.task_id));
    const frozen = Boolean(
      db.prepare('SELECT id FROM streak_freezes WHERE user_id = ? AND freeze_date = ?').get(user.id, rawDate)
    );
    const note = db.prepare(
      'SELECT content, mood FROM daily_notes WHERE user_id = ? AND note_date = ?'
    ).get(user.id, rawDate);

    return sendJson(res, 200, {
      date: rawDate,
      frozen,
      tasks: scheduled.map((t) => ({
        id: t.id,
        title: t.title,
        category: t.category,
        priority: t.priority,
        completed: doneSet.has(t.id),
      })),
      note: note ? { content: note.content, mood: note.mood } : { content: '', mood: '' },
    });
  }

  return false;
}
