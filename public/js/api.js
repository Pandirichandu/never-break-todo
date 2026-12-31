// Clean API client using HttpOnly session cookies (+ optional Bearer token fallback for native builds)

const TOKEN_STORAGE_KEY = 'nb_token_fallback';

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function saveFallbackToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch { /* ignore */ }
}

function getFallbackToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getFallbackToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try { data = await res.json(); } catch { data = null; }
  }

  if (!res.ok) {
    let msg = data?.error || `Request failed (${res.status})`;
    if (res.status === 404 && !data?.error && path.startsWith('/api/')) {
      msg = 'Backend API not found (404). Deploy this app as a Node.js / Docker Web Service (Render, Railway, Fly.io) — not as a static site (Vercel static / GitHub Pages).';
    }
    throw new ApiError(res.status, msg, data?.code);
  }
  return data;
}

export const api = {
  config: () => request('/api/config'),
  me: () => request('/api/auth/me'),
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  googleLogin: (idToken) => request('/api/auth/google', { method: 'POST', body: { idToken } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (payload) => request('/api/auth/profile', { method: 'PATCH', body: payload }),
  changePassword: (payload) => request('/api/auth/password', { method: 'POST', body: payload }),
  deleteAccount: (payload) => request('/api/auth/account', { method: 'DELETE', body: payload }),

  getTasks: (date, all = false) =>
    request(`/api/tasks?date=${encodeURIComponent(date)}${all ? '&all=1' : ''}`),
  createTask: (payload) => request('/api/tasks', { method: 'POST', body: payload }),
  updateTask: (id, payload) => request(`/api/tasks/${id}`, { method: 'PATCH', body: payload }),
  deleteTask: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' }),
  toggleTask: (id, date, completed) =>
    request(`/api/tasks/${id}/toggle`, {
      method: 'POST',
      body: completed === undefined ? { date } : { date, completed },
    }),
  reorderTasks: (orderedIds) => request('/api/tasks/reorder', { method: 'PUT', body: { orderedIds } }),
  saveNote: (payload) => request('/api/notes', { method: 'PUT', body: payload }),

  getOverview: () => request('/api/analytics/overview'),
  getDaySnapshot: (date) => request(`/api/analytics/day?date=${encodeURIComponent(date)}`),
  useFreeze: (date) => request('/api/analytics/freeze', { method: 'POST', body: { date } }),

  getLeaderboard: () => request('/api/community/leaderboard'),
  toggleCheer: (userId) => request(`/api/community/cheer/${userId}`, { method: 'POST' }),
};
