# 🟢 Sentinel — Distributed Uptime Monitor

A full-stack uptime monitoring app (think UptimeRobot / Pingdom) that checks your websites on a schedule, tracks response times, detects downtime without false alarms, and shows everything on a live dashboard.

Built as a learning / portfolio project — but the architecture is the real thing: a distributed check pipeline with a job queue, multiple workers, and Redis locks.

## Features

- **Per-user monitors** — JWT auth (signup/login), every user sees only their own monitors
- **Distributed checking** — a scheduler enqueues jobs into Redis (BullMQ); independent workers pick them up, so you can run as many workers as you want
- **No duplicate checks** — Redis locks (`SET NX PX`) guarantee only one worker checks a monitor at a time
- **No false alarms (flapping detection)** — a monitor is only marked DOWN after N consecutive failures (`failureThreshold`), not on a single blip
- **Per-monitor intervals** — each monitor is checked on its own schedule (30s, 60s, 5min...), tracked in the DB so scheduler restarts don't reset timing
- **Incidents** — every downtime period is recorded with start time, duration, and cause
- **Real uptime numbers** — 24h / 7d / 30d uptime computed from raw check history
- **Live dashboard** — React frontend with response-time charts (Recharts), incident timeline, and 30s auto-refresh — no manual reloading

## Architecture

```
                   reads due monitors & updates lastEnqueuedAt
  ┌──────────────────────┐◀───────────────────────────────────────┐
  │ Scheduler            │                                        ▼
  │ (scheduler-queue.js) │                                ┌──────────────┐
  └──────────┬───────────┘                                │   MongoDB    │
             │ enqueues { monitorId, scheduledAt } (10s)  │              │
             ▼                                            │ • users      │
  ┌──────────────────────┐                                │ • monitors   │
  │ Redis                │                                │ • checks     │
  │ • BullMQ ("checks")  │                                │ • incidents  │
  │ • lock:<monitorId>   │◀── SET NX PX / Lua DEL ─┐      └──────▲───▲───┘
  └──────────┬───────────┘                         │             │   │
             │ pops jobs (WORKER_CONCURRENCY)      │             │   │ reads/writes
             ▼                                     │             │   │
  ┌────────────────────────────────────────────────┴──┐          │   │
  │ Workers (worker.js × N)                           │──────────┘   │
  │ • WORKER_ID, WORKER_REGION, LOCK_TTL_MS           │              │
  └──────────────────────────┬────────────────────────┘              │
                             │ HTTP(S) probe (axios)                 │ queries
                             ▼                                       │
                    ┌─────────────────┐                              │
                    │  Target URLs    │                              │
                    └─────────────────┘                              │
                                                                     │
  ┌──────────────────────┐   REST + JWT (:4000)   ┌──────────────────┴───┐
  │ Dashboard            │───────────────────────▶│ Express API          │
  │ (React + Vite :5173) │◀───────────────────────│ (server.js)          │
  └──────────────────────┘                        └──────────────────────┘
```

Four independent processes work together:

1. **Scheduler (`scheduler-queue.js`)** — Polls MongoDB every 10s for active monitors whose `intervalSeconds` has elapsed since `lastEnqueuedAt`, pushes `{ monitorId, scheduledAt }` jobs into the BullMQ `checks` queue in Redis, and updates `lastEnqueuedAt` in MongoDB.
2. **Workers (`worker.js`)** — Consume jobs from BullMQ (`WORKER_CONCURRENCY`). Before running a check, a worker acquires `lock:<monitorId>` in Redis with a unique `${WORKER_ID}:${uuid}` token (`SET NX PX LOCK_TTL_MS`), probes the target URL with `axios`, saves the `Check` document (including `region`, `workerId`, `scheduledAt`, `startedAt`, and `responseMs`) plus `Monitor`/`Incident` updates in MongoDB, and releases its lock in `finally` using an atomic Lua compare-and-delete script.
3. **API Server (`server.js`)** — Serves the Express REST API on `:4000` (health check, JWT auth, and user-scoped monitor, uptime, check, and incident endpoints) backed by MongoDB.
4. **Dashboard (`dashboard/`)** — React + Vite + Tailwind app on `:5173` that talks to the Express API over HTTP + Bearer JWT and refreshes every 30s to display uptime windows, response-time charts, recent checks (with region, worker, and queue wait), and incidents.

**Why a queue instead of a single loop?** It decouples *deciding* what is due from *running* the HTTP check. The scheduler stays lightweight, check capacity scales horizontally by adding workers (across regions via `WORKER_REGION`), and token-verified Redis locks ensure concurrent workers never duplicate a check or delete another worker's lock.

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, Recharts |
| API | Node.js, Express 5, JWT (jsonwebtoken), bcryptjs |
| Jobs | BullMQ + Redis (ioredis) |
| Database | MongoDB (Mongoose) |

## Getting started

**Prerequisites:** Node 20+, a MongoDB database, a Redis instance (e.g. Redis Cloud free tier — set eviction policy to `noeviction` for BullMQ).

```bash
# 1. clone & install
git clone <repo-url>
cd uptime-monitor
npm install
cd dashboard && npm install && cd ..

# 2. configure — create .env in the repo root:
#    MONGO_URI=mongodb+srv://...
#    REDIS_URL=redis://...
#    JWT_SECRET=any-long-random-string
#    PORT=4000

# 3. run everything (API + worker + scheduler + frontend) in one command
npm run dev
```

Open http://localhost:5173, create an account, and add your first monitor.

Individual processes, if you want them in separate terminals:

```bash
npm run api        # Express API on :4000
npm run worker     # check worker (run multiple for distributed checking!)
npm run scheduler  # enqueues due checks every 10s
npm run web        # Vite dev server on :5173
```

## API overview

All `/monitors` routes require `Authorization: Bearer <token>`.

| Method | Route | What it does |
|---|---|---|
| POST | `/auth/signup` | create account → returns JWT |
| POST | `/auth/login` | login → returns JWT |
| GET | `/monitors` | your monitors |
| POST | `/monitors` | add monitor `{ name, url, intervalSeconds, alertEmail }` |
| DELETE | `/monitors/:id` | delete monitor + its checks & incidents |
| GET | `/monitors/:id/uptime` | `{ uptime24h, uptime7d, uptime30d }` |
| GET | `/monitors/:id/checks` | last 50 checks (response times) |
| GET | `/monitors/:id/incidents` | downtime history |

## Project structure

```
├── server.js            # Express API entry
├── scheduler-queue.js   # enqueues due checks (per-monitor intervals)
├── worker.js            # picks up jobs, runs HTTP checks, Redis locks
├── models/              # Mongoose schemas: User, Monitor, Check, Incident
├── routes/              # auth.js, monitors.js (JWT-protected, per-user scoped)
├── middleware/          # JWT auth guard
├── services/            # checker, uptime calculation, alerting
├── queue/               # BullMQ queue + Redis connection
└── dashboard/           # React frontend
    └── src/
        ├── pages/       # Landing, Login, Signup, Dashboard, MonitorDetail
        ├── components/  # Navbar, MonitorCard, ResponseChart, ...
        └── services/    # api.js — all backend calls in one place
```

## Things I'd add next

- Email alerts on downtime (alert email is already collected per monitor)
- Pause/resume and edit monitors from the UI (`isPaused` already exists in the model)
- Public status pages per user
- httpOnly-cookie sessions instead of localStorage tokens
- Deploy: API + workers on a VPS/Render, frontend on Vercel

---

Built by **Harsh Singh** while learning full-stack development — the comments in the code are intentionally beginner-friendly.
