# Never Break — Daily Streak To-Do & Habit Tracker

A multi-user, streak-based daily to-do list and habit tracker designed for **all ages**, with simultaneous **Single / Dual / Triple language display** (**English · తెలుగు · हिन्दी**), **Morning Motivation & Night 9:00 PM Streak Shield alerts**, **26-week contribution heatmap**, and **installable PWA + Capacitor Android APK setup**.

## Features

- **Multi-User Auth & Strict Data Isolation**
  - Sign up / log in with **Username + Password** or **Email + Password** (`scrypt` salted password hashing, `HttpOnly; SameSite=Lax` sessions).
  - Real **Google Sign-In** ready (set `GOOGLE_CLIENT_ID` in `.env`).
  - Every query is strictly scoped to the authenticated user.
- **Daily Habits, Tasks & Streaks**
  - Recurring daily/weekday habits + one-time tasks, categories, priorities, reminders, search, atomic reordering, and daily reflection notes.
  - **Streak Freeze tokens** earned every 7-day streak (max 3), with guards preventing accidental use on rest days or already-won days.
- **Science-Backed Morning & 9 PM Alerts**
  - Customizable **Morning Motivation** (default `07:30`) and **Night Check-in** (default `21:00` IST) alerts with rotating messages, *Never Miss Twice* recovery framing, interactive checklist popup, Web Audio chime, and optional Browser Notifications.
  - Built-in **Test Morning** & **Test 9 PM** preview buttons in Settings.
  - **2027 & Lifetime Journey** tracker.
- **Single / Dual / Triple Language Display (`EN` · `తెలుగు` · `हिन्दी`)**
  - Toggle 1, 2, or all 3 languages simultaneously anywhere in the app.
  - Includes 8 all-ages quick-add habit templates and daily motivational quotes in all 3 languages.
- **Ageless Responsive UI**
  - 3 themes: **Midnight Aurora**, **Sunrise Warm**, and **Ocean Breeze**.
  - **Standard / Large Easy-Read** text scale toggle.
  - Tailored layouts for Mobile, Tablet, and Desktop.
- **Growth Analytics & Privacy-Safe Friends Wall**
  - 26-week contribution heatmap with clickable day snapshots, 7-day bar chart, 30-day trend curve, category breakdown, and milestone badges.
  - Opt-in Friends Leaderboard sharing only aggregate streak counts & completion percentages (never private task titles or emails) + daily cheers (`👏`).
- **PWA Install + Android APK Setup**
  - Full Web App Manifest, PNG icons, and offline-ready Service Worker.
  - Includes `capacitor.config.json` and step-by-step instructions in `scripts/build-apk.md`. Drop a built APK at `public/downloads/never-break.apk` to enable direct download in the app.

## Quick Start

Requires **Node.js >= 22.5** (uses built-in `node:sqlite`, zero external runtime dependencies!).

```bash
# Optional: copy environment config (for PORT, COOKIE_SECURE, GOOGLE_CLIENT_ID)
cp .env.example .env

# Run the server
npm start

# Run syntax checks & automated test suite
npm run check
npm test
```

Open **http://localhost:3000**.

## Deployment (Important — Full-Stack App, Not Static!)

> **Why did you see `Request failed (404)`?**  
> Hosts like **GitHub Pages**, **Netlify Static**, or **Vercel Static** only serve `public/index.html` and do **not** run the Node.js `/api/*` backend.

Deploy this repo as a **Web Service (Docker / Node 24)** so login, SQLite database, streaks, and friends leaderboard all work:

- **Render (Free tier — Recommended):**  
  1. Go to [render.com](https://render.com) → **New → Web Service** (or **Blueprint** — `render.yaml` is included!).  
  2. Connect `Pandirichandu/never-break-todo`.  
  3. Runtime: **Docker** (uses `Dockerfile` with `node:24-alpine`).  
  4. Health check: `/api/health`. Deploy!  
  *(Note: Render's free tier resets container disk on redeploy — attach a Persistent Disk at `/app/data` on a paid plan for permanent cloud SQLite backups, or export JSON from Settings.)*
- **Railway:** Connect the GitHub repo — `railway.json` + `Dockerfile` are detected automatically. Attach a Volume at `/app/data` for persistent SQLite storage.
- **Any VPS / Docker:**
  ```bash
  docker build -t never-break .
  docker run -d -p 3000:3000 -v never-break-data:/app/data --name never-break never-break
  ```

## Environment Variables (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP server port |
| `HOST` | `0.0.0.0` | Listen host |
| `DB_PATH` | `./data/never-break.db` | SQLite database path |
| `COOKIE_SECURE` | `false` | Set `true` in HTTPS production |
| `GOOGLE_CLIENT_ID` | *(empty)* | Enable live Google Sign-In |
| `CORS_ORIGINS` | *(empty)* | Optional comma-separated origins for Capacitor builds |

## License

MIT
