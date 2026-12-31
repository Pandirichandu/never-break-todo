import { readUserData, writeUserData } from '../store.js';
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

function buildLogMaps(userData) {
  const completedByDate = new Map();
  for (const row of userData.logs || []) {
    if (!row.completed) continue;
    if (!completedByDate.has(row.log_date)) completedByDate.set(row.log_date, new Set());
    completedByDate.get(row.log_date).add(Number(row.task_id));
  }
  const freezeSet = new Set(userData.freezes || []);
  return { completedByDate, freezeSet };
}

function mapTaskRow(row, completedSet, completedByDate, freezeSet, todayStr) {
  const id = Number(row.id);
  const streak = computeTaskStreak({ ...row, id }, completedByDate, freezeSet, todayStr);
  return {
    id,
    title: row.title,
    description: row.description || '',
    category: row.category,
    priority: row.priority,
    taskType: row.task_type,
    targetDate: row.target_date,
    scheduleDays: parseScheduleDays(row.schedule_days),
    reminderTime: row.reminder_time || '',
    sortOrder: Number(row.sort_order),
    createdDate: row.created_date,
    completed: completedSet ? completedSet.has(id) : false,
    currentStreak: streak.current,
    longestStreak: streak.longest,
  };
}

export async function handleTaskRoutes(req, res, pathname, searchParams, user) {
  if (!user) throw new HttpError(401, 'Please log in to continue.');
  const today = getTodayInTimezone(user.timezone || 'Asia/Kolkata');

  if (req.method === 'GET' && pathname === '/api/tasks') {
    const rawDate = searchParams.get('date') || today;
    if (!isValidDateStr(rawDate)) throw new HttpError(400, 'Invalid date format. Use YYYY-MM-DD.');
    const showAll = searchParams.get('all') === '1';

    const userData = await readUserData(user.id);
    const activeRows = (userData.tasks || [])
      .filter((t) => !t.is_archived)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || Number(a.id) - Number(b.id));

    const { completedByDate, freezeSet } = buildLogMaps(userData);
    const completedOnDate = completedByDate.get(rawDate) || new Set();
    const dow = getDayOfWeek(rawDate);

    const visible = showAll ? activeRows : activeRows.filter((t) => isTaskScheduledOnDate(t, rawDate, dow));
    const tasks = visible.map((row) => mapTaskRow(row, completedOnDate, completedByDate, freezeSet, today));
    const note = (userData.notes || []).find((n) => n.note_date === rawDate);
    const done = tasks.filter((t) => t.completed).length;
    const total = tasks.length;

    return sendJson(res, 200, {
      date: rawDate,
      today,
      frozen: freezeSet.has(rawDate),
      summary: { total, done, remaining: total - done, percent: total === 0 ? 0 : Math.round((done / total) * 100) },
      tasks,
      note: note ? { date: note.note_date, content: note.content, mood: note.mood } : { date: rawDate, content: '', mood: '' },
    });
  }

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

    const reminderTime = typeof body.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminderTime)
      ? body.reminderTime
      : '';
    const createdDate = body.createdDate && isValidDateStr(body.createdDate) && body.createdDate <= today
      ? body.createdDate
      : today;

    const userData = await readUserData(user.id);
    const maxOrder = userData.tasks.reduce((m, t) => Math.max(m, Number(t.sort_order ?? -1)), -1);
    const now = new Date().toISOString();
    const created = {
      id: userData.nextTaskId++,
      title,
      description,
      category,
      priority,
      task_type: taskType,
      target_date: targetDate,
      schedule_days: scheduleDays,
      reminder_time: reminderTime,
      sort_order: maxOrder + 1,
      is_archived: 0,
      created_date: createdDate,
      created_at: now,
      updated_at: now,
    };
    userData.tasks.push(created);
    await writeUserData(user.id, userData);

    const { completedByDate, freezeSet } = buildLogMaps(userData);
    return sendJson(res, 201, { task: mapTaskRow(created, new Set(), completedByDate, freezeSet, today) });
  }

  if (req.method === 'PUT' && pathname === '/api/tasks/reorder') {
    const body = await readJsonBody(req);
    const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds.map(Number).filter(Number.isInteger) : [];
    const userData = await readUserData(user.id);
    const now = new Date().toISOString();
    orderedIds.forEach((id, idx) => {
      const t = userData.tasks.find((x) => Number(x.id) === id);
      if (t) {
        t.sort_order = idx;
        t.updated_at = now;
      }
    });
    await writeUserData(user.id, userData);
    return sendJson(res, 200, { ok: true });
  }

  const toggleMatch = pathname.match(/^\/api\/tasks\/(\d+)\/toggle$/);
  if (req.method === 'POST' && toggleMatch) {
    const taskId = Number(toggleMatch[1]);
    const userData = await readUserData(user.id);
    const task = userData.tasks.find((t) => Number(t.id) === taskId && !t.is_archived);
    if (!task) throw new HttpError(404, 'Task not found.');

    const body = await readJsonBody(req);
    const logDate = body.date || today;
    if (!isValidDateStr(logDate)) throw new HttpError(400, 'Invalid date format.');
    if (logDate > today) throw new HttpError(400, 'Cannot mark future dates complete.');

    const idx = userData.logs.findIndex((l) => Number(l.task_id) === taskId && l.log_date === logDate);
    const currentlyDone = idx !== -1 && Boolean(userData.logs[idx].completed);
    const nextDone = typeof body.completed === 'boolean' ? body.completed : !currentlyDone;

    if (nextDone) {
      const entry = { task_id: taskId, log_date: logDate, completed: 1, completed_at: new Date().toISOString() };
      if (idx !== -1) userData.logs[idx] = entry;
      else userData.logs.push(entry);
    } else if (idx !== -1) {
      userData.logs.splice(idx, 1);
    }

    await writeUserData(user.id, userData);
    const { completedByDate, freezeSet } = buildLogMaps(userData);
    const streak = computeTaskStreak(task, completedByDate, freezeSet, today);
    return sendJson(res, 200, {
      taskId,
      date: logDate,
      completed: nextDone,
      currentStreak: streak.current,
      longestStreak: streak.longest,
    });
  }

  const idMatch = pathname.match(/^\/api\/tasks\/(\d+)$/);
  if (idMatch) {
    const taskId = Number(idMatch[1]);
    const userData = await readUserData(user.id);
    const existing = userData.tasks.find((t) => Number(t.id) === taskId && !t.is_archived);
    if (!existing) throw new HttpError(404, 'Task not found.');

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      if (body.title !== undefined) {
        const title = String(body.title).trim().slice(0, 120);
        if (!title) throw new HttpError(400, 'Task title cannot be empty.');
        existing.title = title;
      }
      if (body.description !== undefined) existing.description = String(body.description).trim().slice(0, 400);
      if (body.category !== undefined && VALID_CATEGORIES.has(body.category)) existing.category = body.category;
      if (body.priority !== undefined && VALID_PRIORITIES.has(body.priority)) existing.priority = body.priority;

      const nextTaskType = body.taskType !== undefined && VALID_TYPES.has(body.taskType)
        ? body.taskType
        : existing.task_type;
      if (body.taskType !== undefined && VALID_TYPES.has(body.taskType)) {
        existing.task_type = body.taskType;
        if (body.taskType === 'habit') existing.target_date = null;
      }
      if (body.targetDate !== undefined) {
        if (body.targetDate === null || body.targetDate === '') {
          existing.target_date = nextTaskType === 'todo' ? (existing.target_date || today) : null;
        } else if (isValidDateStr(body.targetDate)) {
          if (nextTaskType === 'todo') existing.target_date = body.targetDate;
        } else {
          throw new HttpError(400, 'Invalid target date format. Use YYYY-MM-DD.');
        }
      } else if (nextTaskType === 'todo' && !existing.target_date) {
        existing.target_date = today;
      }

      if (Array.isArray(body.scheduleDays)) {
        const cleaned = [...new Set(body.scheduleDays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
        if (cleaned.length > 0) existing.schedule_days = cleaned;
      }
      if (body.reminderTime !== undefined) {
        if (body.reminderTime === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(body.reminderTime)) {
          existing.reminder_time = body.reminderTime;
        }
      }
      existing.updated_at = new Date().toISOString();
      await writeUserData(user.id, userData);

      const { completedByDate, freezeSet } = buildLogMaps(userData);
      return sendJson(res, 200, { task: mapTaskRow(existing, completedByDate.get(today), completedByDate, freezeSet, today) });
    }

    if (req.method === 'DELETE') {
      userData.tasks = userData.tasks.filter((t) => Number(t.id) !== taskId);
      userData.logs = userData.logs.filter((l) => Number(l.task_id) !== taskId);
      await writeUserData(user.id, userData);
      return sendJson(res, 200, { ok: true, id: taskId });
    }
  }

  if (req.method === 'PUT' && pathname === '/api/notes') {
    const body = await readJsonBody(req);
    const noteDate = body.date || today;
    if (!isValidDateStr(noteDate)) throw new HttpError(400, 'Invalid date format.');
    const content = String(body.content || '').trim().slice(0, 1500);
    const mood = VALID_MOODS.has(body.mood) ? body.mood : '';

    const userData = await readUserData(user.id);
    const idx = userData.notes.findIndex((n) => n.note_date === noteDate);
    const entry = { note_date: noteDate, content, mood, updated_at: new Date().toISOString() };
    if (idx !== -1) userData.notes[idx] = entry;
    else userData.notes.push(entry);
    await writeUserData(user.id, userData);

    return sendJson(res, 200, { note: { date: noteDate, content, mood } });
  }

  return false;
}
