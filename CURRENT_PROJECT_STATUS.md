# RAKSHA AI — Current Project Status

**Date:** 25 December 2026
**Repository:** `/home/panther/Projects/raksha-ai`
**Git snapshot:** `main` at `79f1f14` plus the existing uncommitted working tree. No commit, reset or discard was performed.
**Original database:** `backend/raksha_ai.db` was not reset or modified. It remains at Alembic revision `f106d4e33577`. Migration upgrade checks were run only on temporary copies.

## Status legend

- **Completed and verified** — implemented and exercised by the named automated or browser check.
- **Implemented but untested** — code exists, but the final verification did not exercise the path.
- **Partially implemented** — useful paths work, but a stated part is missing or only partly covered.
- **Broken** — a core workflow fails in the current build.
- **Not implemented** — no working implementation.
- **Blocked by external configuration** — code is present, but live use needs an external key, account or device.

## Module status

| Module / feature | Status | Verification and boundary |
|---|---|---|
| Authentication, roles and account approval | Completed and verified | Register, login, active-user checks, role protection and admin approval/rejection are covered by backend tests and browser admin checks. |
| Citizen dashboard, weather, flood, earthquake, Jeevan score | Completed and verified | Browser dashboard section passed 6 results. Dashboard weather card layout fixed: hourly forecast scrolls horizontally (`overflow-x-auto scroll-smooth`), 7-day forecast is a compact responsive grid, navbar overlap prevented (`pt-16`), responsive on desktop/tablet/mobile. |
| Consistent relative/absolute timestamps | Completed and verified | Centralized `frontend/src/utils/timestamp.js` + `useRelativeTime` hook (auto-updates every 60s). Backend serializes all datetimes as UTC ISO 8601 with `Z` suffix. Fixed "5 hours ago instead of just now" bug caused by naive UTC timestamps being misread in Asia/Kolkata (UTC+5:30). Applied to Family messages, SOS, Rescue assignments/status, Notifications, Alerts, GPS last-updated, Admin audit logs, Weather last-updated. |
| GPS tracking and live location | Completed and verified (emulated browser GPS) | Normal and GPS SOS browser harnesses passed permission denial/retry, accuracy, movement, staleness, stop, maps, streams and polling fallback. A physical phone/device GPS was not tested. |
| Automatic Admin/Citizen/Responder synchronization | Completed and verified | `backend/routes/updates.py` and `frontend/src/hooks/useUpdates.js` provide authenticated event invalidations with polling fallback. Backend update tests pass; normal and GPS SOS browser flows verified acknowledgement, assignment, resolution, cancellation and history sync across sessions. |
| SOS and Rescue lifecycle | Completed and verified | Normal browser harness passed creation, duplicate/claim conflict, assignment, status updates, cancellation retry/confirmation, resolution, history and logout cleanup. GPS harness passed live tracking, streams, routing failure handling and cleanup. |
| Family Safety and chat | Completed and verified | Browser family section passed 6 results: create family (11), code join (12), duplicate creation blocked (13), two-way chat (14), persistence after reload (15), consent check-in and revocation clearing coordinates (16). One-family-per-user is also covered by `test_38_family_one_membership_rule` for both create and join. |
| One family per user | Completed and verified | Duplicate creation was blocked in the browser (HTTP 400); a new backend test confirms a member cannot create a second family or join another family (HTTP 400). |
| Evacuation navigation, shelters and routes | Completed and verified | Browser route section passed shelters (18, 8 entries and markers) and live OSRM route (19, 200 response, distance, time, geometry points and map path). Hazard-aware routing added: active alerts within 20 km of start/destination generate warnings; route is explicitly an unverified OSRM driving estimate, never a verified safe route. `Evacuate.test.jsx` covers this. |
| Alerts page and admin alert CRUD | Completed and verified | Admin browser section created, edited and deleted an alert; W1 passed with active non-expired admin warning and honest AI report 503. Alert filters exclude demo/expired records. |
| Official NDMA SACHET CAP warning ingestion | Completed and verified (manual admin sync) | New service parses the public keyless NDMA SACHET RSS/CAP/polygon data, maps severity/type, deduplicates with a `[SACHET:<id>]` marker and records audit entries. Unit tests pass. Live sync on a temporary DB created 2 warnings and skipped duplicates on the second run. Admin UI has a “Sync Official Warnings” button. No scheduler was added; sync is manual and depends on the external feed. |
| Risk map and Jeevan overlay | Completed and verified | Browser map checks passed active alert markers, live USGS markers and source/timestamp disclosure. `/map` now fetches `/api/risk/score`, shows the Jeevan score card and renders the Jeevan marker and legend; `MapView.test.jsx` covers it. Alert popup HTML-string bug was fixed. |
| VANI with Google Gemini | Completed and verified (live EN/HI/KN) | `GEMINI_API_KEY` configured; `gemini-3.1-flash-lite` free-tier confirmed; live generation tested successfully in English, Hindi and Kannada (provider: Google Gemini). Honest 503 if unconfigured. Free-tier guard `GEMINI_FREE_TIER_CONFIRMED=true` must only be set for a verified free-tier project. |
| Multilingual UI (23 languages: EN + 22 scheduled Indian languages) | Completed and verified | `LANGUAGES` expanded to all 22 scheduled languages + English, each with native script and RTL flag (Urdu, Sindhi, Kashmiri). Visible LanguageSwitcher in Navbar (desktop + mobile). RTL `dir`/`lang` applied to `<html>`. Centralized `t()` helper with translations for core UI keys across all 23 languages (major languages composed; 10 fallback languages marked for native-speaker validation). Language preference persists via `useAppStore`. VANI responds in the selected language. |
| Real-time weather, flood, USGS and OSRM integrations | Completed and verified (live calls) | Live service checks returned Open-Meteo weather (21.9°C, 23 hourly rows), flood (0.66 m³/s, stable), USGS (2 events) and a live OSRM route. Provider uptime, route safety and travel-time accuracy are not guaranteed. |
| Profile, notification preferences and static pages | Partially implemented / implemented but not fully re-exercised | Profile and notification preference code exists and builds. Core auth pages were exercised by browser login; Home/About/Profile and notification preference UI were not all individually checked in the final browser run. |
| SMS and push notification delivery | Blocked by external configuration | Adapters and routes exist, but no Twilio/FCM credentials are configured and no delivery was verified. |
| Route blocking | Not implemented | `POST /api/evacuate/route/block` returns an honest HTTP 501 placeholder. No frontend uses it. Not part of the core evacuation path. |
| Production deployment (PostgreSQL, Redis, Compose) | Completed and verified | Docker Compose with PostgreSQL 15 + Redis 7 + backend + frontend all build and run healthy; backend `/health` returns healthy; frontend serves. `REDIS_URL=redis://redis:6379/0` wired into the backend. Local SQLite development also verified. Reverse proxy/TLS/production COS tuning not tested. |

## Known remaining limitations and blockers

1. **Live VANI generation — external dependency.** `GEMINI_API_KEY` configured; `GEMINI_FREE_TIER_CONFIRMED=true` set, but free-tier billing must be confirmed separately before production use. The key was previously exposed in tracked `backend/.env.example` (now redacted) and must be revoked/replaced by the owner.
2. **Physical GPS/device test.** Chrome geolocation emulation was used; see the physical mobile GPS testing procedure in README. Real phone permission prompts, accuracy and background location were not tested.
3. **Real dispatch, SMS or push test.** Twilio/FCM are not configured; emergency services were not contacted.
4. **Official warning coverage is limited by the public feed.** Sync is manual and depends on NDMA SACHET availability. CAP parsing, mapping and deduplication were tested, but operational completeness and redistribution terms were not independently validated.
5. **Static reference data remains static.** The shelter directory and emergency helplines are reference entries, not verified live occupancy or operational contacts.
6. **Route blocking remains a placeholder (HTTP 501).** No UI calls it.
7. **Production reverse-proxy/TLS/COS tuning.** Docker Compose + PostgreSQL + Redis verified; reverse proxy, TLS and production CORS tuning not tested.
8. **Working tree is uncommitted.** All changes remain uncommitted on purpose; no existing uncommitted work was discarded.
9. **Original database migration — applied.** Owner approved; persistent SHA256-verified backup taken at `/home/panther/raksha-ai-db-backups/raksha_ai.db.backup-20261225-114746.sqlite`; migration `f106d4e33577` → `a1b2c3d4e5f6` applied to original DB; revision now `a1b2c3d4e5f6` (head); integrity `ok`; all records unchanged; `family_messages` table present; app startup + family messaging verified.

## Current test summary

| Check | Latest result |
|---|---|
| Backend `pytest` | 105 passed (warnings only) |
| Frontend `vitest` | 86 passed across 16 files |
| Frontend lint (`oxlint`) | 0 warnings, 0 errors |
| Frontend production build | Passed (chunk-size warning only) |
| Browser checklist | Dashboard, Admin, Family, Route passed; VANI check PASSED with live Gemini (EN/HI/KN); 0 page errors in all sections |
| Browser SOS lifecycle | Normal mode passed (exit 0) |
| Browser SOS GPS mode | Passed (exit 0) |
| Migration upgrade head on copies | Passed for existing DB copy and fresh DB; **applied to original DB** |
| Live NDMA sync on temporary DB | 2 created; second run skipped duplicates |
| Live Gemini VANI (EN/HI/KN) | Passed — gemini-3.1-flash-lite |
| Dashboard layout fix | Passed — horizontal hourly scroll, compact 7-day grid, responsive; desktop + mobile browser screenshots captured |
| Timestamp fix | Passed — consistent UTC ISO 8601 backend + centralized frontend utility; `"just now"` confirmed in-browser |
| Original DB | Migration applied; revision `a1b2c3d4e5f6` (head); integrity `ok`; SHA256-verified persistent backup taken |

No core tested workflow is currently known to be broken. Live Gemini VANI generation is verified (EN/HI/KN); the remaining device/operational items above remain unverified.

## Release Preparation

| Item | Status | Detail |
|---|---|---|
| Git credential audit | Complete | No exposed secret values in committed history. The real `GEMINI_API_KEY` that was in tracked working-tree `backend/.env.example` was redacted to a placeholder; no real keys remain in tracked files. |
| Gemini key revocation | Owner action required | The previously exposed key must be considered compromised and revoked/replaced via Google AI Studio before production use. Key value never printed or committed. |
| Free-tier confirmation | Owner action required | Absence of billing errors does NOT confirm free-tier status; confirm Google AI billing separately before setting `GEMINI_FREE_TIER_CONFIRMED=true`. |
| DB backups removed from tracking | Complete | 4 `backend/raksha_ai.db.backup_*` files removed from Git index; local files preserved; `.gitignore` blocks `*.db.backup*`. |
| Persistent original-DB backup | Complete | `/home/panther/raksha-ai-db-backups/raksha_ai.db.backup-20261225-114746.sqlite`; SHA256 verified identical; `PRAGMA integrity_check: ok`. |
| Migration / rollback procedure | Completed | Migration `f106d4e33577` → `a1b2c3d4e5f6` applied to original DB; revision now `a1b2c3d4e5f6`; `family_messages` table present; SHA256-verified backup at `/home/panther/raksha-ai-db-backups/raksha_ai.db.backup-20261225-114746.sqlite`. Rollback via `alembic downgrade f106d4e33577` if needed. |
| README | Updated | Complete local/Docker startup, env configuration, architecture, features, limitations, physical GPS procedure, and migration procedure. |
| Changes committed | Not done | All changes remain uncommitted; awaiting owner approval before commit/push/migration. |
