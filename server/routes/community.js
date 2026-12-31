import { readAuth, readSocial, readUserData, writeSocial } from '../store.js';
import { computeUserProgressSnapshot, getTodayInTimezone } from '../streaks.js';
import { HttpError, sendJson } from '../http.js';

export async function handleCommunityRoutes(req, res, pathname, user) {
  if (!user) throw new HttpError(401, 'Please log in to continue.');
  const viewerToday = getTodayInTimezone(user.timezone || 'Asia/Kolkata');

  if (req.method === 'GET' && pathname === '/api/community/leaderboard') {
    const auth = await readAuth();
    const social = await readSocial();
    const publicUsers = (auth.users || [])
      .filter((u) => u.public_leaderboard !== false || Number(u.id) === Number(user.id))
      .slice(0, 100);

    const todayCheers = (social.cheers || []).filter((c) => c.cheer_date === viewerToday);
    const cheeredSet = new Set(
      todayCheers.filter((c) => Number(c.from_user_id) === Number(user.id)).map((c) => Number(c.to_user_id))
    );
    const cheerCountMap = new Map();
    for (const c of todayCheers) {
      const toId = Number(c.to_user_id);
      cheerCountMap.set(toId, (cheerCountMap.get(toId) || 0) + 1);
    }

    const entries = await Promise.all(
      publicUsers.map(async (u) => {
        const uid = Number(u.id);
        const userData = await readUserData(uid);
        const snap = computeUserProgressSnapshot(userData, u);
        return {
          userId: uid,
          username: u.username,
          displayName: u.display_name,
          avatarEmoji: u.avatar_emoji || '🔥',
          avatarColor: u.avatar_color || '#10b981',
          motto: u.motto || 'Never break the chain.',
          isMe: uid === Number(user.id),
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

    return sendJson(res, 200, {
      today: viewerToday,
      mePublic: user.public_leaderboard !== false,
      entries: entries.map((e, idx) => ({ ...e, rank: idx + 1 })),
    });
  }

  const cheerMatch = pathname.match(/^\/api\/community\/cheer\/(\d+)$/);
  if (req.method === 'POST' && cheerMatch) {
    const targetId = Number(cheerMatch[1]);
    if (targetId === Number(user.id)) throw new HttpError(400, 'You can cheer your friends — keep pushing!');
    const auth = await readAuth();
    const target = (auth.users || []).find((u) => Number(u.id) === targetId && u.public_leaderboard !== false);
    if (!target) throw new HttpError(404, 'User not found.');

    const social = await readSocial();
    const idx = social.cheers.findIndex(
      (c) => Number(c.from_user_id) === Number(user.id) && Number(c.to_user_id) === targetId && c.cheer_date === viewerToday
    );
    let cheered;
    if (idx !== -1) {
      social.cheers.splice(idx, 1);
      cheered = false;
    } else {
      social.cheers.push({
        from_user_id: Number(user.id),
        to_user_id: targetId,
        cheer_date: viewerToday,
        created_at: new Date().toISOString(),
      });
      cheered = true;
    }
    await writeSocial(social);

    const cheersToday = social.cheers.filter((c) => Number(c.to_user_id) === targetId && c.cheer_date === viewerToday).length;
    return sendJson(res, 200, { cheered, cheersToday });
  }

  return false;
}
