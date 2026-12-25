# RAKSHA AI

India's AI-powered disaster prediction and emergency response platform.

**Predict · Protect · Survive**

RAKSHA AI is a full-stack web platform that uses real-time weather data, USGS earthquake feeds, official NDMA SACHET warnings, and Google Gemini AI to assess risk across Indian regions, broadcast alerts, and guide communities to safety.

---

## Key Features

| Feature | Description |
|---|---|
| **VANI Assistant** | Multilingual AI disaster assistant powered by Google Gemini (22 scheduled Indian languages + English) |
| **Risk Map** | Interactive risk map with disaster markers, USGS earthquakes, and Jeevan risk score overlay |
| **SOS System** | One-tap emergency alert with confirmed GPS location, injury level, and contacts |
| **Evacuation Routes** | OSRM road-route planning to nearby shelters with active-alert hazard warnings |
| **Family Safety** | Group coordination with member check-ins and consent-based location sharing |
| **Alerts Center** | Live disaster alerts (admin + official NDMA SACHET CAP) with severity filters |
| **Shelter Finder** | Nearby open shelters with capacity, occupancy, facilities, and contact |
| **Rescue Dashboard** | Responder team management, SOS claim/assign, real-time GPS tracking |
| **Admin Dashboard** | User approval/rejection, alert CRUD, official warning sync, audit logs |
| **Dashboard** | Situational overview with weather, flood, USGS, and Jeevan risk score |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 5, React Router 7, Tailwind CSS, Zustand, Axios, Leaflet |
| **Backend** | FastAPI 0.111, Uvicorn, SQLAlchemy 2.0, Pydantic 2, python-jose, passlib |
| **Database** | PostgreSQL (production) / SQLite (development) |
| **Cache / Rate limiting** | Redis (production); in-memory fallback (development) |
| **AI** | Google Gemini Developer API (`gemini-3.1-flash-lite`, optional free-tier project, unverified) |
| **External APIs** | Open-Meteo (weather & flood), USGS GeoJSON (earthquakes), OSRM (routing), NDMA SACHET (official CAP warnings) |
| **Auth** | JWT (HS256), bcrypt password hashing, role-based access (citizen/responder/admin) |

---

## Project Structure (Summary)

```
raksha-ai/
├── backend/                    # FastAPI backend
│   ├── main.py                 # App entry, router registration, CORS, TrustedHost
│   ├── database.py             # SQLAlchemy engine, session
│   ├── alembic/                # Database migrations
│   ├── routes/                 # API routers (ai, alerts, auth, evacuate, family, rescue, risk, sos, updates, notifications)
│   ├── models/                 # SQLAlchemy models
│   ├── services/               # External integrations (gemini, weather, flood, earthquake, jeevan, official_warnings, tracking, notification)
│   ├── requirements.txt
│   ├── .env.example            # Copy to .env and fill in values
│   └── raksha_ai.db            # SQLite dev database (gitignored)
├── frontend/                    # React + Vite frontend
│   ├── src/
│   │   ├── pages/              # SPA pages (Home, Dashboard, Map, SOS, Evacuate, VANI, etc.)
│   │   ├── components/         # Reusable components (MapView, LocationPicker, Navbar, etc.)
│   │   ├── services/           # API clients
│   │   ├── store/              # Zustand global state
│   │   └── utils/              # location, apiBase, riskCalculator, latlng helpers
│   ├── tests/                  # Browser verification harnesses (checklist-browser.cjs, sos-browser.cjs)
│   └── package.json
├── docker-compose.yml          # PostgreSQL + Redis + backend + frontend
├── .gitignore
└── README.md
```

---

## Prerequisites

- Node.js 18+ (v20 recommended)
- npm 9+
- Python 3.10+
- pip
- Git

Optional for production: PostgreSQL 15+ and Redis 7+ (or use `docker compose`).

---

## Local Startup (Two Terminals)

### Terminal 1 — Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Linux/macOS
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env with your values (see Environment Variables below)
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### Terminal 2 — Frontend

```bash
cd frontend
npm install
cp .env.example .env   # optional; VITE_API_URL defaults to http://localhost:8000
npm run dev
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| Swagger Docs | http://localhost:8000/docs |

### Run tests

```bash
# Backend
cd backend && source venv/bin/activate && python -m pytest tests/ -q

# Frontend
cd frontend && npm run test -- --run && npm run lint && npm run build
```

---

## Docker Compose Startup (PostgreSQL + Redis)

Builds and runs all four services: PostgreSQL, Redis, backend, frontend.

```bash
# From repository root
cp backend/.env.example backend/.env   # if .env does not exist
# Edit backend/.env: set DATABASE_URL to the postgres service, REDIS_URL,
# GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FREE_TIER_CONFIRMED, ALLOWED_HOSTS, SECRET_KEY

docker compose up -d --build
```

| Service | Container | Host port |
|---|---|---|
| Backend API | raksha-backend | 8001 (mapped from 8000) |
| Frontend | raksha-frontend | 5174 (mapped from 80) |
| PostgreSQL | raksha-db | 5433 (mapped from 5432) |
| Redis | raksha-redis | 6380 (mapped from 6379) |

```bash
docker compose logs --tail=50 raksha-backend   # view backend logs
curl http://localhost:8001/health               # should return {"status":"healthy"}
docker compose down                          # stop containers (preserves volumes)
```

> Host ports are mapped to non-default values (8001, 5174, 5433, 6380) to avoid conflicts with locally running services. Adjust `docker-compose.yml` if you prefer the default ports.

---

## Environment Variables

Create `backend/.env` from `backend/.env.example`. Never commit real keys.

```env
# Environment: development | testing | production
ENVIRONMENT=development

# Secret key for JWT signing (REQUIRED in production)
SECRET_KEY=your-generated-secret-key-here

# Database URL (SQLite default for development; PostgreSQL for production)
DATABASE_URL=sqlite:///./raksha_ai.db

# Redis URL for rate limiting (REQUIRED in production; used by docker compose)
REDIS_URL=redis://localhost:6379/0

# JWT access token expiration in minutes (default: 1440 = 24 hours)
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# Frontend URL for CORS
FRONTEND_URL=http://localhost:5173

# Allowed CORS origins (comma-separated)
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:5174

# Trusted hosts in production (comma-separated). Required when ENVIRONMENT=production.
ALLOWED_HOSTS=localhost,127.0.0.1

# Google Gemini Developer API (server only; set in backend/.env, never commit)
# Get a key at https://aistudio.google.com/
GEMINI_API_KEY=your-google-gemini-api-key
GEMINI_MODEL=gemini-3.1-flash-lite
# Set true ONLY for a verified free-tier Google AI project with billing disabled.
# Confirm billing separately — absence of billing errors does not prove free-tier status.
GEMINI_FREE_TIER_CONFIRMED=false

# NDMA SACHET official CAP warning feed (free, keyless; admin sync is manual)
OFFICIAL_WARNINGS_FEED_URL=https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml
OFFICIAL_WARNINGS_MAX_ITEMS=8
OFFICIAL_WARNINGS_TIMEOUT_SECONDS=20

# OSRM Routing (optional - defaults to public instance)
OSRM_BASE_URL=https://router.project-osrm.org

# Optional: Twilio SMS / FCM Push (not configured by default; delivery unavailable without credentials)
# TWILIO_ACCOUNT_SID=...
# TWILIO_AUTH_TOKEN=...
# TWILIO_FROM_NUMBER=+1...
# FCM_SERVER_KEY=...
```

> Without `GEMINI_API_KEY`, VANI returns an honest HTTP 503 instead of fabricated advice. Set `GEMINI_FREE_TIER_CONFIRMED=true` only after you have separately confirmed your Google AI project is on the free tier with billing disabled.

---

## Architecture

- **Backend (FastAPI)** exposes REST APIs under `/api/` and an authenticated SSE stream at `/api/auth/events` for cross-dashboard real-time synchronization.
- **Frontend (React/Vite)** is a single-page app using Zustand for global state and Leaflet for maps.
- **Synchronization**: `backend/routes/updates.py` emits database-snapshot invalidations every 3s over authenticated SSE, with a 15s/60s polling fallback. The frontend hook `useUpdates.js` consumes these and refreshes authorized dashboards automatically.
- **GPS/location**: `frontend/src/components/LocationPicker.jsx` is shared by SOS and Evacuate. Responder `watchPosition` tracking is separate. GPS fixes expire after 5 minutes (stale). No coordinates are ever fabricated.
- **AI**: VANI calls Google Gemini server-side. The client sends only optional coordinates; context is built server-side from authoritative backend data. Responses are labeled with provider/model and distinguished from official warnings.
- **Official warnings**: Admin-triggered `POST /api/alerts/official/sync` ingests the free, keyless NDMA SACHET CAP feed, deduplicates with a `[SACHET:<id>]` marker, and writes audit entries.

---

## Security

**Never commit:**
- `.env` files
- API keys (Gemini, OpenWeatherMap, Twilio, FCM, etc.)
- `SECRET_KEY`
- Database files (`.db`, `.sqlite`, `.db.backup*`)
- Credentials or JWT tokens

**Production Checklist:**
- Use a strong `SECRET_KEY` (never the default)
- Set `ENVIRONMENT=production` and `ALLOWED_HOSTS`
- Use PostgreSQL (`DATABASE_URL`) instead of SQLite
- Configure `REDIS_URL` (rate limiter fails fast in production without Redis)
- Run behind HTTPS
- Restrict `ALLOWED_ORIGINS` to your frontend domain
- Confirm Google AI free-tier billing separately before setting `GEMINI_FREE_TIER_CONFIRMED=true`

---

## Known Limitations

- **Live VANI generation** requires a real `GEMINI_API_KEY` and a verified free-tier Google AI project (billing disabled). Without a key the app returns HTTP 503 honestly.
- **Physical device GPS** was verified with Chrome geolocation emulation only; real phone permission prompts, background tracking, and hardware accuracy were not tested. See the physical GPS testing procedure below.
- **No real dispatch, SMS, or push delivery.** Twilio/FCM credentials are not configured; no messages were sent and no emergency services were contacted.
- **Production deployment** beyond `docker compose` (reverse proxy, TLS, production COS tuning) was not tested.
- **Official warning sync** is manual (Admin button); no scheduler exists. Coverage depends on the public NDMA SACHET feed.
- **Route blocking** (`POST /api/evacuate/route/{route_id}/block`) returns an honest HTTP 501; no UI calls it.
- **Static reference data** (shelters, helplines) is reference data, not verified live operational data.

---

## Physical Mobile GPS Testing Procedure (Owner)

The GPS pipeline was verified with Chrome geolocation emulation. To validate on a physical Android/iOS device:

**Prerequisites**
- Serve the frontend over HTTPS (geolocation requires a secure context; `localhost` is also treated as secure).
- Enable device GPS with a clear view of the sky (outdoors, away from tall buildings).

**Steps**
1. Open Raksha AI and sign in as a citizen.
2. Go to **SOS**. Press and hold the SOS button for 2 seconds. The app acquires a GPS fix (high accuracy, 10 s timeout) before submitting — confirm the "Confirm Emergency SOS?" dialog shows coordinates and accuracy (e.g. ±9 m).
3. Send the SOS. On the active SOS screen, confirm the citizen's map marker matches the device's actual position and that accuracy/timestamp update as the device moves.
4. Sign in as a responder on a second device (approve the responder account via Admin first), go to **Rescue**, and start GPS tracking. Confirm the responder's location appears on the citizen's SOS screen and updates as the responder moves.
5. Test denial/retry: revoke location permission in device/browser settings, attempt SOS, confirm a clear denial message and a retry path. Re-grant permission and confirm GPS re-acquisition works.
6. Test staleness: leave the app in the background for over 5 minutes, return, and confirm the location is flagged stale and not used for a new SOS until re-acquired.
7. Resolve the SOS ("I am safe — Cancel SOS") and confirm tracking stops and the responder's marker is removed.

**Expected behavior**
- A fix is acquired before SOS submission; manual/stored selections are retained when a confirmed location already exists.
- GPS fixes expire after 5 minutes (stale).
- Continuous responder tracking updates every ~5 s while tracking is active.
- Permission denial shows a clear message and does not fabricate coordinates.
- No coordinates are ever substituted or simulated.

---

## Database Migrations

Alembic manages schema migrations under `backend/alembic/`.

```bash
cd backend
source venv/bin/activate
alembic current          # show current revision
alembic upgrade head     # apply pending migrations
```

- The original `backend/raksha_ai.db` is at revision `f106d4e33577`.
- Migration `a1b2c3d4e5f6` adds the `family_messages` table and is idempotent (skips if already present).
- A pre-migration backup was taken at `/home/panther/raksha-ai-db-backups/raksha_ai.db.backup-20261225-114746.sqlite` (SHA256 verified, integrity check `ok`).
- **Do not migrate the original database without explicit owner approval.**

---

## License

MIT License — see `LICENSE` file.

---

**RAKSHA AI** — *Predict · Protect · Survive*
