import { getDb } from '../db.js';
import { computeUserProgressSnapshot, getTodayInTimezone } from '../streaks.js';
import { HttpError, sendJson } from '../http.js';

export async function handleCommunityRoutes(req, res, pathname, user) {
  if (!user) throw new HttpError(401, 'Please log in to continue.');
  const db = await getDb();
  const viewerToday = getTodayInTimezone(user.timezone || 'Asia/Kolkata');

  // GET /api/community/leaderboard — strictly aggregate streak stats only
  if (req.method === 'GET' && pathname === '/api/community/leaderboard') {
    const publicUsers = await db.all(
      `SELECT id, username, display_name, avatar_emoji, avatar_color, motto, timezone, streak_threshold, created_at
       FROM users
       WHERE public_leaderboard = 1 OR id = ?
       LIMIT 100`,
      [user.id]
    );

    const cheeredRows = await db.all(
      'SELECT to_user_id FROM cheers WHERE from_user_id = ? AND cheer_date = ?',
      [user.id, viewerToday]
    );
    const cheeredSet = new Set(cheeredRows.map((c) => Number(c.to_user_id)));

    const cheerCounts = await db.all(
      'SELECT to_user_id, COUNT(*) AS cnt FROM cheers WHERE cheer_date = ? GROUP BY to_user_id',
      [viewerToday]
    );
    const cheerCountMap = new Map(cheerCounts.map((c) => [Number(c.to_user_id), Number(c.cnt)]));

    const entries = await Promise.all(
      publicUsers.map(async (u) => {
        const uid = Number(u.id);
        const snap = await computeUserProgressSnapshot(db, { ...u, id: uid });
        return {
          userId: uid,
          username: u.username,
          displayName: u.display_name,
          avatarEmoji: u.avatar_emoji,
          avatarColor: u.avatar_color,
          motto: u.motto,
          isMe: uid === user.id,
          currentStreak: snap.streaks.currentStreak,
          longestStreak: snap.streaks.longestStreak,
          todayPercent: snap.todayStat.percent ?? 0,
          todayTotal: snap.todayStat.total,
          todayDone: snap.todayStat.done,
          weekWins: snap.weekWins,
          cheersToday: cheerCountMap.get(uid) || 0,
          cheeredByMe: cheeredSet.has(uid),
        };
      })
    );

    entries.sort((a, b) =>
      b.currentStreak - a.currentStreak ||
      b.todayPercent - a.todayPercent ||
      b.longestStreak - a.longestStreak ||
      b.weekWins - a.weekWins
    );

    const ranked = entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
    return sendJson(res, 200, {
      today: viewerToday,
      mePublic: Boolean(user.public_leaderboard),
      entries: ranked,
    });
  }

  // POST /api/community/cheer/:userId
  const cheerMatch = pathname.match(/^\/api\/community\/cheer\/(\d+)$/);
  if (req.method === 'POST' && cheerMatch) {
    const targetId = Number(cheerMatch[1]);
    if (targetId === user.id) throw new HttpError(400, 'You can cheer your friends — keep pushing!');
    const target = await db.get('SELECT id FROM users WHERE id = ? AND public_leaderboard = 1', [targetId]);
    if (!target) throw new HttpError(404, 'User not found.');

    const existing = await db.get(
      'SELECT id FROM cheers WHERE from_user_id = ? AND to_user_id = ? AND cheer_date = ?',
      [user.id, targetId, viewerToday]
    );

    let cheered;
    if (existing) {
      await db.run('DELETE FROM cheers WHERE id = ?', [existing.id]);
      cheered = false;
    } else {
      await db.run(
        'INSERT INTO cheers (from_user_id, to_user_id, cheer_date) VALUES (?, ?, ?)',
        [user.id, targetId, viewerToday]
      );
      cheered = true;
    }

    const cntRow = await db.get(
      'SELECT COUNT(*) AS cnt FROM cheers WHERE to_user_id = ? AND cheer_date = ?',
      [targetId, viewerToday]
    );

    return sendJson(res, 200, { cheered, cheersToday: Number(cntRow?.cnt || 0) });
  }

  return false;
}
