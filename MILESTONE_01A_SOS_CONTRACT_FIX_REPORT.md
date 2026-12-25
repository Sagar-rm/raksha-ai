# Milestone 01A — SOS identifier contract and cancellation repair

25 December 2026 IST · Raksha AI · main at `79f1f14` plus local changes

## Completion status

**Complete for the requested identifier and cancellation checkpoint.** Two separate incidents were created in authenticated Chromium sessions against isolated FastAPI and SQLite. One was claimed, acknowledged, assigned and resolved. The other remained active after a rejected cancellation and was subsequently cancelled by its owner. A fresh page load and a separate SQLite connection confirmed the result. The broader lifecycle remains incomplete.

## Root causes

- `backend/routes/sos.py` returns a public string such as `sos-1` from creation and serialization. Details, team, location, claim, acknowledge, assign and status handlers take an integer path parameter. The clients interpolated the public ID into mutation URLs. FastAPI rejected those requests with 422 before applying the intended operation.
- `backend/tests/test_api.py` strips the prefix at lines 112, 252 and 304. Those existing tests exercise numeric routes but bypass the client contract. They remain unchanged. The new browser regression uses the actual POST response and responder queue without a test-side conversion.
- Citizen cancellation swallowed errors and reset local and persisted state regardless of the response. The 20-second history refresh did not restore the active incident after reload. Team lookups also depended on their own response through a route callback, which could retrigger requests.

## Files and implementation

| File | Change |
|---|---|
| `frontend/src/services/sosService.js` | Added the single validated `sosPath` builder, details GET and shared claim. Applied it to all incident REST paths. Cancel uses the common status operation with `cancelled`. |
| `frontend/src/services/rescueService.js` | Re-exported shared claim, acknowledge, assign and status functions. Existing Rescue.jsx call sites, including resolution, remain compatible. The per-incident event URL uses the same ID builder. |
| `frontend/src/pages/SOS/SOS.jsx` | Added confirmed cancellation, pending and retry states, history reconciliation and active-incident restoration. Removed local prefix stripping. Separated team lookup from route rendering and imported the existing coordinate validator so restored team data can render. Displays the public ID and recorded status. |
| `frontend/src/services/sosService.test.js` | Three service tests covering paths, request bodies, legacy inputs and rejection before dispatch. |
| `frontend/src/pages/SOS/SOS.test.jsx` | Four UI tests covering restoration, duplicate suppression, failure and retry, unexpected success bodies, status reconciliation and a lost response after commit. |
| `frontend/tests/sos-browser.cjs` | Standalone Playwright regression using real registration/login, production assets, an isolated Uvicorn process, real service requests and direct checks in temporary SQLite. |
| `MILESTONE_01A_SOS_CONTRACT_FIX_REPORT.md` | Checkpoint evidence and limitations. |

**Contract.** Public identifiers stay unchanged in responses, state and display. The API boundary accepts `sos-42`, `"42"` and numeric `42` and builds `/api/sos/42`. String forms require positive canonical decimal digits with no leading zeros. Zero, negative, fractional, unsafe, malformed or non-scalar IDs throw a TypeError before dispatch. Team IDs, authentication, API response formats and server routes are unchanged. Resolve uses the same status path as cancellation.

**Cancellation.** A pending button prevents repeated submissions. A direct success requires both `success: true` and `status: "cancelled"`. An error or unconfirmed response preserves the incident and offers a retry. Both outcomes refresh `/api/sos/my`. A matching terminal server record can close the panel after a lost response. Failed reads retain the last known state. A newer history request supersedes older in-flight reads. The newest open record in server order is restored when idle, including acknowledged and responding incidents. During an active request, reconciliation matches its ID.

## Regression results

All runs used temporary copies and existing dependencies. The backend test environment had an isolated SQLite URL, test mode and an empty Anthropic key. No live paid calls or dependency installations were made.

| Final check | Result | Baseline |
|---|---|---|
| Backend, `python -m pytest tests -q` from backend | **60 passed**, 84 warnings, 15.70 s, exit 0 | 60 |
| Frontend, `npm run test -- --maxWorkers=2 --minWorkers=1` | **53 passed** across 11 files, 27.61 s, exit 0 | 46, plus seven new tests |
| Production, `npm run build -- --outDir dist-final` | **Passed**, Vite 5.4.19, 185 modules, 28.88 s, exit 0 | Passed |
| Frontend lint, `npm run lint -- src tests vite.config.js vitest.config.js postcss.config.js tailwind.config.js` | **0 errors, 12 existing warnings**, exit 0. No warning in changed files. | 0 errors, 12 warnings |
| Authenticated Chromium, `node tests/sos-browser.cjs` | **Passed**, zero uncaught page errors. Separate from Vitest totals. | Previously 422 for both claim and cancel |

Final JS bundle `index-DpGE73va.js` was 703.72 kB, 207.18 kB gzip. The existing 500 kB chunk warning remains. The existing backend suite still covers ownership, unauthorized roles, duplicate claims and team restrictions. The service tests verify detail and location request construction with mocked HTTP. Those two operations were not exercised live by the browser scenario.

**Intermediate checks.** The focused tests passed 7/7 and the initial full run passed 53/53. An initial lint run reported one additional cleanup warning, addressed by tracking the current history promise. During a subsequent concurrent build and test run, one UI lookup timed out before the active panel rendered (52/53). The test now waits explicitly for the active panel before querying its button. The final full run above passed. A temporary alternate build directory also caused an unscoped lint run to scan bundled assets (1,674 warnings, 0 errors). The final lint scope covers source, tests and configuration and excludes those generated artifacts.

## Browser and database evidence

Each browser run started its own server on a dynamically assigned loopback port and fresh SQLite file. Two citizens and one responder authenticated with API-issued login tokens in separate contexts. The fixture approved and assigned the responder to team 1 in that disposable database. Chromium used simulated GPS. Playwright served the production build, forwarded REST traffic to the isolated API, blocked third-party and streaming calls, and disabled service workers. No original development server was targeted.

| Action | Observed result |
|---|---|
| First citizen held and confirmed SOS | POST `/api/sos` returned 201 and `sos-1`. The responder selected that public ID from the queue. |
| Claim | PUT `/api/sos/1/claim` returned 200. SQLite contained `acknowledged` and the authenticated responder's user ID. Citizen reload showed acknowledged. |
| Acknowledge and assign | PUT `/api/sos/1/acknowledge` and `/api/sos/1/assign` returned 200. SQLite showed responding and citizen reload rendered the assigned team. |
| Resolve | PUT `/api/sos/1/status` returned 200. SQLite showed resolved with the same claimant. |
| Separate citizen incident | POST returned 201 and `sos-2`. While the cancellation was held, the control was disabled, another click did not dispatch, and SQLite remained active. |
| Failed cancellation | The harness substituted the other citizen's legitimate token for this one request. The actual backend returned 403 on PUT `/api/sos/2/status`. Error and retry appeared. The database remained active, and reload restored the same active ID and cancel control. |
| Owner cancellation | PUT `/api/sos/2/status` returned 200. History showed cancelled before and after reload, the cancel control disappeared, and SQLite showed cancelled. Exactly two cancellation PUTs were observed, one rejected and one accepted. |

To reproduce the standalone check, build the default frontend bundle, make Playwright and Chromium available, and run `node tests/sos-browser.cjs` from frontend. This run used the existing Playwright installation through `NODE_PATH`, with `SOS_TEST_PYTHON` and `SOS_TEST_CHROMIUM` pointing at existing executables. The final isolated build was served from the harness's expected dist location. No credentials are required from the original database.

## Remaining defects and boundaries

- SSE authentication and reconnect behavior remain out of scope. Only identifier formatting changed for incident stream URLs. Reload and polling evidence does not prove live synchronization.
- The server still omits acknowledged incidents from active queue snapshots and duplicate detection. This can remove a claimed item on responder refresh. Terminal transition restrictions, competing claims and assignment races remain separate work.
- The test verifies team assignment display, not physical GPS, routing accuracy, external dispatch or multi-worker behavior. The citizen panel restores one open incident at a time. No changes were made to Weather, Earthquake, Family, VANI, flood or risk features.

## Working-tree preservation

No Git writes, commits, pushes, resets or original database changes were made. The staged diff checksum stayed unchanged. The original database checksum matched at verification. All six source and test files matched the validation copies.

**Concurrent workspace change.** During inspection, outside the SOS edits, 13 previously untracked documents and five tracked root files appeared under `reports/`. The moved tracked files match HEAD byte-for-byte. They include `.gitignore`, `.env.example`, README and the two responder reports. These moves were left untouched. Without the root ignore rules, Git lists the local environment file, SQLite database and virtual environment as untracked. Avoid bulk staging. This report remains at the requested repository root.
