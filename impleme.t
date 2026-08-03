# RAKSHA AI — Complete Implementation Plan

## Current State Assessment

The repository has basic scaffolding in place:
- **Frontend**: Vite + React 19 with Tailwind CSS 3, Leaflet, React Router, Axios installed. Currently shows the default Vite boilerplate.
- **Backend**: Empty `models/`, `routes/`, `services/` directories with `requirements.txt` listing FastAPI, SQLAlchemy, Anthropic, etc. No `main.py` entry point yet.
- **Design tokens**: Tailwind config has RAKSHA colors (`raksha-bg`, `raksha-card`, `raksha-red`, etc.) and fonts (Rajdhani, Space Mono) already defined.

**Everything below needs to be built from scratch.**

---

## User Review Required

> [!IMPORTANT]
> **API Keys**: The backend requires API keys for **Anthropic (Claude)** and **OpenWeatherMap**. Do you already have these? I'll set up `.env` files expecting `ANTHROPIC_API_KEY` and `OPENWEATHER_API_KEY`. Without them, the AI features and weather data will use mock/fallback data.

> [!IMPORTANT]
> **Database**: The spec calls for PostgreSQL via Supabase. For local development, I'll make the backend work with **SQLite by default** (zero setup) and make PostgreSQL optional via a `DATABASE_URL` env var. This lets you develop and demo immediately. Is that acceptable?

> [!WARNING]
> **Scope Management**: This is a ~15,000+ line project with 100+ files. I recommend building it in **6 phases** with a working, demo-able app after each phase. Should I build Phase 1 + 2 + 3 first (foundation + backend + core frontend — gives you a working dashboard in ~60 files) and pause for review before continuing?

---

## Open Questions

1. **Missing packages**: `recharts` and `zustand` are listed in the spec but not in `package.json`. I'll install them. The backend also needs a `main.py` entry point — I'll create one.
2. **Tailwind version**: You're on Tailwind v3 with PostCSS. The spec asks for Tailwind — I'll continue using v3 since it's already configured.
3. **Redis**: The spec mentions Redis for caching. For simplicity and local dev, I'll use **in-memory caching** in the backend (Python dict with TTL) and note where Redis would slot in for production. Acceptable?
4. **Do you want the backend to actually call Claude API** during development? Or should I build it with a mock mode that returns realistic hardcoded AI responses? (Mock mode lets you demo without burning API credits.)

---

## Proposed Changes

I'll organize work into 6 phases. Each produces a working, demo-able state.

---

### Phase 1 — Foundation & Design System

Set up routing, global styles, layout shell, and design system. After this phase, the app loads with the dark theme, navbar, and page routing.

#### [MODIFY] [index.html](file:///home/panther/Projects/raksha-ai/frontend/index.html)
- Add Google Fonts (Rajdhani, Space Mono, Inter)
- Update title to "RAKSHA AI — Predict. Protect. Survive."
- Add meta description and favicon reference

#### [MODIFY] [index.css](file:///home/panther/Projects/raksha-ai/frontend/src/index.css)
- Replace Vite boilerplate with RAKSHA dark theme base styles
- CSS custom properties matching the design system colors
- Scrollbar styling, glassmorphism utilities, pulse animations
- Leaflet map container overrides

#### [DELETE] [App.css](file:///home/panther/Projects/raksha-ai/frontend/src/App.css)
- Remove Vite boilerplate styles entirely

#### [MODIFY] [tailwind.config.js](file:///home/panther/Projects/raksha-ai/frontend/tailwind.config.js)
- Add `Inter` to font family
- Add `raksha-card-light: '#111928'` color
- Add custom animation keyframes (pulse-red, fade-in, slide-up, count-up)
- Add backdrop-blur utilities

#### [MODIFY] [main.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/main.jsx)
- Wrap App in `BrowserRouter` from react-router-dom

#### [MODIFY] [App.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/App.jsx)
- Replace boilerplate with route definitions for all 11 pages
- Import and render Navbar, AlertBanner, page components
- Set up layout structure (navbar + content area)

#### [NEW] [Navbar.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/Navbar/Navbar.jsx)
- RAKSHA AI logo with pulsing red dot
- Navigation links: Dashboard, Map, SOS, Evacuate, Family, Alerts, Shelters, VANI, About
- Active disaster count badge
- Language switcher dropdown
- ASTRA ONLINE status indicator
- Mobile responsive hamburger menu

#### [NEW] [AlertBanner.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/AlertBanner/AlertBanner.jsx)
- Thin red/amber bar at page top for active critical alerts
- Auto-shows when critical alert exists in app store
- "View Details" link to Alerts page

#### [NEW] [LoadingScreen.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/LoadingScreen/LoadingScreen.jsx)
- RAKSHA branded loading with scanning animation
- Shield/radar animation effect

#### [NEW] [LanguageSwitcher.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/LanguageSwitcher/LanguageSwitcher.jsx)
- Dropdown with 14 Indian languages in native script
- Updates app store language preference

#### [NEW] [useAppStore.js](file:///home/panther/Projects/raksha-ai/frontend/src/store/useAppStore.js)
- Zustand store with: `activeAlerts`, `userLocation`, `language`, `jeevanScore`, `isOnline`, `familyGroup`, `sosStatus`
- Actions for updating each state slice

#### [NEW] [constants/disasterTypes.js](file:///home/panther/Projects/raksha-ai/frontend/src/constants/disasterTypes.js)
- Flood, Cyclone, Earthquake, Heatwave, Landslide definitions
- Each with: id, name, icon, color, description

#### [NEW] [constants/shelters.js](file:///home/panther/Projects/raksha-ai/frontend/src/constants/shelters.js)
- 30+ real Indian shelter locations (schools, community centers)
- Lat/lng, capacity, facilities, contact info

#### [NEW] [constants/languages.js](file:///home/panther/Projects/raksha-ai/frontend/src/constants/languages.js)
- 14 language definitions with native script, code, flag emoji

---

### Phase 2 — Backend API

Build the full FastAPI backend with all endpoints, services, and models. After this phase, all APIs are testable via Postman/browser.

#### [NEW] [main.py](file:///home/panther/Projects/raksha-ai/backend/main.py)
- FastAPI app with CORS middleware
- Include all routers
- Startup event to init DB
- Health check endpoint

#### [NEW] [database.py](file:///home/panther/Projects/raksha-ai/backend/database.py)
- SQLAlchemy engine (SQLite default, PostgreSQL via `DATABASE_URL` env var)
- Session factory, Base class
- `init_db()` function to create tables + seed shelter data

#### [NEW] [config.py](file:///home/panther/Projects/raksha-ai/backend/config.py)
- Pydantic Settings class loading from `.env`
- All API keys, DB URL, cache TTL settings

#### Backend Models (6 files):

#### [NEW] [models/user.py](file:///home/panther/Projects/raksha-ai/backend/models/user.py)
- `User` table: id, phone, name, language, lat, lng, family_group_id, created_at

#### [NEW] [models/sos_request.py](file:///home/panther/Projects/raksha-ai/backend/models/sos_request.py)
- `SOSRequest` table: id, user_id, lat, lng, message, status, assigned_team_id, created_at, resolved_at

#### [NEW] [models/alert.py](file:///home/panther/Projects/raksha-ai/backend/models/alert.py)
- `Alert` table: id, disaster_type, severity, location_name, lat, lng, onset_time, description, status, source, created_at

#### [NEW] [models/family_group.py](file:///home/panther/Projects/raksha-ai/backend/models/family_group.py)
- `FamilyGroup` + `FamilyMember` tables with join code, status tracking

#### [NEW] [models/shelter.py](file:///home/panther/Projects/raksha-ai/backend/models/shelter.py)
- `Shelter` table: id, name, address, lat, lng, capacity, occupancy, facilities, contact, status

#### [NEW] [models/rescue_team.py](file:///home/panther/Projects/raksha-ai/backend/models/rescue_team.py)
- `RescueTeam` table: id, name, agency, members, lat, lng, status, current_task

#### [NEW] [models/__init__.py](file:///home/panther/Projects/raksha-ai/backend/models/__init__.py)
- Export all models for easy import

#### Backend Services (4 files):

#### [NEW] [services/weather_service.py](file:///home/panther/Projects/raksha-ai/backend/services/weather_service.py)
- `get_weather(lat, lng)` — calls OpenWeatherMap API
- `get_weather_alerts(lat, lng)` — fetches active weather warnings
- Fallback mock data when API key missing

#### [NEW] [services/claude_service.py](file:///home/panther/Projects/raksha-ai/backend/services/claude_service.py)
- `calculate_risk_score(weather_data, location)` — returns Jeevan Score 0-100
- `generate_situation_report(alert_data, weather_data)` — returns AI briefing
- `get_shelter_recommendation(user_context, shelters)` — picks best shelter
- `optimize_team_assignments(sos_list, teams)` — suggests assignments
- `vani_respond(message, language, context)` — multilingual AI chat
- All functions have mock fallback mode

#### [NEW] [services/earthquake_service.py](file:///home/panther/Projects/raksha-ai/backend/services/earthquake_service.py)
- `get_recent_earthquakes()` — fetches from USGS GeoJSON feed
- Filters for India region (lat 6-36, lng 68-98)

#### [NEW] [services/alert_service.py](file:///home/panther/Projects/raksha-ai/backend/services/alert_service.py)
- `get_active_alerts()` — combines weather warnings, earthquakes, manual alerts
- `generate_demo_alerts()` — realistic seed data for demos
- In-memory cache with TTL

#### Backend Routes (7 files):

#### [NEW] [routes/risk.py](file:///home/panther/Projects/raksha-ai/backend/routes/risk.py)
- `GET /api/risk/score?lat=&lng=` — Jeevan Score
- `GET /api/risk/map?bounds=` — risk hexagons for map view
- `GET /api/risk/location?city=` — risk by city name

#### [NEW] [routes/alerts.py](file:///home/panther/Projects/raksha-ai/backend/routes/alerts.py)
- `GET /api/alerts` — all active alerts
- `GET /api/alerts/{id}` — alert detail
- `GET /api/alerts/{id}/report` — AI situation report

#### [NEW] [routes/sos.py](file:///home/panther/Projects/raksha-ai/backend/routes/sos.py)
- `POST /api/sos` — create SOS
- `PUT /api/sos/{id}/location` — update location
- `PUT /api/sos/{id}/resolve` — mark resolved
- `GET /api/sos/nearby?lat=&lng=` — nearby SOS requests

#### [NEW] [routes/evacuate.py](file:///home/panther/Projects/raksha-ai/backend/routes/evacuate.py)
- `GET /api/evacuate/route?from_lat=&from_lng=&disaster=` — evacuation route
- `POST /api/evacuate/route/{id}/block` — mark route blocked
- `GET /api/evacuate/shelters?lat=&lng=` — nearby shelters

#### [NEW] [routes/family.py](file:///home/panther/Projects/raksha-ai/backend/routes/family.py)
- `POST /api/family/group` — create group
- `POST /api/family/join` — join with code
- `GET /api/family/group/{id}` — all members
- `POST /api/family/checkin` — update status

#### [NEW] [routes/rescue.py](file:///home/panther/Projects/raksha-ai/backend/routes/rescue.py)
- `GET /api/rescue/teams` — all teams
- `POST /api/rescue/teams/{id}/assign` — assign to SOS
- `GET /api/rescue/optimize` — AI optimization

#### [NEW] [routes/ai.py](file:///home/panther/Projects/raksha-ai/backend/routes/ai.py)
- `POST /api/ai/recommend` — AI advice
- `POST /api/ai/vani` — VANI chat
- `GET /api/ai/report/{alert_id}` — situation report

#### [NEW] [.env.example](file:///home/panther/Projects/raksha-ai/backend/.env.example)
- Template with all required env vars documented

#### [MODIFY] [requirements.txt](file:///home/panther/Projects/raksha-ai/backend/requirements.txt)
- Add: `redis`, `aiofiles`, `python-multipart`

---

### Phase 3 — Frontend Core Pages (Dashboard, Home, SOS)

Build the 3 most important pages and core reusable components. After this phase, the app is demo-able with a working dashboard.

#### Frontend Services (4 files):

#### [NEW] [services/weatherService.js](file:///home/panther/Projects/raksha-ai/frontend/src/services/weatherService.js)
- `fetchWeather(lat, lng)`, `fetchAlerts()`

#### [NEW] [services/disasterService.js](file:///home/panther/Projects/raksha-ai/frontend/src/services/disasterService.js)
- `fetchRiskScore(lat, lng)`, `fetchRiskMap(bounds)`

#### [NEW] [services/sosService.js](file:///home/panther/Projects/raksha-ai/frontend/src/services/sosService.js)
- `sendSOS(data)`, `updateLocation(id, data)`, `resolveSOS(id)`

#### [NEW] [services/aiService.js](file:///home/panther/Projects/raksha-ai/frontend/src/services/aiService.js)
- `getRecommendation(data)`, `chatWithVani(message, lang)`, `getReport(alertId)`

#### [NEW] [utils/riskCalculator.js](file:///home/panther/Projects/raksha-ai/frontend/src/utils/riskCalculator.js)
- `getRiskLevel(score)` — returns label + color
- `formatJeevanScore(score)` — formatting helper

#### [NEW] [utils/languageHelper.js](file:///home/panther/Projects/raksha-ai/frontend/src/utils/languageHelper.js)
- Translation strings for core UI elements in 14 languages

#### Core Components (7 files):

#### [NEW] [components/AlertCard/AlertCard.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/AlertCard/AlertCard.jsx)
- Disaster type icon, name, location, severity color band
- Time countdown/since, quick action button
- Three variants: critical (red), high (amber), watch (green)

#### [NEW] [components/RiskMeter/RiskMeter.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/RiskMeter/RiskMeter.jsx)
- Location name, animated fill bar, score number, severity label
- Color transitions based on score range

#### [NEW] [components/MapView/MapView.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/MapView/MapView.jsx)
- Leaflet map wrapped in React component
- Props: layers, center, zoom, markers, routes, hexagons
- Dark tile layer (CartoDB dark_all)
- Custom marker icons for SOS, shelters, teams

#### [NEW] [components/SOSButton/SOSButton.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/SOSButton/SOSButton.jsx)
- Large red pulsing button
- Confirmation modal before sending
- GPS auto-capture on click

#### [NEW] [components/JeevanScoreCard/JeevanScoreCard.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/JeevanScoreCard/JeevanScoreCard.jsx)
- Animated counting number, color-changing card
- ASTRA engine badge

#### [NEW] [components/PredictionChart/PredictionChart.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/PredictionChart/PredictionChart.jsx)
- Recharts line chart: 72-hour risk timeline
- Two lines (flood, cyclone) + critical threshold dashed line
- Dark theme styled

#### [NEW] [components/CrowdIntelFeed/CrowdIntelFeed.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/CrowdIntelFeed/CrowdIntelFeed.jsx)
- Recent crowd signals with source icon, time, verification badge

#### Pages (3 files):

#### [NEW] [pages/Home/Home.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Home/Home.jsx)
- Hero section: "Predict. Protect. Survive." with dramatic dark gradient background
- Animated counters: Lives Protected, Alerts Sent, Districts Covered
- 3 feature cards: AI Prediction, Offline Mode, Multilingual
- "View Live Map" CTA button
- Jeevan Score explainer section
- Supported languages section with flags
- Footer with GitHub and team info
- Live alert ticker at very top

#### [NEW] [pages/Dashboard/Dashboard.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Dashboard/Dashboard.jsx)
- Three-column layout (sidebar / map / right panel)
- **Left**: AlertCards, JeevanScoreCard, CrowdIntelFeed, VANI button
- **Center**: Full MapView with risk hexagons, SOS markers, team markers, routes
- **Right**: 4 stat cards, rescue team list, live SOS feed, PredictionChart, broadcast button
- ASTRA Engine floating panel (AI confidence, model version, last run)
- Layer toggle buttons on map (Risk/Evacuation/Rescue/Mesh)

#### [NEW] [pages/SOS/SOS.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/SOS/SOS.jsx)
- Giant red SOS button center screen
- GPS auto-capture on press
- Status screen: "Help is coming" with nearest team info
- Nearest shelter with distance
- Manual location entry fallback
- Message box for describing situation
- Emergency contacts (NDMA numbers)
- "I am safe" cancel button
- SMS Backup Mode button
- Family notification panel

---

### Phase 4 — Advanced Pages

Build remaining 8 pages. After this phase, all navigation works and every page has content.

#### [NEW] [pages/Map/Map.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Map/Map.jsx)
- Full-screen Leaflet map
- Map style toggle: Satellite, Terrain, Street
- Filter panel: floods, cyclones, earthquakes, heatwaves
- Search bar for city risk lookup
- Zone click popup: risk score, population, nearest shelter, action
- Legend for colors/symbols
- Time slider (0h–72h prediction)
- USGS earthquake circles sized by magnitude
- Disaster Replay Mode button

#### [NEW] [pages/Evacuate/Evacuate.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Evacuate/Evacuate.jsx)
- Input: location + disaster type dropdown
- Map with drawn evacuation route
- Route details: distance, walk time, vehicle time
- Shelter + hospital markers along route
- "Route Blocked" button → AI recalculation
- Offline save notice
- Print/Share SMS button
- Crowd Verified badge

#### [NEW] [pages/Family/Family.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Family/Family.jsx)
- Create family group (name, generates 6-digit code)
- Join group with code
- Member cards: name, status dot (green/amber/red), last check-in
- "I Am Safe" button
- Map view with all members
- Simple group chat
- Breadcrumb trail on map
- Ghost Member Detection alert

#### [NEW] [pages/Alerts/Alerts.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Alerts/Alerts.jsx)
- Filter bar: disaster type, severity, state, time period
- Alert cards list with full details
- Click → detail view with AI situation report
- Alert subscription preferences

#### [NEW] [pages/Shelters/Shelters.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Shelters/Shelters.jsx)
- Map showing shelters in selected district
- ShelterCards: name, capacity bar, facilities icons, status color
- Distance + walking time
- Get Directions + Check In buttons
- AI Recommender section

#### [NEW] [pages/Vani/Vani.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Vani/Vani.jsx)
- Large microphone button
- Language selector (14 languages)
- Chat-style conversation history
- Text-to-speech playback
- Quick action buttons: My Risk, Nearest Shelter, etc.
- VaniChatBubble components

#### [NEW] [pages/Rescue/Rescue.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/Rescue/Rescue.jsx)
- Admin dashboard with overview stats
- Map with team positions and task assignments
- SOS queue with severity sorting
- Team management cards
- Resource inventory
- Incident log
- Communication broadcast panel
- AI Task Optimizer button

#### [NEW] [pages/About/About.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/pages/About/About.jsx)
- Architecture diagram (visual)
- ASTRA engine flowchart
- Data sources explanation
- Jeevan Score calculation breakdown
- Offline mode explanation
- Language support list
- Tech stack with logos
- GitHub link + team section

#### Additional Components:

#### [NEW] [components/ShelterCard/ShelterCard.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/ShelterCard/ShelterCard.jsx)
#### [NEW] [components/TeamCard/TeamCard.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/TeamCard/TeamCard.jsx)
#### [NEW] [components/FamilyPin/FamilyPin.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/FamilyPin/FamilyPin.jsx)
#### [NEW] [components/VaniChatBubble/VaniChatBubble.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/VaniChatBubble/VaniChatBubble.jsx)
#### [NEW] [components/RiskHexLayer/RiskHexLayer.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/RiskHexLayer/RiskHexLayer.jsx)
#### [NEW] [components/OfflineBanner/OfflineBanner.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/OfflineBanner/OfflineBanner.jsx)
#### [NEW] [components/Sidebar/Sidebar.jsx](file:///home/panther/Projects/raksha-ai/frontend/src/components/Sidebar/Sidebar.jsx)

---

### Phase 5 — Unique Features & Polish

Implement the 10 signature features and add polish.

- **Jeevan Score** animated card with ASTRA branding — integrate into Dashboard + SOS
- **ASTRA AI Engine** floating panel — model version, confidence, last run
- **Disaster Replay Mode** — time-lapse animation of historical disasters (Uttarakhand 2013, Kerala 2018, Amphan 2020) with RAKSHA alerts overlaid
- **AI Situation Report** — Claude-generated 2-paragraph briefing per alert
- **Route Crowd Verification** — "47 people took this route" badge
- **Ghost Member Detection** — auto-flag missing family members after 4h
- **VANI Dialect Support** — Bhojpuri, informal Hindi handling
- **SMS Backup Generator** — one-tap pre-written emergency SMS
- **Shelter AI Recommender** — Claude picks best shelter based on user context
- **AI Task Optimizer** — Claude optimizes rescue team assignments

---

### Phase 6 — Final Polish & Deployment Prep

#### [MODIFY] All pages
- Consistent dark theme enforcement
- Loading states on every data-fetching page
- Mobile responsive breakpoints
- Smooth page transitions

#### [NEW] [README.md](file:///home/panther/Projects/raksha-ai/README.md)
- Professional GitHub README per spec Part 12
- Demo GIF placeholder, live link, screenshots section
- Architecture diagram, tech stack, setup instructions

#### [NEW] [.env.example](file:///home/panther/Projects/raksha-ai/frontend/.env.example)
- `VITE_API_URL=http://localhost:8000`
- `VITE_OPENWEATHER_KEY=`

---

## File Count Summary

| Phase | New Files | Modified Files | Total |
|-------|-----------|----------------|-------|
| Phase 1 — Foundation | ~12 | 5 | 17 |
| Phase 2 — Backend | ~22 | 1 | 23 |
| Phase 3 — Core Pages | ~14 | 0 | 14 |
| Phase 4 — Advanced | ~15 | 0 | 15 |
| Phase 5 — Features | ~5 | ~10 | 15 |
| Phase 6 — Polish | ~2 | ~15 | 17 |
| **Total** | **~70** | **~31** | **~101** |

---

## Verification Plan

### After Each Phase

1. **Phase 1**: `npm run dev` → app loads with dark theme, navbar renders, routes work, all pages show placeholder content
2. **Phase 2**: `uvicorn main:app --reload` → Swagger docs at `/docs`, all endpoints return data, mock mode works without API keys
3. **Phase 3**: Frontend fetches from backend, Dashboard displays map + alerts + risk scores, SOS flow works end-to-end
4. **Phase 4**: All 11 pages render with real content, navigation works
5. **Phase 5**: Unique features functional — disaster replay animates, VANI responds, AI reports generate
6. **Phase 6**: Mobile responsive, no console errors, README complete

### Automated Tests
```bash
# Backend
cd backend && python -m pytest tests/ -v

# Frontend build check
cd frontend && npm run build
```

### Manual Verification
- Open each page and verify visual design matches spec
- Test SOS flow end-to-end
- Test VANI in at least 3 languages
- Verify map interactions (zoom, click zones, layer toggles)
- Test on mobile viewport (Chrome DevTools)
- Verify offline banner appears when network disabled
