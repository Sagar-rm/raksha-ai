# RAKSHA AI

India's AI-powered disaster prediction and emergency response platform.

**Predict · Protect · Survive**

RAKSHA AI is a full-stack web platform that uses real-time weather data, USGS earthquake feeds, and Anthropic's Claude AI to predict disasters, assess risk across Indian regions, broadcast alerts, and guide communities to safety.

---

## Key Features

| Feature | Description |
|---|---|
| **ASTRA Engine** | AI risk assessment powered by Claude 3.5 Sonnet |
| **Risk Map** | Interactive India risk heatmap with disaster markers |
| **SOS System** | One-tap emergency alert with GPS, injury level, contacts |
| **Evacuation Routes** | Route planning based on current disaster zones |
| **Family Safety** | Group coordination with member check-ins |
| **Alerts Center** | Live disaster alerts with severity filters |
| **Shelter Finder** | AI-recommended nearby shelters with capacity & facilities |
| **VANI Assistant** | Multilingual AI disaster assistant (14 Indian languages) |
| **Rescue Dashboard** | Team management and coordination panel |
| **Dashboard** | Situational overview with risk meters and predictions |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router 6, Tailwind CSS 3, Zustand, Axios, Leaflet |
| **Backend** | FastAPI 0.111, Uvicorn, SQLAlchemy 2.0, Pydantic 2, python-jose, passlib |
| **Database** | PostgreSQL (production) / SQLite (development fallback) |
| **AI** | Anthropic Claude 3.5 Sonnet via Anthropic SDK |
| **External APIs** | OpenWeatherMap (weather), USGS GeoJSON (earthquakes), OSM/OSRM (routing) |
| **Auth** | JWT (HS256), bcrypt password hashing, role-based access (citizen/responder/admin) |

---

## Dashboards

| Dashboard | Role | Key Capabilities |
|---|---|---|
| **Citizen Dashboard** | Citizen | SOS submission, alert viewing, shelter finder, family safety, VANI chat |
| **Responder Dashboard** | Responder | SOS queue, claim/acknowledge/assign, team status updates, real-time queue SSE |
| **Admin Dashboard** | Admin | User management, audit logs, system stats, user role management |

---

## Project Structure (Summary)

```
raksha-ai/
├── backend/                    # FastAPI backend
│   ├── main.py                 # App entry, router registration, CORS
│   ├── database.py             # SQLAlchemy engine, session, migrations
│   ├── routes/                 # API routers (risk, alerts, sos, evacuate, family, rescue, ai, auth, admin)
│   ├── models/                 # SQLAlchemy models (User, SOSRequest, Alert, Shelter, RescueTeam, etc.)
│   ├── services/               # External integrations (weather, earthquake, claude, alert, sos)
│   ├── requirements.txt
│   └── .env.example
├── frontend/                    # React + Vite frontend
│   ├── src/
│   │   ├── pages/              # 11 SPA pages (Home, Dashboard, Map, SOS, etc.)
│   │   ├── components/         # Reusable components (MapView, RiskMeter, SOSButton, etc.)
│   │   ├── services/           # API clients (api, authService, alertService, etc.)
│   │   ├── store/              # Zustand global state
│   │   └── components/MapView/ # Interactive map component (Leaflet)
│   └── package.json
└── README.md
```

---

## Prerequisites

- Node.js 18+ (v20 recommended)
- npm 9+
- Python 3.10+
- pip
- Git

Optional: PostgreSQL 15+ for production (SQLite used automatically if `DATABASE_URL` not set)

---

## Setup

### 1. Clone

```bash
git clone <repository-url>
cd raksha-ai
```

### 2. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Linux/macOS
# venv\Scripts\activate           # Windows
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your keys (see below)
```

### 3. Frontend

```bash
cd ../frontend
npm install
```

### 4. Run (Two Terminals)

**Terminal 1 — Backend**
```bash
cd backend
source venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Frontend**
```bash
cd frontend
npm run dev
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| Swagger Docs | http://localhost:8000/docs |

---

## Environment Variables

Create `backend/.env` from `backend/.env.example`:

```env
# Database (PostgreSQL recommended for production; SQLite fallback if unset)
DATABASE_URL=postgresql://postgres:password@localhost:5432/raksha_ai

# Anthropic Claude AI (get key at https://console.anthropic.com/)
ANTHROPIC_API_KEY=your_anthropic_key

# OpenWeatherMap (get key at https://openweathermap.org/api)
OPENWEATHER_API_KEY=your_openweather_key

# App Settings
DEBUG=True
ENVIRONMENT=development
SECRET_KEY=your_strong_secret_key_here
```

> **Note:** The app works without API keys — all external data falls back to demo/mock data. Keys are only needed for live weather data and real Claude AI responses.

---

## Map Tiles

The map uses **OpenStreetMap standard tiles** as the primary provider:
- `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`
- Attribution: `© OpenStreetMap contributors`

If OSM tiles fail, it automatically falls back to **CARTO Dark Matter**:
- `https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png`
- Attribution: `© OpenStreetMap contributors & © CARTO`

**No API keys required** for either provider.

---

## VANI AI

VANI is the multilingual disaster assistant (14 Indian languages).

- **With `ANTHROPIC_API_KEY`**: Real Claude 3.5 Sonnet responses via `/api/ai/vani`
- **Without API key**: Guided demo fallback responses clearly labeled "Demo Fallback"
- Frontend displays "Demo Fallback" badge and limitations banner when API key is absent
- Supports 14 Indian languages (English, Hindi, Bengali, Tamil, Telugu, etc.)

---

## Testing

**Backend**
```bash
cd backend
source venv/bin/activate
python -m pytest tests/ -v
```

**Frontend**
```bash
cd frontend
npm run build     # production build check
npm run lint      # lint check
npm run dev       # dev server
```

---

## Security

**Never commit:**
- `.env` files
- API keys (Anthropic, OpenWeatherMap, etc.)
- `SECRET_KEY`
- Database files (`.db`, `.sqlite`)
- Credentials or JWT tokens

**Production Checklist:**
- Use strong `SECRET_KEY` (never the default)
- Set `ENVIRONMENT=production`
- Use PostgreSQL (`DATABASE_URL`) instead of SQLite
- Run behind HTTPS
- Restrict `ALLOWED_ORIGINS` to your frontend domain

---

## License

MIT License — see `LICENSE` file.

---

**RAKSHA AI** — *Predict · Protect · Survive*