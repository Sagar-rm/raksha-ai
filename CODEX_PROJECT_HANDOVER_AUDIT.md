# Raksha AI — Codex project handover audit

25 December 2026 IST · `/home/panther/Projects/raksha-ai` · `main` at `79f1f14` plus the local working tree

## 1. Executive summary

**Release decision — hold operational use.** The existing suites pass at the Step 02 baseline, but a citizen and responder could not complete the SOS workflow in Chromium. A citizen created an incident, clicked “I am safe — Cancel SOS” and saw the page return to idle. The server rejected cancellation with HTTP 422. The responder's “Claim & Acknowledge” then failed with 422 on the same incident. It remained active in the isolated database. Both live event streams also returned 401.

**First repair the SOS identifier contract and cancellation feedback.** Keep the current development snapshot together. A checkout of HEAD or the index alone will omit required code. Do not extend disaster monitoring until incident updates and the distinction between real and simulated information are dependable.

The earlier Rescue and Family initialization crashes did not recur. Family message storage works, but the UI lost history on reload. VANI authentication and the USGS replacement are present. Anonymous, keyless reads through both weather and earthquake services returned current provider data. No paid AI, SMS or push requests were made.

## 2. Changes since the previous master audit

### Git evidence

Read-only Git status, index and working-tree diffs, untracked inventory and local log were reviewed before writing this file. Local `origin/main` points at HEAD. No remote fetch was performed.

| State | Evidence |
|---|---|
| Staged | Five additions, 419 lines. Alembic README, environment, template, initial revision `12abb989f4ba` and SOS revision `9a528e3db799`. |
| Unstaged | 44 tracked modifications, 3,685 insertions and 540 deletions. Includes backend startup, database, models, routes, utilities, provider services and tests, plus React pages, map, store, clients and test setup. |
| Untracked | 33 files before this report, confirmed with `git ls-files --others --exclude-standard`. 18 Markdown documents, two root regex helpers, five backend files and eight frontend files. The backend files are Alembic config, GPS revision `f106d4e33577`, FamilyMessage and weather/quake tests. Frontend includes EarthquakePanel and seven test files. |
| Consistency | No unmerged entries, tracked deletions or unresolved conflict markers found. Diff checks flagged 14 staged and 39 unstaged trailing-whitespace lines. No evidence of a wholesale revert. Individual changes cannot be dated reliably from this shared, uncommitted diff. |

Local history, newest first — `79f1f14` README, `582bf8b` dashboards, `528dd22` security and responder approval, `1214a0f` cleanup, `7963db3` API/database, `41fed98` setup. Neither later step has its own commit here. The staged migrations lack their untracked configuration and final revision. Modified `backend/models/__init__.py` imports an untracked model. Dashboard and Rescue import an untracked panel. A tracked-files-only handover would break those imports.

### Report reconciliation

Reviewed the root audit and implementation reports as historical evidence. The Dec 24 master describes an already dirty tree. Changes since then are inferred from report claims, present code and reruns, not a commit-to-commit comparison.

| Previous work | Current finding |
|---|---|
| `RAKSHA_AI_MASTER_STATUS_AUDIT_REPORT.md` §§1, 9, 11, 15–17 | Recorded 38 backend / 24 frontend. Its SOS and SSE conclusions are contradicted by browser results. Its missing flood feed, official warnings and synthetic risk findings still apply. |
| `STEP_01_VANI_SECURITY_FIX_REPORT.md` | 44 / 27 at that step. ISS-001 fixed for VANI. Active-user auth, user/IP limiter, 401 handling and tests remain. Other AI routes are still exposed. No basis here to declare the model valid or invalid. |
| `STEP_02_LIVE_EARTHQUAKE_REPORT.md` | 60 / 46. ISS-003 fixed. No silent earthquake fixture on empty results or provider failure. Panel, map integration and tests exist. Prior live browser evidence is separate from this audit's service-level read. |
| `AUDIT_REPORT_CITIZEN_DASHBOARD.md`, `IMPLEMENTATION_REPORT.md`, both `CITIZEN_RESPONDER_INTEGRATION_*` and both `RESPONDER_*` reports | Team lookup, queue and event handlers exist. Earlier completion claims missed the client path format, event authentication mismatch and acknowledged incidents disappearing. |
| `MASTER_AUDIT_REPORT.md`, Batch 01 and Phases 01–08 | Auth, foreign keys, profile, family, routing, alert filters and responder tracking progressed. Fresh migration parity, citizen tracking and production configuration remain incomplete. Phase 04/06 chat deferral was superseded. |
| `FAMILY_TODO.md`, `FAMILY_MODULE_FINAL_REPORT.md`, Family and Rescue runtime fix reports | Unchecked TODOs are stale. Both pages mount. The Family runtime report's Rescue 401 observation is reproducible. Chat persistence does not establish browser history or synchronization. |
| `BATCH_03_PART_01_LIVE_WEATHER_REPORT.md` | Open-Meteo works. The claimed forward-looking hourly window needs correction. |

## 3. Current module-wise status

VERIFIED covers the named path exercised here. PARTIAL means useful paths coexist with gaps. BROKEN indicates failure of a core workflow. IMPLEMENTED BUT UNVERIFIED identifies an integration without execution evidence. Paths below use **B** for `backend/` and **F** for `frontend/src/`. Page names refer to `F/pages/<name>/<name>.jsx`.

| Module | Status | Evidence and boundary |
|---|---|---|
| Citizen Dashboard | PARTIAL | Browser rendered and loaded own SOS. Dashboard:58–83, 207–216 calls SOS and nearby shelters, but suppresses fetch errors into empty lists. Critical alerts and score come from the seeded store. |
| Responder Dashboard | PARTIAL | `F/App.jsx:116–130` routes to Rescue. Console, stats, authorized team list and queue loaded. Claim failed. REST polling continues every 30 seconds. |
| Admin Dashboard | PARTIAL | Console, users, stats and audit returned 200. Admin:73–196 has polling, approvals, roles and alert actions. No team assignment UI found for `B/routes/rescue.py:182–263`. Initial fetches parse JSON without checking HTTP success. |
| Authentication and authorization | PARTIAL | **VERIFIED** registration, login, active-user checks, selected role/ownership denials and admin access in `B/tests/test_api.py`. `B/dependencies.py` re-reads the user. Approval checks are not uniform across incidents. |
| SOS lifecycle | BROKEN | Creation works. Browser claim and cancellation fail. Numeric paths work in tests, but queue membership, duplicate protection and terminal transitions are inconsistent. |
| Rescue GPS tracking | PARTIAL | **VERIFIED** simulated browser position, GET/PUT/DELETE and tracking flag. Physical GPS and teammate visibility unverified. User GPS and assigned team coordinates are different records. |
| Family Management and Chat | PARTIAL | Create and send succeeded. History reload and consent controls fail their intended workflows. Join, removal, transfer, leave and deletion exist in `B/routes/family.py` and `F/services/familyService.js`. |
| Live Weather | VERIFIED | Live service response plus mocked endpoint and client tests. Current, hourly and daily integration present. Time window caveat below. |
| Earthquake Monitoring | VERIFIED | Live USGS service response, filtering, mocked endpoint, panel and map tests. Reported events only. |
| Flood Monitoring | MISSING | No river/discharge service, feed, route or monitoring UI. Flood choices and alert examples do not monitor water levels. |
| Disaster Alerts | PARTIAL | Authenticated DB list, optional radius, admin CRUD and 30-second Alerts polling. No official ingestion. Global banner and dedicated page use different data. |
| Dynamic Risk Map | MOCK | Randomized hardcoded hotspots. Map:72–74 filters by `h.type`, absent from both generators, so even demo zones are filtered out. USGS markers are separate. |
| Jeevan Risk Score | MOCK | Dashboard shows a demo card. No application caller found for `fetchRiskScore`. Backend scoring exists but uses the wrong weather structure. |
| VANI AI | PARTIAL | Login gate and mocked provider/limiter tests verified. Live Claude generation **IMPLEMENTED BUT UNVERIFIED**. Prompt context is unreliable. |
| Maps and evacuation routing | PARTIAL | Leaflet, shelter distances and route UI exist. Live OSRM **IMPLEMENTED BUT UNVERIFIED**. Estimated or fabricated routes can reach the UI. |
| Real-time communication | BROKEN | Both browser SSE subscriptions rejected. History polling and page reloads do not deliver the intended active incident stream. Family has no recurring message refresh. |
| Fire hotspots, air quality, marine monitoring, advanced disaster prediction | DEFERRED | Remain outside this roadmap. |

## 4. External API integration status

Only two public data services were contacted deliberately. Both calls used isolated Python service processes or tasks with no provider credentials. Times below are IST on Dec 25. They describe one observation, not guaranteed availability.

| Provider | Actual connection, freshness and error handling |
|---|---|
| Open-Meteo Forecast | Dashboard → `F/services/weatherService.js` → authenticated `/api/risk/weather` → `B/services/weather_service.py:214–365`. At 01:22:20, sample city coordinates 26.14, 91.74 returned provider time 01:15, 24 hourly rows and seven daily rows, stale false. First hour was **00:00**. Normalization takes the first 24 entries, Dashboard:564 shows the first 12, so past hours can occupy the forecast. 12-minute UI refresh, 15-minute cache, 128 locations, 20-second provider timeout. |
| USGS Earthquake Hazards Program | Public `/api/risk/earthquakes` → `B/services/earthquake_service.py:26–41,296–317,360 onward`. At 01:22:20 the all-day GeoJSON feed returned three filtered events, available, stale false. India-region OR optional vicinity, capped at 100. Five-minute cache and panel interval, 15-second timeout. Map:37–64 reloads on mount/location change only, so open maps can age independently. |
| Both feeds | 30-second frontend timeouts, explicit provider errors including 502/504 or disclosed stale cache with timestamps. No maximum stale age found. Dashboard rejects zero-valued coordinates through truthiness checks and can skip a new location while another weather request is in flight. |
| OSRM, OpenStreetMap and CARTO | `B/routes/evacuate.py:15–126` sends coordinates to configurable OSRM, default plain HTTP, five-minute route cache. `F/components/MapView/MapView.jsx:77–82` declares external tiles. Neither tile delivery nor route accuracy tested. Browser geolocation supplies positions separately. |
| Anthropic | Nonempty local key setting observed by presence only. `B/services/claude_service.py` uses the Anthropic SDK and hardcodes `claude-opus-4-5`. Authentication, entitlement, model availability, multilingual quality and billing unverified. Synchronous SDK calls inside async functions may block other requests. No live invocation. |
| Twilio SMS / FCM push | Adapters exist in `B/services/notification_service.py:30–135`. No corresponding settings in the inspected backend environment file. Default demo providers report unavailable. No delivery verified. Twilio import is optional and absent from the requirements list. |
| Other named sources | No connected IMD, NDMA, OpenWeatherMap or flood warning feed found. Provider names in sample data or AI report metadata do not establish a connection. Redis is rate-limiter infrastructure, not an event transport here. |

## 5. Remaining mock and static data

- **False active warnings.** `B/main.py:51` calls `init_db` at startup, including production. `B/database.py` seeds empty tables with three demo alerts, five rescue teams and eight shelters. Original SQLite aggregate inspection found **3 alerts, all demo, all marked active, all past expiry**. `B/routes/alerts.py:121–159` checks status but ignores expiry. Seeded occupancy, contacts, team positions and availability lack operational validation.
- **Separate frontend reality.** `F/App.jsx` always calls `seedDemoData`. `F/store/useAppStore.js:103–159` creates relative timestamps, flood/cyclone/heatwave records attributed to IMD + ASTRA or OpenWeatherMap, five teams with invented missions and a freshly timestamped Guwahati score of 73. No normal caller of `setActiveAlerts` or `setJeevanScore` was found. Alerts:41–60 updates local state only. AlertBanner, Navbar, Home, Dashboard, Map and VANI can retain demo information even online. The banner lacks a demo label. “In your area” has no matching proximity check there.
- **Risk and AI.** `B/routes/risk.py:18–32,52–103` generates jittered zones and substitutes default coordinates for unknown cities. `F/services/disasterService.js` silently substitutes randomized zones or a score of 73 on errors. The page labels zones as simulated. The weather service returns nested `current` and km/h, while Claude scoring expects flat fields including `rainfall_1h` and wind in m/s. A keyless synthetic nested weather sample returned 30. The fallback omits source, so a positive score is labeled `claude-ai`.
- **VANI and reports.** Vani:35–60 sends camelCase context while `B/services/claude_service.py:147–186` reads snake_case and supplies a flood, 73/100 and a specific nearby shelter by default. Location construction also requires a city. `F/services/aiService.js` surfaces 401 but converts other failures including 429/503 to demo advice asserting high risk. VANI badges disclose demo replies. `B/routes/ai.py:61 onward` uses sample shelters, fixed confidence and report source lists. Report fallback text can claim ongoing operations without disclosing fallback. Alerts opens that report automatically on selection. Shelters sends camelCase family parameters where the API expects snake_case.
- **Navigation.** Evacuate and Shelters initialize to Guwahati. OSRM failure yields a marked straight-line estimate. A backend request failure instead triggers `F/services/aiService.js` to invent a 4.7 km path, travel times, 47 verifications and “clear” status. Evacuate:144–170 shows a demo badge alongside that status. Even OSRM success sets “clear” without checking hazards. Route blocking at `B/routes/evacuate.py:128–139` acknowledges a placeholder without persistence or rerouting.
- Static language lists, icons, weather code tables and test geolocation fixtures serve different purposes from live observations. Keep them separate from operational records. No independent validation of emergency contact lists was performed.

## 6. Security and functional issues

### P0 — SOS requests and live updates

1. **Identifier mismatch.** `B/routes/sos.py:107–124,205–215` returns strings such as `sos-1`, but mutation routes accept integers. Rescue:448,468,486,536 and SOS:349–359 pass the raw value through `F/services/rescueService.js` and `sosService.js`. Cancellation ignores errors and clears UI state. `B/tests/test_api.py:112,252,304` removes the prefix, masking this contract failure.
2. **Invalid lifecycle.** Claim sets acknowledged at `sos.py:437`. Duplicate detection, active queue and initial stream snapshot at 165–168, 232–234 and 736–738 omit that state. Status writes at 628–650 allow terminal state changes. Assignment at 551–574 lacks a terminal-state guard. See reproduced transitions in §7.
3. **Event authentication.** `F/hooks/useSSE.js:14–20` and `F/services/rescueService.js:86–95` put a bearer token in a query string. `B/dependencies.py` reads the Authorization header. Both streams require those dependencies at `sos.py:709,777`. Query tokens can appear in logs. Relative event paths also depend on an API proxy. Responder per-incident events reuse prefixed IDs. Server queues are in-process. Citizen polling updates `mySOS` without reconciling current `sosData` (SOS:106–135).
4. **Assigned-team display.** SOS:88,687 references `isValidLatLng` without importing it. A populated team location can trigger a ReferenceError. Creation omits origin coordinates that the map expects. The team effect depends on a route callback that changes with freshly fetched team details and may repeatedly fetch. `sos.py:343–352` uses RescueTeam coordinates, while tracking writes User coordinates. These are source findings, not a reproduced assigned-team crash.

### P1 — trust, authorization and privacy

- **Provider access.** `B/routes/ai.py` protects VANI at 20 requests per 60 seconds per user/IP pair. Recommend and report, plus score and location in `B/routes/risk.py`, can reach paid code without user authentication or VANI-specific quotas. General middleware is separate. The OpenAPI security decoration in `main.py` does not enforce access.
- **Responder approval.** Pending signups are inactive by default. Detail, team lookup, incident SSE and status use `require_user` with citizen-specific checks instead of uniformly enforcing responder approval. Admin activation and approval are separate operations. History at `sos.py:289–293` does not filter inactive team memberships. Review policy before permitting historical access. These are code-level gaps, not observed unauthorized access.
- **Session and location.** JWT is in localStorage. Logout removes auth keys but the persisted Zustand store does not clear location or active SOS in its logout action. SOS creation includes precise coordinates in audit details. GPS stop clears the tracking flag while retaining coordinates. Team location filtering has no age cutoff. Check shared-device cleanup, retention and transport before deployment.
- **Family.** Family:66–124 sets group then invokes a callback still holding the previous group. It exits before fetching messages. No periodic refresh exists. The API orders ascending, and the UI requests only the first 50. Family:168–178,439–461 requires consent, submits no coordinates and disables the unchecked submission required to revoke consent. Backend check-in supports explicit revocation. 
- **False safety signals.** Treat the expired warnings, invented risk and “clear” paths in §5 as release blockers even when tests pass.

### Deployment and reproducibility

Fresh SQLite `alembic upgrade head` completed through `f106d4e33577`. Comparing mapped tables and column names found **family_messages missing**. Original SQLite at the same revision had the mapped tables and columns and zero rows from `PRAGMA foreign_key_check`. Startup `create_all` can mask migration drift. This does not verify constraints or PostgreSQL parity. Alembic is installed locally but absent from `backend/requirements.txt`.

Compose selects production, with no Redis service and no Redis URL or allowed hosts in the inspected backend environment file. Startup requires configured hosts and production limiters require Redis. `frontend/Dockerfile` builds before the Compose runtime Vite variable is supplied. The client defaults to browser localhost. Deployment was not attempted.

## 7. Exact testing results

Tests and builds used copies under a private temporary directory, the existing backend virtualenv and copied frontend dependencies. No installation, source edits, staging, commits, original database writes or resets. Backend environment files and original databases were excluded from execution. Original SQLite inspection used immutable read-only mode. Isolated temporary SQLite files backed the suites, migration check and browser exercises.

| Check | Observed result | Step 02 comparison |
|---|---|---|
| From backend, `ANTHROPIC_API_KEY= TEST_MODE=true python -m pytest tests -q` | **60 passed, 84 warnings, 20.73 s**, exit 0. API 36, weather 8, earthquake 16. | Same passes and warnings |
| From frontend, `npm run test` | **46 passed across 9 files, 22.59 s**, exit 0. API 5, auth 4, weather 8, disaster 10, EarthquakePanel 7, MapView 2, Family 4, Rescue 3, VANI 3. | Same |
| `npm run build` | **Succeeded**, 185 modules, 15.68 s, exit 0. HTML 1.30 kB, CSS 73.15 kB, JS 703.47 kB (206.76 kB gzip). JS exceeds 500 kB warning threshold. | Same asset names and reported sizes |
| `npm run lint` | **0 errors, 12 warnings**, 65 files, 92 rules, 109 ms, exit 0. Four hook dependency warnings, seven unused identifiers, duplicate test key. | Same counts |

The initial pytest invocation from the copy root stopped at collection with three missing `main` import errors, two warnings, exit 2. Running from the documented backend directory corrected the invocation. No successful suite was repeated. Backend warnings include dependency and datetime deprecations. Vitest emitted React act warnings and a duplicate `user_id` fixture warning. No configured Python lint command or installed backend linter was found. Git diff checks are separate from lint.

### Browser and targeted checks beyond the baseline

Used existing Playwright and headless Chromium against the production bundle in Vite preview and a loopback-only temporary Uvicorn backend. Browser interception directed API requests to the isolated backend, preserving paths and query parameters. Off-site assets, risk, AI and external routing calls were blocked. Service workers were disabled. Used registration-issued tokens, temporary role/approval fixtures and simulated geolocation. No existing server on port 8000 was used. This tests application behavior independently of deployment proxy configuration.

| Exercise | Actual result |
|---|---|
| Citizen and admin | Dashboard rendered, own SOS GET 200. Admin Console rendered, users/stats/audit GET 200. Logged-out VANI displayed Login Required. |
| Rescue runtime and GPS | Operations Console mounted, teams/stats/active queue/team locations and own location GET 200. Start caused PUT 200 after the delay, stop DELETE 200. Isolated row retained position and update time with tracking off. No earlier initialization exception. |
| Family runtime and persistence | Setup rendered, group POST 201, message POST 201, message visible immediately. Reload fetched membership 200 but made no message GET and displayed zero copies. Separate member GET 200 returned the saved message, nonmember GET 403. No earlier initialization exception. |
| SOS browser workflow | Held button and confirmed. POST 201, team lookup 200, citizen event GET 401 repeatedly. Cancel PUT `/api/sos/sos-1/status` 422, UI returned to idle. Approved responder queue GET 200, queue events 401, PUT `/api/sos/sos-1/claim` 422 with failure toast. Final isolated DB status **active**. |
| Additional FastAPI TestClient checks | Using the returned queue ID, claim, acknowledge, assign, responder resolve and citizen cancel each returned **422 int_parsing**. Numeric claim returned 200 acknowledged. Queue size then fell to zero and same-location immediate resubmission created a second incident (201). The original accepted cancelled → responding → resolved → cancelled, all 200 with status confirmed by GET. |

A temporary browser harness startup initially read an old readiness log. A later responder fixture targeted the previous temporary database and received 401 on identity lookup. Correcting readiness and the temporary fixture produced the approved-responder result above. No application changes were used to obtain these results.

## 8. Unverified functionality

- Interactive login, approval/rejection and role-edit forms, password change and token expiry across tabs. Admin mutations beyond automated coverage.
- Successful two-browser dispatch, team map, concurrent claims, cancellation races, reconnect and multi-worker delivery. A numeric-path test is insufficient evidence of UI success.
- Real device GPS, denial and background behavior, peer location freshness, ownership transfer and deletion across multiple family sessions.
- Long-running feed refresh, rapid location changes, tile availability, OSRM profile accuracy, road safety, shelter capacity, offline/service-worker behavior and official warning delivery.
- Live Claude, SMS, push, Redis enforcement, PostgreSQL migrations, clean container startup and production proxy/TLS. Provider configuration presence was checked without printing values.

## 9. Minimal remaining development roadmap

Work in small independently testable changes. Use the existing services, FastAPI dependencies and regression suites. Preserve the full working tree, including untracked dependencies, before moving work between environments.

1. **Restore incident writes.** Establish one SOS ID conversion at the client boundary and acknowledge cancellation only after server success. Add the failing contract and browser cases first.
2. **Enforce the lifecycle.** Share open-state definitions across duplication, queue, counts and snapshots. Guard terminal transitions, approval and team authorization. Test simultaneous claims, duplicate submission after acknowledgement and denied transitions.
3. **Restore reliable status delivery.** Reuse one authenticated streaming client with bearer headers and a configured API base. Remove URL tokens, reconcile current state on polling/reconnect, then verify assigned-team rendering and coordinate provenance. Prove a single-server workflow before adding distributed infrastructure.
4. **Contain misinformation and provider exposure before release.** Gate chargeable endpoints, reuse quotas and test with mocks. Separate demo mode from normal startup, enforce alert expiry, synchronize the banner and alerts page, show unavailable states and remove fabricated navigation or AI success. Fix the forecast window and VANI/score field mappings.
5. **Close family and deployment gaps.** Reconcile the missing migration for both fresh and already-created tables. Test member history, newest-page retrieval and consent/revocation. Check logout isolation, GPS expiry and production configuration with disposable services.
6. **Resume missing live monitoring incrementally.** Add flood observations with source, units, geography, timestamps and explicit unavailable/stale behavior. Integrate verified official warnings separately. Only derive dynamic zones or scores after inputs and methodology are validated. Keep the four deferred topics out of scope.

For each change, run focused regression cases first, then the existing suites, build and lint once per integrated milestone. Keep the two-role browser scenario as a release check.

## 10. Recommended next implementation task

**Fix SOS mutation URL construction and truthful cancellation as one small change.** Start with `F/services/sosService.js`, `F/services/rescueService.js` and `F/pages/SOS/SOS.jsx`. Preserve the public display ID. Reuse a single validated numeric path conversion for both clients. Keep the active incident visible with a retryable error when cancellation fails.

Acceptance requires tests consuming the actual returned ID without preprocessing in the test. Verify claim, acknowledge, assign, update, team lookup and cancellation use the intended paths. In isolated browsers, confirm a claim persists, then use a separate incident to confirm successful cancellation survives reload and failed cancellation leaves the active state intact. Track queue retention and SSE separately so a fixed URL cannot be mistaken for end-to-end recovery.
