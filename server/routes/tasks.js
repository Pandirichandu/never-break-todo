import { getDb } from '../db.js';
import {
  computeTaskStreak,
  getDayOfWeek,
  getTodayInTimezone,
  isTaskScheduledOnDate,
  isValidDateStr,
  parseScheduleDays,
} from '../streaks.js';
import {
  HttpError,
  readJsonBody,
  sendJson,
  VALID_CATEGORIES,
  VALID_MOODS,
  VALID_PRIORITIES,
  VALID_TYPES,
} from '../http.js';

function mapTaskRow(row, completedSet, completedByDate, freezeSet, todayStr) {
  const id = Number(row.id);
  const normalizedRow = { ...row, id };
  const streak = computeTaskStreak(normalizedRow, completedByDate, freezeSet, todayStr);
  return {
    id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    taskType: row.task_type,
    targetDate: row.target_date,
    scheduleDays: parseScheduleDays(row.schedule_days),
    reminderTime: row.reminder_time,
    sortOrder: Number(row.sort_order),
    createdDate: row.created_date,
    completed: completedSet ? completedSet.has(id) : false,
    currentStreak: streak.current,
    longestStreak: streak.longest,
  };
}

async function getUserLogMaps(db, userId) {
  const logs = await db.all(
    'SELECT task_id, log_date FROM task_logs WHERE user_id = ? AND completed = 1',
    [userId]
  );
  const completedByDate = new Map();
  for (const row of logs) {
    if (!completedByDate.has(row.log_date)) completedByDate.set(row.log_date, new Set());
    completedByDate.get(row.log_date).add(Number(row.task_id));
  }
  const freezes = await db.all('SELECT freeze_date FROM streak_freezes WHERE user_id = ?', [userId]);
  const freezeSet = new Set(freezes.map((f) => f.freeze_date));
  return { completedByDate, freezeSet };
}

export async function handleTaskRoutes(req, res, pathname, searchParams, user) {
  if (!user) throw new HttpError(401, 'Please log in to continue.');
  const db = await getDb();
  const today = getTodayInTimezone(user.timezone || 'Asia/Kolkata');

  // GET /api/tasks?date=YYYY-MM-DD&all=1
  if (req.method === 'GET' && pathname === '/api/tasks') {
    const rawDate = searchParams.get('date') || today;
    if (!isValidDateStr(rawDate)) throw new HttpError(400, 'Invalid date format. Use YYYY-MM-DD.');
    const showAll = searchParams.get('all') === '1';

    const rows = await db.all(
      'SELECT * FROM tasks WHERE user_id = ? AND is_archived = 0 ORDER BY sort_order ASC, id ASC',
      [user.id]
    );

    const { completedByDate, freezeSet } = await getUserLogMaps(db, user.id);
    const completedOnDate = completedByDate.get(rawDate) || new Set();
    const dow = getDayOfWeek(rawDate);

    const visibleRows = showAll
      ? rows
      : rows.filter((t) => isTaskScheduledOnDate(t, rawDate, dow));

    const tasks = visibleRows.map((row) =>
      mapTaskRow(row, completedOnDate, completedByDate, freezeSet, today)
    );

    const note = await db.get(
      'SELECT note_date, content, mood, updated_at FROM daily_notes WHERE user_id = ? AND note_date = ?',
      [user.id, rawDate]
    );

    const frozen = freezeSet.has(rawDate);
    const done = tasks.filter((t) => t.completed).length;
    const total = tasks.length;

    return sendJson(res, 200, {
      date: rawDate,
      today,
      frozen,
      summary: {
        total,
        done,
        remaining: total - done,
        percent: total === 0 ? 0 : Math.round((done / total) * 100),
      },
      tasks,
      note: note ? { date: note.note_date, content: note.content, mood: note.mood } : { date: rawDate, content: '', mood: '' },
    });
  }

  // POST /api/tasks
  if (req.method === 'POST' && pathname === '/api/tasks') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) throw new HttpError(400, 'Task title is required.');

    const description = String(body.description || '').trim().slice(0, 400);
    const category = VALID_CATEGORIES.has(body.category) ? body.category : 'personal';
    const priority = VALID_PRIORITIES.has(body.priority) ? body.priority : 'medium';
    const taskType = VALID_TYPES.has(body.taskType) ? body.taskType : 'habit';

    let targetDate = null;
    if (taskType === 'todo') {
      if (body.targetDate !== undefined && body.targetDate !== '' && body.targetDate !== null && !isValidDateStr(body.targetDate)) {
        throw new HttpError(400, 'Invalid target date format. Use YYYY-MM-DD.');
      }
      targetDate = body.targetDate && isValidDateStr(body.targetDate) ? body.targetDate : today;
    }

    let scheduleDays = [0, 1, 2, 3, 4, 5, 6];
    if (Array.isArray(body.scheduleDays)) {
      const cleaned = [...new Set(body.scheduleDays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
      if (cleaned.length > 0) scheduleDays = cleaned;
    }

    const reminderTime =
      typeof body.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminderTime)
        ? body.reminderTime
        : '';

    const createdDate = body.createdDate && isValidDateStr(body.createdDate) && body.createdDate <= today
      ? body.createdDate
      : today;

    const maxOrderRow = await db.get('SELECT COALESCE(MAX(sort_order), -1) AS m FROM tasks WHERE user_id = ?', [user.id]);
    const sortOrder = Number(maxOrderRow?.m ?? -1) + 1;

    const newTaskId = await db.insert(
      `INSERT INTO tasks (user_id, title, description, category, priority, task_type, target_date, schedule_days, reminder_time, sort_order, created_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [user.id, title, description, category, priority, taskType, targetDate, JSON.stringify(scheduleDays), reminderTime, sortOrder, createdDate]
    );

    const created = await db.get('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [newTaskId, user.id]);
    const { completedByDate, freezeSet } = await getUserLogMaps(db, user.id);

    return sendJson(res, 201, {
      task: mapTaskRow(created, new Set(), completedByDate, freezeSet, today),
    });
  }

  // PUT /api/tasks/reorder
  if (req.method === 'PUT' && pathname === '/api/tasks/reorder') {
    const body = await readJsonBody(req);
    const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds.map(Number).filter(Number.isInteger) : [];
    await db.transaction(async (tx) => {
      for (let idx = 0; idx < orderedIds.length; idx++) {
        await tx.run(
          'UPDATE tasks SET sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
          [idx, orderedIds[idx], user.id]
        );
      }
    });
    return sendJson(res, 200, { ok: true });
  }

  // Match /api/tasks/:id/toggle
  const toggleMatch = pathname.match(/^\/api\/tasks\/(\d+)\/toggle$/);
  if (req.method === 'POST' && toggleMatch) {
    const taskId = Number(toggleMatch[1]);
    const task = await db.get('SELECT * FROM tasks WHERE id = ? AND user_id = ? AND is_archived = 0', [taskId, user.id]);
    if (!task) throw new HttpError(404, 'Task not found.');

    const body = await readJsonBody(req);
    const logDate = body.date || today;
    if (!isValidDateStr(logDate)) throw new HttpError(400, 'Invalid date format.');
    if (logDate > today) throw new HttpError(400, 'Cannot mark future dates complete.');

    const existing = await db.get(
      'SELECT completed FROM task_logs WHERE task_id = ? AND user_id = ? AND log_date = ?',
      [taskId, user.id, logDate]
    );

    const nextCompleted = typeof body.completed === 'boolean'
      ? (body.completed ? 1 : 0)
      : (existing?.completed ? 0 : 1);

    if (nextCompleted === 1) {
      await db.run(
        `INSERT INTO task_logs (user_id, task_id, log_date, completed, completed_at)
         VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)
         ON CONFLICT(task_id, log_date) DO UPDATE SET completed = 1, completed_at = CURRENT_TIMESTAMP`,
        [user.id, taskId, logDate]
      );
    } else {
      await db.run('DELETE FROM task_logs WHERE user_id = ? AND task_id = ? AND log_date = ?', [user.id, taskId, logDate]);
    }

    const { completedByDate, freezeSet } = await getUserLogMaps(db, user.id);
    const streak = computeTaskStreak({ ...task, id: Number(task.id) }, completedByDate, freezeSet, today);
    return sendJson(res, 200, {
      taskId,
      date: logDate,
      completed: nextCompleted === 1,
      currentStreak: streak.current,
      longestStreak: streak.longest,
    });
  }

  // Match /api/tasks/:id (PATCH, DELETE)
  const idMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
  if (idMatch) {
    const taskId = Number(idMatch[1]);
    const existing = await db.get('SELECT * FROM tasks WHERE id = ? AND user_id = ? AND is_archived = 0', [taskId, user.id]);
    if (!existing) throw new HttpError(404, 'Task not found.');

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const updates = [];
      const params = [];

      if (body.title !== undefined) {
        const title = String(body.title).trim().slice(0, 120);
        if (!title) throw new HttpError(400, 'Task title cannot be empty.');
        updates.push('title = ?');
        params.push(title);
      }
      if (body.description !== undefined) {
        updates.push('description = ?');
        params.push(String(body.description).trim().slice(0, 400));
      }
      if (body.category !== undefined && VALID_CATEGORIES.has(body.category)) {
        updates.push('category = ?');
        params.push(body.category);
      }
      if (body.priority !== undefined && VALID_PRIORITIES.has(body.priority)) {
        updates.push('priority = ?');
        params.push(body.priority);
      }

      const nextTaskType = (body.taskType !== undefined && VALID_TYPES.has(body.taskType))
        ? body.taskType
        : existing.task_type;
      if (body.taskType !== undefined && VALID_TYPES.has(body.taskType)) {
        updates.push('task_type = ?');
        params.push(body.taskType);
        if (body.taskType === 'habit') {
          updates.push('target_date = NULL');
        }
      }
      if (body.targetDate !== undefined) {
        if (body.targetDate === null || body.targetDate === '') {
          if (nextTaskType === 'todo') {
            updates.push('target_date = ?');
            params.push(existing.target_date || today);
          } else {
            updates.push('target_date = NULL');
          }
        } else if (isValidDateStr(body.targetDate)) {
          if (nextTaskType === 'todo') {
            updates.push('target_date = ?');
            params.push(body.targetDate);
          }
        } else {
          throw new HttpError(400, 'Invalid target date format. Use YYYY-MM-DD.');
        }
      } else if (nextTaskType === 'todo' && !existing.target_date) {
        updates.push('target_date = ?');
        params.push(today);
      }

      if (Array.isArray(body.scheduleDays)) {
        const cleaned = [...new Set(body.scheduleDays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
        if (cleaned.length > 0) {
          updates.push('schedule_days = ?');
          params.push(JSON.stringify(cleaned));
        }
      }
      if (body.reminderTime !== undefined) {
        const rt = body.reminderTime === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminderTime)
          ? body.reminderTime
          : existing.reminder_time;
        updates.push('reminder_time = ?');
        params.push(rt);
      }

      if (updates.length > 0) {
        updates.push('updated_at = CURRENT_TIMESTAMP');
        params.push(taskId, user.id);
        await db.run(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
      }

      const updated = await db.get('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [taskId, user.id]);
      const { completedByDate, freezeSet } = await getUserLogMaps(db, user.id);
      return sendJson(res, 200, {
        task: mapTaskRow(updated, completedByDate.get(today), completedByDate, freezeSet, today),
      });
    }

    if (req.method === 'DELETE') {
      await db.run('DELETE FROM tasks WHERE id = ? AND user_id = ?', [taskId, user.id]);
      return sendJson(res, 200, { ok: true, id: taskId });
    }
  }

  // PUT /api/notes
  if (req.method === 'PUT' && pathname === '/api/notes') {
    const body = await readJsonBody(req);
    const noteDate = body.date || today;
    if (!isValidDateStr(noteDate)) throw new HttpError(400, 'Invalid date format.');
    const content = String(body.content || '').trim().slice(0, 1500);
    const mood = VALID_MOODS.has(body.mood) ? body.mood : '';

    await db.run(
      `INSERT INTO daily_notes (user_id, note_date, content, mood, updated_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id, note_date) DO UPDATE SET content = excluded.content, mood = excluded.mood, updated_at = CURRENT_TIMESTAMP`,
      [user.id, noteDate, content, mood]
    );

    return sendJson(res, 200, { note: { date: noteDate, content, mood } });
  }

  return false;
}
