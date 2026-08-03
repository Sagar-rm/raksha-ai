<div align="center">

# 🛡️ RAKSHA AI

### India's AI-Powered Disaster Prediction & Emergency Response Platform

[![FastAPI](https://img.shields.io/badge/FastAPI-0.111-009688?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)](https://reactjs.org)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=for-the-badge&logo=vite)](https://vitejs.dev)
[![TailwindCSS](https://img.shields.io/badge/Tailwind-3.x-38BDF8?style=for-the-badge&logo=tailwindcss)](https://tailwindcss.com)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python)](https://python.org)
[![Claude AI](https://img.shields.io/badge/Claude-AI-D97706?style=for-the-badge&logo=anthropic)](https://anthropic.com)

> **Predict · Protect · Survive**
>
> RAKSHA AI is a full-stack web platform that uses real-time weather data, USGS earthquake feeds, and Anthropic's Claude AI to predict disasters, assess risk across Indian regions, broadcast alerts in 14 Indian languages, and guide communities to safety.

</div>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Prerequisites](#-prerequisites)
- [Getting Started](#-getting-started)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Backend Setup](#2-backend-setup)
  - [3. Frontend Setup](#3-frontend-setup)
  - [4. Running the Application](#4-running-the-application)
- [Environment Variables](#-environment-variables)
- [API Reference](#-api-reference)
- [Pages & Features](#-pages--features)
- [Architecture](#-architecture)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🌐 Overview

RAKSHA AI is a disaster intelligence platform built specifically for India. It combines:

- **Real-time weather data** from OpenWeatherMap across Indian cities
- **Live earthquake data** from the USGS GeoJSON Earthquake Feed
- **AI-powered risk analysis** via Anthropic's Claude 3.5 Sonnet
- **14 Indian language support** including Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Odia, Assamese, Urdu, Kashmiri, and English
- **Community SOS system** for emergency alerts with geo-coordinates
- **Smart shelter finder** with AI-ranked recommendations
- **Family safety tracking** with group coordination
- **Offline-capable** design with graceful degradation on poor connections

---

## ✨ Features

| Feature | Description |
|---|---|
| 🔴 **ASTRA Engine** | AI risk assessment engine powered by Claude 3.5 Sonnet |
| 🗺️ **Risk Map** | Real-time India risk heatmap with disaster markers |
| 🆘 **SOS System** | One-tap emergency alert with GPS, injury level, and contact info |
| 🚨 **Evacuation Routes** | Smart route planning based on current disaster zones |
| 👨‍👩‍👧 **Family Safety** | Group coordination with real-time member tracking |
| ⚠️ **Alerts Center** | Live disaster alerts with severity levels and filters |
| 🏠 **Shelter Finder** | AI-recommended nearby shelters with capacity & facilities |
| 🎙️ **VANI** | Multilingual voice assistant for disaster communication |
| 🚑 **Rescue Dashboard** | Rescue team management and coordination panel |
| 📊 **Dashboard** | Full situational overview with risk meters and predictions |
| 📴 **Offline Banner** | Graceful offline detection with status indicator |
| 🌍 **14 Languages** | Switch UI language across all Indian languages |

---

## 🛠️ Tech Stack

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| React | 18 | UI Framework |
| Vite | 5.4 | Build tool & dev server |
| React Router DOM | 6 | Client-side routing |
| Tailwind CSS | 3.x | Utility-first styling |
| Zustand | 4 | Lightweight state management |
| Recharts | 2 | Data visualization & charts |
| Axios | 1 | HTTP client |

### Backend
| Technology | Version | Purpose |
|---|---|---|
| FastAPI | 0.111 | REST API framework |
| Uvicorn | 0.30 | ASGI web server |
| SQLAlchemy | 2.0 | ORM & database layer |
| PostgreSQL / SQLite | — | Database (Postgres recommended, SQLite fallback) |
| Anthropic SDK | 0.28 | Claude AI integration |
| httpx | 0.27 | Async HTTP client for external APIs |
| Pydantic | 2.7 | Request/response validation |
| python-jose | 3.3 | JWT authentication |
| passlib | 1.7 | Password hashing |

### External APIs
| API | Purpose |
|---|---|
| [OpenWeatherMap](https://openweathermap.org/api) | Real-time weather data for Indian cities |
| [USGS Earthquake Feed](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson) | Live global earthquake data |
| [Anthropic Claude](https://console.anthropic.com/) | AI risk analysis, VANI chatbot, disaster reports |

---

## 📁 Project Structure

```
raksha-ai/
├── backend/                    # FastAPI backend
│   ├── main.py                 # App entry point, router registration, CORS
│   ├── database.py             # SQLAlchemy engine, session, models init
│   ├── constants_data.py       # Static reference data (cities, disaster types)
│   ├── requirements.txt        # Python dependencies
│   ├── .env.example            # Environment variable template
│   ├── models/                 # SQLAlchemy ORM models
│   │   ├── user.py             # User account model
│   │   ├── sos_request.py      # SOS emergency request model
│   │   ├── alert.py            # Disaster alert model
│   │   ├── family_group.py     # Family safety group model
│   │   ├── shelter.py          # Shelter model
│   │   └── rescue_team.py      # Rescue team model
│   ├── routes/                 # API route handlers
│   │   ├── risk.py             # GET /api/risk — Risk assessment endpoints
│   │   ├── alerts.py           # GET/POST /api/alerts — Alert CRUD
│   │   ├── sos.py              # POST /api/sos — SOS submission & nearby query
│   │   ├── evacuate.py         # GET /api/evacuate — Evacuation route planning
│   │   ├── family.py           # GET/POST /api/family — Family group management
│   │   ├── rescue.py           # GET /api/rescue — Rescue team data
│   │   └── ai.py               # POST /api/ai — Claude AI endpoints (VANI, analysis)
│   └── services/               # Business logic & external API integrations
│       ├── weather_service.py  # OpenWeatherMap integration
│       ├── earthquake_service.py # USGS earthquake feed integration
│       ├── claude_service.py   # Anthropic Claude AI service (analysis, VANI)
│       ├── alert_service.py    # Alert generation and management
│       └── sos_service.py      # SOS request processing
│
└── frontend/                   # React frontend
    ├── index.html              # HTML entry point
    ├── vite.config.js          # Vite configuration
    ├── tailwind.config.js      # Tailwind CSS configuration
    ├── package.json            # Node dependencies
    └── src/
        ├── main.jsx            # React DOM entry point
        ├── App.jsx             # Root component, routing, global setup
        ├── index.css           # Global styles, design tokens, custom classes
        ├── store/
        │   └── useAppStore.js  # Zustand global state store
        ├── constants/
        │   └── languages.js    # 14 Indian language definitions
        ├── utils/
        │   ├── riskCalculator.js  # Risk scoring logic
        │   └── languageHelper.js  # Language translation helpers
        ├── services/
        │   ├── weatherService.js  # Weather API calls
        │   ├── disasterService.js # Disaster data fetching
        │   ├── sosService.js      # SOS request service
        │   └── aiService.js       # Claude AI frontend service
        ├── components/
        │   ├── Navbar/            # Top navigation bar (desktop + mobile drawer)
        │   ├── AlertBanner/       # Global critical alert ticker
        │   ├── AlertCard/         # Individual alert card component
        │   ├── RiskMeter/         # Animated circular risk gauge
        │   ├── JeevanScoreCard/   # Individual safety score card
        │   ├── PredictionChart/   # Recharts disaster trend chart
        │   ├── CrowdIntelFeed/    # Community-sourced intel feed
        │   ├── MapView/           # Interactive risk map component
        │   ├── SOSButton/         # One-tap SOS trigger button
        │   ├── LanguageSwitcher/  # 14-language dropdown switcher
        │   ├── LoadingScreen/     # ASTRA boot splash screen
        │   └── OfflineBanner/     # Network status indicator
        └── pages/
            ├── Home/              # Landing page — platform overview
            ├── Dashboard/         # Main situational awareness dashboard
            ├── Map/               # Full-screen interactive risk map
            ├── SOS/               # Emergency SOS submission form
            ├── Evacuate/          # Evacuation route planner
            ├── Family/            # Family group safety coordination
            ├── Alerts/            # Disaster alerts list & detail view
            ├── Shelters/          # Shelter finder with AI recommendations
            ├── Vani/              # Multilingual AI voice assistant
            ├── Rescue/            # Rescue team operations dashboard
            └── About/             # System info & technology overview
```

---

## ✅ Prerequisites

Make sure the following are installed on your system:

- **Node.js** v18+ (v20 recommended)
- **npm** v9+
- **Python** 3.10+
- **pip** (comes with Python)
- **Git**

> **Optional**: PostgreSQL 15+ for production database. The app runs with SQLite automatically when `DATABASE_URL` is not set.

---

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/raksha-ai.git
cd raksha-ai
```

---

### 2. Backend Setup

```bash
cd backend

# Create a Python virtual environment
python3 -m venv venv

# Activate the virtual environment
source venv/bin/activate          # Linux / macOS
# venv\Scripts\activate           # Windows

# Install Python dependencies
pip install -r requirements.txt

# Set up your environment variables
cp .env.example .env
# Edit .env and fill in your API keys (see Environment Variables section)
```

---

### 3. Frontend Setup

```bash
cd ../frontend

# Install Node dependencies
npm install
```

---

### 4. Running the Application

Open **two terminals** and run both servers:

**Terminal 1 — Backend (FastAPI)**
```bash
cd backend
source venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Frontend (Vite)**
```bash
cd frontend
npm run dev
# or: npx vite --host 0.0.0.0 --port 5173
```

| Service | URL |
|---|---|
| 🌐 Frontend | http://localhost:5173 |
| ⚙️ Backend API | http://localhost:8000 |
| 📚 Swagger API Docs | http://localhost:8000/docs |
| 🔍 ReDoc Docs | http://localhost:8000/redoc |

---

## 🔐 Environment Variables

Create a `.env` file inside the `backend/` directory by copying `.env.example`:

```bash
cp backend/.env.example backend/.env
```

Then fill in the values:

```env
# ===== Database =====
# PostgreSQL (recommended for production)
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/raksha_ai

# If DATABASE_URL is not set, the app automatically uses SQLite (raksha_ai.db)

# ===== Anthropic Claude AI =====
# Get your key at: https://console.anthropic.com/
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# ===== OpenWeatherMap =====
# Get your free key at: https://openweathermap.org/api
OPENWEATHER_API_KEY=your_openweather_api_key_here

# ===== App Settings =====
DEBUG=True
ENVIRONMENT=development
```

> **Note:** The app works without API keys — all external data endpoints fall back to realistic demo/mock data. API keys are only required for live weather data and real Claude AI responses.

---

## 📡 API Reference

All endpoints are prefixed with `/api`. Interactive documentation is available at [`/docs`](http://localhost:8000/docs).

### Risk Endpoints — `/api/risk`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/risk/map` | Get risk data for all monitored Indian regions |
| `GET` | `/api/risk/weather/{city}` | Get real-time weather & risk for a specific city |
| `GET` | `/api/risk/earthquakes` | Get recent earthquake data from USGS |

### Alerts Endpoints — `/api/alerts`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/alerts` | List all active disaster alerts |
| `POST` | `/api/alerts` | Create a new disaster alert |
| `GET` | `/api/alerts/{id}` | Get a specific alert by ID |

### SOS Endpoints — `/api/sos`

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/sos` | Submit an emergency SOS request |
| `GET` | `/api/sos/nearby` | Get nearby SOS requests (`?lat=&lng=`) |
| `GET` | `/api/sos/active` | List all active SOS requests |

### Evacuation Endpoints — `/api/evacuate`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/evacuate/routes` | Get recommended evacuation routes |
| `GET` | `/api/evacuate/shelters` | Get nearest safe shelters |

### Family Endpoints — `/api/family`

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/family/group` | Create a family safety group |
| `GET` | `/api/family/group/{id}` | Get family group details |
| `POST` | `/api/family/checkin` | Submit a member check-in |

### Rescue Endpoints — `/api/rescue`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/rescue/teams` | List available rescue teams |
| `GET` | `/api/rescue/stats` | Get rescue operation statistics |

### AI Endpoints — `/api/ai`

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/ai/analyze` | Run Claude AI disaster risk analysis for a region |
| `POST` | `/api/ai/vani` | Chat with VANI multilingual disaster assistant |
| `POST` | `/api/ai/report` | Generate AI-powered situation report |

---

## 📄 Pages & Features

| Route | Page | Key Features |
|---|---|---|
| `/` | **Home** | Platform overview, live stats counter, feature showcase |
| `/dashboard` | **Dashboard** | Risk meters, prediction charts, crowd intel feed, alert overview |
| `/map` | **Risk Map** | Interactive heatmap with disaster markers, filter controls, time replay |
| `/sos` | **SOS** | Emergency form with GPS auto-detect, injury level, emergency contacts |
| `/evacuate` | **Evacuate** | Route planner, shelter list, AI safety recommendations |
| `/family` | **Family** | Group creation, member check-in, group chat |
| `/alerts` | **Alerts** | Alert list with severity filters, detail view, AI analysis |
| `/shelters` | **Shelters** | Shelter search, capacity tracker, AI shelter ranker |
| `/vani` | **VANI** | Multilingual disaster chatbot with voice-friendly interface |
| `/rescue` | **Rescue** | Team roster, operation stats, resource management |
| `/about` | **About** | System architecture, tech stack, ASTRA engine info |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    USER BROWSER                         │
│                                                         │
│  React 18 + Vite 5 + Tailwind CSS + Zustand            │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐   │
│  │  Pages   │ │Components│ │ Services │ │  Store   │   │
│  │ (11 SPA) │ │ (12 reuse│ │(API calls│ │(Zustand) │   │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘   │
└────────────────────────┬────────────────────────────────┘
                         │ HTTP / REST
                         ▼
┌─────────────────────────────────────────────────────────┐
│              FastAPI BACKEND (port 8000)                │
│                                                         │
│  ┌──────────────────────────────────────────────────┐   │
│  │  Routers: risk · alerts · sos · evacuate         │   │
│  │           family · rescue · ai                   │   │
│  └────────────────────┬─────────────────────────────┘   │
│                       │                                 │
│  ┌────────────────────┼────────────────────────────┐    │
│  │    Services Layer  │                            │    │
│  │  ┌─────────────┐  ┌┴────────────┐  ┌────────┐  │    │
│  │  │  Weather    │  │  Claude AI  │  │  USGS  │  │    │
│  │  │  Service    │  │  Service    │  │  Feed  │  │    │
│  │  └─────────────┘  └────────────┘  └────────┘  │    │
│  └────────────────────────────────────────────────┘    │
│                                                         │
│  ┌──────────────────────────────────────────────────┐   │
│  │  SQLAlchemy ORM → PostgreSQL (or SQLite fallback)│   │
│  └──────────────────────────────────────────────────┘   │
└────────────────┬────────────────┬───────────────────────┘
                 │                │
    ┌────────────▼──┐    ┌────────▼──────────┐
    │  OpenWeather  │    │  Anthropic Claude  │
    │     Map API   │    │    3.5 Sonnet API  │
    └───────────────┘    └───────────────────┘
                 │
    ┌────────────▼──┐
    │  USGS Quake   │
    │   GeoJSON API │
    └───────────────┘
```

### State Management

The frontend uses **Zustand** (`src/store/useAppStore.js`) as the global state store. Key state slices:

- `activeAlerts` — live disaster alert list
- `astraStatus` — ASTRA AI engine online/confidence status
- `language` — currently selected UI language
- `isOnline` — network connectivity flag
- `riskData` — regional risk assessment data

### Database Models

| Model | Table | Purpose |
|---|---|---|
| `User` | `users` | Account management |
| `SOSRequest` | `sos_requests` | Emergency SOS submissions |
| `Alert` | `alerts` | Disaster alert records |
| `FamilyGroup` | `family_groups` | Family safety groups |
| `Shelter` | `shelters` | Registered shelter locations |
| `RescueTeam` | `rescue_teams` | Rescue team registry |

---

## 🤝 Contributing

1. **Fork** the repository
2. **Create** a feature branch: `git checkout -b feature/your-feature-name`
3. **Commit** your changes: `git commit -m "feat: add your feature"`
4. **Push** to the branch: `git push origin feature/your-feature-name`
5. **Open** a Pull Request

Please follow conventional commit messages (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`).

---

## 📜 License

This project is open-source and available under the [MIT License](LICENSE).

---


**Built with ❤️ for India's disaster resilience**

🛡️ **RAKSHA AI** — *Predict · Protect · Survive*

</div>
