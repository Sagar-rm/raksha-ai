# STEP_02_LIVE_EARTHQUAKE_REPORT

**Task:** Complete Live Earthquake Monitoring (USGS)  
**Project:** RAKSHA AI (`/home/panther/Projects/raksha-ai`)  
**Branch:** `main`  
**Date:** 2026-12-25  
**Status:** COMPLETE — implementation, automated tests, live USGS verification, and Chrome/CDP browser verification completed. No commits or pushes made.

---

## 1. Existing Implementation Findings

| Area | Finding |
|------|---------|
| **Backend service** (`backend/services/earthquake_service.py`) | Called USGS `all_day.geojson` (10 s timeout), filtered events with an India bounding box, and returned only `lat`, `lng`, `depth`, `magnitude`, `location`, `time`, `url`. It returned `_mock_earthquakes()` — 3 hardcoded earthquakes — when the provider returned non-200, raised an exception, **or returned no India events**. The response had no `id`, `source`, availability status, last-fetched timestamp, or stale labelling. There was no validation, cache, distance, or location parameter. |
| **Backend route** (`backend/routes/risk.py`) | `GET /api/risk/earthquakes` called `get_recent_earthquakes()` with no parameters and returned the bare list. No query validation or error mapping existed. |
| **Frontend service** (`frontend/src/services/disasterService.js`) | `fetchEarthquakes()` existed but was not used by any page. Its `catch` block returned 3 hardcoded events with fabricated timestamps (`Date.now() - ...`) and `source: 'demo-fallback'`. |
| **Frontend UI / map** | No page consumed earthquake data. The Citizen Dashboard, Disaster Risk Map, and Rescue responder console had no earthquake list, status, or epicenter markers. |
| **Tests** | No earthquake-specific tests existed in `backend/tests/` or `frontend/src/`. |

---

## 2. Files Modified

**Modified**
- `backend/services/earthquake_service.py` — rewritten: validated USGS client, response parsing, India + surrounding-region filtering, distance calculation, bounded TTL cache, stale-data handling, error handling; removed all mock events.
- `backend/routes/risk.py` — updated `GET /api/risk/earthquakes` with optional `lat`, `lng`, `radius_km` and `EarthquakeError` → HTTP error mapping.
- `frontend/src/services/disasterService.js` — `fetchEarthquakes()` now calls the backend with validation and propagates errors; removed hardcoded fallback events.
- `frontend/src/components/MapView/MapView.jsx` — added `earthquakeMarkers` prop, fixed epicenter marker layer, popup details, and legend entry.
- `frontend/src/pages/Dashboard/Dashboard.jsx` — added the shared earthquake panel to the citizen sidebar.
- `frontend/src/pages/Map/Map.jsx` — fetches earthquake data for the selected location, shows USGS status, and passes epicenters to the existing map.
- `frontend/src/pages/Rescue/Rescue.jsx` — added the shared earthquake panel to the existing responder Map tab.

**Added**
- `frontend/src/components/EarthquakePanel/EarthquakePanel.jsx` — shared display component with loading, empty, stale, and unavailable states.
- `backend/tests/test_earthquake.py` — 16 backend tests.
- `frontend/src/services/disasterService.test.js` — 10 service tests.
- `frontend/src/components/EarthquakePanel/EarthquakePanel.test.jsx` — 7 component tests.
- `frontend/src/components/MapView/MapView.test.jsx` — 2 map marker tests.

No new pages, dependencies, paid APIs, or infrastructure were added. Flood monitoring, VANI, Jeevan Score, and unrelated components were not changed.

---

## 3. API Endpoint Details

### Endpoint
`GET /api/risk/earthquakes`

### Query parameters
| Parameter | Type | Rules |
|-----------|------|-------|
| `lat` | float, optional | −90 to 90; must be paired with `lng` |
| `lng` | float, optional | −180 to 180; must be paired with `lat` |
| `radius_km` | float, optional | Default `1000`; allowed `50`–`2000` |

Invalid query ranges return **422** (FastAPI validation). Supplying only one coordinate, or invalid service-level coordinates/radius, returns **400**.

### Provider
- **USGS Earthquake Hazards Program** GeoJSON feed: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson`
- Free, no API key required; timeout **15 seconds**.
- Window: reported events from the last 24 hours (`window: "last_24_hours"`).

### Filtering and distance
- An event is relevant when it is inside the India bounding box (`lat 6..38`, `lng 68..98`) **or** within `radius_km` of the supplied user location.
- Distance uses the Haversine formula and is returned as `distance_km` (1 decimal). It is `null` when no location is supplied.
- Events are sorted newest first and capped at 100 (`MAX_EVENTS`).

### Response fields
Top level:
- `events`, `count`
- `source: "USGS"`, `provider: "USGS Earthquake Hazards Program"`, `provider_url`, `data_source: "usgs"`
- `status`: `"available"` | `"no_events"` | `"stale"`
- `available: true`, `cached`, `stale`, `window: "last_24_hours"`
- `last_fetched_at` (ISO UTC of the cached provider fetch)
- `query: { lat, lng, radius_km }`
- `stale_reason` (only when stale data is served after a provider failure)

Each event:
- `id` (USGS event ID)
- `magnitude`
- `location`
- `lat`, `lng`
- `depth_km`
- `time` (ISO UTC converted from USGS epoch milliseconds)
- `url` (official USGS event URL; falls back to the official event page URL when `properties.url` is absent)
- `distance_km` (when a user location is supplied)

### Error behavior
- Provider timeout → **504** (`USGS request timed out...`)
- Provider HTTP error, network error, malformed JSON, missing features list, or non-empty feed with no valid records → **502**
- No cache exists and provider fails → HTTP error; **never fabricated events**
- Expired cache exists and provider fails → **200** with `stale: true`, `cached: true`, `status: "stale"`, original `last_fetched_at`, and `stale_reason`
- Empty valid feed → **200** with `status: "no_events"`, `events: []`, `available: true` (distinct from provider failure)

### Caching
- Existing weather pattern reused conceptually: bounded in-memory `OrderedDict` cache (`EarthquakeCache`), TTL **300 seconds**, max **4 entries**, single raw-feed key `usgs:all_day`.
- Fresh cache serves requests without another USGS call; location filtering/distance is computed from cached events.
- Expired cache is retained so it can be returned explicitly labeled as stale on provider failure.
- No new external infrastructure or Redis dependency was added.

---

## 4. Actual USGS Connectivity Evidence

A live backend check was executed against the real USGS API through the FastAPI endpoint using a temporary SQLite database (no mocks):

```
LIVE HTTP 200
SOURCE USGS | PROVIDER USGS Earthquake Hazards Program | STATUS available | CACHED False | STALE False
COUNT 3 | LAST_FETCHED 2026-12-24T19:19:46.298301+00:00 | QUERY {'lat': 28.61, 'lng': 77.21, 'radius_km': 1000.0}
EVENT us7000u8c3 | M 5.0 | 17 km NNE of Dharamsala, India | lat/lng 32.3667 76.39 | depth_km 10.0 | time 2026-12-24T16:23:53.844000+00:00 | dist_km 425.0 | url https://earthquake.usgs.gov/earthquakes/eventpage/us7000u8c3
EVENT us7000u89s | M 4.8 | 15 km NNE of Netrakona, Bangladesh | lat/lng 25.0111 90.7791 | depth_km 10.0 | time 2026-12-24T05:23:15.754000+00:00 | dist_km 1403.8 | url https://earthquake.usgs.gov/earthquakes/eventpage/us7000u89s
EVENT us7000u89d | M 4.2 | western Xizang | lat/lng 34.418 86.715 | depth_km 10.0 | time 2026-12-24T03:29:11.270000+00:00 | dist_km 1107.7 | url https://earthquake.usgs.gov/earthquakes/eventpage/us7000u89d
SECOND HTTP 200 | CACHED True | STALE False | SAME_LAST_FETCHED True | COUNT 3
```

- First call fetched live data (`cached: false`).
- Second identical call was served from cached data (`cached: true`) with the same `last_fetched_at`.
- Browser CDP verification later observed **6** `/api/risk/earthquakes` responses, all **HTTP 200**.

---

## 5. Removed Static / Mock Data

Removed:
1. `backend/services/earthquake_service.py` — `_mock_earthquakes()` and all three silent fallback paths (non-200, exception, empty India result).
2. `frontend/src/services/disasterService.js` — hardcoded three-event fallback with fabricated relative timestamps.

No hardcoded, random, or generated earthquake events remain in the operational earthquake flow. Test payloads are explicit fixtures used only in automated tests. No future earthquake prediction, magnitude-based severity claims, or impact zones were added.

Not changed (out of scope): `/api/risk/map` risk hexagons remain the pre-existing simulated demo data, still labeled as demo on the Map page.

---

## 6. Frontend Integration Details

### Service
`frontend/src/services/disasterService.js`:
- `fetchEarthquakes(lat, lng, radiusKm)` validates paired coordinates and radius locally, calls `GET /api/risk/earthquakes` with `timeout: 30000`, and returns the backend payload.
- Errors propagate to callers; no mock fallback exists.

### Shared panel (`EarthquakePanel`)
- Added to the **Citizen Dashboard** sidebar after the Weather card, using the existing `userLocation` (GPS/manual/persisted) from the store.
- Added to the **Responder Rescue** page inside the existing **Map** tab, using the responder's `myLocation` when available or the store `userLocation`.
- Loads on mount and when the selected location changes; refreshes every 5 minutes; ignores stale out-of-order responses.
- Shows:
  - Loading skeleton and “Loading earthquake data…” text
  - Reported events: magnitude (`M 5.0`), location, depth, distance from selected location, event date/time, USGS event link
  - Source badge and footer: `Source: USGS` and last updated timestamp (`USGS · live` / `USGS · cached` / `USGS · stale`)
  - Empty state: “No reported earthquakes…” plus “An empty list does not mean the area is safe.”
  - Stale warning when cached data is served after live refresh failure
  - Unavailable state with error detail and Retry button
  - Note that reported events are not official emergency warnings and magnitude alone does not show local danger
  - Location prompt when no location is set (distance unavailable)
- Event list displays up to 8 events by default.

### Map integration
- `MapView` now accepts `earthquakeMarkers` and renders fixed-size orange epicenter markers (not impact zones) with validation via `isValidLatLng`.
- Marker popup shows magnitude, location, depth, distance (when available), event date/time, and USGS event link; legend shows “USGS Earthquakes”.
- `Map.jsx` fetches USGS data for the selected location, shows a status strip for loading/stale/empty/unavailable/live data, counts USGS earthquakes in the legend, and passes valid epicenters to the map. The existing “earthquake” filter pill toggles the markers.
- Existing title/layout/theme/navigation were preserved; no redesign or new page was created.

---

## 7. Exact Test Results

### Backend (`pytest`)
Command: `cd backend && ANTHROPIC_API_KEY= TEST_MODE=true ./venv/bin/python -m pytest tests -q`

```
60 passed, 84 warnings in 21.11s
```

- 44 pre-existing tests (auth, SOS lifecycle, RBAC, IDOR, admin, weather, VANI security) — all passed.
- 16 new tests in `backend/tests/test_earthquake.py`:
  - Successful provider response normalization/filtering, malformed feature skipping, official URL fallback
  - Empty results → `no_events`, no mock data
  - Cache hit without second provider call; bounded cache eviction
  - Stale cache served on provider timeout and HTTP error, with original timestamp and reason
  - Timeout with no cache → 504; request error/HTTP error/malformed JSON/malformed payload → 502
  - Distance calculation (Delhi–Mumbai ~1150 km)
  - Location changes alter filtering and distance; fresh cache reused across location changes
  - Invalid coordinates and radius validation (422/400)

### Frontend (`vitest`)
Command: `cd frontend && npm test -- --run`

```
Test Files  9 passed (9)
Tests       46 passed (46)
Duration    12.53s
```

- 27 pre-existing tests across auth, API, weather, Family, Rescue, Vani — all passed.
- 19 new tests:
  - `disasterService.test.js` — 10 tests (params, no-location request, error propagation, coordinate/radius validation)
  - `EarthquakePanel.test.jsx` — 7 tests (loading, event details/source/link, empty state caveat, stale state, unavailable + Retry, location-change refetch/distance update, no-location prompt)
  - `MapView.test.jsx` — 2 tests (epicenter marker rendering/popup/USGS link/legend, invalid coordinate skipped)

### Production Build (`vite build`)
Command: `cd frontend && npm run build`

```
✓ 185 modules transformed.
dist/index.html                   1.30 kB │ gzip:   0.66 kB
dist/assets/index-C7dTIqAZ.css   73.15 kB │ gzip:  16.01 kB
dist/assets/index-Bttoj1e8.js   703.47 kB │ gzip: 206.76 kB
✓ built in 10.96s
```

Only the pre-existing non-fatal chunk-size warning appeared.

### Lint (`oxlint`)
Command: `cd frontend && npm run lint`

```
Found 12 warnings and 0 errors.
Finished in 93ms on 65 files
```

All 12 warnings are pre-existing in unrelated files; no new warnings were introduced.

---

## 8. Browser Verification Status

**COMPLETED** using headless **Chrome 143.0.7499.169** controlled over Chrome DevTools Protocol (CDP), against:
- Temporary backend on `127.0.0.1:8001` using temporary SQLite database `/tmp/raksha_step02_browser.db`
- Frontend Vite dev server on `127.0.0.1:5174` with `VITE_API_URL=http://localhost:8001`

Observed in the real browser:
1. **Citizen Dashboard**: authenticated session loaded the existing dashboard; “Recent Earthquakes” panel rendered live/cached USGS events (M 5.0 Dharamsala, M 4.8 Netrakona, M 4.2 western Xizang) with depth, event date/time, USGS links, `Source: USGS`, and `Last updated`. Manual location was set through the existing Weather controls to Delhi (`28.61, 77.21`); the panel updated to show distances (e.g. **425 km from your location** for Dharamsala) and badge `USGS · cached` (backend cache already populated by the earlier live fetch).
2. **Disaster Risk Map (`/map`)**: status line showed `USGS Earthquakes (3)`; **3 earthquake markers** rendered among 11 total Leaflet markers; clicking an earthquake marker opened a popup containing `M 5.0 Earthquake`, `17 km NNE of Dharamsala, India`, `Depth: 10 km`, `Distance: 425 km`, `24 Dec 2026, 09:53 pm`, and a working USGS event link.
3. **Responder Rescue (`/rescue`)**: approved test responder opened the console, clicked the existing **Map** tab, and the earthquake panel rendered with the same USGS data and source.
4. **Network / errors**: 6 `/api/risk/earthquakes` browser responses were all **HTTP 200**; **0 uncaught page exceptions** were recorded.
5. Screenshots captured: `/tmp/step02_dashboard.png`, `/tmp/step02_map.png`, `/tmp/step02_rescue.png`.

Notes:
- Browser authentication used tokens from the real temporary backend API stored in `localStorage` (not the login form UI).
- A second in-browser location change to Guwahati was not confirmed in the CDP session; location-change behavior is verified by the backend test and the `EarthquakePanel` rerender test.
- Temporary servers/Chrome were stopped after verification.

---

## 9. Regression Results

- **Backend:** all 44 pre-existing tests passed, including `tests/test_api.py` (authentication, VANI security, SOS lifecycle, RBAC, IDOR, admin) and `tests/test_weather.py` (Open-Meteo weather, caching, stale/error handling).
- **Frontend:** all 27 pre-existing tests passed, including `Rescue.test.jsx`, `Family.test.jsx`, `Vani.test.jsx`, `authService.test.js`, `api.test.js`, and `weatherService.test.js`.
- **Build and lint:** production build succeeds; 0 lint errors.
- **Scope:** no VANI, Jeevan Score, flood monitoring, or unrelated component changes. Existing Weather, SOS, Rescue, Family, and authentication flows remain functional.
- **Database:** no reset or direct modification. All automated tests and browser verification used temporary SQLite databases. A read-only check of `backend/raksha_ai.db` showed its 13 pre-existing user rows and none of the temporary browser test accounts. A pre-existing `uvicorn --reload` dev server (started at 00:20 on port 8000) was running during the work; it watches backend edits and may reload normally. No test data was written to the original database.
- **Git:** no commits, pushes, resets, or destructive commands.

---

## 10. Remaining Limitations

1. **India filter is a bounding box**, not an exact country polygon. It includes nearby regions inside the box (e.g. parts of Bangladesh/Nepal) and adds a radius around the user location; this matches the “India and surrounding region” goal but is not border-exact.
2. **Recent window only:** uses USGS `all_day.geojson` (last 24 hours). No date-range or magnitude filtering is implemented.
3. **Cache freshness:** backend TTL is 5 minutes, so newly reported events can take up to 5 minutes to appear; stale cached data can be served during provider failure with its original `last_fetched_at` and a warning, with no maximum stale age limit.
4. **Single-process cache:** in-memory cache is not shared between multiple backend workers or persisted across restarts.
5. **No official emergency warnings:** USGS reported events are not official warnings; the UI states this. No IMD/NDMA warning integration was added.
6. **Map behaviour:** earthquake epicenters are shown on the existing citizen Disaster Risk Map; the Rescue responder view shows the earthquake panel in the Map tab but does not add epicenter markers to the responder map. Risk hexagons on `/map` remain pre-existing simulated demo data.
7. **Endpoint remains public:** `GET /api/risk/earthquakes` is a read-only public USGS proxy and was not given a new auth requirement to avoid breaking the existing public Map page.
8. **Browser verification notes:** used API-issued tokens and a temporary database; interactive login form and a second browser location change were not exercised. Location-change behavior is covered by automated tests.
9. **Live data changes:** the recorded USGS event counts/values are a snapshot from the verification time.

---

## 11. Final Completion Status

**COMPLETE**

- Backend uses the official USGS API with validated responses, India + surrounding-region filtering, required event fields, source/status/last-fetched timestamp, timeout, bounded cache, explicit stale data, and clear separation of empty results vs provider failure.
- All hardcoded earthquake events and silent mock fallbacks were removed from backend and frontend operational paths.
- Frontend displays recent reported earthquakes with magnitude, location, depth, distance, date/time, USGS source, last updated, loading/empty/stale/unavailable states, and epicenter markers on the existing map, integrated into the Citizen Dashboard, Map page, and Responder Rescue Map tab.
- Backend: **60/60 tests pass**. Frontend: **46/46 tests pass**. Production build succeeds. Lint: **0 errors**.
- Live USGS request verified (HTTP 200, real events) and browser verification completed via Chrome/CDP with real rendering and HTTP 200 responses.
- No fake operational earthquake events, random values, earthquake predictions, arbitrary impact zones, paid APIs, or unrelated refactors were added. No commits or pushes were made.
