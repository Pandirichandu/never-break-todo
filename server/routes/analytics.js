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
  const db = await getDb();

  if (req.method === 'GET' && pathname === '/api/analytics/overview') {
    const snap = await computeUserProgressSnapshot(db, user);

    // Award streak freeze tokens automatically for every new 7-day streak milestone (max 3 held)
    const milestonesEarned = Math.floor(snap.streaks.longestStreak / 7);
    let freezeTokens = Number(user.freeze_tokens);
    if (milestonesEarned > Number(user.freeze_earned_milestones)) {
      const gained = milestonesEarned - Number(user.freeze_earned_milestones);
      freezeTokens = Math.min(3, freezeTokens + gained);
      await db.run(
        'UPDATE users SET freeze_tokens = ?, freeze_earned_milestones = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [freezeTokens, milestonesEarned, user.id]
      );
    }

    const heatStart = addDays(snap.today, -181);
    const heatmap = buildDailyStats(
      snap.tasks,
      snap.completedByDate,
      snap.freezeSet,
      heatStart,
      snap.today,
      snap.threshold
    );

    const last7 = heatmap.slice(-7);
    const last30 = heatmap.slice(-30);
    const active30 = last30.filter((d) => d.total > 0);
    const monthlyAvg = active30.length
      ? Math.round(active30.reduce((sum, d) => sum + (d.percent || 0), 0) / active30.length)
      : 0;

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

  // POST /api/analytics/freeze — use 1 Streak Freeze atomically
  if (req.method === 'POST' && pathname === '/api/analytics/freeze') {
    const body = await readJsonBody(req);
    const snap = await computeUserProgressSnapshot(db, user);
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

    const remainingTokens = await db.transaction(async (tx) => {
      const dec = await tx.run(
        'UPDATE users SET freeze_tokens = freeze_tokens - 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND freeze_tokens > 0',
        [user.id]
      );
      if (!dec.changes) {
        throw new HttpError(400, 'No Streak Freeze tokens remaining. Earn +1 every 7-day streak!');
      }
      await tx.run('INSERT INTO streak_freezes (user_id, freeze_date) VALUES (?, ?)', [user.id, targetDate]);
      const row = await tx.get('SELECT freeze_tokens FROM users WHERE id = ?', [user.id]);
      return Number(row ? row.freeze_tokens : 0);
    });

    const updated = await computeUserProgressSnapshot(db, user);
    return sendJson(res, 200, {
      ok: true,
      freezeDate: targetDate,
      freezeTokens: remainingTokens,
      streaks: updated.streaks,
    });
  }

  // GET /api/analytics/day?date=YYYY-MM-DD
  if (req.method === 'GET' && pathname === '/api/analytics/day') {
    const rawDate = searchParams.get('date');
    if (!isValidDateStr(rawDate)) throw new HttpError(400, 'Valid date parameter required.');
    const tasks = await db.all(
      'SELECT * FROM tasks WHERE user_id = ? AND is_archived = 0 ORDER BY sort_order ASC, id ASC',
      [user.id]
    );
    const dow = getDayOfWeek(rawDate);
    const scheduled = tasks.filter((t) => isTaskScheduledOnDate(t, rawDate, dow));
    const logs = await db.all(
      'SELECT task_id FROM task_logs WHERE user_id = ? AND log_date = ? AND completed = 1',
      [user.id, rawDate]
    );
    const doneSet = new Set(logs.map((l) => Number(l.task_id)));
    const frozenRow = await db.get(
      'SELECT id FROM streak_freezes WHERE user_id = ? AND freeze_date = ?',
      [user.id, rawDate]
    );
    const note = await db.get(
      'SELECT content, mood FROM daily_notes WHERE user_id = ? AND note_date = ?',
      [user.id, rawDate]
    );

    return sendJson(res, 200, {
      date: rawDate,
      frozen: Boolean(frozenRow),
      tasks: scheduled.map((t) => ({
        id: Number(t.id),
        title: t.title,
        category: t.category,
        priority: t.priority,
        completed: doneSet.has(Number(t.id)),
      })),
      note: note ? { content: note.content, mood: note.mood } : { content: '', mood: '' },
    });
  }

  return false;
}
