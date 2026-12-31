import { api, saveFallbackToken } from './api.js';
import { icon } from './icons.js';
import {
  escapeHtml,
  launchConfetti,
  renderHeatmapGrid,
  renderProgressRing,
  renderTrendLineChart,
  renderWeeklyBarChart,
} from './charts.js';
import {
  LANG_META,
  HABIT_TEMPLATES,
  getBadgeTitle,
  getDailyQuote,
  getLangModeBadge,
  getTaskTitleHtml,
  normalizeLangs,
  renderEntry,
  t,
  tPlain,
} from './i18n.js';
import {
  getLifetimeJourney,
  getMorningAlertContent,
  getNightAlertContent,
  playAlertChime,
  sendBrowserNotification,
} from './alerts.js';

const CATEGORIES = [
  { id: 'health', emoji: '💪' },
  { id: 'work', emoji: '💼' },
  { id: 'learning', emoji: '📚' },
  { id: 'mind', emoji: '🧘' },
  { id: 'finance', emoji: '💰' },
  { id: 'personal', emoji: '✨' },
];

const AVATAR_EMOJIS = ['🔥', '⚡', '🚀', '🎯', '🌟', '🦁', '🛡️', '💎', '🏆', '🌙'];
const AVATAR_COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#8b5cf6', '#f43f5e', '#14b8a6'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIMEZONES = [
  { id: 'Asia/Kolkata', label: 'India (IST · UTC+5:30)' },
  { id: 'UTC', label: 'UTC' },
  { id: 'Asia/Dubai', label: 'Dubai (GST · UTC+4)' },
  { id: 'Asia/Singapore', label: 'Singapore (SGT · UTC+8)' },
  { id: 'Europe/London', label: 'London (GMT/BST)' },
  { id: 'Europe/Berlin', label: 'Berlin (CET/CEST)' },
  { id: 'America/New_York', label: 'New York (EST/EDT)' },
  { id: 'America/Chicago', label: 'Chicago (CST/CDT)' },
  { id: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT)' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
];

function loadSavedLangs() {
  try {
    const raw = localStorage.getItem('nb_languages');
    if (raw) return normalizeLangs(JSON.parse(raw));
  } catch { /* fallback */ }
  return ['en', 'te']; // Warm welcoming default showing English + Telugu ready for the user!
}

const state = {
  booting: true,
  config: { googleEnabled: false, googleClientId: null, apkAvailable: false, apkUrl: null },
  user: null,
  authMode: 'login',
  authError: '',
  authBusy: false,
  showPassword: false,
  authDraft: { displayName: '', username: '', email: '', identifier: '', password: '' },

  view: 'today',
  theme: localStorage.getItem('nb_theme') || 'dark',
  languages: loadSavedLangs(),
  textScale: localStorage.getItem('nb_text_scale') === 'large' ? 'large' : 'normal',

  selectedDate: '',
  todayData: null,
  overview: null,
  leaderboard: null,

  filterStatus: 'all',
  filterCategory: 'all',
  searchQuery: '',

  deferredInstallPrompt: null,
  isStandalone:
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true,

  countdownTimer: null,
  alertInitTimer: null,
  lastMorningAlertDate: localStorage.getItem('nb_last_morning_alert') || '',
  lastNightAlertDate: localStorage.getItem('nb_last_night_alert') || '',
};

function stopTimers() {
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
  if (state.alertInitTimer) {
    clearTimeout(state.alertInitTimer);
    state.alertInitTimer = null;
  }
}

function clearUserState() {
  stopTimers();
  saveFallbackToken(null);
  closeModal();
  state.user = null;
  state.todayData = null;
  state.overview = null;
  state.leaderboard = null;
  state.selectedDate = '';
  state.filterStatus = 'all';
  state.filterCategory = 'all';
  state.searchQuery = '';
  state.authError = '';
  state.authMode = 'login';
  state.authDraft = { displayName: '', username: '', email: '', identifier: '', password: '' };
}

const appEl = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastContainer = document.getElementById('toast-container');

function applyTheme(theme) {
  const next = ['dark', 'light', 'ocean'].includes(theme) ? theme : 'dark';
  state.theme = next;
  document.documentElement.setAttribute('data-theme', next);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', next === 'light' ? '#f8f6f1' : next === 'ocean' ? '#071a24' : '#0b1020');
  }
  try { localStorage.setItem('nb_theme', next); } catch { /* ignore */ }
}

function applyTextScale(scale) {
  const next = scale === 'large' ? 'large' : 'normal';
  state.textScale = next;
  document.documentElement.setAttribute('data-text-scale', next);
  try { localStorage.setItem('nb_text_scale', next); } catch { /* ignore */ }
}

function applyLanguages(langs) {
  const next = normalizeLangs(langs);
  state.languages = next;
  try { localStorage.setItem('nb_languages', JSON.stringify(next)); } catch { /* ignore */ }
}

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function renderLangBar(compact = false) {
  const active = state.languages;
  return `
    <div class="lang-bar" role="group" aria-label="${escapeHtml(tPlain('langLabel', active))}">
      ${LANG_META.map((lm) => {
        const isOn = active.includes(lm.id);
        return `
          <button type="button" class="lang-pill ${isOn ? 'active' : ''}" data-action="toggle-lang" data-lang="${lm.id}" aria-pressed="${isOn}" title="${escapeHtml(lm.label)}">
            ${compact ? lm.short : lm.native}
          </button>`;
      }).join('')}
      ${!compact ? `<span class="lang-mode-badge">${escapeHtml(getLangModeBadge(active))}</span>` : ''}
    </div>`;
}

function formatDateHeading(dateStr, todayStr) {
  if (!dateStr) return { text: '', tag: '' };
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const formatted = dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  if (dateStr === todayStr) return { text: formatted, tag: tPlain('todayBtn', state.languages) };
  const diff = Math.round((dt - new Date(`${todayStr}T00:00:00Z`)) / 86400_000);
  if (diff === -1) return { text: formatted, tag: tPlain('yesterday', state.languages) };
  if (diff === 1) return { text: formatted, tag: tPlain('tomorrow', state.languages) };
  return { text: formatted, tag: '' };
}

function shiftDate(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function formatCountdown(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

function formatTime12(hhmm) {
  if (!/^\d{2}:\d{2}$/.test(hhmm || '')) return '9:00 PM';
  const [h, m] = hhmm.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function getCatLabelHtml(id, mode = 'inline') {
  const meta = CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];
  return `${meta.emoji} ${t(`cat_${meta.id}`, state.languages, mode)}`;
}

function getCatLabelPlain(id) {
  const meta = CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];
  return `${meta.emoji} ${tPlain(`cat_${meta.id}`, state.languages)}`;
}

function getGreetingHtml(timezone) {
  try {
    const h = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone || 'Asia/Kolkata',
        hour: '2-digit',
        hour12: false,
      }).format(new Date())
    );
    if (h < 12) return t('greetMorning', state.languages, 'inline');
    if (h < 17) return t('greetAfternoon', state.languages, 'inline');
    if (h < 21) return t('greetEvening', state.languages, 'inline');
    return t('greetNight', state.languages, 'inline');
  } catch {
    return t('greetMorning', state.languages, 'inline');
  }
}

function nextTheme(current) {
  if (current === 'dark') return 'light';
  if (current === 'light') return 'ocean';
  return 'dark';
}

function themeLabelShort(theme) {
  if (theme === 'light') return 'Sunrise';
  if (theme === 'ocean') return 'Ocean';
  return 'Midnight';
}

// =========================================================
// SERVICE WORKER & PWA INSTALL
// =========================================================
function setupPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    render();
  });
  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    state.isStandalone = true;
    toast('Never Break app installed!');
    render();
  });
}

async function triggerInstallApp() {
  if (state.deferredInstallPrompt) {
    state.deferredInstallPrompt.prompt();
    const res = await state.deferredInstallPrompt.userChoice;
    if (res.outcome === 'accepted') toast('Installing Never Break...');
    state.deferredInstallPrompt = null;
    render();
    return;
  }
  openInstallModal();
}

// =========================================================
// BEDTIME 9 PM IST LIVE COUNTDOWN & NOTIFICATIONS
// =========================================================
function parseTimeToSec(hhmm, fallback) {
  const val = /^\d{2}:\d{2}$/.test(hhmm || '') ? hhmm : fallback;
  const [h, m] = val.split(':').map(Number);
  return h * 3600 + m * 60;
}

function computeLiveCheckin() {
  const tz = state.user?.timezone || 'Asia/Kolkata';
  const checkin = state.user?.checkinTime || '21:00';
  const morning = state.user?.morningTime || '07:30';
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const g = (tp) => Number(parts.find((p) => p.type === tp)?.value || '0');
  const h = g('hour') === 24 ? 0 : g('hour');
  const nowSec = h * 3600 + g('minute') * 60 + g('second');
  const targetSec = parseTimeToSec(checkin, '21:00');
  const morningSec = parseTimeToSec(morning, '07:30');
  const midnightSec = 86400;

  return {
    checkinTime: checkin,
    morningTime: morning,
    label12: formatTime12(checkin),
    morningLabel12: formatTime12(morning),
    isPast: nowSec >= targetSec,
    isMorningWindow: nowSec >= morningSec && nowSec < targetSec,
    secToCheckin: Math.max(0, targetSec - nowSec),
    secToMidnight: Math.max(0, midnightSec - nowSec),
  };
}

function maybeTriggerScheduledAlerts() {
  if (!state.user || !state.todayData || !state.overview) return;
  if (state.todayData.date !== state.todayData.today) return;
  if (modalRoot.innerHTML) return; // Don't interrupt an open modal

  const today = state.todayData.today;
  const live = computeLiveCheckin();
  const userKey = `${state.user.id}:${today}`;

  // 1. Night 9:00 PM Streak Shield Alert (priority after bedtime time)
  if (
    state.user.nightEnabled !== false &&
    live.isPast &&
    state.todayData.summary.total > 0 &&
    state.todayData.summary.remaining > 0 &&
    state.lastNightAlertDate !== userKey
  ) {
    state.lastNightAlertDate = userKey;
    try { localStorage.setItem('nb_last_night_alert', userKey); } catch { /* ignore */ }
    triggerNightAlert(false);
    return;
  }

  // 2. Morning Motivation & Mission Alert (once per morning before night check-in)
  if (
    state.user.morningEnabled !== false &&
    live.isMorningWindow &&
    state.lastMorningAlertDate !== userKey
  ) {
    state.lastMorningAlertDate = userKey;
    try { localStorage.setItem('nb_last_morning_alert', userKey); } catch { /* ignore */ }
    triggerMorningAlert(false);
  }
}

function triggerMorningAlert(isPreview = false) {
  const L = state.languages;
  const today = state.todayData?.today || state.overview?.today || '';
  const missedYesterday = Boolean(state.overview?.canFreezeYesterday);
  const content = getMorningAlertContent(today, missedYesterday);

  if (state.user?.soundEnabled !== false) playAlertChime('morning');
  if (state.user?.notificationsEnabled || isPreview) {
    sendBrowserNotification(
      renderEntry(content.title, L, 'plain'),
      renderEntry(content.body, L, 'plain'),
      'nb-morning'
    );
  }

  const tasks = (state.todayData?.tasks || []).filter((tk) => !tk.completed);
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Morning Motivation">
        <div class="modal-header">
          <h2>☀️ ${formatTime12(state.user?.morningTime || '07:30')} ${isPreview ? '(Preview)' : ''}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
        </div>
        <div class="alert-modal-hero morning">
          <span class="alert-hero-emoji">${content.isRecovery ? '🌱' : '🌅'}</span>
          <div>
            <strong style="display:block;font-size:16px;margin-bottom:6px">${renderEntry(content.title, L, 'stack')}</strong>
            <div style="font-size:13.5px;color:var(--text-secondary)">${renderEntry(content.body, L, 'stack')}</div>
          </div>
        </div>
        ${tasks.length ? `
          <div id="alert-checklist-count" style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:8px">
            TODAY'S MUST-DO (${tasks.length})
          </div>
          <div class="alert-checklist" data-alert-kind="morning">
            ${tasks.map((tk) => `
              <div class="task-item" style="padding:10px 12px" data-alert-task-id="${tk.id}">
                <button type="button" class="task-check" data-action="alert-toggle-task" data-id="${tk.id}" aria-label="Complete">${icon('check', 15)}</button>
                <div class="task-body"><div class="task-title" style="font-size:13.5px">${getTaskTitleHtml(tk.title, L)}</div></div>
              </div>
            `).join('')}
          </div>
        ` : ''}
        <div class="modal-footer">
          <button type="button" class="btn btn-primary btn-block" data-action="close-modal">🚀 Let's Win Today!</button>
        </div>
      </div>
    </div>
  `;
}

function triggerNightAlert(isPreview = false) {
  const L = state.languages;
  const today = state.todayData?.today || state.overview?.today || '';
  const tasks = state.todayData?.tasks || [];
  const remaining = tasks.filter((tk) => !tk.completed).length;
  const streak = state.overview?.streaks?.currentStreak ?? 0;
  const content = getNightAlertContent(today, remaining, streak);

  if (state.user?.soundEnabled !== false) {
    playAlertChime(content.allDone ? 'celebrate' : 'night');
  }
  if (state.user?.notificationsEnabled || isPreview) {
    sendBrowserNotification(
      renderEntry(content.title, L, 'plain'),
      renderEntry(content.body, L, 'plain'),
      'nb-night'
    );
  }

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Night Check-in">
        <div class="modal-header">
          <h2>🌙 ${formatTime12(state.user?.checkinTime || '21:00')} ${isPreview ? '(Preview)' : ''}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
        </div>
        <div id="night-alert-hero" class="alert-modal-hero ${content.allDone ? 'night-win' : 'night-warn'}">
          <span id="night-alert-emoji" class="alert-hero-emoji">${content.allDone ? '🏆' : '⏰'}</span>
          <div>
            <strong id="night-alert-title" style="display:block;font-size:16px;margin-bottom:6px">${renderEntry(content.title, L, 'stack')}</strong>
            <div id="night-alert-body" style="font-size:13.5px;color:var(--text-secondary)">${renderEntry(content.body, L, 'stack')}</div>
          </div>
        </div>
        ${tasks.length ? `
          <div id="alert-checklist-count" style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:8px">
            QUICK UPDATE CHECKLIST (${tasks.filter((tk) => tk.completed).length}/${tasks.length})
          </div>
          <div class="alert-checklist" id="night-alert-list" data-alert-kind="night">
            ${tasks.map((tk) => `
              <div class="task-item ${tk.completed ? 'done' : ''}" style="padding:10px 12px" data-alert-task-id="${tk.id}">
                <button type="button" class="task-check" data-action="alert-toggle-task" data-id="${tk.id}" aria-label="Toggle">${icon('check', 15)}</button>
                <div class="task-body"><div class="task-title" style="font-size:13.5px">${getTaskTitleHtml(tk.title, L)}</div></div>
              </div>
            `).join('')}
          </div>
        ` : ''}
        <div class="modal-footer">
          <button id="night-alert-btn" type="button" class="btn ${content.allDone ? 'btn-primary' : 'btn-amber'} btn-block" data-action="close-modal">
            ${content.allDone ? '😴 Sleep Proud!' : '✅ Done Updating'}
          </button>
        </div>
      </div>
    </div>
  `;
}

function startCountdownLoop() {
  stopTimers();
  state.alertInitTimer = setTimeout(maybeTriggerScheduledAlerts, 1200);
  state.countdownTimer = setInterval(() => {
    if (!state.user) return;
    const live = computeLiveCheckin();
    const badgeEl = document.getElementById('live-checkin-countdown');
    const sideEl = document.getElementById('sidebar-checkin-text');
    if (badgeEl) {
      badgeEl.textContent = live.isPast
        ? `${formatCountdown(live.secToMidnight)} left`
        : `${formatCountdown(live.secToCheckin)} → ${live.label12}`;
    }
    if (sideEl) {
      sideEl.textContent = live.isPast
        ? `${live.label12} active · ${formatCountdown(live.secToMidnight)}`
        : `${live.label12} in ${formatCountdown(live.secToCheckin)}`;
    }
    maybeTriggerScheduledAlerts();
  }, 1000);
}

// =========================================================
// GOOGLE SIGN-IN LOADER
// =========================================================
let gisScriptLoaded = false;
function mountGoogleButtonIfConfigured() {
  if (!state.config.googleEnabled || !state.config.googleClientId) return;
  const container = document.getElementById('google-gis-container');
  if (!container) return;

  const initBtn = () => {
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: state.config.googleClientId,
      callback: async (response) => {
        if (!response?.credential) return;
        try {
          state.authBusy = true;
          const res = await api.googleLogin(response.credential);
          saveFallbackToken(res.token || null);
          state.user = res.user;
          applyTheme(res.user.theme);
          applyTextScale(res.user.textScale);
          if (res.user.languages) applyLanguages(res.user.languages);
          toast(`Welcome, ${res.user.displayName}!`);
          await loadAuthenticatedData();
        } catch (err) {
          state.authError = err.message || 'Google sign-in failed.';
          render();
        } finally {
          state.authBusy = false;
        }
      },
    });
    container.innerHTML = '';
    window.google.accounts.id.renderButton(container, {
      theme: state.theme === 'light' ? 'outline' : 'filled_black',
      size: 'large',
      width: Math.min(340, container.clientWidth || 320),
      text: 'continue_with',
      shape: 'pill',
    });
  };

  if (gisScriptLoaded) return initBtn();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  s.defer = true;
  s.onload = () => { gisScriptLoaded = true; initBtn(); };
  document.head.appendChild(s);
}

// =========================================================
// DATA LOADING
// =========================================================
async function boot() {
  applyTheme(state.theme);
  applyTextScale(state.textScale);
  applyLanguages(state.languages);
  setupPWA();

  const initialHash = window.location.hash.replace('#', '');
  if (['today', 'growth', 'friends', 'settings'].includes(initialHash)) {
    state.view = initialHash;
  }

  try {
    state.config = await api.config();
  } catch { /* keep defaults */ }

  try {
    const me = await api.me();
    state.user = me.user;
    applyTheme(me.user.theme);
    applyTextScale(me.user.textScale);
    applyLanguages(me.user.languages);
    await loadAuthenticatedData();
  } catch {
    state.user = null;
  } finally {
    state.booting = false;
    render();
  }
}

async function loadAuthenticatedData() {
  if (!state.user) return;
  const overview = await api.getOverview();
  state.overview = overview;
  if (!state.selectedDate) state.selectedDate = overview.today;

  const [tasksData, lb] = await Promise.all([
    api.getTasks(state.selectedDate),
    state.view === 'friends' ? api.getLeaderboard().catch(() => null) : Promise.resolve(state.leaderboard),
  ]);
  state.todayData = tasksData;
  if (lb) state.leaderboard = lb;
  startCountdownLoop();
  render();
}

async function refreshDayAndOverview() {
  if (!state.user) return;
  const date = state.selectedDate || state.overview?.today;
  const [tasksData, overview] = await Promise.all([
    api.getTasks(date),
    api.getOverview(),
  ]);
  state.todayData = tasksData;
  state.overview = overview;
  render();
}

async function switchView(view) {
  if (!state.user) return;
  state.view = view;
  window.location.hash = view;
  try {
    if (view === 'friends') {
      state.leaderboard = await api.getLeaderboard();
    } else if (view === 'growth' || view === 'today') {
      state.overview = await api.getOverview();
      if (state.selectedDate) state.todayData = await api.getTasks(state.selectedDate);
    }
  } catch (err) {
    toast(err.message || 'Could not refresh view.', 'error');
  }
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// =========================================================
// RENDER: AUTH SCREEN
// =========================================================
function renderAuthScreen() {
  const L = state.languages;
  const isSignup = state.authMode === 'signup';

  appEl.className = '';
  appEl.innerHTML = `
    <div class="auth-page">
      <div class="auth-top-bar">
        <div class="brand-row" style="margin-bottom:0">
          <img src="/icons/icon-192.png" alt="Never Break" class="brand-logo" style="width:40px;height:40px" />
          <div>
            <div class="brand-name" style="font-size:18px">${t('appName', L, 'inline')}</div>
          </div>
        </div>
        <div class="auth-top-right">
          ${renderLangBar(false)}
          <button type="button" class="btn btn-secondary btn-sm" data-action="cycle-theme" title="Change Theme">
            ${icon(state.theme === 'light' ? 'sun' : 'moon', 15)} ${themeLabelShort(state.theme)}
          </button>
        </div>
      </div>

      <div class="auth-shell">
        <div class="auth-hero">
          <div class="brand-tag" style="margin-bottom:10px">${t('appTag', L, 'inline')}</div>
          <h1>${t('heroTitle1', L, 'stack')} <span style="display:block;margin-top:4px">${t('heroTitleAccent', L, 'stack')}</span></h1>
          <p>${t('heroDesc', L, 'stack')}</p>
          <div class="hero-features">
            <div class="hero-feat">
              <span class="hero-feat-icon" style="background:var(--primary-soft);color:var(--primary-text)">${icon('lock', 16)}</span>
              <div><strong>${t('featPrivate', L, 'stack')}</strong><span>${t('featPrivateDesc', L, 'stack')}</span></div>
            </div>
            <div class="hero-feat">
              <span class="hero-feat-icon" style="background:var(--amber-soft);color:var(--amber)">${icon('clock', 16)}</span>
              <div><strong>${t('featBedtime', L, 'stack')}</strong><span>${t('featBedtimeDesc', L, 'stack')}</span></div>
            </div>
            <div class="hero-feat">
              <span class="hero-feat-icon" style="background:var(--sky-soft);color:var(--sky)">${icon('chart', 16)}</span>
              <div><strong>${t('featGrowth', L, 'stack')}</strong><span>${t('featGrowthDesc', L, 'stack')}</span></div>
            </div>
            <div class="hero-feat">
              <span class="hero-feat-icon" style="background:var(--violet-soft);color:var(--violet)">${icon('smartphone', 16)}</span>
              <div><strong>${t('featApp', L, 'stack')}</strong><span>${t('featAppDesc', L, 'stack')}</span></div>
            </div>
          </div>
        </div>

        <div class="auth-card">
          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab ${!isSignup ? 'active' : ''}" data-action="auth-mode" data-mode="login">${t('login', L, 'compact')}</button>
            <button type="button" class="auth-tab ${isSignup ? 'active' : ''}" data-action="auth-mode" data-mode="signup">${t('signup', L, 'compact')}</button>
          </div>

          <p class="muted-xs" style="margin:0 0 12px;text-align:center">${t('langTip', L, 'inline')}</p>

          ${state.authError ? `<div class="form-error" role="alert">${escapeHtml(state.authError)}</div>` : ''}

          <form id="auth-form" autocomplete="on">
            ${isSignup ? `
              <div class="field">
                <label for="auth-displayname">${t('displayName', L, 'inline')}</label>
                <input id="auth-displayname" name="displayName" type="text" class="input" placeholder="e.g. Chandu / చందు" maxlength="40" value="${escapeHtml(state.authDraft.displayName)}" required />
              </div>
              <div class="form-row-2">
                <div class="field">
                  <label for="auth-username">${t('username', L, 'inline')}</label>
                  <input id="auth-username" name="username" type="text" class="input" placeholder="chandu_07" minlength="3" maxlength="24" autocomplete="username" value="${escapeHtml(state.authDraft.username)}" required />
                </div>
                <div class="field">
                  <label for="auth-email">${t('emailOpt', L, 'inline')}</label>
                  <input id="auth-email" name="email" type="email" class="input" placeholder="you@gmail.com" autocomplete="email" value="${escapeHtml(state.authDraft.email)}" />
                </div>
              </div>
            ` : `
              <div class="field">
                <label for="auth-identifier">${t('userOrEmail', L, 'inline')}</label>
                <input id="auth-identifier" name="identifier" type="text" class="input" placeholder="chandu_07 / you@gmail.com" autocomplete="username" value="${escapeHtml(state.authDraft.identifier)}" required />
              </div>
            `}

            <div class="field">
              <label for="auth-password">${t('password', L, 'inline')}</label>
              <div class="input-group">
                <input id="auth-password" name="password" type="${state.showPassword ? 'text' : 'password'}" class="input" placeholder="${isSignup ? 'Min 6 chars' : '••••••••'}" minlength="${isSignup ? 6 : 1}" autocomplete="${isSignup ? 'new-password' : 'current-password'}" value="${escapeHtml(state.authDraft.password || '')}" required />
                <button type="button" class="input-addon" data-action="toggle-pw" aria-label="Toggle password visibility">${icon(state.showPassword ? 'eyeOff' : 'eye', 16)}</button>
              </div>
            </div>

            ${isSignup ? `
              <div class="field">
                <label class="checkbox-row">
                  <input type="checkbox" name="includeStarterGoals" checked />
                  <span>${t('starterToggle', L, 'inline')}</span>
                </label>
              </div>
            ` : ''}

            <button type="submit" class="btn btn-primary btn-lg btn-block" ${state.authBusy ? 'disabled' : ''}>
              ${state.authBusy ? t('pleaseWait', L, 'inline') : (isSignup ? t('signupBtn', L, 'inline') : t('loginBtn', L, 'inline'))}
            </button>
          </form>

          <div class="auth-divider">${t('or', L, 'inline')}</div>

          ${state.config.googleEnabled ? `
            <div id="google-gis-container"></div>
          ` : `
            <button type="button" class="google-btn" data-action="google-info">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.83Z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.1A12 12 0 0 0 12 24Z"/>
                <path fill="#FBBC05" d="M5.27 14.29a7.17 7.17 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l3.99-3.1Z"/>
                <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l3.99 3.1c.95-2.85 3.6-4.96 6.73-4.96Z"/>
              </svg>
              <span>${t('continueGoogle', L, 'inline')}</span>
            </button>
          `}
        </div>
      </div>

      <div class="auth-footer-bar">
        <div class="app-promo-left">
          <img src="/icons/icon-192.png" alt="" width="40" height="40" style="border-radius:11px" />
          <div>
            <strong>${t('promoTitle', L, 'inline')}</strong>
            <span>${t('promoSub', L, 'inline')}</span>
          </div>
        </div>
        <div class="app-promo-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="install-app">
            ${icon('download', 15)} ${state.deferredInstallPrompt ? t('installNow', L, 'inline') : t('installApp', L, 'inline')}
          </button>
        </div>
      </div>
    </div>
  `;
  mountGoogleButtonIfConfigured();
}

// =========================================================
// RENDER: LOGGED-IN APP SHELL
// =========================================================
function renderAppShell() {
  const L = state.languages;
  const user = state.user;
  const streak = state.overview?.streaks?.currentStreak ?? 0;
  const live = computeLiveCheckin();

  const navItems = [
    { id: 'today', key: 'navToday', icon: 'checkCircle' },
    { id: 'growth', key: 'navGrowth', icon: 'chart' },
    { id: 'friends', key: 'navFriends', icon: 'users' },
    { id: 'settings', key: 'navSettings', icon: 'settings' },
  ];

  let viewHtml = '';
  if (state.view === 'today') viewHtml = renderTodayView();
  else if (state.view === 'growth') viewHtml = renderGrowthView();
  else if (state.view === 'friends') viewHtml = renderFriendsView();
  else if (state.view === 'settings') viewHtml = renderSettingsView();

  appEl.className = '';
  appEl.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="sidebar-brand">
          <img src="/icons/icon-192.png" alt="Never Break" />
          <div>
            <strong>${t('appName', L, 'compact')}</strong>
            <span>@${escapeHtml(user.username)}</span>
          </div>
        </div>

        <div style="margin-bottom:14px">
          ${renderLangBar(false)}
        </div>

        <nav class="nav-list" aria-label="Main navigation">
          ${navItems.map((n) => `
            <button type="button" class="nav-item ${state.view === n.id ? 'active' : ''}" data-action="nav" data-view="${n.id}">
              ${icon(n.icon, 18)} <span>${t(n.key, L, 'compact')}</span>
            </button>
          `).join('')}
        </nav>

        <div class="sidebar-streak-card">
          <div class="sidebar-streak-top">
            <span class="text-amber">${icon('flame', 16)} ${streak} ${tPlain('daysShort', L)}</span>
            <span class="muted-xs">❄️ ${state.overview?.freezeTokens ?? user.freezeTokens}</span>
          </div>
          <div class="sidebar-streak-sub" id="sidebar-checkin-text">
            ${live.isPast ? `${live.label12} active · ${formatCountdown(live.secToMidnight)}` : `${live.label12} in ${formatCountdown(live.secToCheckin)}`}
          </div>
        </div>

        <div class="sidebar-bottom">
          <button type="button" class="btn btn-secondary btn-sm btn-block" data-action="install-app">
            ${icon('download', 15)} ${state.isStandalone ? t('appInstalled', L, 'inline') : (state.deferredInstallPrompt ? t('installNow', L, 'inline') : t('installApp', L, 'inline'))}
          </button>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-ghost btn-sm" style="flex:1" data-action="cycle-theme">
              ${icon(state.theme === 'light' ? 'sun' : 'moon', 15)} ${themeLabelShort(state.theme)}
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="logout" title="${escapeHtml(tPlain('logoutBtn', L))}">
              ${icon('logout', 15)} ${t('navOut', L, 'inline')}
            </button>
          </div>
          <div class="user-chip" data-action="nav" data-view="settings">
            <span class="avatar" style="background:${escapeHtml(user.avatarColor)}">${escapeHtml(user.avatarEmoji)}</span>
            <div class="user-chip-info">
              <strong>${escapeHtml(user.displayName)}</strong>
              <span>${escapeHtml(user.email || `@${user.username}`)}</span>
            </div>
          </div>
        </div>
      </aside>

      <div class="main-area">
        <header class="mobile-header">
          <div class="mobile-brand">
            <img src="/icons/icon-192.png" alt="Never Break" />
            <span>Never Break</span>
          </div>
          <div class="mobile-header-right">
            ${renderLangBar(true)}
            <span class="streak-pill" title="Current streak">${icon('flame', 13)} ${streak}</span>
            <button type="button" class="icon-btn" data-action="cycle-theme" aria-label="Change theme" style="width:32px;height:32px">
              ${icon(state.theme === 'light' ? 'sun' : 'moon', 16)}
            </button>
          </div>
        </header>

        <main class="content-wrap">
          ${viewHtml}

          <footer class="app-download-bar">
            <div class="app-promo-left">
              <span class="hero-feat-icon" style="background:var(--primary-soft);color:var(--primary-text);width:40px;height:40px;border-radius:12px">
                ${icon('smartphone', 20)}
              </span>
              <div>
                <strong>${t('promoTitle', L, 'inline')}</strong>
                <span>${t('promoSub', L, 'inline')}</span>
              </div>
            </div>
            <div class="app-promo-actions">
              ${state.config.apkAvailable ? `
                <a class="btn btn-amber btn-sm" href="${escapeHtml(state.config.apkUrl)}" download>
                  ${icon('download', 15)} ${t('downloadApk', L, 'inline')}
                </a>
              ` : ''}
              <button type="button" class="btn btn-primary btn-sm" data-action="install-app">
                ${icon('download', 15)} ${state.deferredInstallPrompt ? t('installNow', L, 'inline') : t('installApp', L, 'inline')}
              </button>
            </div>
          </footer>
        </main>
      </div>

      <button type="button" class="fab-add" data-action="open-add-task" aria-label="${escapeHtml(tPlain('addTask', L))}">
        ${icon('plus', 24)}
      </button>

      <nav class="mobile-nav" aria-label="Mobile navigation">
        <div class="mobile-nav-inner">
          ${navItems.map((n) => `
            <button type="button" class="mobile-nav-btn ${state.view === n.id ? 'active' : ''}" data-action="nav" data-view="${n.id}">
              ${icon(n.icon, 20)}
              <span>${escapeHtml(tPlain(n.key, L).split(' / ')[0])}</span>
            </button>
          `).join('')}
        </div>
      </nav>
    </div>
  `;
}

// =========================================================
// VIEW: TODAY DASHBOARD
// =========================================================
function renderTodayView() {
  const L = state.languages;
  const user = state.user;
  const ov = state.overview;
  const td = state.todayData;
  if (!ov || !td) return '<div class="card"><p class="muted">Loading...</p></div>';

  const live = computeLiveCheckin();
  const isViewingToday = td.date === td.today;
  const dateInfo = formatDateHeading(td.date, td.today);
  const pct = td.summary.percent;
  const remaining = td.summary.remaining;
  const threshold = ov.threshold;
  const quote = getDailyQuote(td.date);
  const journey = getLifetimeJourney(td.today);

  let bannerClass = '';
  let bannerTitleHtml = `${t('checkinTitlePrefix', L, 'inline')} ${live.label12}`;
  let bannerSubHtml = remaining > 0
    ? `${remaining} · ${t('remainingBannerSub', L, 'inline')}`
    : td.summary.total > 0
    ? t('allDoneBannerSub', L, 'inline')
    : t('noTasksSub', L, 'inline');

  if (td.summary.total > 0 && remaining === 0) {
    bannerClass = 'completed-win';
    bannerTitleHtml = t('dayWonTitle', L, 'stack');
  } else if (live.isPast && remaining > 0 && isViewingToday) {
    bannerClass = 'active-alert';
    bannerTitleHtml = t('pastCheckinAlert', L, 'stack');
    bannerSubHtml = t('pastCheckinSub', L, 'inline');
  }

  const filtered = td.tasks.filter((task) => {
    if (state.filterStatus === 'remaining' && task.completed) return false;
    if (state.filterStatus === 'done' && !task.completed) return false;
    if (state.filterCategory !== 'all' && task.category !== state.filterCategory) return false;
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      if (!task.title.toLowerCase().includes(q) && !task.description.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const taskRowsHtml = filtered.length === 0
    ? `
      <div class="empty-state">
        <div class="empty-state-emoji">${td.tasks.length === 0 ? '🌱' : '🔍'}</div>
        <h3>${td.tasks.length === 0 ? t('noTasksTitle', L, 'stack') : t('noMatchTitle', L, 'stack')}</h3>
        <p>${td.tasks.length === 0 ? t('noTasksSub', L, 'stack') : ''}</p>
        ${td.tasks.length === 0
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="open-add-task">${icon('plus', 15)} ${t('addTask', L, 'inline')}</button>`
          : `<button type="button" class="btn btn-secondary btn-sm" data-action="clear-filters">${t('clearFilters', L, 'inline')}</button>`}
      </div>`
    : filtered.map((task, idx) => {
        const highlightBed = live.isPast && isViewingToday && !task.completed;
        const canReorder = state.filterStatus === 'all' && state.filterCategory === 'all' && !state.searchQuery.trim();
        return `
          <div class="task-item ${task.completed ? 'done' : ''} ${highlightBed ? 'highlight-bedtime' : ''}" data-task-id="${task.id}">
            <button type="button" class="task-check" data-action="toggle-task" data-id="${task.id}" aria-label="${task.completed ? 'Mark incomplete' : 'Mark complete'}" ${td.date > td.today ? 'disabled' : ''}>
              ${icon('check', 16)}
            </button>
            <div class="task-body">
              <div class="task-title">${getTaskTitleHtml(task.title, L)}</div>
              ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
              <div class="task-meta">
                <span class="badge badge-cat-${escapeHtml(task.category)}">${getCatLabelHtml(task.category, 'inline')}</span>
                ${task.taskType === 'habit'
                  ? `<span class="badge badge-neutral">${icon('repeat', 11)} ${t('habitTag', L, 'inline')}</span>`
                  : `<span class="badge badge-neutral">${icon('calendar', 11)} ${t('todoTag', L, 'inline')}</span>`}
                ${task.priority === 'high' ? `<span class="badge badge-prio-high">${t('priorityHigh', L, 'inline')}</span>` : ''}
                ${task.reminderTime ? `<span class="badge badge-neutral">${icon('clock', 11)} ${formatTime12(task.reminderTime)}</span>` : ''}
                ${task.taskType === 'habit' && task.currentStreak > 0 ? `<span class="badge badge-streak">${icon('flame', 11)} ${task.currentStreak}d</span>` : ''}
              </div>
            </div>
            <div class="task-actions">
              ${canReorder && idx > 0 ? `<button type="button" class="icon-btn" data-action="move-task" data-id="${task.id}" data-dir="-1" title="Move up" aria-label="Move up">${icon('arrowUp', 15)}</button>` : ''}
              ${canReorder && idx < filtered.length - 1 ? `<button type="button" class="icon-btn" data-action="move-task" data-id="${task.id}" data-dir="1" title="Move down" aria-label="Move down">${icon('arrowDown', 15)}</button>` : ''}
              <button type="button" class="icon-btn" data-action="edit-task" data-id="${task.id}" title="${escapeHtml(tPlain('edit', L))}" aria-label="Edit">${icon('edit', 15)}</button>
              <button type="button" class="icon-btn" data-action="delete-task" data-id="${task.id}" title="${escapeHtml(tPlain('delete', L))}" aria-label="Delete">${icon('trash', 15)}</button>
            </div>
          </div>`;
      }).join('');

  return `
    <div class="page-header">
      <div>
        <div style="margin-bottom:8px"><span class="lifetime-pill">🎯 ${escapeHtml(journey.badge)}</span></div>
        <h1>${getGreetingHtml(user.timezone)}, ${escapeHtml(user.displayName)} 👋</h1>
        <p>${escapeHtml(user.motto || 'Never break the chain.')}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary btn-add-desktop" data-action="open-add-task">
          ${icon('plus', 17)} ${t('addTask', L, 'inline')}
        </button>
      </div>
    </div>

    <div class="quote-banner">
      <span class="quote-icon" aria-hidden="true">✨</span>
      <div class="quote-text">
        ${renderEntry(quote, L, 'stack')}
        <div class="muted-xs" style="margin-top:4px">${renderEntry(journey, L, 'inline')}</div>
      </div>
    </div>

    ${ov.canFreezeYesterday ? `
      <div class="freeze-banner">
        <div class="bedtime-left">
          <span class="bedtime-icon" style="background:var(--sky-soft);color:var(--sky)">${icon('snowflake', 20)}</span>
          <div>
            <strong>${t('freezeBannerTitle', L, 'stack')}</strong>
            <span>${escapeHtml(ov.yesterdayDate)} · ${ov.freezeTokens} token(s)</span>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="use-freeze" data-date="${ov.yesterdayDate}">
          ${icon('snowflake', 14)} ${t('freezeBtn', L, 'inline')}
        </button>
      </div>
    ` : ''}

    <div class="bedtime-banner ${bannerClass}">
      <div class="bedtime-left">
        <span class="bedtime-icon">${icon(remaining === 0 && td.summary.total > 0 ? 'trophy' : 'clock', 20)}</span>
        <div>
          <strong>${bannerTitleHtml}</strong>
          <span>${bannerSubHtml}</span>
        </div>
      </div>
      <div class="countdown-badge" id="live-checkin-countdown">
        ${live.isPast ? `${formatCountdown(live.secToMidnight)} left` : `${formatCountdown(live.secToCheckin)} → ${live.label12}`}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('currentStreak', L, 'compact')}</span>${icon('flame', 16, 'text-amber')}</div>
        <div class="kpi-value text-amber">${ov.streaks.currentStreak}d</div>
        <div class="kpi-sub">${t('bestLabel', L, 'inline')}: ${ov.streaks.longestStreak}d</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('todayScore', L, 'compact')}</span>${icon('checkCircle', 16, 'text-primary')}</div>
        <div class="kpi-value text-primary">${pct}%</div>
        <div class="kpi-sub">${td.summary.done}/${td.summary.total} (${threshold}%)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('thisWeek', L, 'compact')}</span>${icon('trophy', 16, 'text-sky')}</div>
        <div class="kpi-value">${ov.weekWins}/7</div>
        <div class="kpi-sub">30d avg: ${ov.monthlyAvg}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('freezeTokens', L, 'compact')}</span>${icon('snowflake', 16, 'text-sky')}</div>
        <div class="kpi-value text-sky">${ov.freezeTokens}</div>
        <div class="kpi-sub">+1 / 7d streak</div>
      </div>
    </div>

    <div class="dash-grid">
      <div class="dash-col">
        <section class="card">
          <div class="date-bar">
            <button type="button" class="icon-btn" data-action="shift-date" data-delta="-1" aria-label="Previous day">${icon('chevronLeft', 18)}</button>
            <div class="date-label">
              <span>${escapeHtml(dateInfo.text)}</span>
              ${dateInfo.tag ? `<span class="date-pill-tag">${escapeHtml(dateInfo.tag)}</span>` : ''}
              ${td.frozen ? `<span class="badge" style="background:var(--sky-soft);color:var(--sky)">❄️</span>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:4px">
              ${!isViewingToday ? `<button type="button" class="btn btn-ghost btn-sm" data-action="goto-today">${t('todayBtn', L, 'inline')}</button>` : ''}
              <button type="button" class="icon-btn" data-action="shift-date" data-delta="1" aria-label="Next day">${icon('chevronRight', 18)}</button>
            </div>
          </div>

          <div class="filter-bar">
            <div class="filter-chips">
              <button type="button" class="chip ${state.filterStatus === 'all' ? 'active' : ''}" data-action="filter-status" data-status="all">${t('allLabel', L, 'inline')} (${td.summary.total})</button>
              <button type="button" class="chip ${state.filterStatus === 'remaining' ? 'active' : ''}" data-action="filter-status" data-status="remaining">${t('leftLabel', L, 'inline')} (${remaining})</button>
              <button type="button" class="chip ${state.filterStatus === 'done' ? 'active' : ''}" data-action="filter-status" data-status="done">${t('doneLabel', L, 'inline')} (${td.summary.done})</button>
            </div>
            <div class="search-box">
              ${icon('search', 14)}
              <input id="task-search-input" type="search" class="input" placeholder="${escapeHtml(tPlain('searchPlaceholder', L))}" value="${escapeHtml(state.searchQuery)}" />
            </div>
          </div>

          <div class="filter-chips" style="margin-bottom:14px">
            <button type="button" class="chip ${state.filterCategory === 'all' ? 'active' : ''}" data-action="filter-cat" data-cat="all">${t('allCategories', L, 'inline')}</button>
            ${CATEGORIES.map((c) => `
              <button type="button" class="chip ${state.filterCategory === c.id ? 'active' : ''}" data-action="filter-cat" data-cat="${c.id}">${getCatLabelHtml(c.id, 'inline')}</button>
            `).join('')}
          </div>

          <div class="task-list">${taskRowsHtml}</div>
        </section>
      </div>

      <div class="dash-col">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icon('sparkles', 17, 'text-primary')} ${t('dailyMomentum', L, 'compact')}</h2>
            <span class="badge ${pct >= threshold ? 'badge-cat-health' : 'badge-neutral'}">${pct >= threshold ? t('goalHit', L, 'inline') : `${threshold}%`}</span>
          </div>
          <div class="ring-hero">
            ${renderProgressRing(pct, 114, 10)}
            <div class="ring-stats">
              <strong>${td.summary.done} / ${td.summary.total}</strong>
              <p>${pct === 100 && td.summary.total > 0 ? t('dayWonTitle', L, 'inline') : `${remaining} left`}</p>
              <button type="button" class="btn btn-secondary btn-sm" style="align-self:flex-start;margin-top:4px" data-action="nav" data-view="growth">
                ${icon('chart', 14)} ${t('viewAnalytics', L, 'inline')}
              </button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icon('calendar', 17, 'text-primary')} ${t('chain12Week', L, 'compact')}</h2>
            <button type="button" class="btn btn-ghost btn-sm" data-action="nav" data-view="growth">${t('expand', L, 'inline')}</button>
          </div>
          ${renderHeatmapGrid(ov.heatmap, true)}
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icon('edit', 17, 'text-amber')} ${t('dailyReflection', L, 'compact')}</h2>
            <span class="muted-xs">${escapeHtml(td.date)}</span>
          </div>
          <form id="note-form">
            <div class="mood-row">
              ${[
                { id: 'great', emoji: '🔥' },
                { id: 'good', emoji: '😊' },
                { id: 'okay', emoji: '😐' },
                { id: 'tough', emoji: '💪' },
              ].map((m) => `
                <button type="button" class="mood-btn ${td.note.mood === m.id ? 'active' : ''}" data-action="set-mood" data-mood="${m.id}">${m.emoji} ${t(`mood_${m.id}`, L, 'inline')}</button>
              `).join('')}
            </div>
            <textarea id="note-content" class="textarea" placeholder="${escapeHtml(tPlain('reflectionPlaceholder', L))}">${escapeHtml(td.note.content)}</textarea>
            <div style="display:flex;justify-content:flex-end;margin-top:10px">
              <button type="submit" class="btn btn-secondary btn-sm">${t('saveNote', L, 'inline')}</button>
            </div>
          </form>
        </section>
      </div>
    </div>
  `;
}

// =========================================================
// VIEW: GROWTH & HEATMAP ANALYTICS
// =========================================================
function renderGrowthView() {
  const L = state.languages;
  const ov = state.overview;
  if (!ov) return '<div class="card"><p class="muted">Loading...</p></div>';

  return `
    <div class="page-header">
      <div>
        <h1>${t('growthTitle', L, 'stack')}</h1>
        <p>${t('growthSub', L, 'stack')}</p>
      </div>
      <div class="page-actions">
        <span class="streak-pill">${icon('flame', 15)} ${ov.streaks.currentStreak}d</span>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('currentStreak', L, 'compact')}</span>${icon('flame', 16, 'text-amber')}</div>
        <div class="kpi-value text-amber">${ov.streaks.currentStreak}d</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('longestStreak', L, 'compact')}</span>${icon('trophy', 16, 'text-primary')}</div>
        <div class="kpi-value text-primary">${ov.streaks.longestStreak}d</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('totalWonDays', L, 'compact')}</span>${icon('shield', 16, 'text-sky')}</div>
        <div class="kpi-value">${ov.streaks.totalWonDays}</div>
        <div class="kpi-sub">100%: ${ov.streaks.totalPerfectDays}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>${t('avg30', L, 'compact')}</span>${icon('chart', 16, 'text-primary')}</div>
        <div class="kpi-value">${ov.monthlyAvg}%</div>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('calendar', 18, 'text-primary')} ${t('heatmap26', L, 'compact')}</h2>
      </div>
      ${renderHeatmapGrid(ov.heatmap, false)}
    </section>

    <div class="analytics-grid">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('chart', 17, 'text-primary')} ${t('last7Title', L, 'compact')}</h2>
          <span class="muted-xs">${ov.threshold}%</span>
        </div>
        ${renderWeeklyBarChart(ov.last7, ov.threshold)}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('sparkles', 17, 'text-sky')} ${t('trend30Title', L, 'compact')}</h2>
        </div>
        ${renderTrendLineChart(ov.last30, ov.threshold)}
      </section>
    </div>

    <div class="analytics-grid">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('checkCircle', 17, 'text-primary')} ${t('catBreakdown', L, 'compact')}</h2>
        </div>
        ${ov.categories.length === 0
          ? '<p class="muted">—</p>'
          : `<div class="cat-bar-list">
              ${ov.categories.map((c) => `
                <div>
                  <div class="cat-bar-top">
                    <span>${getCatLabelHtml(c.category, 'inline')}</span>
                    <span>${c.done}/${c.total} (${c.percent}%)</span>
                  </div>
                  <div class="cat-track"><div class="cat-fill" style="width:${c.percent}%"></div></div>
                </div>`).join('')}
            </div>`}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('trophy', 17, 'text-amber')} ${t('badgesTitle', L, 'compact')}</h2>
          <span class="muted-xs">${ov.badges.filter((b) => b.unlocked).length}/${ov.badges.length}</span>
        </div>
        <div class="badges-grid">
          ${ov.badges.map((b) => `
            <div class="badge-card ${b.unlocked ? 'unlocked' : 'locked'}">
              <span class="badge-emoji">${b.icon}</span>
              <strong>${getBadgeTitle(b.id, b.title, L)}</strong>
              <span>${escapeHtml(b.desc)}</span>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;
}

// =========================================================
// VIEW: FRIENDS / INSPIRATION STREAK WALL
// =========================================================
function renderFriendsView() {
  const L = state.languages;
  const entries = state.leaderboard?.entries || [];

  return `
    <div class="page-header">
      <div>
        <h1>${t('friendsTitle', L, 'stack')}</h1>
        <p>${t('friendsSub', L, 'stack')}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary btn-sm" data-action="copy-invite">
          ${icon('users', 15)} ${t('copyInvite', L, 'inline')}
        </button>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('trophy', 18, 'text-amber')} ${t('leaderboardTitle', L, 'compact')}</h2>
        <span class="muted-xs">${entries.length}</span>
      </div>
      ${entries.length === 0
        ? `<div class="empty-state">
            <div class="empty-state-emoji">🤝</div>
            <h3>Invite friends to join!</h3>
            <p>Share the link so everyone tracks their own private chain together.</p>
          </div>`
        : `<div class="leader-list">
            ${entries.map((e) => {
              const medal = e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : `#${e.rank}`;
              return `
                <div class="leader-row ${e.isMe ? 'is-me' : ''}">
                  <div class="leader-rank">${medal}</div>
                  <span class="avatar" style="background:${escapeHtml(e.avatarColor)}">${escapeHtml(e.avatarEmoji)}</span>
                  <div class="leader-info">
                    <strong>${escapeHtml(e.displayName)} ${e.isMe ? '<span class="badge badge-cat-health">You</span>' : ''}</strong>
                    <span>@${escapeHtml(e.username)} · ${escapeHtml(e.motto || 'Never break the chain.')}</span>
                  </div>
                  <div class="leader-stats">
                    <div class="leader-stat">
                      <strong class="text-amber">🔥 ${e.currentStreak}d</strong>
                      <span>${tPlain('bestLabel', L)} ${e.longestStreak}d</span>
                    </div>
                    <div class="leader-stat">
                      <strong class="text-primary">${e.todayPercent}%</strong>
                      <span>${tPlain('navToday', L).split(' / ')[0]}</span>
                    </div>
                    ${e.isMe
                      ? `<span class="badge badge-neutral">👏 ${e.cheersToday}</span>`
                      : `<button type="button" class="btn ${e.cheeredByMe ? 'btn-primary' : 'btn-secondary'} btn-sm" data-action="cheer" data-user-id="${e.userId}">
                          👏 ${e.cheersToday}
                        </button>`}
                  </div>
                </div>`;
            }).join('')}
          </div>`}
    </section>
  `;
}

// =========================================================
// VIEW: SETTINGS & COMFORT
// =========================================================
function renderSettingsView() {
  const L = state.languages;
  const u = state.user;
  return `
    <div class="page-header">
      <div>
        <h1>${t('settingsTitle', L, 'stack')}</h1>
        <p>${t('settingsSub', L, 'stack')}</p>
      </div>
    </div>

    <div class="settings-grid">
      <div style="display:flex;flex-direction:column;gap:18px">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">🌐 ${t('langLabel', L, 'compact')}</h2>
            <span class="lang-mode-badge">${escapeHtml(getLangModeBadge(L))}</span>
          </div>
          <p class="muted-xs" style="margin:0 0 12px">${t('langTip', L, 'stack')}</p>
          <div class="lang-cards">
            ${LANG_META.map((lm) => {
              const active = L.includes(lm.id);
              return `
                <button type="button" class="lang-card-btn ${active ? 'active' : ''}" data-action="toggle-lang" data-lang="${lm.id}">
                  <strong>${lm.native}</strong>
                  <span>${active ? '✓ ON' : lm.label}</span>
                </button>`;
            }).join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">🎨 ${t('themeTitle', L, 'compact')}</h2>
          </div>
          <div class="theme-swatches">
            <button type="button" class="theme-swatch ${state.theme === 'dark' ? 'active' : ''}" data-action="set-theme" data-theme="dark">
              <span class="swatch-preview swatch-dark"></span>
              <span>${t('themeDark', L, 'compact')}</span>
            </button>
            <button type="button" class="theme-swatch ${state.theme === 'light' ? 'active' : ''}" data-action="set-theme" data-theme="light">
              <span class="swatch-preview swatch-light"></span>
              <span>${t('themeLight', L, 'compact')}</span>
            </button>
            <button type="button" class="theme-swatch ${state.theme === 'ocean' ? 'active' : ''}" data-action="set-theme" data-theme="ocean">
              <span class="swatch-preview swatch-ocean"></span>
              <span>${t('themeOcean', L, 'compact')}</span>
            </button>
          </div>

          <div class="toggle-row" style="border-top:1px solid var(--border);border-bottom:0;padding-bottom:0">
            <div>
              <strong>${t('textSizeLabel', L, 'inline')}</strong>
              <span>${state.textScale === 'large' ? t('textLarge', L, 'inline') : t('textNormal', L, 'inline')}</span>
            </div>
            <button type="button" class="btn ${state.textScale === 'large' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-action="toggle-text-scale">
              ${state.textScale === 'large' ? 'A+ Large' : 'A Normal'}
            </button>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${t('profileTitle', L, 'compact')}</h2>
          </div>
          <form id="profile-form">
            <div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">
              <span class="avatar avatar-lg" id="preview-avatar" style="background:${escapeHtml(u.avatarColor)}">${escapeHtml(u.avatarEmoji)}</span>
              <div>
                <strong style="font-size:16px">${escapeHtml(u.displayName)}</strong>
                <div class="muted-xs">@${escapeHtml(u.username)} ${u.email ? `· ${escapeHtml(u.email)}` : ''}</div>
              </div>
            </div>

            <div class="field">
              <label>Avatar</label>
              <div class="emoji-picker">
                ${AVATAR_EMOJIS.map((em) => `
                  <button type="button" class="emoji-opt ${u.avatarEmoji === em ? 'active' : ''}" data-action="pick-emoji" data-emoji="${em}">${em}</button>
                `).join('')}
              </div>
            </div>

            <div class="field">
              <div class="color-picker">
                ${AVATAR_COLORS.map((c) => `
                  <button type="button" class="color-opt ${u.avatarColor === c ? 'active' : ''}" style="background:${c}" data-action="pick-color" data-color="${c}" aria-label="Color ${c}"></button>
                `).join('')}
              </div>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="set-displayName">${t('displayName', L, 'inline')}</label>
                <input id="set-displayName" name="displayName" class="input" value="${escapeHtml(u.displayName)}" maxlength="40" required />
              </div>
              <div class="field">
                <label for="set-username">${t('username', L, 'inline')}</label>
                <input id="set-username" name="username" class="input" value="${escapeHtml(u.username)}" minlength="3" maxlength="24" required />
              </div>
            </div>

            <div class="field">
              <label for="set-email">${t('emailOpt', L, 'inline')}</label>
              <input id="set-email" name="email" type="email" class="input" value="${escapeHtml(u.email || '')}" placeholder="you@gmail.com" />
            </div>

            <div class="field">
              <label for="set-motto">Motto</label>
              <input id="set-motto" name="motto" class="input" value="${escapeHtml(u.motto || '')}" maxlength="120" />
            </div>

            <button type="submit" class="btn btn-primary btn-sm">${t('saveProfile', L, 'inline')}</button>
          </form>
        </section>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icon('clock', 17, 'text-amber')} ${t('checkinRulesTitle', L, 'compact')}</h2>
          </div>
          <form id="schedule-form">
            <div class="form-row-2">
              <div class="field">
                <label for="set-morningTime">☀️ Morning Motivation</label>
                <input id="set-morningTime" name="morningTime" type="time" class="input" value="${escapeHtml(u.morningTime || '07:30')}" required />
              </div>
              <div class="field">
                <label for="set-checkinTime">🌙 Night Check-in (9 PM)</label>
                <input id="set-checkinTime" name="checkinTime" type="time" class="input" value="${escapeHtml(u.checkinTime || '21:00')}" required />
              </div>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="set-threshold">Streak Target %</label>
                <select id="set-threshold" name="streakThreshold" class="select">
                  <option value="100" ${u.streakThreshold === 100 ? 'selected' : ''}>100%</option>
                  <option value="80" ${u.streakThreshold === 80 ? 'selected' : ''}>80% (Recommended)</option>
                  <option value="70" ${u.streakThreshold === 70 ? 'selected' : ''}>70%</option>
                  <option value="60" ${u.streakThreshold === 60 ? 'selected' : ''}>60% (Easy start)</option>
                </select>
              </div>
              <div class="field">
                <label for="set-timezone">Timezone</label>
                <select id="set-timezone" name="timezone" class="select">
                  ${TIMEZONES.map((tz) => `<option value="${tz.id}" ${u.timezone === tz.id ? 'selected' : ''}>${tz.label}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="toggle-row">
              <div>
                <strong>☀️ Morning Motivation Alert</strong>
                <span>Remind must-do tasks at ${formatTime12(u.morningTime || '07:30')} daily.</span>
              </div>
              <label class="switch">
                <input type="checkbox" id="toggle-morning" ${u.morningEnabled !== false ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="toggle-row">
              <div>
                <strong>🌙 Night Streak Shield Alert</strong>
                <span>Update checklist reminder at ${formatTime12(u.checkinTime || '21:00')} daily.</span>
              </div>
              <label class="switch">
                <input type="checkbox" id="toggle-night" ${u.nightEnabled !== false ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="toggle-row">
              <div>
                <strong>🔔 Alert Chime Sound</strong>
                <span>Play a gentle sound when daily alerts pop up.</span>
              </div>
              <label class="switch">
                <input type="checkbox" id="toggle-sound" ${u.soundEnabled !== false ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="toggle-row">
              <div>
                <strong>Browser Notifications</strong>
                <span>Send alerts even when tab is minimized.</span>
              </div>
              <label class="switch">
                <input type="checkbox" id="toggle-notif" ${u.notificationsEnabled ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="toggle-row">
              <div>
                <strong>Show on Friends Streak Wall</strong>
                <span>Only streaks &amp; % are shared, never task names.</span>
              </div>
              <label class="switch">
                <input type="checkbox" id="toggle-public" ${u.publicLeaderboard ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="alert-test-row">
              <button type="submit" class="btn btn-primary btn-sm">${t('saveRules', L, 'inline')}</button>
              <button type="button" class="btn btn-secondary btn-sm" data-action="test-morning-alert">☀️ Test Morning</button>
              <button type="button" class="btn btn-amber btn-sm" data-action="test-night-alert">🌙 Test 9 PM</button>
            </div>
          </form>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icon('lock', 17, 'text-sky')} ${t('securityTitle', L, 'compact')}</h2>
          </div>
          <form id="password-form">
            ${u.hasPassword ? `
              <div class="field">
                <label for="pw-current">Current Password</label>
                <input id="pw-current" name="currentPassword" type="password" class="input" required />
              </div>
            ` : '<p class="muted-xs" style="margin-top:0">Set a password to also log in with your username.</p>'}
            <div class="field">
              <label for="pw-new">New Password</label>
              <input id="pw-new" name="newPassword" type="password" class="input" minlength="6" placeholder="Min 6 characters" required />
            </div>
            <button type="submit" class="btn btn-secondary btn-sm">Update Password</button>
          </form>

          <hr style="border:0;border-top:1px solid var(--border);margin:18px 0" />

          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <a class="btn btn-secondary btn-sm" href="/api/auth/export" download>
              ${icon('download', 15)} ${t('exportBackup', L, 'inline')}
            </a>
            <button type="button" class="btn btn-secondary btn-sm" data-action="logout">
              ${icon('logout', 15)} ${t('logoutBtn', L, 'inline')}
            </button>
            <button type="button" class="btn btn-danger btn-sm" data-action="open-delete-account">
              ${icon('trash', 15)} ${t('deleteAccountBtn', L, 'inline')}
            </button>
          </div>
        </section>
      </div>
    </div>
  `;
}

// =========================================================
// MODALS (with All-Ages Quick-Add Habit Templates!)
// =========================================================
function closeModal() {
  modalRoot.innerHTML = '';
}

function openTaskModal(task = null) {
  const L = state.languages;
  const isEdit = Boolean(task);
  const selectedDays = task?.scheduleDays || [0, 1, 2, 3, 4, 5, 6];
  const defaultType = task?.taskType || 'habit';
  const defaultDate = task?.targetDate || state.selectedDate || state.overview?.today || '';

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(tPlain(isEdit ? 'editTaskTitle' : 'newTaskTitle', L))}">
        <div class="modal-header">
          <h2>${isEdit ? t('editTaskTitle', L, 'compact') : t('newTaskTitle', L, 'compact')}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
        </div>

        ${!isEdit ? `
          <div style="margin-bottom:14px">
            <label style="display:block;font-size:12.5px;font-weight:700;color:var(--text-secondary);margin-bottom:8px">✨ ${t('quickPickLabel', L, 'inline')}</label>
            <div class="template-grid">
              ${HABIT_TEMPLATES.map((tpl, idx) => `
                <button type="button" class="template-chip" data-action="apply-template" data-idx="${idx}">
                  <span class="tpl-emoji">${tpl.emoji}</span>
                  <span>${renderEntry(tpl.title, L, 'compact')}</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <form id="task-form" data-edit-id="${isEdit ? task.id : ''}">
          <div class="field">
            <label for="tf-title">${t('fieldTitle', L, 'inline')}</label>
            <input id="tf-title" name="title" class="input" maxlength="120" value="${escapeHtml(task?.title || '')}" placeholder="e.g. Morning walk, Study, Call mom..." required />
          </div>
          <div class="field">
            <label for="tf-desc">${t('fieldNotes', L, 'inline')}</label>
            <textarea id="tf-desc" name="description" class="textarea" style="min-height:60px" maxlength="400">${escapeHtml(task?.description || '')}</textarea>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="tf-type">${t('fieldType', L, 'inline')}</label>
              <select id="tf-type" name="taskType" class="select">
                <option value="habit" ${defaultType === 'habit' ? 'selected' : ''}>🔁 ${escapeHtml(tPlain('habitTag', L))}</option>
                <option value="todo" ${defaultType === 'todo' ? 'selected' : ''}>📅 ${escapeHtml(tPlain('todoTag', L))}</option>
              </select>
            </div>
            <div class="field">
              <label for="tf-cat">${t('fieldCategory', L, 'inline')}</label>
              <select id="tf-cat" name="category" class="select">
                ${CATEGORIES.map((c) => `<option value="${c.id}" ${(task?.category || 'personal') === c.id ? 'selected' : ''}>${escapeHtml(getCatLabelPlain(c.id))}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="tf-prio">${t('fieldPriority', L, 'inline')}</label>
              <select id="tf-prio" name="priority" class="select">
                <option value="high" ${(task?.priority || 'medium') === 'high' ? 'selected' : ''}>${escapeHtml(tPlain('prio_high', L))}</option>
                <option value="medium" ${(task?.priority || 'medium') === 'medium' ? 'selected' : ''}>${escapeHtml(tPlain('prio_medium', L))}</option>
                <option value="low" ${(task?.priority || 'medium') === 'low' ? 'selected' : ''}>${escapeHtml(tPlain('prio_low', L))}</option>
              </select>
            </div>
            <div class="field">
              <label for="tf-time">${t('fieldReminder', L, 'inline')}</label>
              <input id="tf-time" name="reminderTime" type="time" class="input" value="${escapeHtml(task?.reminderTime || '')}" />
            </div>
          </div>

          <div class="field" id="tf-days-wrap" style="${defaultType === 'todo' ? 'display:none' : ''}">
            <label>${t('fieldRepeat', L, 'inline')}</label>
            <div class="days-picker">
              ${WEEKDAYS.map((wd, idx) => `
                <button type="button" class="day-btn ${selectedDays.includes(idx) ? 'active' : ''}" data-action="toggle-day-chip" data-day="${idx}">${wd}</button>
              `).join('')}
            </div>
          </div>

          <div class="field" id="tf-date-wrap" style="${defaultType === 'habit' ? 'display:none' : ''}">
            <label for="tf-date">${t('fieldDueDate', L, 'inline')}</label>
            <input id="tf-date" name="targetDate" type="date" class="input" value="${escapeHtml(defaultDate)}" />
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="close-modal">${t('cancel', L, 'inline')}</button>
            <button type="submit" class="btn btn-primary">${isEdit ? t('saveChanges', L, 'inline') : t('addToChain', L, 'inline')}</button>
          </div>
        </form>
      </div>
    </div>
  `;
  const titleEl = document.getElementById('tf-title');
  if (titleEl && isEdit) titleEl.focus();
}

function openInstallModal() {
  const L = state.languages;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Install Never Break App">
        <div class="modal-header">
          <h2>${t('installApp', L, 'compact')}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
        </div>

        <div class="install-option">
          <strong>${icon('smartphone', 16, 'text-primary')} Android &amp; Desktop Instant App (PWA)</strong>
          <p>Install Never Break straight to your home screen — works full-screen &amp; offline with zero app store needed.</p>
          ${state.deferredInstallPrompt
            ? `<button type="button" class="btn btn-primary btn-sm" data-action="trigger-native-install">${icon('download', 15)} ${t('installNow', L, 'inline')}</button>`
            : isIOS
            ? `<p style="color:var(--text);font-weight:600">iPhone / iPad Safari: <u>Share</u> → <u>Add to Home Screen</u>.</p>`
            : `<p style="color:var(--text);font-weight:600">Browser menu (⋮) → <u>Install app</u> / <u>Add to Home screen</u>.</p>`}
        </div>

        <div class="install-option">
          <strong>${icon('download', 16, 'text-amber')} Standalone Android APK</strong>
          ${state.config.apkAvailable ? `
            <p>Ready for direct one-tap download!</p>
            <a class="btn btn-amber btn-sm" href="${escapeHtml(state.config.apkUrl)}" download>
              ${icon('download', 15)} ${t('downloadApk', L, 'inline')}
            </a>
          ` : `
            <p>Ready-to-build <code>capacitor.config.json</code> is included. Place your compiled APK at <code>public/downloads/never-break.apk</code> to activate direct download:</p>
            <div class="code-block">npm install @capacitor/core @capacitor/cli @capacitor/android<br>npx cap add android &amp;&amp; npx cap sync android<br>npx cap open android</div>
          `}
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">${t('close', L, 'inline')}</button>
        </div>
      </div>
    </div>
  `;
}

function openGoogleInfoModal() {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Google Sign-In Setup">
        <div class="modal-header">
          <h2>Google Sign-In Setup</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
        </div>
        <p class="muted" style="margin-top:0">Username/Email + Password works right now! To enable one-tap <strong>Continue with Google</strong>:</p>
        <div class="install-option">
          <strong>Add your Google Web Client ID in <code>.env</code></strong>
          <div class="code-block">GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com</div>
          <p style="margin-bottom:0">Restart the server — verified Google login turns on automatically.</p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary" data-action="close-modal">Got it</button>
        </div>
      </div>
    </div>
  `;
}

async function openDaySnapshotModal(dateStr) {
  const L = state.languages;
  try {
    const snap = await api.getDaySnapshot(dateStr);
    const done = snap.tasks.filter((tk) => tk.completed).length;
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-action="backdrop-close">
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="Day Snapshot">
          <div class="modal-header">
            <h2>${escapeHtml(dateStr)} ${snap.frozen ? '❄️' : ''}</h2>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
          </div>
          <p class="muted" style="margin-top:0">${snap.tasks.length ? `${done} / ${snap.tasks.length} ${tPlain('doneLabel', L)}` : 'Rest day'}</p>
          <div class="task-list" style="margin-bottom:14px">
            ${snap.tasks.map((tk) => `
              <div class="task-item ${tk.completed ? 'done' : ''}" style="padding:10px 12px">
                <span class="task-check" style="width:22px;height:22px;pointer-events:none">${icon('check', 13)}</span>
                <div class="task-body"><div class="task-title" style="font-size:13.5px">${getTaskTitleHtml(tk.title, L)}</div></div>
              </div>
            `).join('')}
          </div>
          ${snap.note.content ? `
            <div class="install-option" style="margin-bottom:0">
              <strong>${t('dailyReflection', L, 'inline')}</strong>
              <p style="color:var(--text);margin-bottom:0">${escapeHtml(snap.note.content)}</p>
            </div>
          ` : ''}
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="jump-to-date" data-date="${escapeHtml(dateStr)}">${t('todayBtn', L, 'inline')}</button>
            <button type="button" class="btn btn-primary" data-action="close-modal">${t('close', L, 'inline')}</button>
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    toast(err.message, 'error');
  }
}

function openDeleteAccountModal() {
  const L = state.languages;
  const needsPw = state.user?.hasPassword;
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Delete Account">
        <div class="modal-header">
          <h2 class="text-rose">${t('deleteAccountBtn', L, 'compact')}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
        </div>
        <p class="muted" style="margin-top:0">This permanently removes your account, tasks, streaks, and notes.</p>
        <form id="delete-account-form">
          <div class="field">
            <label for="del-confirm">${needsPw ? 'Confirm your password' : 'Type DELETE'}</label>
            <input id="del-confirm" name="confirm" type="${needsPw ? 'password' : 'text'}" class="input" required />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="close-modal">${t('cancel', L, 'inline')}</button>
            <button type="submit" class="btn btn-danger">${t('deleteAccountBtn', L, 'inline')}</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

// =========================================================
// MAIN RENDER
// =========================================================
function render() {
  if (state.booting) return;
  if (!state.user) renderAuthScreen();
  else renderAppShell();
}

// =========================================================
// EVENT DELEGATION
// =========================================================
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'backdrop-close') {
    if (e.target === target) closeModal();
    return;
  }
  if (action === 'close-modal') return closeModal();

  // Multi-language toggle (allows 1, 2, or all 3 languages simultaneously!)
  if (action === 'toggle-lang') {
    const code = target.dataset.lang;
    const current = [...state.languages];
    const idx = current.indexOf(code);
    if (idx !== -1) {
      if (current.length === 1) {
        toast('Keep at least 1 language selected!', 'warn');
        return;
      }
      current.splice(idx, 1);
    } else {
      current.push(code);
    }
    // Preserve clean logical order: en -> te -> hi
    const ordered = ['en', 'te', 'hi'].filter((l) => current.includes(l));
    applyLanguages(ordered);
    if (state.user) {
      state.user.languages = ordered;
      api.updateProfile({ languages: ordered }).catch(() => {});
    }
    toast(`Languages: ${ordered.map((l) => LANG_META.find((m) => m.id === l)?.native).join(' + ')}`);
    return render();
  }

  if (action === 'cycle-theme') {
    const next = nextTheme(state.theme);
    applyTheme(next);
    if (state.user) {
      state.user.theme = next;
      api.updateProfile({ theme: next }).catch(() => {});
    }
    return render();
  }

  if (action === 'set-theme') {
    const next = target.dataset.theme;
    applyTheme(next);
    if (state.user) {
      state.user.theme = next;
      api.updateProfile({ theme: next }).catch(() => {});
    }
    return render();
  }

  if (action === 'toggle-text-scale') {
    const next = state.textScale === 'large' ? 'normal' : 'large';
    applyTextScale(next);
    if (state.user) {
      state.user.textScale = next;
      api.updateProfile({ textScale: next }).catch(() => {});
    }
    toast(next === 'large' ? 'Large Easy-Read text enabled!' : 'Standard text size.');
    return render();
  }

  if (action === 'apply-template') {
    const tpl = HABIT_TEMPLATES[Number(target.dataset.idx)];
    if (!tpl) return;
    // Save canonical English title so auto-translation displays in any 1/2/3 language combo!
    const titleInput = document.getElementById('tf-title');
    const catInput = document.getElementById('tf-cat');
    const prioInput = document.getElementById('tf-prio');
    const timeInput = document.getElementById('tf-time');
    const typeInput = document.getElementById('tf-type');
    if (titleInput) titleInput.value = tpl.title.en;
    if (catInput) catInput.value = tpl.category;
    if (prioInput) prioInput.value = tpl.priority;
    if (timeInput) timeInput.value = tpl.reminderTime;
    if (typeInput) typeInput.value = 'habit';
    const dw = document.getElementById('tf-days-wrap');
    const dateW = document.getElementById('tf-date-wrap');
    if (dw) dw.style.display = '';
    if (dateW) dateW.style.display = 'none';
    toast(`${tpl.emoji} Template filled! Tap "${tPlain('addToChain', state.languages)}" to save.`);
    return;
  }

  if (action === 'auth-mode') {
    state.authMode = target.dataset.mode;
    state.authError = '';
    state.authDraft.password = '';
    return render();
  }

  if (action === 'toggle-pw') {
    const form = document.getElementById('auth-form');
    if (form) {
      if (state.authMode === 'signup') {
        state.authDraft.displayName = form.displayName?.value || state.authDraft.displayName;
        state.authDraft.username = form.username?.value || state.authDraft.username;
        state.authDraft.email = form.email?.value || state.authDraft.email;
      } else {
        state.authDraft.identifier = form.identifier?.value || state.authDraft.identifier;
      }
      state.authDraft.password = form.password?.value || '';
    }
    state.showPassword = !state.showPassword;
    return render();
  }

  if (action === 'google-info') return openGoogleInfoModal();
  if (action === 'install-app') return triggerInstallApp();
  if (action === 'trigger-native-install') {
    closeModal();
    return triggerInstallApp();
  }
  if (action === 'nav') return switchView(target.dataset.view);

  if (action === 'logout') {
    try { await api.logout(); } catch { /* ignore */ }
    clearUserState();
    toast('Logged out cleanly.');
    return render();
  }

  if (action === 'copy-invite') {
    const shareUrl = window.location.origin;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast(`Invite link copied: ${shareUrl}`);
    } catch {
      toast(`Share: ${shareUrl}`);
    }
    return;
  }

  if (action === 'open-add-task') return openTaskModal(null);

  if (action === 'edit-task') {
    const id = Number(target.dataset.id);
    const task = state.todayData?.tasks.find((tk) => tk.id === id);
    if (task) openTaskModal(task);
    return;
  }

  if (action === 'delete-task') {
    const id = Number(target.dataset.id);
    const task = state.todayData?.tasks.find((tk) => tk.id === id);
    if (!task) return;
    if (!confirm(`Delete "${task.title}"?`)) return;
    try {
      await api.deleteTask(id);
      toast('Task deleted.');
      await refreshDayAndOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (action === 'test-morning-alert') return triggerMorningAlert(true);
  if (action === 'test-night-alert') return triggerNightAlert(true);

  if (action === 'alert-toggle-task') {
    const id = Number(target.dataset.id);
    const prevDone = state.todayData?.summary.done ?? 0;
    const total = state.todayData?.summary.total ?? 0;
    const targetDate = state.todayData?.today || state.selectedDate;
    try {
      const res = await api.toggleTask(id, targetDate);
      const rowEl = target.closest('.task-item');
      if (rowEl) rowEl.classList.toggle('done', res.completed);
      await refreshDayAndOverview();

      // Live-update open Morning / Night alert modal counters & celebration state
      const listEl = modalRoot.querySelector('.alert-checklist');
      const countEl = document.getElementById('alert-checklist-count');
      if (listEl && countEl) {
        const isNight = listEl.dataset.alertKind === 'night';
        const doneNow = state.todayData?.summary.done ?? 0;
        const totalNow = state.todayData?.summary.total ?? 0;
        const remNow = Math.max(0, totalNow - doneNow);
        if (isNight) {
          countEl.textContent = `QUICK UPDATE CHECKLIST (${doneNow}/${totalNow})`;
          const L = state.languages;
          const streak = state.overview?.streaks?.currentStreak ?? 0;
          const updated = getNightAlertContent(targetDate, remNow, streak);
          const hero = document.getElementById('night-alert-hero');
          const em = document.getElementById('night-alert-emoji');
          const ti = document.getElementById('night-alert-title');
          const bo = document.getElementById('night-alert-body');
          const btn = document.getElementById('night-alert-btn');
          if (hero) hero.className = `alert-modal-hero ${updated.allDone ? 'night-win' : 'night-warn'}`;
          if (em) em.textContent = updated.allDone ? '🏆' : '⏰';
          if (ti) ti.innerHTML = renderEntry(updated.title, L, 'stack');
          if (bo) bo.innerHTML = renderEntry(updated.body, L, 'stack');
          if (btn) {
            btn.className = `btn ${updated.allDone ? 'btn-primary' : 'btn-amber'} btn-block`;
            btn.textContent = updated.allDone ? '😴 Sleep Proud!' : '✅ Done Updating';
          }
        } else {
          countEl.textContent = `TODAY'S MUST-DO (${remNow} left)`;
        }
      }

      if (res.completed && total > 0 && prevDone + 1 === total) {
        launchConfetti();
        if (state.user?.soundEnabled !== false) playAlertChime('celebrate');
        toast(tPlain('dayWonTitle', state.languages) + ' 🔥');
      }
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (action === 'toggle-task') {
    const id = Number(target.dataset.id);
    const prevDone = state.todayData?.summary.done ?? 0;
    const total = state.todayData?.summary.total ?? 0;
    try {
      const res = await api.toggleTask(id, state.selectedDate);
      await refreshDayAndOverview();
      if (res.completed && total > 0 && prevDone + 1 === total && state.selectedDate === state.overview?.today) {
        launchConfetti();
        toast(tPlain('dayWonTitle', state.languages) + ' 🔥');
      }
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (action === 'move-task') {
    const id = Number(target.dataset.id);
    const dir = Number(target.dataset.dir);
    const list = state.todayData?.tasks || [];
    const idx = list.findIndex((tk) => tk.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    const ids = list.map((tk) => tk.id);
    [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
    try {
      await api.reorderTasks(ids);
      await refreshDayAndOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (action === 'shift-date') {
    try {
      const nextDate = shiftDate(state.selectedDate, Number(target.dataset.delta));
      state.todayData = await api.getTasks(nextDate);
      state.selectedDate = nextDate;
      return render();
    } catch (err) {
      return toast(err.message || 'Could not load that day.', 'error');
    }
  }
  if (action === 'goto-today') {
    try {
      const todayDate = state.overview?.today;
      state.todayData = await api.getTasks(todayDate);
      state.selectedDate = todayDate;
      return render();
    } catch (err) {
      return toast(err.message || 'Could not load today.', 'error');
    }
  }
  if (action === 'jump-to-date') {
    try {
      const targetDate = target.dataset.date;
      state.todayData = await api.getTasks(targetDate);
      state.selectedDate = targetDate;
      closeModal();
      state.view = 'today';
      window.location.hash = 'today';
      return render();
    } catch (err) {
      return toast(err.message || 'Could not open that day.', 'error');
    }
  }

  if (action === 'filter-status') {
    state.filterStatus = target.dataset.status;
    return render();
  }
  if (action === 'filter-cat') {
    state.filterCategory = target.dataset.cat;
    return render();
  }
  if (action === 'clear-filters') {
    state.filterStatus = 'all';
    state.filterCategory = 'all';
    state.searchQuery = '';
    return render();
  }
  if (action === 'toggle-day-chip') return target.classList.toggle('active');

  if (action === 'set-mood') {
    const mood = target.dataset.mood;
    if (state.todayData) state.todayData.note.mood = state.todayData.note.mood === mood ? '' : mood;
    return render();
  }

  if (action === 'inspect-day') return openDaySnapshotModal(target.dataset.date);

  if (action === 'use-freeze') {
    try {
      const res = await api.useFreeze(target.dataset.date);
      toast(`❄️ Protected ${res.freezeDate}!`);
      await refreshDayAndOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (action === 'cheer') {
    try {
      const res = await api.toggleCheer(Number(target.dataset.userId));
      state.leaderboard = await api.getLeaderboard();
      if (res.cheered) toast('Sent a cheer! 👏');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (action === 'pick-emoji') {
    const emoji = target.dataset.emoji;
    const prevEmoji = state.user.avatarEmoji;
    document.querySelectorAll('.emoji-opt').forEach((b) => b.classList.toggle('active', b.dataset.emoji === emoji));
    const prev = document.getElementById('preview-avatar');
    if (prev) prev.textContent = emoji;
    state.user.avatarEmoji = emoji;
    api.updateProfile({ avatarEmoji: emoji })
      .then((res) => { state.user = res.user; })
      .catch((err) => { state.user.avatarEmoji = prevEmoji; toast(err.message, 'error'); });
    return;
  }

  if (action === 'pick-color') {
    const color = target.dataset.color;
    const prevColor = state.user.avatarColor;
    document.querySelectorAll('.color-opt').forEach((b) => b.classList.toggle('active', b.dataset.color === color));
    const prev = document.getElementById('preview-avatar');
    if (prev) prev.style.background = color;
    state.user.avatarColor = color;
    api.updateProfile({ avatarColor: color })
      .then((res) => { state.user = res.user; })
      .catch((err) => { state.user.avatarColor = prevColor; toast(err.message, 'error'); });
    return;
  }

  if (action === 'open-delete-account') return openDeleteAccountModal();
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'task-search-input') {
    state.searchQuery = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const input = document.getElementById('task-search-input');
    if (input) {
      input.focus();
      try { input.setSelectionRange(pos, pos); } catch { /* ignore */ }
    }
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'tf-type') {
    const isTodo = e.target.value === 'todo';
    const dw = document.getElementById('tf-days-wrap');
    const dateW = document.getElementById('tf-date-wrap');
    if (dw) dw.style.display = isTodo ? 'none' : '';
    if (dateW) dateW.style.display = isTodo ? '' : 'none';
  }
  if (e.target.id === 'toggle-morning') {
    try {
      const res = await api.updateProfile({ morningEnabled: e.target.checked });
      state.user = res.user;
      toast(e.target.checked ? 'Morning Motivation Alert ON!' : 'Morning Alert paused.');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (e.target.id === 'toggle-night') {
    try {
      const res = await api.updateProfile({ nightEnabled: e.target.checked });
      state.user = res.user;
      toast(e.target.checked ? 'Night Streak Shield Alert ON!' : 'Night Alert paused.');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (e.target.id === 'toggle-sound') {
    try {
      const res = await api.updateProfile({ soundEnabled: e.target.checked });
      state.user = res.user;
      if (e.target.checked) playAlertChime('morning');
      toast(e.target.checked ? 'Alert chime sound ON!' : 'Alert sound muted.');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (e.target.id === 'toggle-public') {
    try {
      const res = await api.updateProfile({ publicLeaderboard: e.target.checked });
      state.user = res.user;
      toast(e.target.checked ? 'Visible on Friends Wall.' : 'Hidden from Friends Wall.');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (e.target.id === 'toggle-notif') {
    const want = e.target.checked;
    if (want && 'Notification' in window && Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        e.target.checked = false;
        toast('Notification permission not granted.', 'warn');
        return;
      }
    }
    try {
      const res = await api.updateProfile({ notificationsEnabled: want });
      state.user = res.user;
      toast(want ? 'Reminders enabled!' : 'Reminders paused.');
    } catch (err) {
      toast(err.message, 'error');
    }
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;

  if (form.id === 'auth-form') {
    const fd = new FormData(form);
    if (state.authMode === 'signup') {
      state.authDraft.displayName = String(fd.get('displayName') || '');
      state.authDraft.username = String(fd.get('username') || '');
      state.authDraft.email = String(fd.get('email') || '');
    } else {
      state.authDraft.identifier = String(fd.get('identifier') || '');
    }
    state.authError = '';
    state.authBusy = true;
    render();
    try {
      const res = state.authMode === 'signup'
        ? await api.signup({
            displayName: fd.get('displayName'),
            username: fd.get('username'),
            email: fd.get('email') || undefined,
            password: fd.get('password'),
            includeStarterGoals: form.includeStarterGoals?.checked !== false,
            timezone: 'Asia/Kolkata',
            checkinTime: '21:00',
            theme: state.theme,
            languages: state.languages,
            textScale: state.textScale,
          })
        : await api.login({
            identifier: fd.get('identifier'),
            password: fd.get('password'),
          });
      saveFallbackToken(res.token || null);
      state.user = res.user;
      state.selectedDate = '';
      state.view = 'today';
      state.authDraft = { displayName: '', username: '', email: '', identifier: '', password: '' };
      applyTheme(res.user.theme);
      applyTextScale(res.user.textScale);
      applyLanguages(res.user.languages);
      toast(`Welcome, ${res.user.displayName}!`);
      await loadAuthenticatedData();
    } catch (err) {
      state.authError = err.message || 'Authentication failed.';
    } finally {
      state.authBusy = false;
      render();
    }
    return;
  }

  if (form.id === 'task-form') {
    const fd = new FormData(form);
    const editId = form.dataset.editId ? Number(form.dataset.editId) : null;
    const activeDays = [...form.querySelectorAll('.day-btn.active')].map((b) => Number(b.dataset.day));
    const payload = {
      title: fd.get('title'),
      description: fd.get('description'),
      taskType: fd.get('taskType'),
      category: fd.get('category'),
      priority: fd.get('priority'),
      reminderTime: fd.get('reminderTime') || '',
      targetDate: fd.get('targetDate') || state.selectedDate,
      scheduleDays: activeDays.length ? activeDays : [0, 1, 2, 3, 4, 5, 6],
    };
    try {
      if (editId) {
        await api.updateTask(editId, payload);
        toast('Task updated!');
      } else {
        await api.createTask(payload);
        toast('Task added!');
      }
      closeModal();
      await refreshDayAndOverview();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (form.id === 'note-form') {
    const content = document.getElementById('note-content')?.value || '';
    const mood = state.todayData?.note?.mood || '';
    try {
      const res = await api.saveNote({ date: state.selectedDate, content, mood });
      state.todayData.note = res.note;
      toast('Reflection saved!');
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (form.id === 'profile-form') {
    const fd = new FormData(form);
    try {
      const res = await api.updateProfile({
        displayName: fd.get('displayName'),
        username: fd.get('username'),
        email: fd.get('email'),
        motto: fd.get('motto'),
        avatarEmoji: state.user.avatarEmoji,
        avatarColor: state.user.avatarColor,
      });
      state.user = res.user;
      toast('Profile saved!');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (form.id === 'schedule-form') {
    const fd = new FormData(form);
    const morningTime = String(fd.get('morningTime') || '07:30');
    const checkinTime = String(fd.get('checkinTime') || '21:00');
    if (morningTime >= checkinTime) {
      toast('Morning alert time should be earlier than Night check-in time.', 'warn');
      return;
    }
    try {
      const res = await api.updateProfile({
        morningTime,
        checkinTime,
        streakThreshold: Number(fd.get('streakThreshold')),
        timezone: fd.get('timezone'),
      });
      state.user = res.user;
      await refreshDayAndOverview();
      toast('Morning & Night alert schedule saved!');
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (form.id === 'password-form') {
    const fd = new FormData(form);
    try {
      const res = await api.changePassword({
        currentPassword: fd.get('currentPassword') || '',
        newPassword: fd.get('newPassword'),
      });
      saveFallbackToken(res.token || null);
      state.user = res.user;
      form.reset();
      toast('Password updated!');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (form.id === 'delete-account-form') {
    const val = new FormData(form).get('confirm');
    try {
      await api.deleteAccount(state.user.hasPassword ? { password: val } : { confirm: val });
      clearUserState();
      toast('Account deleted.');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalRoot.innerHTML) closeModal();
});

boot();
