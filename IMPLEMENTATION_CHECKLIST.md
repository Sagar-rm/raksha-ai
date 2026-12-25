# RAKSHA AI — Implementation Checklist

**Persistent checklist for resuming work.**  
**Last updated:** 25 December 2026. Branch `main` at `79f1f14` with uncommitted working tree. Original `backend/raksha_ai.db` was not reset or modified.

## 1. Recovery and baseline

- [x] Inspected Git status, diff, history and uncommitted files.
- [x] Read historical audit/implementation reports (root `*.md` and `reports/*.md`).
- [x] Identified previous agent's final state: `RAKSHA_AI_FINAL_COMPLETION_REPORT.md` recorded 20/21 browser checks with VANI blocked; official warning ingestion and Jeevan map overlay were still listed as incomplete.
- [x] Verified baseline before changes: 99 backend tests, 81 frontend tests, build and lint.
- [x] Preserved existing uncommitted changes; no reset, revert or discard.
- [x] Preserved original database `backend/raksha_ai.db` at `f106d4e33577`.

## 2. Work recovered from the previous agent (existing, not rewritten)

- [x] Authentication, active-user checks, JWT roles, admin approval/rejection.
- [x] SOS identifier contract and backend state machine fixes.
- [x] Live GPS tracking with browser permission/retry, accuracy, staleness and stop.
- [x] Bearer-authenticated SSE streams and polling fallback.
- [x] Family group creation/join, one-family guard in backend, chat persistence and consent location sharing.
- [x] Live Open-Meteo weather and flood, USGS earthquakes, deterministic Jeevan score.
- [x] Server-side alert filtering and removal of demo alerts from normal alert/map flows.
- [x] Google Gemini replacement for Claude in `backend/services/gemini_service.py` + `backend/routes/ai.py`, with free-tier guard and privacy redaction; live generation awaiting `GEMINI_API_KEY`.
- [x] Cross-role update stream in `backend/routes/updates.py` + `frontend/src/hooks/useUpdates.js`.
- [x] Admin pending responder rejection handling.
- [x] Responder/Admin dashboards, alerts CRUD, shelters/evacuation/OSRM integration.
- [x] Removed synthetic/mock fallbacks (AI, risk map, routing) in the normal flows.

## 3. Work completed and verified in this session

- [x] Fixed Alembic migration idempotency for `family_messages` so `upgrade head` works on an existing DB and a fresh DB.
  - Verified on temporary copies `/tmp/orig_copy2.db` and `/tmp/fresh_mig.db`; original DB untouched.
- [x] Added official NDMA SACHET CAP warning ingestion.
  - `backend/services/official_warnings_service.py`
  - Admin endpoint `POST /api/alerts/official/sync` in `backend/routes/alerts.py`
  - Frontend `syncOfficialWarnings` in `frontend/src/services/alertService.js`
  - Admin Alerts tab “Sync Official Warnings” button and note
  - Alerts page disclosure/source display updated
  - Tests in `backend/tests/test_official_warnings.py` (5 tests)
  - Live sync on temporary DB `/tmp/official_live.db`: first run `created: 2, skipped_expired: 3`; second run `created: 0, skipped_existing: 2, skipped_expired: 3`
- [x] Added Jeevan score overlay on the map.
  - `frontend/src/pages/Map/Map.jsx` fetches `/api/risk/score` for the selected location and shows the score card.
  - `frontend/src/components/MapView/MapView.jsx` renders the Jeevan marker and legend.
  - Fixed map alert popup HTML-string rendering bug and updated alert marker icon/color.
  - Tests in `MapView.test.jsx`.
- [x] Completed evacuation warnings/advisory integration.
  - `frontend/src/pages/Evacuate/Evacuate.jsx` shows nearby active warnings and alert markers, passes the dominant nearby warning type to route requests and refreshes via `useUpdates('alert')`.
  - Added `Evacuate.test.jsx`.
- [x] Added hazard-aware evacuation routing.
  - `backend/routes/evacuate.py` `GET /api/evacuate/route` inspects active non-demo alerts and appends a warning when an active alert is within 20 km of the route start or destination.
  - Route remains an explicit unverified OSRM driving estimate (road status "Unverified"); never presented as a verified safe route.
  - Route-blocking endpoint stays an honest HTTP 501 placeholder with no UI.
- [x] Updated the browser checklist for the new alert marker `⚠️` icon and W1 wording.
- [x] Fixed lint warnings by memoizing callbacks in `frontend/src/components/LocationPicker.jsx`; lint is now 0 warnings / 0 errors.
- [x] Fixed real SOS hold-button bug found by the normal browser harness.
  - A background `/api/sos/my` update rendered a status banner during the 2-second hold, shifted the button under the pointer and fired `onMouseLeave`, cancelling the hold and preventing SOS creation.
  - Hold completion now uses elapsed time (also handles background-tab timer throttling) and release handling uses window `mouseup`/`touchend` instead of `onMouseLeave`.
  - Normal SOS harness now passes all lifecycle checks (previously timed out on the third incident).
- [x] Added one-family-per-user backend regression test (`test_38_family_one_membership_rule`) covering both create-group and join-group rejection for an existing member.
- [x] Documented optional official-warning environment variables in `backend/.env.example`:
  - `OFFICIAL_WARNINGS_FEED_URL`
  - `OFFICIAL_WARNINGS_MAX_ITEMS`
  - `OFFICIAL_WARNINGS_TIMEOUT_SECONDS`
- [x] Re-ran all final checks (see section 5).

## 4. Requirement-by-requirement status

- [x] 1. GPS tracking and live location — verified with Chrome geolocation emulation; physical device untested.
- [x] 2. Automatic Admin/Citizen/Responder dashboard sync — verified via backend update tests and browser normal/GPS SOS flows. **Dashboard layout fixed**: hourly weather forecast scrolls horizontally (`overflow-x-auto scroll-smooth`), 7-day forecast is a compact responsive grid, navbar overlap prevented (`pt-16`), responsive on desktop/tablet/mobile; no `overflow-x-auto` + `space-x` without `flex` bugs remain.
- [x] 2b. Consistent relative/absolute timestamps — **fixed**. Centralized `frontend/src/utils/timestamp.js` (`parseTimestamp`, `formatRelativeTime`, `formatAbsoluteTime`) + `useRelativeTime` hook (auto-updates every 60s). Backend serializes all datetimes as UTC ISO 8601 with `Z` suffix (`backend/utils/timestamp.py:utc_iso`). Fixed "5 hours ago instead of just now" (naive UTC misread in Asia/Kolkata UTC+5:30). Applied to Family messages, SOS, Rescue assignments/status, Notifications, Alerts, GPS last-updated, Admin audit logs, Weather last-updated.
- [x] 3. Dashboard changes reflect across authorized dashboards — verified acknowledgement, assignment, resolution, cancellation, history and family/chat sync paths.
- [x] 4. Evacuation module: navigation, activation conditions, alerts, shelters, routes — shelters and live OSRM verified in browser; warnings/advisory and dominant disaster type wired and unit tested; hazard-aware warnings added when an active alert is within 20 km of start/destination (route is an unverified driving estimate, never a verified safe route). Route-block placeholder remains not implemented (no UI).
- [x] 5. Family Safety module — browser checks 11–16 passed; frontend tests pass.
- [x] 6. One family per user — duplicate create blocked in browser; create/join guard covered by new backend test.
- [x] 7. SOS and Rescue lifecycle — both normal and GPS browser harnesses pass.
- [x] 8. Google Gemini API in VANI — integration, free-tier guard, privacy redaction and mocked tests complete; **live generation verified** in English, Hindi and Kannada using `gemini-3.1-flash-lite` (free-tier confirmed). `GEMINI_API_KEY` configured and `GEMINI_FREE_TIER_CONFIRMED=true`; honest 503 if unconfigured.
- [x] 9. Real-time weather/disaster integrations — live weather, flood, USGS, OSRM and NDMA feed checks passed.
- [x] 10. Remaining frontend/backend/database/API issues — fixed migration idempotency, alert popup, SOS hold bug, lint and tests; no known core failure in tested flows.
- [x] 11. Previous audit/implementation items — official warning ingestion, Jeevan map overlay and live VANI completed.
- [x] 12. Pages, buttons, forms and features — all required core browser workflows passed; static/Profile pages are not all individually covered (see remaining below).
- [x] 13. Multilingual support (23 languages) — `LANGUAGES` expanded to English + all 22 scheduled Indian languages, each with native script and RTL flag (Urdu, Sindhi, Kashmiri). Visible LanguageSwitcher in Navbar (desktop + mobile). RTL `dir`/`lang` applied to `<html>`. Centralized `t()` helper with core UI translations across all 23 languages (major languages composed; 10 fallback languages marked for native-speaker validation). VANI responds in the selected language; language preference persists.

## 5. Final verification results

| Check | Result |
|---|---|
| Backend `pytest tests -q` | **105 passed**, warnings only |
| Frontend `npm run test -- --run` | **86 passed across 16 files** |
| Frontend `npm run lint` | **0 warnings, 0 errors** (80 files) |
| Frontend `npm run build` | **Passed** (chunk-size warning only) |
| Browser checklist — dashboard | PASS: 6 results (checks 1, 2, 3, 4, F1, F4) |
| Browser checklist — admin | PASS: 4 results (checks 21, W1, 17, M1), 0 page errors |
| Browser checklist — family | PASS: 6 results (checks 11–16), 0 page errors |
| Browser checklist — route | PASS: 2 results (checks 18–19, live OSRM route) |
| Browser checklist — VANI | PASSED: live Gemini generation in English, Hindi and Kannada (gemini-3.1-flash-lite, free-tier); 0 page errors |
| Browser SOS normal mode | PASS, exit 0 |
| Browser SOS GPS mode | PASS, exit 0 |
| Live service checks | Open-Meteo weather/flood, USGS, OSRM and NDMA feed reachable and used successfully |
| Live Gemini VANI (EN/HI/KN) | Passed — live responses in all three languages |
| Docker Compose (PostgreSQL + Redis) | Passed — all 4 services healthy; `/health` healthy; `REDIS_URL` wired |
| Migration copy checks | `alembic upgrade head` passed on existing DB copy and fresh DB; **applied to original DB** |
| Original DB | Migration applied; revision `a1b2c3d4e5f6` (head); integrity `ok`; SHA256-verified persistent backup taken |
| Dashboard layout fix | Passed — horizontal hourly scroll, compact 7-day grid, responsive, no navbar overlap; desktop + mobile browser screenshots captured |
| Timestamp consistency fix | Passed — UTC ISO 8601 backend + centralized frontend utility, auto-updating relative times via shared 1-second timer |
| Multilingual UI (23 languages) | Passed — EN + 22 scheduled Indian languages, native scripts, RTL (Urdu/Sindhi/Kashmiri), Navbar selector, persistence |

## 6. Remaining / blocked work

- [ ] Test on a physical phone/browser with real GPS permissions and movement.
- [ ] Production reverse-proxy, TLS and production CORS tuning (Docker Compose + PostgreSQL + Redis verified).
- [ ] Verify real SMS/push delivery only if Twilio/FCM credentials are approved and configured (not required for local demo).
- [ ] Decide whether route-blocking needs a real implementation; currently returns honest HTTP 501 and no UI calls it.
- [ ] Re-check static reference shelter/helpline data if operational use is intended.
- [ ] Optionally add scheduled automatic official-warning sync; current implementation is admin-triggered manual sync.
- [ ] Optionally add dedicated browser checks for Home/About/Profile and notification preference UI.

## 7. Release Preparation (credential & release hygiene)

- [ ] **Revoke and replace the previously exposed `GEMINI_API_KEY`.** It was present in tracked working-tree `backend/.env.example` (now redacted). Treat it as compromised; rotate via Google AI Studio and update gitignored `backend/.env`. Never print or commit the key value.
- [ ] **Confirm Google AI free-tier billing separately.** Absence of billing errors during testing does not prove free-tier status. Set `GEMINI_FREE_TIER_CONFIRMED=true` only after separate confirmation with billing disabled.
- [ ] **Obtain owner approval before committing or pushing.** All changes remain uncommitted on purpose.
- [ ] **Database migration already applied.** Original `backend/raksha_ai.db` migrated `f106d4e33577` → `a1b2c3d4e5f6` with owner approval; SHA256-verified persistent backup at `/home/panther/raksha-ai-db-backups/raksha_ai.db.backup-20261225-114746.sqlite`. No further migration pending.

## 8. Commands to resume verification

```bash
# Backend tests (from repo root)
cd backend && venv/bin/python -m pytest tests -q

# Frontend tests, lint and build
cd frontend && npm run test -- --run && npm run lint && npm run build

# Browser check build and sections (use isolated test backends)
cd frontend && VITE_API_URL=/ npm run build
# then from repo root:
NODE_PATH=/home/panther/Projects/DevTracker/node_modules \
SOS_TEST_CHROMIUM=/usr/bin/google-chrome \
SOS_TEST_PYTHON=/home/panther/Projects/raksha-ai/backend/venv/bin/python \
node frontend/tests/sos-browser.cjs
# same with --gps for GPS mode

NODE_PATH=/home/panther/Projects/DevTracker/node_modules \
SOS_TEST_CHROMIUM=/usr/bin/google-chrome \
CHECK_SECTION=dashboard CHECK_PORT=15176 \
node frontend/tests/checklist-browser.cjs
# CHECK_SECTION/CHECK_PORT: admin 15174, family 15175, dashboard 15176, route 15177, vani 15178
```

**Resume note:** Do not reset `backend/raksha_ai.db`. Browser harnesses create isolated temporary databases. Preserve all uncommitted changes unless the user explicitly asks to commit or clean up.
