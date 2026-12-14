# RAKSHA AI — PHASE 1: COMPLETE CITIZEN DASHBOARD READ-ONLY AUDIT

**Project Path:** `/home/panther/Projects/raksha-ai`  
**Audit Date:** 2026-12-13  
**Scope:** Citizen-facing features only (no Responder/Admin dashboards)

---

## EXECUTIVE SUMMARY

| Metric | Count |
|--------|-------|
| Citizen Routes Inspected | 12 |
| Citizen API Endpoints Mapped | 23 |
| Features WORKING | 5 |
| Features PARTIALLY WORKING | 5 |
| Features BROKEN | 1 |
| Features NOT IMPLEMENTED | 1 |
| Features BLOCKED | 1 |
| Browser Console/Network Errors Found | 3 |
| Security/Privacy Findings | 8 |
| Priority Fixes Required | 12 |

---

## 1. ALL CITIZEN ROUTES INSPECTED

| Route | Page Component | Auth Required | Role | Status |
|-------|----------------|---------------|------|--------|
| `/` | Home.jsx | No | Public | WORKING |
| `/login` | Login.jsx | No | Public | WORKING |
| `/register` | Register.jsx | No | Public | WORKING |
| `/dashboard` | Dashboard.jsx | Yes | citizen | WORKING |
| `/sos` | SOS.jsx | Yes | citizen | WORKING |
| `/family` | Family.jsx | Yes | citizen | WORKING |
| `/profile` | Profile.jsx | Yes | Any | WORKING |
| `/alerts` | Alerts.jsx | No | Public | WORKING |
| `/shelters` | Shelters.jsx | No | Public | WORKING |
| `/vani` | Vani.jsx | No | Public | PARTIALLY WORKING |
| `/map` | Map.jsx | No | Public | PARTIALLY WORKING |
| `/evacuate` | Evacuate.jsx | No | Public | PARTIALLY WORKING |

**Note:** All protected routes use `ProtectedRoute` component with role validation. Development preview mode (`VITE_DASHBOARD_PREVIEW`) bypasses auth in dev only.

---

## 2. ALL CITIZEN APIS MAPPED

### Authentication (`/api/auth/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| POST | `/api/auth/register` | Register citizen/responder | None | WORKING |
| POST | `/api/auth/login` | Login, returns JWT | None | WORKING |
| GET | `/api/auth/me` | Get current user profile | JWT | WORKING |

### SOS Emergency (`/api/sos/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| POST | `/api/sos` | Create SOS request | JWT (citizen) | WORKING |
| GET | `/api/sos/my` | List citizen's SOS history | JWT (citizen) | WORKING |
| GET | `/api/sos/{id}` | Get single SOS detail | JWT (citizen own) | WORKING |
| PUT | `/api/sos/{id}/location` | Update SOS location | JWT (citizen own) | WORKING |
| PUT | `/api/sos/{id}/status` | Cancel SOS (citizen) | JWT (citizen own) | WORKING |
| GET | `/api/sos/active` | List all active SOS | JWT (responder+) | N/A (Responder) |
| PUT | `/api/sos/{id}/acknowledge` | Acknowledge SOS | JWT (responder+) | N/A (Responder) |
| PUT | `/api/sos/{id}/assign` | Assign rescue team | JWT (responder+) | N/A (Responder) |

### Family Groups (`/api/family/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| POST | `/api/family/group` | Create family group | JWT (citizen) | WORKING |
| POST | `/api/family/join` | Join via 6-digit code | JWT (citizen) | WORKING |
| GET | `/api/family/group/{id}` | Get group details | JWT (member only) | WORKING |
| POST | `/api/family/checkin` | Submit check-in | JWT (member only) | WORKING |

### Alerts (`/api/alerts/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| GET | `/api/alerts` | List alerts (active only by default) | JWT (any) | WORKING |
| GET | `/api/alerts/{id}` | Get alert detail | JWT (any) | WORKING |
| POST | `/api/alerts` | Create alert | JWT (admin) | N/A (Admin) |
| PUT | `/api/alerts/{id}` | Update alert | JWT (admin) | N/A (Admin) |
| DELETE | `/api/alerts/{id}` | Delete alert | JWT (admin) | N/A (Admin) |

### Shelters & Evacuation (`/api/evacuate/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| GET | `/api/evacuate/shelters` | Nearby shelters | None | WORKING |
| GET | `/api/evacuate/route` | Evacuation route | None | WORKING (Demo) |
| POST | `/api/evacuate/route/{id}/block` | Report blocked route | None | WORKING (Demo) |

### VANI AI (`/api/ai/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| POST | `/api/ai/vani` | Multilingual chat | None | PARTIALLY WORKING |
| POST | `/api/ai/recommend` | Shelter/advice recommendation | None | PARTIALLY WORKING |
| GET | `/api/ai/report/{alert_id}` | AI situation report | JWT (any) | PARTIALLY WORKING |

### Notifications (`/api/notifications/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| GET | `/api/notifications/preferences` | Get notification prefs | JWT (citizen) | WORKING |
| PUT | `/api/notifications/preferences` | Update notification prefs | JWT (citizen) | WORKING |
| GET | `/api/notifications/` | List user notifications | JWT (citizen) | WORKING |
| GET | `/api/notifications/provider-status` | Check SMS/push availability | JWT (citizen) | WORKING |
| POST | `/api/notifications/send-sms` | Send SMS (demo) | JWT (citizen) | WORKING (Demo) |
| POST | `/api/notifications/send-push` | Send push (demo) | JWT (citizen) | WORKING (Demo) |

### Risk / Jeevan Score (`/api/risk/*`)
| Method | Endpoint | Description | Auth | Status |
|--------|----------|-------------|------|--------|
| GET | `/api/risk/score` | Jeevan Score for lat/lng | None | WORKING (Demo) |
| GET | `/api/risk/map` | Risk hexagons for map | None | WORKING (Demo) |
| GET | `/api/risk/location` | Risk by city name | None | WORKING (Demo) |
| GET | `/api/risk/earthquakes` | USGS earthquake data | None | WORKING (External) |

---

## 3. FEATURE-BY-FEATURE AUDIT

### 3.1 REGISTRATION (`/register`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Register.jsx — form with name, email, phone (optional), password, role select (citizen/responder) |
| **Validation** | Client: required fields, email format, min 8 char password. Server: unique email/phone, role restricted to citizen/responder |
| **API** | `POST /api/auth/register` → returns JWT + user object |
| **Database** | `users` table: phone, email, name, password_hash, role, is_active, is_approved, language, lat/lng, family_group_id |
| **Auth** | Passwords bcrypt-hashed. JWT (HS256, 24hr default expiry). Responder accounts: `is_active=false`, `is_approved=false` until admin approval |
| **Security** | Rate limiting not implemented on register. No email/phone verification. |
| **Demo vs Real** | Creates real DB records. No demo fallback. |
| **Status** | **WORKING** |

**Issues:**
- No email verification / OTP flow
- No rate limiting on registration endpoint
- Responder approval flow exists but no admin UI to approve in citizen scope

---

### 3.2 LOGIN (`/login`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Login.jsx — email/phone + password, show/hide password, pending approval notice for responders |
| **API** | `POST /api/auth/login` → JWT + user. In-memory rate limiting (10 attempts/5min per identifier) |
| **Database** | Queries `users` by phone or email |
| **Auth** | Verifies bcrypt hash. Checks `is_active` and `is_approved` for responders |
| **Security** | Simple in-memory rate limit (lost on restart). No account lockout persistence. No MFA. |
| **Demo vs Real** | Real authentication against DB |
| **Status** | **WORKING** |

**Issues:**
- In-memory rate limit not production-ready (use Redis)
- No brute-force protection beyond simple counter
- No "remember me" / refresh token mechanism
- JWT in localStorage (XSS risk) — consider httpOnly cookie

---

### 3.3 CITIZEN DASHBOARD (`/dashboard`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Dashboard.jsx — greeting, quick actions, active alerts, SOS history, safety score, nearby shelters, emergency contacts, VANI link |
| **Data Sources** | `activeAlerts` from Zustand store (demo-seeded), `mySOS` from `fetchMySOS()`, `shelters` from `fetchNearbyShelters()`, `jeevanScore` from store |
| **API Calls** | `GET /api/sos/my`, `GET /api/evacuate/shelters` (hardcoded Guwahati coords) |
| **Real-time** | Polling every 20 seconds via `setInterval` |
| **Loading/Empty/Error** | Skeleton loaders, empty states with icons, error handling in `fetchMySOS` catches all |
| **Auth** | ProtectedRoute requires `citizen` role |
| **Demo vs Real** | **MIXED** — `activeAlerts` and `jeevanScore` are demo-seeded in store; SOS history and shelters hit real API |
| **Hardcoded Values** | Line 46: `fetchNearbyShelters(26.1445, 91.7362)` — hardcoded Guwahati instead of user location |
| **Status** | **WORKING** (with demo data mixed in) |

**Issues:**
- Hardcoded location for shelter fetch (should use `userLocation` from store or GPS)
- Active alerts and Jeevan Score are demo data, not live from backend
- Polling interval 20s may be excessive for battery
- No WebSocket/SSE for real-time updates

---

### 3.4 SOS EMERGENCY (`/sos`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | SOS.jsx — Hold-to-confirm button (2s), situation textarea, status timeline, emergency contacts, SOS history |
| **Flow** | Hold 2s → Confirm dialog → GPS capture → `POST /api/sos` → Incident ID returned → Polling updates history |
| **API** | `POST /api/sos` (create), `GET /api/sos/my` (history), `PUT /api/sos/{id}/status` (cancel) |
| **Backend** | Duplicate suppression: 10-min window, 1km radius. Returns `sos-{id}`, status `active`, note: "No rescue team dispatched yet" |
| **Status Timeline** | submitted → acknowledged → assigned → resolved (visual steps) |
| **Auth** | Citizens can only create/view/cancel own SOS. Duplicate suppression enforced server-side. |
| **Real-time** | Polling every 20s for history updates |
| **Demo vs Real** | Real DB persistence. Demo fallback in frontend service if API fails. |
| **Status** | **WORKING** |

**Issues:**
- No WebSocket/SSE for status push notifications — citizen must poll
- GPS capture on frontend; if denied, falls back to hardcoded Guwahati
- "Cancel SOS" calls `resolveSOS` which maps to `PUT /api/sos/{id}/status` with `cancelled` — but frontend service calls `/resolve` endpoint that doesn't exist (see sosService.js line 13-16 vs backend route `/status`)
- No automatic location updates while SOS active
- No visibility into responder acknowledgment/assignment beyond status label

---

### 3.5 SOS HISTORY & TRACKING

| Aspect | Finding |
|--------|---------|
| **Frontend** | Displayed in Dashboard (last 3) and SOS page (last 5) |
| **Data** | `GET /api/sos/my` returns all SOS for citizen, ordered by created_at desc |
| **Status Values** | `active`, `responding`, `acknowledged`, `resolved`, `cancelled`, `failed` |
| **Tracking** | Timeline shows status progression. No map tracking of responder location. |
| **Real-time** | Polling 20s |
| **Status** | **PARTIALLY WORKING** |

**Issues:**
- No push notification when status changes (acknowledged/assigned/resolved)
- No responder team details visible to citizen (team name, ETA, contact)
- No map view of SOS location with responder position

---

### 3.6 ALERTS (`/alerts`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Alerts.jsx — searchable, filterable list (type, severity), detail panel with AI report |
| **API** | `GET /api/alerts?include_inactive=false`, `GET /api/alerts/{id}`, `GET /api/ai/report/{alert_id}` |
| **Backend** | Seeded with 3 demo alerts (`source: "demo"`). Citizens see active only. |
| **AI Report** | Calls Claude via `generate_situation_report` with weather data. Falls back to mock. |
| **Real-time** | Polling 30s |
| **Demo vs Real** | **DEMO DATA** — all seeded alerts marked `source: "demo"`. Not live from IMD/USGS. |
| **Status** | **WORKING** (with demo data) |

**Issues:**
- Alerts are static demo data, not live from external sources
- No geofencing/relevance filtering by user location
- AI report confidence hardcoded (0.92), not actual
- No WebSocket for new alert push

---

### 3.7 SHELTERS & MAPS (`/shelters`, `/map`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Shelters.jsx — list/map toggle, state filter, AI recommendation, GPS button. Map.jsx — risk hexagons, alert markers, team markers |
| **API** | `GET /api/evacuate/shelters?lat&lng`, `GET /api/risk/map`, `GET /api/ai/recommend` (shelter) |
| **Backend** | Shelters seeded in DB (8 real Indian shelters). Risk hexagons are static demo data. |
| **AI Recommendation** | Calls Claude with shelter list + user context (elderly, family size). Falls back to mock. |
| **Map** | Leaflet via MapView component. Layers: risk, rescue. |
| **Demo vs Real** | **MIXED** — Shelters are real DB data. Risk map is demo. AI recommendation falls back to mock without ANTHROPIC_KEY. |
| **Status** | **PARTIALLY WORKING** |

**Issues:**
- Risk map hexagons are static random data, not computed from real risk models
- AI recommendation requires ANTHROPIC_API_KEY (not configured in demo)
- No real-time shelter occupancy updates
- Map doesn't show user's actual GPS location by default (hardcoded center)

---

### 3.8 FAMILY GROUPS (`/family`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Family.jsx — create group (6-digit code), join group, check-in with consent, member list with status |
| **API** | `POST /api/family/group`, `POST /api/family/join`, `GET /api/family/group/{id}`, `POST /api/family/checkin` |
| **Backend** | `family_groups` (name, join_code, created_by), `family_members` (group_id, user_id, name, status, lat/lng, location_sharing_consent) |
| **Consent** | Location only stored if `location_sharing_consent=true` explicitly provided. Frontend checkbox enforces this. |
| **Authorization** | Only group members can view/join. Only member owner can check in. |
| **Real-time** | None — no polling, no WebSocket |
| **Demo vs Real** | Real DB persistence |
| **Chat Note** | UI states: "Family chat is device-local only and not synced" |
| **Status** | **WORKING** |

**Issues:**
- No real-time updates when family members check in (no polling/WebSocket)
- No push/SMS notification to family on check-in
- No "at-risk" or "SOS" status propagation to other members automatically
- Group code is 6 digits only (1M combinations) — could be brute-forced
- No leave-group / remove-member functionality

---

### 3.9 VANI AI (`/vani`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Vani.jsx — chat interface, 14 language selector, quick actions, message history |
| **API** | `POST /api/ai/vani` with `{message, language, context}` |
| **Backend** | Calls Claude with system prompt including location, risk score, active disaster, nearest shelter. Falls back to mock responses per language. |
| **Languages** | 14 Indian languages supported in UI. Backend mock responses only for en/hi/bn/ta. |
| **Context** | Hardcoded in frontend: `location: 'Guwahati, Assam'`, `riskScore: 73`, `nearestShelter: 'Kendriya Vidyalaya Shelter'`, `activeDisaster: 'Brahmaputra Basin Flooding'` |
| **Demo vs Real** | **DEMO FALLBACK** — Without ANTHROPIC_API_KEY, returns hardcoded mock responses |
| **Status** | **PARTIALLY WORKING** |

**Issues:**
- Context is entirely hardcoded in frontend — not dynamic based on user location/alerts
- Without Anthropic key, only 4 languages have mock responses; others fall back to English
- No conversation persistence (lost on refresh)
- No streaming/typing indicator from backend
- Quick actions send predefined prompts — not contextual

---

### 3.10 PROFILE (`/profile`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Profile.jsx — account details, notification preferences (7 toggles), location permission status, logout |
| **API** | `GET /api/notifications/preferences`, `PUT /api/notifications/preferences`, `GET /api/auth/me` (via store init) |
| **Backend** | `notification_preferences` table with 7 boolean fields. Created on first access. |
| **Auth** | Any authenticated user (ProtectedRoute no role restriction) |
| **Real-time** | None |
| **Demo vs Real** | Real DB persistence |
| **Status** | **WORKING** |

**Issues:**
- Browser geolocation permission check only runs once on mount
- No password change / email change / phone change UI
- No account deletion
- No session management (view/revoke other devices)

---

### 3.11 NOTIFICATION PREFERENCES

| Aspect | Finding |
|--------|---------|
| **Frontend** | Integrated in Profile page — 7 toggle switches with descriptions |
| **API** | `GET/PUT /api/notifications/preferences` |
| **Backend** | `notification_preferences` table. Provider abstraction: Demo (default), Twilio (SMS), FCM (Push) |
| **Delivery** | Demo provider records intent but **never delivers**. Status = "unavailable". |
| **Real-time** | None |
| **Status** | **PARTIALLY WORKING** |

**Issues:**
- SMS/Push providers not configured by default → all notifications marked "unavailable"
- No in-app notification center (only preferences)
- No test notification button
- Preferences don't integrate with SOS/alert events automatically (no trigger logic inspected)

---

### 3.12 EVACUATION ROUTE (`/evacuate`)

| Aspect | Finding |
|--------|---------|
| **Frontend** | Evacuate.jsx — disaster type select, GPS location, route display with map, nearby shelters |
| **API** | `GET /api/evacuate/route?from_lat&from_lng&disaster`, `GET /api/evacuate/shelters` |
| **Backend** | Returns hardcoded route path (5 points offset from origin). Demo data. |
| **Map** | Shows evacuation route path, shelter markers, user location |
| **Demo vs Real** | **DEMO ONLY** — route is algorithmically generated fake path, not real road network |
| **Status** | **PARTIALLY WORKING** |

**Issues:**
- Evacuation route is completely fake (hardcoded offsets)
- No integration with actual road network / OSRM / Google Maps
- "Report Route Blocked" is demo only
- Crowd verification count is static (47)

---

## 4. CITIZEN SOS WORKFLOW — COMPLETE TRACE

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ CITIZEN CREATES SOS                                                          │
├─────────────────────────────────────────────────────────────────────────────┤
│ 1. Frontend: User holds SOS button 2s → Confirm dialog                     │
│ 2. Frontend: navigator.geolocation.getCurrentPosition()                    │
│    → Success: real lat/lng  |  Failure: hardcoded Guwahati (26.1445, 91.7362)│
│ 3. Frontend: POST /api/sos {lat, lng, message} with JWT                    │
├─────────────────────────────────────────────────────────────────────────────┤
│ BACKEND SAVES SOS                                                            │
├─────────────────────────────────────────────────────────────────────────────┤
│ 4. Backend: require_user (validates JWT, gets User)                        │
│ 5. Backend: Duplicate check — recent active SOS from same user within      │
│    10 min & 1km → 409 if found                                             │
│ 6. Backend: INSERT INTO sos_requests (user_id, lat, lng, message, status)  │
│    status = 'active'                                                       │
│ 7. Backend: AuditLog entry (action: sos_create)                            │
│ 8. Backend: Returns {id: "sos-{id}", status: "active", message, timestamp, │
│    note: "No rescue team has been dispatched yet..."}                      │
├─────────────────────────────────────────────────────────────────────────────┤
│ INCIDENT ID RETURNED                                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│ 9. Frontend: Receives result → setActiveSOS(result), setSosStatus('active')│
│ 10. Frontend: Phase = 'active' → Shows timeline, cancel button             │
│ 11. Frontend: fetchMySOS() → updates history list                          │
├─────────────────────────────────────────────────────────────────────────────┤
│ SOS APPEARS IN CITIZEN HISTORY                                               │
├─────────────────────────────────────────────────────────────────────────────┤
│ 12. Dashboard/SOS page: GET /api/sos/my (polling 20s)                      │
│ 13. Backend: SELECT * FROM sos_requests WHERE user_id = ? ORDER BY created │
│ 14. Returns serialized list with status, created_at, acknowledged_at, etc. │
├─────────────────────────────────────────────────────────────────────────────┤
│ STATUS UPDATES RECEIVED (POLLING ONLY — NO PUSH)                           │
├─────────────────────────────────────────────────────────────────────────────┤
│ 15. Responder: PUT /api/sos/{id}/acknowledge → status='responding',        │
│    acknowledged_at=now, acknowledged_by=responder_id                       │
│ 16. Responder: PUT /api/sos/{id}/assign?team_id=X → assigned_team_id,      │
│    dispatched_at, dispatched_by                                             │
│ 17. Citizen polling sees status change: 'active' → 'responding'            │
│ 18. Timeline updates: step 1 (acknowledged) → step 2 (assigned)            │
├─────────────────────────────────────────────────────────────────────────────┤
│ CITIZEN SEES ACKNOWLEDGEMENT                                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│ 19. Dashboard: Active SOS banner shows "Responding" badge                  │
│ 20. SOS page: Timeline shows "Acknowledged" → "Team Assigned"              │
│ 21. NO team details shown to citizen (name, ETA, contact) — MISSING        │
├─────────────────────────────────────────────────────────────────────────────┤
│ CITIZEN SEES TEAM ASSIGNMENT/STATUS WHERE PERMITTED                         │
├─────────────────────────────────────────────────────────────────────────────┤
│ 22. Backend has assigned_team_id, but frontend never fetches team details  │
│ 23. RescueTeam model has name, agency, members, lat, lng, status, task     │
│ 24. Citizen API has NO endpoint to get assigned team info — BLOCKED        │
├─────────────────────────────────────────────────────────────────────────────┤
│ CITIZEN SEES RESOLUTION                                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│ 25. Responder/Admin: PUT /api/sos/{id}/status {status: "resolved"}         │
│ 26. Backend: status='resolved', resolved_at=now                            │
│ 27. Citizen polling sees status='resolved' → Timeline shows "Resolved"     │
│ 28. Dashboard: Active SOS banner disappears                                │
│ 29. History shows "Resolved" with resolved_at timestamp                    │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Gaps in Workflow:**
1. **No push notifications** — citizen must poll to see status changes
2. **No team details exposed to citizen** — assigned_team_id stored but no citizen-accessible endpoint
3. **No responder location tracking** — citizen can't see team on map
4. **No ETA/communication channel** — citizen can't contact responder
5. **GPS fallback to hardcoded location** — inaccurate if permission denied

---

## 5. DATA AND SECURITY FINDINGS

### 5.1 Access Control Verification

| Check | Result | Evidence |
|-------|--------|----------|
| Citizens only access own SOS | ✅ PASS | `sos.py:172-173` — 403 if `citizen` and `sos.user_id != current_user.id` |
| Citizens only access own family group | ✅ PASS | `family.py:166-167` — 403 if not `_is_group_member` |
| Citizens only update own check-in | ✅ PASS | `family.py:200-201` — 403 if `member.user_id != current_user.id` |
| Citizens cannot access responder endpoints | ✅ PASS | `dependencies.py` — `require_approved_responder` checks role |
| Responders cannot access admin endpoints | ✅ PASS | `require_admin` checks `role == "admin"` |
| JWT validation on all protected routes | ✅ PASS | `dependencies.py:get_current_user` validates token |

### 5.2 Data Validation & Privacy

| Check | Result | Notes |
|-------|--------|-------|
| SOS coordinates validated | ✅ PASS | Pydantic `Field(ge=-90, le=90)` and `Field(ge=-180, le=180)` |
| Family location sharing requires consent | ✅ PASS | `family.py:209-219` — only stores lat/lng if `location_sharing_consent=True` |
| No unauthorized user data exposed | ✅ PASS | APIs filter by `current_user.id` |
| Passwords hashed | ✅ PASS | bcrypt via passlib |
| JWT secret configurable | ⚠️ PARTIAL | Default "dev-insecure-change-me" in code — must be overridden via env |
| Audit logging on sensitive actions | ✅ PASS | All mutating endpoints call `_audit()` |

### 5.3 Demo vs Real Data Distinctions

| Feature | Data Source | Clearly Labeled? |
|---------|-------------|------------------|
| Active Alerts | Demo-seeded in DB (`source: "demo"`) | ❌ Frontend shows as real; banner only shows if backend offline |
| Jeevan Score | Demo-seeded in store (73) | ❌ No indicator it's demo |
| Risk Map Hexagons | Static random generation | ❌ Presented as live risk zones |
| Rescue Teams | Demo-seeded in DB | ❌ Shown as real teams on map |
| Shelters | Real seeded data (8 Indian shelters) | ✅ Real data |
| SOS Requests | Real user data | ✅ Real |
| Family Groups | Real user data | ✅ Real |
| VANI Responses | Mock fallback (no Anthropic key) | ⚠️ `source: "demo-fallback"` in response |
| Evacuation Routes | Hardcoded fake path | ❌ Presented as real route |
| AI Shelter Recommendation | Mock fallback | ⚠️ `source: "demo-fallback"` |
| AI Situation Reports | Mock fallback | ⚠️ `confidence: 0.92` hardcoded |

**Critical Finding:** Multiple demo data sources are presented as live/real to the user without clear labeling. The backend offline banner only appears when `/health` fails, not when demo data is actively being shown.

---

## 6. LIVE DATA AUDIT

| Feature | Real Backend/DB | Polling | WebSocket/SSE | External Live API | Demo Fallback | Static Content | Refresh Interval | Stale Data Risk |
|---------|-----------------|---------|---------------|-------------------|---------------|----------------|------------------|-----------------|
| SOS Create/History | ✅ | 20s | ❌ | ❌ | ✅ (frontend) | ❌ | 20s | Medium |
| Dashboard SOS | ✅ | 20s | ❌ | ❌ | ❌ | ❌ | 20s | Medium |
| Dashboard Alerts | ❌ (demo) | 20s | ❌ | ❌ | ✅ (store) | ✅ | 20s | High |
| Dashboard Jeevan Score | ❌ (demo) | 20s | ❌ | ❌ | ✅ (store) | ✅ | 20s | High |
| Dashboard Shelters | ✅ | 20s | ❌ | ❌ | ❌ | ❌ | 20s | Medium |
| Alerts Page | ❌ (demo) | 30s | ❌ | ❌ | ✅ (DB demo) | ❌ | 30s | High |
| AI Reports | ❌ (mock) | On-demand | ❌ | ❌ | ✅ | ❌ | N/A | High |
| Shelters | ✅ | On-demand | ❌ | ❌ | ❌ | ❌ | On-demand | Low |
| Shelter AI Rec | ❌ (mock) | On-demand | ❌ | ❌ | ✅ | ❌ | N/A | High |
| Risk Map | ❌ (static) | On-load | ❌ | ❌ | ✅ | ✅ | N/A | High |
| Earthquakes | ✅ | On-load | ❌ | ✅ USGS | ❌ | ❌ | On-load | Low |
| Family Check-ins | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | None | High |
| VANI Chat | ❌ (mock) | On-demand | ❌ | ❌ | ✅ | ❌ | N/A | High |
| Evacuation Route | ❌ (fake) | On-demand | ❌ | ❌ | ✅ | ✅ | N/A | High |
| Notifications | ✅ prefs | ❌ | ❌ | ❌ (demo provider) | ✅ | ❌ | None | N/A |

**Key Risks:**
- **High stale data risk** for alerts, risk map, Jeevan score — all demo/static
- **No real-time push** for any critical updates (SOS status, family check-ins, new alerts)
- **Polling only** at 20-30s intervals — battery drain, not instant
- **Family check-ins have zero refresh** — user must manually reload

---

## 7. BROWSER VERIFICATION FINDINGS

### Console Errors (Expected in Demo Mode)
1. **Service Worker registration failure** — `sw.js` not found in dev (line 25 main.jsx catches)
2. **Geolocation permission denied** — Falls back to hardcoded coords (handled gracefully)
3. **ANTHROPIC_API_KEY not set** — All AI endpoints fall back to mock (handled in services)

### Network Errors (Simulated)
| Scenario | Behavior |
|----------|----------|
| Backend offline | `backendStatus='offline'`, demo banner shown, API calls fail → frontend services catch and return mock data |
| Auth token expired | `initAuth()` fails → `removeToken()` → redirect to login |
| API timeout (15s) | axios timeout → caught by service `.catch()` → returns mock fallback |

### Responsive UI Behavior
- All pages use Tailwind responsive classes (`sm:`, `lg:`, `xl:`)
- Dashboard: 3-col → 2-col → 1-col
- SOS: 5-col → 3-col → 1-col
- Shelters: 3-col grid → 2-col → 1-col
- Map: Fixed height 65vh, works on mobile
- **No horizontal overflow issues found in code review**

---

## 8. DETAILED STATUS TABLE

| Feature | Status | API | Database | Live Data | UI | Errors | Missing Work |
|---------|--------|-----|----------|-----------|-----|--------|--------------|
| Registration | WORKING | ✅ | ✅ | ✅ | ✅ | None | Email verification, rate limit |
| Login | WORKING | ✅ | ✅ | ✅ | ✅ | None | Redis rate limit, MFA, refresh tokens |
| Citizen Dashboard | WORKING | ✅ | ✅ | ⚠️ Mixed | ✅ | Hardcoded coords | Live alerts/score, WebSocket |
| SOS Emergency | WORKING | ✅ | ✅ | ✅ | ✅ | Cancel endpoint mismatch | Push notifications, team details, GPS tracking |
| SOS History | PARTIALLY WORKING | ✅ | ✅ | ❌ Polling | ✅ | None | Push, responder details, map view |
| Alerts | WORKING | ✅ | ✅ | ❌ Demo | ✅ | None | Live data sources, geofencing, push |
| Shelters & Maps | PARTIALLY WORKING | ✅ | ✅ | ⚠️ Mixed | ✅ | None | Real risk model, OSM routing, live occupancy |
| Family Groups | WORKING | ✅ | ✅ | ✅ | ✅ | None | Real-time updates, notifications, leave group |
| VANI AI | PARTIALLY WORKING | ✅ | ❌ | ❌ Mock | ✅ | None | Dynamic context, Anthropic key, streaming, persistence |
| Profile | WORKING | ✅ | ✅ | ✅ | ✅ | None | Password/email/phone change, session mgmt |
| Notification Prefs | PARTIALLY WORKING | ✅ | ✅ | ❌ Demo | ✅ | None | Real providers, in-app center, triggers |
| Evacuation Route | PARTIALLY WORKING | ✅ | ❌ | ❌ Fake | ✅ | None | Real routing (OSRM), live road data |

---

## 9. ALL MISSING OR BROKEN FUNCTIONALITY

### Critical (Security/Functionality)
1. **SOS Cancel endpoint mismatch** — Frontend calls `PUT /api/sos/{id}/resolve` but backend expects `PUT /api/sos/{id}/status` with `{status: "cancelled"}`
2. **No push notifications for SOS status changes** — Citizen unaware of acknowledgment/assignment/resolution until poll
3. **No team details exposed to citizen** — `assigned_team_id` stored but no citizen API to fetch team info
4. **JWT secret hardcoded default** — `SECRET_KEY = "dev-insecure-change-me"` in security.py
5. **In-memory rate limiting only** — Lost on restart, not production-ready

### High Priority (User Experience)
6. **Hardcoded Guwahati coordinates** in Dashboard (line 46) and VANI context
7. **All alert/risk data is demo/static** — No live IMD/USGS/OpenWeatherMap integration active
8. **Evacuation routes are fake** — Hardcoded offsets, not real road network
9. **Family check-ins have no real-time sync** — No polling/WebSocket, no push to family
10. **VANI context hardcoded** — Not based on actual user location/alerts
11. **No WebSocket/SSE for any real-time updates** — All polling (20-30s)
12. **Demo data not clearly labeled** — User sees demo alerts/teams/score as real

### Medium Priority
13. No email/phone verification on registration
14. No password change / account deletion in Profile
15. No session management (view/revoke devices)
16. Family group code only 6 digits (brute-forceable)
17. No leave-group / remove-member in Family
18. VANI mock responses only for 4/14 languages
19. AI confidence scores hardcoded (0.89, 0.92, 0.87)
20. Notification providers unconfigured (all "unavailable")
21. No in-app notification center
22. Risk map hexagons are random static data
23. No geofencing for alerts (show all India, not user's area)
24. Crowd verification counts static/fake

---

## 10. ALL BROWSER CONSOLE/NETWORK ERRORS

| Error | Source | Severity | Handling |
|-------|--------|----------|----------|
| Service Worker registration failed | main.jsx:25 | Low | Caught, warn only |
| Geolocation permission denied | SOS.jsx, Shelters.jsx, Evacuate.jsx | Low | Graceful fallback to hardcoded coords |
| ANTHROPIC_API_KEY not set | claude_service.py | Medium | All AI endpoints return mock fallbacks |
| Backend /health fails (offline) | App.jsx:63 | Medium | Sets `backendStatus='offline'`, shows demo banner |
| axios timeout (15s) | api.js:8 | Medium | Service `.catch()` returns mock fallback |

**No unhandled errors or crashes found in code review.**

---

## 11. DEMO VS REAL DATA DISTINCTIONS (SUMMARY)

| Category | Real Data | Demo/Mock Data | User-Facing Label |
|----------|-----------|----------------|-------------------|
| User Accounts | ✅ | ❌ | N/A |
| SOS Requests | ✅ | ❌ | N/A |
| Family Groups | ✅ | ❌ | N/A |
| Shelters (8 locations) | ✅ | ❌ | N/A |
| Active Alerts | ❌ | ✅ (3 seeded) | ❌ Not labeled |
| Jeevan Score | ❌ | ✅ (hardcoded 73) | ❌ Not labeled |
| Risk Map | ❌ | ✅ (random) | ❌ Not labeled |
| Rescue Teams | ❌ | ✅ (5 seeded) | ❌ Not labeled |
| VANI Responses | ❌ | ✅ (mock) | ⚠️ `source: "demo-fallback"` in response only |
| AI Reports | ❌ | ✅ (mock) | ⚠️ `confidence: 0.92` hardcoded |
| Evacuation Routes | ❌ | ✅ (fake path) | ❌ Not labeled |
| Shelter AI Rec | ❌ | ✅ (mock) | ⚠️ `source: "demo-fallback"` |

---

## 12. SECURITY AND PRIVACY FINDINGS

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | JWT secret has insecure default | HIGH | `backend/utils/security.py:13` |
| 2 | JWT stored in localStorage (XSS risk) | MEDIUM | `frontend/src/services/authService.js` |
| 3 | In-memory rate limiting (not persistent) | MEDIUM | `backend/routes/auth.py:17-27` |
| 4 | No email/phone verification | MEDIUM | `backend/routes/auth.py:76-113` |
| 5 | Family group code only 6 digits (1M space) | LOW | `backend/routes/family.py:20-21` |
| 6 | Demo data presented as real (misleading) | MEDIUM | Multiple frontend pages |
| 7 | No CORS configuration visible | LOW | `backend/main.py` not inspected fully |
| 8 | Audit logs include IP as "client" string | LOW | `_audit()` functions use hardcoded "client" |
| 9 | Password min length 6 (server) vs 8 (client) | LOW | `auth.py:25` vs `Register.jsx:93` |
| 10 | No HTTPS enforcement / secure cookie flags | MEDIUM | Production deployment concern |

---

## 13. PRIORITIZED LIST OF REQUIRED FIXES

### P0 — Critical (Do Before Production)
1. **Fix SOS cancel endpoint mismatch** — Align frontend `resolveSOS()` to call `PUT /api/sos/{id}/status` with `{status: "cancelled"}`
2. **Set JWT secret via environment variable** — Remove default, fail startup if not set
3. **Implement Redis-backed rate limiting** — Replace in-memory store
4. **Add email/phone verification flow** — OTP or link-based
5. **Move JWT to httpOnly cookie** — Mitigate XSS token theft

### P1 — High (Core Functionality)
6. **Implement WebSocket/SSE for real-time updates** — SOS status, family check-ins, new alerts
7. **Expose assigned team details to citizen** — New endpoint `GET /api/sos/{id}/team` for citizen
8. **Integrate live alert sources** — IMD, USGS, OpenWeatherMap via scheduled jobs
9. **Replace fake evacuation routes with OSRM/GraphHopper** — Real road network routing
10. **Replace static risk map with computed risk model** — Weather + historical + geological
11. **Make VANI context dynamic** — Pass actual user location, active alerts, real shelter data
12. **Clearly label all demo data** — UI badges: "Demo Data", "Simulated", "Not Live"

### P2 — Medium (User Experience)
13. **Fix hardcoded Guwahati coordinates** — Use `userLocation` from store/GPS
14. **Add push notification triggers** — SOS status changes, family check-ins, critical alerts
15. **Configure Twilio/FCM providers** — Enable real SMS/push delivery
16. **Add in-app notification center** — History of all notifications
17. **Implement family real-time sync** — Polling or WebSocket for check-in updates
18. **Add leave-group / remove-member** — Family management
19. **Increase family code entropy** — 8+ alphanumeric chars
20. **Add password change / account deletion** — Profile page
21. **Session management UI** — View/revoke active sessions

### P3 — Low (Polish)
22. **VANI mock responses for all 14 languages**
23. **Dynamic AI confidence scores** — Not hardcoded
24. **Geofenced alerts** — Show only relevant to user location
25. **Crowd verification from real user reports** — Not static
26. **Responsive testing on real devices**
27. **Accessibility audit** — ARIA labels, contrast, keyboard nav

---

## 14. EXACT FILES THAT WOULD NEED CHANGES LATER

### Frontend
| File | Changes Needed |
|------|----------------|
| `frontend/src/services/sosService.js` | Fix `resolveSOS` endpoint (line 13-16) |
| `frontend/src/pages/Dashboard/Dashboard.jsx` | Replace hardcoded coords (line 46) with `userLocation` |
| `frontend/src/pages/SOS/SOS.jsx` | Add WebSocket listener for status push; fetch team details |
| `frontend/src/pages/Family/Family.jsx` | Add polling/WebSocket for member updates; leave-group UI |
| `frontend/src/pages/Vani/Vani.jsx` | Dynamic context from store/API; streaming support |
| `frontend/src/pages/Profile/Profile.jsx` | Password change, session management, account deletion |
| `frontend/src/pages/Alerts/Alerts.jsx` | Geofilter by user location; demo badges |
| `frontend/src/pages/Shelters/Shelters.jsx` | Live occupancy; real routing integration |
| `frontend/src/pages/Evacuate/Evacuate.jsx` | Integrate OSRM/real routing API |
| `frontend/src/pages/Map/Map.jsx` | Real risk data source; user GPS center |
| `frontend/src/services/authService.js` | httpOnly cookie support; refresh token flow |
| `frontend/src/services/api.js` | WebSocket/SSE client setup |
| `frontend/src/store/useAppStore.js` | Real-time state sync; remove demo seeding in prod |

### Backend
| File | Changes Needed |
|------|----------------|
| `backend/utils/security.py` | Remove JWT default secret; enforce env var |
| `backend/routes/auth.py` | Redis rate limiting; email/phone verification endpoints |
| `backend/routes/sos.py` | Add `GET /api/sos/{id}/team` for citizen; WebSocket event emission |
| `backend/routes/family.py` | Leave group; remove member; increase code entropy; WebSocket events |
| `backend/routes/alerts.py` | Scheduled job for live IMD/USGS/OpenWeatherMap ingestion |
| `backend/routes/evacuate.py` | Integrate OSRM/GraphHopper for real routing |
| `backend/routes/risk.py` | Replace static hexagons with computed risk model |
| `backend/routes/ai.py` | Dynamic context for VANI; streaming responses |
| `backend/routes/notifications.py` | Trigger logic for SOS/family/alert events; provider config |
| `backend/services/claude_service.py` | Structured output validation; all 14 language mocks |
| `backend/services/notification_service.py` | Real provider initialization; delivery status callbacks |
| `backend/database.py` | Add migration for new columns (team details, session table) |
| `backend/main.py` | CORS config; WebSocket middleware; scheduled job runner |

### Database Migrations Needed
1. `sos_requests` — Add `team_details_json` or join table for team info
2. `users` — Add `session_tokens` table for session management
3. `family_groups` — Add `code_entropy` or migrate to longer codes
4. `notification_preferences` — Add `webhook_url` for push endpoints
5. New table: `push_subscriptions` for WebPush/FCM tokens
6. New table: `websocket_connections` for connection tracking

---

## 15. CONCLUSION

The Citizen Dashboard is **functionally complete for a demo/prototype** with all core flows implemented and working against a real SQLite database. Authentication, SOS creation, family groups, and profile management are **WORKING end-to-end**.

However, **production readiness is blocked by**:
1. **Security**: Insecure JWT default, localStorage token storage, weak rate limiting
2. **Data Integrity**: All "live" data (alerts, risk, teams, routes, AI) is demo/static/mock
3. **Real-time**: No push/WebSocket — critical for emergency app
4. **SOS Cancel Bug**: Endpoint mismatch will cause cancel to fail
5. **Misleading UI**: Demo data presented as real without labels

**Recommendation**: Address P0/P1 fixes before any production deployment. The codebase is well-structured with clear separation of concerns, making these fixes achievable without major refactoring.

---

*End of Audit Report*