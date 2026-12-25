# Raksha AI — final completion report

**Verification date:** 25 December 2026 · **Scope:** local college submission, isolated SQLite databases, production React build, FastAPI and Chrome.

## 1. Executive summary

**20 of 21 browser checks passed. One was blocked: a live VANI response.** Chrome exercised the citizen, family, responder and administrator workflows. The browser received live responses from Open-Meteo Forecast, Open-Meteo Flood, USGS and OSRM. The AI tests used a backend with its provider key deliberately disabled to prevent charges.

The results support a supervised demonstration. Official Indian warning ingestion and a Jeevan overlay on the risk map remain incomplete. GPS checks used Chrome geolocation emulation. No real dispatch, physical device or emergency-service connection was tested.

## 2. Root causes of manual failures

| Area | Finding |
|---|---|
| Dashboard | Earlier location guards could skip valid zero coordinates and changes during a request. Hourly forecasts began at midnight. The weather card requires a confirmed location. |
| Frontend/API | A base of `/` could produce `//api/...` in direct fetches. The app also maintained different alert and risk data in the browser and backend. |
| SOS and rescue | A stored team position did not establish that a responder was tracking. Claims, cancellation, assignment and closure needed server confirmation and synchronization across sessions. |
| Family | Persisted messages alone did not restore or synchronize the conversation. Membership, check-in and consent state needed refreshing. |
| Risk and AI | The earlier score and AI context used mismatched weather fields, hardcoded defaults and synthetic fallback values. Routing could display a line without a successful provider response. |

These are identified defects and workflow prerequisites. There is insufficient evidence to attribute every original failure to a stale process or migration. The original environment was not overwritten to reproduce them.

## 3. Features preserved

All six previously confirmed features passed again: USGS visibility (#3), family creation (#11), code-based joining (#12), one-family enforcement (#13), map markers (#17) and shelter listing (#18). The existing React/Vite, FastAPI, SQLite, Leaflet, multilingual chat and dark-theme interfaces remain in use.

## 4. Bugs fixed

- Normalized the API base for direct-origin and same-origin deployments. Location-dependent requests use the selected coordinates and guard against stale responses. The hourly window starts at the provider's current hour.
- Synchronized SOS state using authenticated event streams and polling fallback. Verified conflicting claims, unauthorized cancellation, status refresh, history and GPS cleanup. Stale or missing fixes no longer supply a live team marker.
- Restored family messages after reload, synchronized two sessions, and cleared the shared coordinates on consent revocation.
- Aligned alert fields and active/expiry filtering. Removed fabricated success responses for AI and road routing. Missing routing data surfaces an error.
- During final verification the browser runner needed asynchronous context creation and selectors corrected. These were test issues; no application redesign was made.

## 5. Essential functionality implemented

- Open-Meteo river discharge, forecast, trend, source and model disclosure on the dashboard.
- Server-calculated Jeevan score, contributing factors, source list and missing-input handling.
- Alert-derived risk markers and USGS epicenters. Authorized administrator alerts are the available warning channel.
- Authenticated VANI, recommendations and situation reports with server-side context and explicit provider errors. Live model output remains blocked.
- Administration of users, responder approval/deactivation, team status and membership, SOS monitoring, alert CRUD, shelter status and audit history.

## 6. Backend-to-frontend integration matrix

Paths below are relative to `/api`. The check numbers refer to section 7.

| Frontend | Backend | Verification |
|---|---|---|
| `/login` | `auth/login`, `auth/register` | UI login and role redirects; registration used the API |
| `/dashboard` | `risk/weather`, `risk/earthquakes`, `risk/flood`, `risk/score` | #1–4; section 8 |
| `/sos` | `sos`, `sos/my`, `sos/{id}/team`, `sos/{id}/events`, `sos/{id}/status` | #5, #8–10 |
| `/rescue` | `sos/active`, `sos/queue/events`, `sos/{id}/claim`, `assign` and `status` under that incident, `sos/history`, `rescue/location`, `rescue/team-locations` | #6–10 |
| `/family` | `family/my`, `family/group`, `family/join`, `family/group/{id}/messages`, `family/checkin` | #11–16 |
| `/alerts`, `/map` | `alerts`, `risk/map`, `risk/earthquakes`, `ai/report/{alert_id}` | #17; admin warning displayed, AI report 503 |
| `/shelters`, `/evacuate` | `evacuate/shelters`, `evacuate/route` | #18–19 |
| `/vani` | `ai/vani` | #20; error path verified |
| `/admin` | `admin/stats`, `admin/users` and user actions, `admin/audit`, `admin/shelters`, `rescue/teams`, `rescue/responder-teams`, `sos/active`, `alerts` | #21 |

## 7. All 21 browser checklist results

**PASS 20 · FAIL 0 · BLOCKED 1 · UNVERIFIED 0.** These are Playwright-driven checks in a real headless Chrome browser, not a human-operated device test. Each verdict applies to the named interaction.

| # | Check | Result | Observed evidence |
|---:|---|---|---|
| 1 | Weather card visible | PASS | `/dashboard` displayed 19.9 °C, clear sky at 26.14, 91.74. |
| 2 | Location change updates weather | PASS | Change location → 28.61, 77.21 updated the request, coordinates and card to 16.1 °C. |
| 3 | Earthquake data visible | PASS | Two USGS events appeared, including M 5.0. |
| 4 | Source and timestamp visible | PASS | Weather showed “Open-Meteo (live) · just now”; USGS showed 25 Dec 2026, 09:11 am. |
| 5 | SOS creation | PASS | Hold and confirm on `/sos` returned HTTP 201 and showed an active request ID. |
| 6 | Responder receives incident | PASS | `/rescue` showed the same ID in an authorized responder session. Queue persisted across reload. |
| 7 | Claim and team assignment | PASS | Acknowledgement persisted, a competing claim was rejected and assigning the authorized test team changed the incident to responding. |
| 8 | GPS start and stop | PASS | Chrome permission denial, retry, two emulated fixes with 9 m and 6 m accuracy, movement, staleness and stop were exercised. Tracking and marker state changed. |
| 9 | Citizen receives status update | PASS | Citizen saw acknowledgement, assignment and team location. Bearer-authenticated SSE and a separate polling fallback were exercised. |
| 10 | Incident resolution | PASS | Responder confirmed resolution; the citizen saw confirmation and the responder's read-only history survived reload. Cancellation was also exercised. |
| 11 | Create family | PASS | `/family` created a group and displayed its eight-character code, matching SQLite. |
| 12 | Second user joins using code | PASS | Separate citizen session joined with the code; two membership records and both member views were verified. |
| 13 | Duplicate family creation blocked | PASS | Setup form disappeared. An authenticated duplicate create request from Chrome returned HTTP 400. |
| 14 | Chat between two accounts | PASS | Both users sent and received a message in separate open sessions. |
| 15 | Messages retained after refresh | PASS | Both messages remained after both tabs reloaded; two rows persisted in `family_messages`. |
| 16 | Location sharing and consent revocation | PASS | Explicit check-in stored the emulated fix and the other user saw the sharing indicator. Revocation cleared consent, set both coordinates to NULL and removed the indicator in both views. |
| 17 | Map markers visible | PASS | `/map` rendered one isolated admin alert marker, one risk circle and two USGS markers. |
| 18 | Shelters displayed | PASS | `/shelters` displayed eight reference entries and eight map markers. |
| 19 | Evacuation route works | PASS | `/evacuate` displayed a live OSRM route to Kendriya Vidyalaya Shelter: 1.113 km, 4 minutes returned, 28 geometry points and a map path. |
| 20 | VANI responds through the configured real provider | **BLOCKED** | Authenticated send reached `POST /api/ai/vani`; the isolated backend returned 503 and the UI explained the missing provider. No paid request was authorized. A successful model response remains unverified. |
| 21 | Admin Dashboard loads and essential controls work | PASS | All eight tabs loaded. Approved one responder, rejected another, changed and restored a role, deactivated/reactivated a user, changed team status, assigned a responder, created/edited/deleted an alert, restored shelter status and verified audit entries. SOS monitoring was checked in its empty state. |

## 8. Separate feature verification

| Feature | Result | Scope |
|---|---|---|
| Flood | PASS | Both locations returned HTTP 200. Guwahati returned 0.66 m³/s, stable trend. The card displayed units, forecasts, source, update age and the model-based estimate disclosure. |
| Administrator warnings | PASS | An isolated high-severity flood alert appeared with its description and administrator source. The administrator subsequently updated and deleted it. |
| Official Indian warning ingestion | UNVERIFIED | Feeds were reachable. There is no ingestion pipeline in this build. |
| Risk map | PASS | The active alert and USGS events rendered with a source timestamp. Risk circles encode alert severity. |
| Jeevan dashboard | PASS | Guwahati returned 4/100 Low; Delhi returned 9/100 Low. The Delhi card matched the server score and level. The response included explanatory factors and sources. |
| Jeevan score on map | UNVERIFIED | The current map uses alert severity instead of a location-specific Jeevan score. |

**Scoring rules.** `backend/services/jeevan_service.py` sums available contributions, clamps to 0–100 and rounds. Higher means more risk. Bands: 0–20 Low, 21–40 Moderate, 41–60 High, 61–80 Very High, 81–100 Critical. The rules are experimental and have no scientific validation as a disaster prediction.

- Rain: the greater of current rain and the first six forecast hours' precipitation. At 0.5/2/10/20/50 mm the contribution is 3/8/15/25/35 points.
- Wind: 25/40/60/90 km/h gives 3/8/15/25 points. Heat: 36/38/40/42/45 °C gives 3/6/10/14/20 points. Cold: ≤5 °C gives 5 points, ≤0 °C gives 10.
- Discharge: forecast maximum or current value, logarithmic scale from 10 to 10,000 m³/s, 0–25 points; rising adds 3 within the cap for positive discharge.
- Quakes: strongest contribution, linear from magnitude 3.5 to 6.5, capped at 20. Full weight within 50 km, half through 200 km, zero beyond, 60% for unknown distance.
- Alerts: low/moderate/high/critical add 3/8/15/25 each, capped at 30. Known distances beyond 100 km are excluded. Missing inputs are disclosed and contribute no points. Without weather, flood or a reported quake the score is unavailable. Partial inputs can understate risk.

## 9. External APIs and actual connectivity

| Service | Observed outcome |
|---|---|
| Open-Meteo Forecast and Flood | Live HTTP 200 responses through the backend and displayed in Chrome. Discharge is a model estimate, not an official warning. |
| USGS Earthquake Hazards Program | Live all-day GeoJSON accessible. Dashboard and map rendered filtered reported events. |
| OSRM public routing | Live route and geometry displayed on `/evacuate`. The SOS test separately forced routing failure and checked that no substitute path appeared. Road safety, pedestrian suitability and travel time were not independently verified. |
| NDMA Sachet and IMD CAP/RSS | Feed access succeeded during connectivity checks. No official warnings were imported. Reachability does not establish permission to redistribute or validate coverage. |
| Anthropic | Backend configuration was present. No billable call was made. Model availability, entitlement, quota and response quality remain unknown. No Gemini key was available. |

## 10. Static reference data retained

The existing eight-entry shelter directory, emergency contact references, city coordinates, language choices, weather-code tables and icons remain. The directory is a reference dataset. Occupancy, capacity, contact details and operational readiness were not independently confirmed. No shelter or rescue organization was contacted.

## 11. Mock data removed

Normal startup no longer seeds demo alerts or test rescue teams. Client-side demo alert injection, the default Jeevan value of 73, random risk polygons, fallback routes and simulated AI replies were removed from the operational paths. Active listings exclude demo and expired alerts. Existing rows in the original database were preserved. Five rescue-team fixtures are available only under `TEST_MODE=true`; all test accounts, test incidents and the test warning were isolated.

## 12. Frontend navigation

| Role | Exact path and interaction |
|---|---|
| Citizen | `/login` → `/dashboard` → Weather → enter latitude/longitude → Set → Change location. See Recent Earthquakes, River Flood and Jeevan Risk Score on the same page. |
| Citizen | `/sos` → hold the SOS control → Send SOS Now → status, team location, Refresh status or cancellation. |
| Responder | `/login` → `/rescue` → Incidents → select ID → Claim & Acknowledge Incident → Assign Rescue Team → Start Tracking / Stop Tracking → Mark Resolved → Confirm Resolved → History. |
| Family | `/family` → Create a Group or Join a Group → Family Chat. Under Your Check-In, opt in → I Am Safe — Check In → Revoke Location. |
| Citizen | `/alerts` → select alert → details and AI Situation Report; `/map` → Disaster Risk Map. |
| Citizen | `/shelters` → Use My Location → list/map; `/evacuate` → Use GPS → Find Evacuation Route → Route Details. |
| Citizen | `/vani` → Message input → Send message. |
| Admin | `/login` → `/admin` → Overview, Users, Pending, Rescue, SOS, Alerts, Shelters, Audit. Use Refresh to reload audit entries. |

## 13. Backend and frontend test results

- Backend, from `backend/`: `ANTHROPIC_API_KEY= TEST_MODE=true ./venv/bin/python -m pytest tests -q` — **92 passed**. Provider generation was mocked in automated AI tests.
- Frontend, from `frontend/`: `npm test -- --reporter=dot` — **77 passed across 14 files** in 42.66 seconds. Log: `/tmp/opencode/checklist-evidence/vitest.log`.
- `VITE_API_URL=/ npm run build` — **passed**, 188 modules, `dist/assets/index-DEluUCHE.js` (728.86 kB, 212.30 kB gzip). Vite warned that a chunk exceeds 500 kB.
- `npm run lint` — **exit 0**, two warnings: unused `id` in `src/test/setup.js:31` and duplicate `user_id` in `src/pages/Family/Family.test.jsx:82`.

## 14. Actual browser verification evidence

Playwright drove `/usr/bin/google-chrome` against the compiled app. The five checklist sections used separate temporary backends, databases and local proxies on ports 15174–15178. The runner registered isolated users and promoted only its own test administrator in SQLite. The SOS runner used API-authenticated sessions and isolated approved team memberships. GPS was emulated and service workers were disabled.

**Local evidence:** `/tmp/opencode/checklist-evidence/` on the verification machine. Temporary files are outside Git and may be cleared by the host. Use the named successful section outputs; `checklist-failure.json` is an earlier test-selector failure.

| Evidence file | Screenshot numbers / coverage |
|---|---|
| `dashboard-results.json` | `01-dashboard-guwahati.png`, `02-dashboard-delhi.png` |
| `admin-results.json` | `03-admin-overview.png`, `04-admin-audit.png`, `05-responder-assigned-team.png`, `08-alerts-admin-warning.png`, `09-map-markers.png`, `13-admin-alert-deleted.png` |
| `family-results.json` | `06-family-chat.png`, `07-family-after-revoke.png` |
| `route-results.json` | `10-shelters-list.png`, `11-evacuation-route.png` |
| `vani-results.json` | `12-vani-unconfigured.png` |

Both SOS runs exited successfully. `/tmp/opencode/sos-final.log` records creation (201), claim (200), competing claim (409), assignment (200), an unauthorized cancellation (403), resolution and cancellation after reload. `/tmp/opencode/sos-final-gps.log` records authenticated streams, permission retry, movement on both maps, stop, stale-marker removal, 20-second polling fallback, closed-incident isolation and logout cleanup.

The five section runs reported zero uncaught page errors. The recorded HTTP errors were the intended duplicate group rejection (400), disabled AI report (503) and disabled VANI (503). No other error response was observed by those API checks. SOS negative tests separately exercise rejected authorization, conflicts, unavailable routing and interrupted streams.

Browser commands from the repository root, with Playwright available to Node and `SOS_TEST_CHROMIUM=/usr/bin/google-chrome`:

```sh
CHECK_SECTION=admin CHECK_PORT=15174 node frontend/tests/checklist-browser.cjs
CHECK_SECTION=family CHECK_PORT=15175 node frontend/tests/checklist-browser.cjs
CHECK_SECTION=dashboard CHECK_PORT=15176 node frontend/tests/checklist-browser.cjs
CHECK_SECTION=route CHECK_PORT=15177 node frontend/tests/checklist-browser.cjs
CHECK_SECTION=vani CHECK_PORT=15178 node frontend/tests/checklist-browser.cjs
node frontend/tests/sos-browser.cjs
node frontend/tests/sos-browser.cjs --gps
```

The local runner used `NODE_PATH=/home/panther/Projects/DevTracker/node_modules` to resolve the already-installed Playwright package. It used the backend's existing `venv`.

## 15. Database and migration status

The original `backend/raksha_ai.db` was inspected read-only. It contains `family_messages`, while `alembic_version` reports `f106d4e33577`. A fresh isolated Alembic upgrade reached `a1b2c3d4e5f6` (head) and included `family_messages`. The fresh database result does not establish that upgrading the existing file is safe. No reset, stamp or migration was applied to the original file. Back up and compare its schema with the migration before authorizing any change.

## 16. Configuration and startup

Use the existing backend virtual environment and frontend dependencies. The following local startup uses a fresh temporary database and disables paid AI. Run each block from the repository root in its own terminal:

```sh
cd backend
export DATABASE_URL="sqlite:///$(mktemp -d)/raksha.db"
export SECRET_KEY="$(./venv/bin/python -c 'import secrets; print(secrets.token_hex(32))')"
export ENVIRONMENT=development TEST_MODE=false ANTHROPIC_API_KEY=''
export ALLOWED_ORIGINS=http://localhost:5173
./venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

```sh
cd frontend
VITE_API_URL=http://127.0.0.1:8000 npm run dev -- --host localhost --port 5173
```

Open `http://localhost:5173/login`. A fresh normal database has no privileged users or test teams. The browser runners provision their own isolated roles. Use authorized existing accounts and team records for a role-based demonstration. A build with `VITE_API_URL=/` requires a same-origin proxy forwarding `/api` and `/health` with streaming support. Keep `ANTHROPIC_API_KEY` and any approved `ANTHROPIC_MODEL` override on the backend only. `OSRM_BASE_URL` defaults to `https://router.project-osrm.org`.

## 17. Remaining blockers and limitations

- **VANI:** approval for a potentially paid provider call is outstanding. The configured model must be verified against the account. Live recommendations and AI situation reports also remain unverified.
- **Warnings and risk:** official feed ingestion and a map display of the calculated Jeevan score remain incomplete. Model forecasts and local rules cannot establish safety.
- **Operations:** no physical GPS, real dispatch, verified live shelter availability or field navigation test. Route-block reporting returns HTTP 501. The responder routing outage was tested; the successful live route was on the evacuation page.
- **Admin scope:** rejection deactivates a responder and records the action. The pending query still matches unapproved users, so a rejected account can reappear after refresh. The UI edits shelter status; additional shelter fields are API-only. Team status and assignments require existing teams.
- **Deployment:** migration history differs from the original schema. Production hosting, background delivery, service-worker caching and external emergency integrations were outside this run.

## 18. Submission readiness assessment

**Ready for a supervised college demonstration of the 20 passing interactions.** The live-provider requirement remains blocked. Present official warning ingestion and the map's Jeevan layer as unfinished. The evidence does not establish readiness for public emergency response.
