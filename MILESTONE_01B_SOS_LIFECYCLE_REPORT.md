# Milestone 01B — SOS lifecycle and frontend synchronization

**25 December 2026 · Complete for the tested SQLite and REST polling flows.** The production browser build, authenticated lifecycle checks, 70 backend tests and 59 frontend tests passed. Lint exited successfully with nine warnings. The original database changed during the work, as detailed below. No migration, reset or historical incident rewrite was performed.

## Repository safety

The root `.gitignore` was absent and a copy existed under `reports/`. I restored the tracked rules from HEAD at the root and extended them for local environment files, credentials and keys, SQLite files and journals, virtual environments, caches, dependencies and build outputs. Example environment templates remain eligible for version control. Nine representative ignore checks passed. The reports folder and unrelated moves were left in place.

The staged diff checksum matched preflight. The source comparison with preflight showed changes to the twelve existing source and test files listed below. The new lifecycle test, restored ignore file and this report are separate. No staging, commit, push or destructive Git operation was performed. The validated copies matched the workspace for the edited application and test files.

**Original database observation.** The original SQLite checksum differed from preflight. A read-only check found two additional SOS audit entries before the browser run. An existing Uvicorn development server was running separately. The source of those writes is unknown. No verification request targeted that server. All test writes went to temporary databases. I left the original database and existing server in place and did not attempt to reverse the changes.

## Root causes and backend repairs

- Different queries used different definitions of an open incident. A claim set `acknowledged`, which could make a request disappear and bypass duplicate suppression. The transition table in `backend/services/sos_service.py` now defines open and terminal states. Queue queries, snapshots, filters, statistics, team occupancy and duplicate checks use that definition.
- Separate read and write steps could let two responders act on the same snapshot. SQLite does not provide row locking through `SELECT FOR UPDATE`. A conditional SQL update now matches incident ID, prior status, claimant and team. A lost race returns HTTP 409. The accepted mutation and its audit entry commit together.
- Creation and dispatch need checks across multiple rows. SQLite acquires a writer reservation with `BEGIN IMMEDIATE` before those checks. The queries also request a lock on the citizen or team row on databases supporting row locks. The existing duplicate rule remains the same citizen, under 600 seconds and approximately 1 km. All open states participate. A closed case does not block a new emergency.
- Generic status writes and assignment could bypass ownership and transition checks. Claim and acknowledge now share one operation. Assignment requires the claimant and an authorized, on-duty team without another open assignment. The claimant must have current membership unless acting as an administrator. Terminal records reject further transitions, assignment, claims and location edits.
- The frontend previously kept detached incident snapshots and could discard a claim or show out-of-date actions. Both pages refresh from REST after writes and conflicts. Older responses cannot overwrite a newer refresh. Event notifications can request a refresh. The stream transport was left unchanged.

### Status and authorization contract

| Current state | Allowed next state | Operation |
| --- | --- | --- |
| active | acknowledged, cancelled | Claim or acknowledge once, or cancel |
| acknowledged | responding, resolved, failed, cancelled | Assign a team, close, or cancel |
| responding | resolved, failed, cancelled | Close or cancel |
| resolved, cancelled, failed | None | Read-only history |

Approved responders and admins see the open queue. Other responders can see a claimed case without gaining control of it. Responders can read closed cases they claimed or whose assigned team they currently belong to. Administrators see all history. Citizens can read their own incidents, update their open incident location and cancel their own open requests. Claimants can close their incidents and update location. Administrators retain status and location oversight. Inactive accounts fail authentication. Pending responders cannot enter the SOS flow.

Public `sos-N` identifiers and numeric REST paths from 01A remain unchanged. The legacy `active_sos` field now counts all open incidents. `unclaimed_sos`, `acknowledged_sos` and `responding_sos` give the breakdown. Closed counts use the same scope as history. The optional `closed_only` filter keeps the existing history endpoint usable by older clients.

Status updates accept optional `expected_status`. The UI sends the displayed state when cancelling or resolving. A stale request receives 409 and must be reviewed. A citizen can still deliberately cancel after seeing a dispatch. Older callers omitting the field receive the transition rules for the state read by the server, without protection against a change that occurred before that read.

## Frontend integration

| Backend behavior | Citizen SOS | Responder Rescue |
| --- | --- | --- |
| Open queue and duplicate suppression | Restores the open request on reload and recovers an existing request after a duplicate conflict | Lists active, acknowledged and responding records. Counts come from the current open list |
| Claim and acknowledge | Shows actual status, acknowledgement and progress | One claim-and-acknowledge action. Ownership badges distinguish the claimant and peers. Losing a claim refreshes the selected row and removes invalid actions |
| Dispatch | Shows assigned team details or a lookup warning. Assignment alone does not confirm travel | Claimant can select an authorized, on-duty, unoccupied team after acknowledgement. The assigned team and responding badge replace the selector |
| Conflicts, errors and retry | Waits for confirmation, disables repeat cancellation, shows a retryable error and refreshes before another attempt | Conflicts show the server reason. A failed queue refresh warns about stale data and disables incident mutations |
| Closure | Shows confirmed resolution or cancellation and retains the server history after reload | Offers resolution for owned acknowledged or responding cases. Closed records leave the queue and appear in authorized, read-only History, 20 per page |
| Synchronization | Polls every 20 seconds and provides Refresh status | Polls every 30 seconds and provides Refresh. Selection follows the incident ID across refreshes |

The citizen dashboard uses the same open-state predicate. Admin labels the aggregate as Open SOS. The existing dark theme was retained. A failed incident is a terminal history state. No new responder control for declaring failure or administrative override was introduced.

## Concurrency and authorization evidence

The new backend cases use independent authenticated HTTP clients, SQLAlchemy sessions and a fresh file-backed SQLite database per case. Paired requests start behind a barrier. The competing claim test additionally holds both writers immediately before their SQL updates so both have read the same unclaimed snapshot.

| Concurrent requests | HTTP results | Verified outcome |
| --- | --- | --- |
| Same citizen and location, two creates | 201 and 409 | One incident available to claim |
| Two responders claim one incident | 200 and 409 | One claimant, matching acknowledger and one claim audit. Winner retry succeeded |
| Cancellation from acknowledged state and assignment | 200 and 409 | Cancelled without assignment or responding with one team. One winning audit entry |
| Cancellation and resolution | 200 and 409 | One terminal result |
| Two incidents dispatch the same team | 200 and 409 | One responding and one still acknowledged |

An acknowledged incident remained visible to both approved responders and the admin, counted once and blocked a duplicate with its public ID. Tests verified 403 for other citizens and pending responders on protected incident reads and writes, including incident stream access. Nonclaimants could not assign, close or edit location. Revoking membership removed the peer's history, incident detail access and resolved count. Tests exercised all three terminal states, retained their recorded data and rejected further mutations with 409 for otherwise authorized callers.

## Authenticated browser evidence

`frontend/tests/sos-browser.cjs` ran the production bundle in Chromium against a separate Uvicorn process on a dynamic loopback port and a temporary SQLite database. Two citizens and two responders registered and logged in through the real API. Approval and team membership were temporary fixtures. Browser contexts were separate. GPS was simulated. Service workers, event streams and third-party network requests were blocked. The checks used the returned public IDs and verified persisted rows directly. **Zero uncaught page errors.**

| Incident | Observed HTTP results and UI |
| --- | --- |
| sos-1 | Creation 201, claim 200, stale peer claim 409. Claim ownership survived reload. The citizen saw acknowledgement by polling. Assignment 200 persisted through reload and the peer's selected incident updated by polling. Resolution 200 cleared the queue. Citizen resolution and responder read-only history survived reload |
| sos-2 | A held cancellation with the other citizen's credentials returned 403. The pending button blocked a duplicate click. The incident stayed active through reload. Owner cancellation returned 200 and remained cancelled after reload |
| sos-3 | Claim and assignment returned 200. Cancellation from a stale acknowledged screen returned 409. The page displayed the team and SQLite still showed responding. Explicit retry returned 200, retained claimant history and removed the incident from the refreshed responder queue |

## Regression results

All commands ran in an isolated copy with existing dependencies. The backend environment used temporary SQLite paths and no paid provider credentials.

| Check | Result |
| --- | --- |
| Focused backend lifecycle tests | 10 passed, 149 warnings, 9.62 s |
| Full backend, `python -m pytest tests -q` | **70 passed**, 216 warnings, 23.11 s. Baseline 60, increase 10 |
| Focused SOS and Rescue component tests | 13 passed in 2 files, 42.02 s |
| Full frontend, `npm run test -- --maxWorkers=1 --minWorkers=1` | **59 passed** in 11 files, 42.34 s. Baseline 53, increase 6 |
| `npm run build` | Passed in 24.75 s. 185 modules. JS 703.38 kB, 207.43 kB gzip |
| `npm run lint` | Exit 0, 0 errors and 9 warnings |
| `node tests/sos-browser.cjs` | Passed all three scenarios with four authenticated sessions |

Backend warnings concerned deprecated dependency and framework APIs. Vitest emitted React test synchronization warnings including Rescue, Family and VANI. Lint reported unused variables, hook dependencies and a duplicate test key across test setup, Admin, Dashboard, Rescue and Family tests. Vite warned about a chunk above 500 kB. A separate working-tree whitespace check flagged nine whitespace-only lines in the existing mixed route diffs. No unrelated cleanup was applied.

## Files changed for 01B

- `.gitignore` restored and extended.
- `backend/services/sos_service.py` holds the transition model, scope, counts and write guards.
- `backend/routes/sos.py`, `backend/routes/rescue.py` and `backend/routes/admin.py` apply the lifecycle and shared statistics.
- `backend/tests/test_sos_lifecycle.py` adds isolated concurrency, authorization and lifecycle coverage.
- `frontend/src/services/sosService.js` shares open-state checks and sends optional status preconditions.
- `frontend/src/pages/SOS/SOS.jsx` and `frontend/src/pages/Rescue/Rescue.jsx` reconcile live records, actions, counts and history.
- `frontend/src/pages/Dashboard/Dashboard.jsx` and `frontend/src/pages/Admin/Admin.jsx` align the incident summary and labels.
- `frontend/src/pages/SOS/SOS.test.jsx`, `frontend/src/pages/Rescue/Rescue.test.jsx` and `frontend/tests/sos-browser.cjs` exercise the UI and persistence.
- `MILESTONE_01B_SOS_LIFECYCLE_REPORT.md` records this checkpoint.

## Remaining limitations

No failing automated or browser check blocks the tested 01B flows. The concurrent original database activity prevents certifying an unchanged database checksum. No attempt was made to alter existing data. Secure SSE authentication, reconnect behavior, multiple worker processes, other database engines, sustained load, physical GPS and external dispatch remain unverified. Polling can lag until the next successful refresh. The citizen panel still focuses on one open incident at a time. No changes were made to Weather, Earthquake, Family, VANI or new disaster monitoring features.
