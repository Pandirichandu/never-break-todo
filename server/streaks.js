// Timezone-safe date & streak calculation engine (zero external deps)

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateStr(str) {
  if (typeof str !== 'string' || !DATE_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getTodayInTimezone(timezone = 'Asia/Kolkata', now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    return getTodayInTimezone('Asia/Kolkata', now);
  }
}

export function getTimeInTimezone(timezone = 'Asia/Kolkata', now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const get = (t) => Number(parts.find((p) => p.type === t)?.value || '0');
    const hour = get('hour') === 24 ? 0 : get('hour');
    return { hour, minute: get('minute'), second: get('second') };
  } catch {
    return getTimeInTimezone('Asia/Kolkata', now);
  }
}

export function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getDayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

export function parseScheduleDays(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[0,1,2,3,4,5,6]');
    if (Array.isArray(parsed)) {
      return parsed.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    }
  } catch {
    // fallback
  }
  return [0, 1, 2, 3, 4, 5, 6];
}

export function isTaskScheduledOnDate(task, dateStr, dow = getDayOfWeek(dateStr)) {
  if (task.is_archived) return false;
  if (task.task_type === 'todo') {
    return task.target_date === dateStr;
  }
  // Recurring habit
  if (dateStr < task.created_date) return false;
  const days = parseScheduleDays(task.schedule_days);
  return days.includes(dow);
}

export function buildDailyStats(tasks, completedByDate, freezeSet, startDate, endDate, threshold = 80) {
  const days = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    const dow = getDayOfWeek(cursor);
    const scheduled = tasks.filter((t) => isTaskScheduledOnDate(t, cursor, dow));
    const doneSet = completedByDate.get(cursor) || new Set();
    let doneCount = 0;
    for (const t of scheduled) {
      if (doneSet.has(t.id)) doneCount++;
    }
    const total = scheduled.length;
    const percent = total === 0 ? null : Math.round((doneCount / total) * 100);
    const frozen = freezeSet.has(cursor);
    const won = frozen || (total > 0 && percent >= threshold);
    days.push({
      date: cursor,
      total,
      done: doneCount,
      percent,
      frozen,
      won,
      perfect: total > 0 && doneCount === total,
    });
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function computeGlobalStreaks(daysAsc, todayStr) {
  if (!daysAsc.length) {
    return { currentStreak: 0, longestStreak: 0, totalWonDays: 0, totalPerfectDays: 0 };
  }

  let longestStreak = 0;
  let running = 0;
  let totalWonDays = 0;
  let totalPerfectDays = 0;

  for (const d of daysAsc) {
    if (d.perfect) totalPerfectDays++;
    if (d.total === 0 && !d.frozen) {
      // Neutral day (no tasks scheduled) doesn't break or inflate streak
      continue;
    }
    if (d.won) {
      if (!d.frozen) totalWonDays++;
      running++;
      if (running > longestStreak) longestStreak = running;
    } else if (d.date < todayStr) {
      // Past missed day breaks streak
      running = 0;
    }
  }

  // Current streak walks backwards from today (grace: today incomplete doesn't break streak until midnight)
  let currentStreak = 0;
  for (let i = daysAsc.length - 1; i >= 0; i--) {
    const d = daysAsc[i];
    if (d.date > todayStr) continue;
    if (d.total === 0 && !d.frozen) {
      continue;
    }
    if (d.won) {
      currentStreak++;
    } else if (d.date === todayStr) {
      // Today is still in progress — keep checking yesterday
      continue;
    } else {
      break;
    }
  }

  return { currentStreak, longestStreak, totalWonDays, totalPerfectDays };
}

export function computeTaskStreak(task, completedByDate, freezeSet, todayStr) {
  if (task.task_type === 'todo') {
    const done = Boolean(completedByDate.get(task.target_date)?.has(task.id));
    return { current: done ? 1 : 0, longest: done ? 1 : 0 };
  }
  const start = task.created_date;
  if (!start || start > todayStr) return { current: 0, longest: 0 };
  const days = parseScheduleDays(task.schedule_days);

  let longest = 0;
  let run = 0;
  let cursor = start;
  while (cursor <= todayStr) {
    const dow = getDayOfWeek(cursor);
    if (days.includes(dow)) {
      const done = Boolean(completedByDate.get(cursor)?.has(task.id)) || freezeSet.has(cursor);
      if (done) {
        run++;
        if (run > longest) longest = run;
      } else if (cursor < todayStr) {
        run = 0;
      }
    }
    cursor = addDays(cursor, 1);
  }

  let current = 0;
  cursor = todayStr;
  while (cursor >= start) {
    const dow = getDayOfWeek(cursor);
    if (days.includes(dow)) {
      const done = Boolean(completedByDate.get(cursor)?.has(task.id)) || freezeSet.has(cursor);
      if (done) {
        current++;
      } else if (cursor === todayStr) {
        // grace period today
      } else {
        break;
      }
    }
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

export async function computeUserProgressSnapshot(db, user, todayOverride) {
  const today = todayOverride || getTodayInTimezone(user.timezone || 'Asia/Kolkata');
  const threshold = Number(user.streak_threshold || 80);

  const rawTasks = await db.all(
    'SELECT * FROM tasks WHERE user_id = ? AND is_archived = 0 ORDER BY sort_order ASC, id ASC',
    [user.id]
  );
  const tasks = rawTasks.map((t) => ({ ...t, id: Number(t.id), user_id: Number(t.user_id), sort_order: Number(t.sort_order) }));

  // Determine earliest relevant date (up to 365 days back)
  const minWindow = addDays(today, -364);
  let startDate = today;
  for (const t of tasks) {
    const d = t.task_type === 'todo' ? (t.target_date || t.created_date) : t.created_date;
    if (d && d < startDate) startDate = d;
  }
  if (startDate < minWindow) startDate = minWindow;

  const logs = await db.all(
    'SELECT task_id, log_date FROM task_logs WHERE user_id = ? AND completed = 1 AND log_date >= ? AND log_date <= ?',
    [user.id, startDate, today]
  );

  const completedByDate = new Map();
  for (const row of logs) {
    if (!completedByDate.has(row.log_date)) completedByDate.set(row.log_date, new Set());
    completedByDate.get(row.log_date).add(Number(row.task_id));
  }

  const freezes = await db.all(
    'SELECT freeze_date FROM streak_freezes WHERE user_id = ? AND freeze_date >= ?',
    [user.id, startDate]
  );
  const freezeSet = new Set(freezes.map((f) => f.freeze_date));

  const dailyStats = buildDailyStats(tasks, completedByDate, freezeSet, startDate, today, threshold);
  const streaks = computeGlobalStreaks(dailyStats, today);
  const todayStat = dailyStats[dailyStats.length - 1] || {
    date: today, total: 0, done: 0, percent: null, frozen: false, won: false, perfect: false,
  };
  const yesterdayStr = addDays(today, -1);
  const yesterdayStat = dailyStats.find((d) => d.date === yesterdayStr) || null;

  // Last 7 days win count
  const last7 = dailyStats.slice(-7);
  const weekWins = last7.filter((d) => d.won && d.total > 0).length;

  return {
    today,
    threshold,
    tasks,
    completedByDate,
    freezeSet,
    dailyStats,
    streaks,
    todayStat,
    yesterdayStat,
    weekWins,
  };
}

export function computeBadges(streaks, dailyStats, freezeCount) {
  const won7 = dailyStats.slice(-7).filter((d) => d.perfect).length;
  return [
    { id: 'first-win', icon: '🌱', title: 'First Step', desc: 'Win your first day', unlocked: streaks.totalWonDays >= 1 },
    { id: 'spark-3', icon: '✨', title: '3-Day Spark', desc: 'Reach a 3-day streak', unlocked: streaks.longestStreak >= 3 },
    { id: 'week-7', icon: '🔥', title: 'Week Warrior', desc: 'Reach a 7-day streak', unlocked: streaks.longestStreak >= 7 },
    { id: 'fortnight-14', icon: '⚡', title: 'Momentum', desc: 'Reach a 14-day streak', unlocked: streaks.longestStreak >= 14 },
    { id: 'month-30', icon: '🛡️', title: 'Unbreakable', desc: 'Reach a 30-day streak', unlocked: streaks.longestStreak >= 30 },
    { id: 'century-100', icon: '👑', title: 'Century Legend', desc: 'Reach a 100-day streak', unlocked: streaks.longestStreak >= 100 },
    { id: 'perfect-week', icon: '💎', title: 'Perfect Week', desc: '7 perfect 100% days in a row', unlocked: won7 === 7 },
    { id: 'consistent-25', icon: '🏆', title: 'Habit Builder', desc: '25 total won days', unlocked: streaks.totalWonDays >= 25 || freezeCount >= 2 },
  ];
}

export function getCheckinStatus(user, now = new Date()) {
  const tz = user.timezone || 'Asia/Kolkata';
  const checkin = /^\d{2}:\d{2}$/.test(user.checkin_time || '') ? user.checkin_time : '21:00';
  const [ch, cm] = checkin.split(':').map(Number);
  const { hour, minute, second } = getTimeInTimezone(tz, now);

  const nowSec = hour * 3600 + minute * 60 + second;
  const targetSec = ch * 3600 + cm * 60;
  const midnightSec = 24 * 3600;

  if (nowSec < targetSec) {
    return {
      checkinTime: checkin,
      timezone: tz,
      isPastCheckin: false,
      secondsUntilCheckin: targetSec - nowSec,
      secondsUntilMidnight: midnightSec - nowSec,
    };
  }
  return {
    checkinTime: checkin,
    timezone: tz,
    isPastCheckin: true,
    secondsUntilCheckin: 0,
    secondsUntilMidnight: midnightSec - nowSec,
  };
}
