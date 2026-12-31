import { readAuth, readUserData, writeAuth, writeUserData } from '../store.js';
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

  if (req.method === 'GET' && pathname === '/api/analytics/overview') {
    const userData = await readUserData(user.id);
    const snap = computeUserProgressSnapshot(userData, user);

    const milestonesEarned = Math.floor(snap.streaks.longestStreak / 7);
    let freezeTokens = Number(user.freeze_tokens ?? 1);
    if (milestonesEarned > Number(user.freeze_earned_milestones ?? 0)) {
      const gained = milestonesEarned - Number(user.freeze_earned_milestones ?? 0);
      freezeTokens = Math.min(3, freezeTokens + gained);
      const auth = await readAuth();
      const target = auth.users.find((u) => Number(u.id) === Number(user.id));
      if (target) {
        target.freeze_tokens = freezeTokens;
        target.freeze_earned_milestones = milestonesEarned;
        target.updated_at = new Date().toISOString();
        await writeAuth(auth);
      }
    }

    const heatStart = addDays(snap.today, -181);
    const heatmap = buildDailyStats(snap.tasks, snap.completedByDate, snap.freezeSet, heatStart, snap.today, snap.threshold);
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
        if (doneSet.has(Number(t.id))) entry.done++;
      }
    }
    const categories = [...catMap.values()]
      .map((c) => ({ ...c, percent: c.total ? Math.round((c.done / c.total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total);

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
      checkin: getCheckinStatus(user),
      last7,
      last30,
      heatmap,
      categories,
      badges: computeBadges(snap.streaks, snap.dailyStats, snap.freezeSet.size),
    });
  }

  if (req.method === 'POST' && pathname === '/api/analytics/freeze') {
    const body = await readJsonBody(req);
    const userData = await readUserData(user.id);
    const snap = computeUserProgressSnapshot(userData, user);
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

    const auth = await readAuth();
    const target = auth.users.find((u) => Number(u.id) === Number(user.id));
    if (!target || Number(target.freeze_tokens) <= 0) {
      throw new HttpError(400, 'No Streak Freeze tokens remaining. Earn +1 every 7-day streak!');
    }

    target.freeze_tokens = Number(target.freeze_tokens) - 1;
    target.updated_at = new Date().toISOString();
    userData.freezes.push(targetDate);

    await writeAuth(auth);
    await writeUserData(user.id, userData);

    const updated = computeUserProgressSnapshot(userData, target);
    return sendJson(res, 200, {
      ok: true,
      freezeDate: targetDate,
      freezeTokens: target.freeze_tokens,
      streaks: updated.streaks,
    });
  }

  if (req.method === 'GET' && pathname === '/api/analytics/day') {
    const rawDate = searchParams.get('date');
    if (!isValidDateStr(rawDate)) throw new HttpError(400, 'Valid date parameter required.');
    const userData = await readUserData(user.id);
    const dow = getDayOfWeek(rawDate);
    const scheduled = (userData.tasks || [])
      .filter((t) => !t.is_archived && isTaskScheduledOnDate(t, rawDate, dow))
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || Number(a.id) - Number(b.id));

    const doneSet = new Set(
      (userData.logs || []).filter((l) => l.completed && l.log_date === rawDate).map((l) => Number(l.task_id))
    );
    const frozen = (userData.freezes || []).includes(rawDate);
    const note = (userData.notes || []).find((n) => n.note_date === rawDate);

    return sendJson(res, 200, {
      date: rawDate,
      frozen,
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
