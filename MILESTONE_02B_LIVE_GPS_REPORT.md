# Milestone 02B — Live GPS and rescue tracking

25 December 2026 · Raksha AI

## Starting point

I reviewed `reports/PHASE_08_FINAL_FIX_REPORT.md`, `reports/RESCUE_RUNTIME_FIX_REPORT.md`, `MILESTONE_01A_SOS_CONTRACT_FIX_REPORT.md` and `MILESTONE_01B_SOS_LIFECYCLE_REPORT.md` against the working tree. Phase 08 had implemented a GPS interface and the runtime fix had restored mounting. The SOS identifier contract, conditional lifecycle transitions, conflict handling and history from 01A and 01B were already in place.

**02A was incomplete in this checkout.** No 02A completion report was present. An earlier isolated 02A work directory contained a partial stream implementation and a browser log ending in a timeout. Those files were outside the project. Both active clients still used EventSource with a query token. FastAPI required an Authorization header. 01B had verified polling with streams blocked. This blocked live invalidation, so 02B repaired the shared connection and authentication path needed by Rescue and SOS. The broader 02A milestone remains uncertified.

| Feature | Initial status | Inspection finding |
| --- | --- | --- |
| Rescue page runtime and controls | Working | Mounted, exposed Start and Stop, and used the browser geolocation API. |
| Responder GPS and permission handling | Partial | A pending watch could start twice. Errors left watchers running, denial disabled retry and a saved flag could reactivate GPS without a new click. |
| Start, stop and cleanup | Partial | Watch cleanup and local resolution existed. Queued writes, remote cancellation and logout after token removal could leave sharing active. |
| Location persistence | Partial | User columns and authenticated PUT, GET and DELETE worked. The first upload was delayed, subsequent fixes could be dropped, missing accuracy retained the old value and SQLite timestamps lost their UTC offset. |
| Authorized team locations | Partial | Membership filtering existed. Rows lacked identities, approval checks and usable freshness. Team views also used seeded coordinates. |
| Citizen access to assigned team GPS | Broken | The team detail endpoint read static team coordinates gated by team status. No link to the consented responder fix existed. |
| Live markers | Partial | Leaflet already rendered markers and polylines. Seed positions, duplicate markers, fixed zoom and missing GPS notifications prevented reliable synchronization. |
| Route to incident | Partial | Existing OSRM integration and claimant action worked structurally. The citizen route was reversed. A fallback could draw a line and show a made-up travel time. Late responses could restore obsolete routes. |
| Freshness and accuracy | Partial | A five-minute warning existed in one popup. Citizen freshness, actual fix time and a persistent responder coordinate readout were missing. |
| SSE | Broken | Query credentials did not satisfy bearer authentication. GPS invalidation events were missing. |
| Polling and lifecycle | Working | Independent 20-second citizen and 30-second responder refreshes, public SOS IDs, ownership, dispatch and history were retained. |

## Changes and integration

| Backend capability | Responder Rescue | Citizen SOS |
| --- | --- | --- |
| GET, PUT and DELETE `/api/rescue/location` | Start explicitly, stop while waiting, see coordinates, accuracy, local timestamp, upload state, permission and signal errors. A saved session can be stopped without automatically opening GPS. | No direct access. Stop removes the shared position through an authorized refresh. |
| `/api/rescue/team-locations`, `/my-teams` and team detail | Teams and Map use approved, active, sharing members. Member and team IDs allow stable markers. A responder's own position appears once. | No team directory access. |
| `/api/sos/{id}/team` | Assigned-team members and administrators can read the team. The normal open incident queue remains available to approved responders. | Only the owner's responding incident shows a fix. Displays assigned team, member GPS, accuracy and time, or stale/unavailable feedback. No member identity is disclosed through this view. |
| `/api/sos/queue/events` and `/api/sos/{id}/events` | Authorized streaming fetch, selected-incident updates, reconnect and periodic REST reconciliation. | Assignment, GPS and closure events refresh the current incident. Polling and manual refresh remain available. |
| `/api/evacuate/route` with driving profile | Claimant can navigate from a fresh uploaded fix, inspect distance and estimated drive time, view the road path on Map or clear the route. | From the shared member fix to the SOS site, automatic map refresh, distance and drive estimate when available, retry on error. |
| Terminal SOS status changes | Closure disables sharing for the claimant and active assigned members in the same database transaction. The queue refresh clears watches and navigation. | Cancellation and resolution remove tracking. Later sharing does not expose positions through closed incidents. |

### Behavior and decisions

- The team has no independent vehicle GPS source. The latest eligible member fix represents the team, with a deterministic ID tie break. The screen identifies it as member GPS. A change of reporting member can change the marker. Assignment, a status label or a marker change does not establish travel. No interpolation, simulated travel or seed fallback is used. The general risk map links to the authorized tracking pages in place of demo team positions.
- The first fix uploads immediately. A five-second throttle coalesces newer callbacks. Only one upload runs at a time. Stop ignores late callbacks and orders the authenticated DELETE after a pending upload. Navigation away, logout and page hide initiate cleanup. Temporary signal loss after a fix keeps the watch alive with a warning. Denial ends it.
- Existing tracking columns suffice. No schema change was necessary. PUT requires approved active responder membership. Continuation writes cannot restart a stopped watch. Older readings are rejected. The private last fix remains stored after stop. Shared coordinates and accuracy disappear on stop or once a fix reaches five minutes. The threshold follows Phase 08.
- Team and citizen reads derive from the same responder rows. GPS notifications carry refresh hints without coordinates. REST rechecks access. Streams use the configured API base and bearer headers, recheck access on events and heartbeats, and abort on cleanup. Periodic reads cover missed process-local notifications.
- Both views distinguish an OSRM road path from a great-circle distance estimate. Only valid road geometry draws a route. Neither screen displays a travel time for straight-line fallback. The shared route service no longer multiplies one mode's duration to invent another. The evacuation view marks absent times unavailable. Route results are tied to their incident and endpoints. Stale results and late responses are discarded.
- The browser run uncovered a transient location-provider failure between valid readings and an empty-map overlay intercepting Start after cancellation. Recovery now waits for another fix after a temporary interruption and the empty state stays inside its map container.

## Verification

### Authenticated Chromium

The production bundle used `VITE_API_URL=/`. The GPS mode of `frontend/tests/sos-browser.cjs` served assets on a dynamic loopback origin, launched its own Uvicorn process and used a new temporary SQLite file. The test registered and logged in a citizen, a responder and an unrelated citizen in separate Chromium contexts. Only the isolated database received the responder approval and team membership fixtures. Service workers and third-party requests were blocked. Playwright supplied browser geolocation readings. These were controlled browser inputs, with no physical GPS receiver or fabricated road response.

| Scenario | Result |
| --- | --- |
| SOS, claim, assignment | Passed. Bearer-authenticated queue and incident streams returned 200 without URL credentials. Assignment appeared automatically. No team marker appeared before a shared fix. |
| Access boundaries | Passed. Another citizen received 403 for the incident team, incident SSE and responder team-location list. |
| Deny, retry, start, change fix | Passed. Denial left tracking off. Granting permission and retrying started the watch. Two readings with different positions and accuracies (9 m and 6 m) matched SQLite. The responder map showed self and incident. The citizen marker changed position automatically. |
| Route errors | Passed. An HTTP 503 produced a visible retryable error. An unreachable test OSRM endpoint produced a labeled straight-line estimate with no road polyline. |
| Expiry and stop | Passed. Aging the stored timestamp six minutes in the test database removed the marker and displayed stale status. Stop cleared the sharing flag and the citizen saw unavailable status. |
| Polling fallback | Passed. With the citizen stream blocked after reload, a new shared fix appeared through the 20-second refresh. |
| Incident closure and logout | Passed. Citizen cancellation cleared tracking. Starting again did not reveal GPS through that closed incident. A second assigned SOS was resolved by the responder and cleared tracking on both screens. A subsequent sign-out returned 200 for DELETE and persisted tracking off. Zero uncaught page errors. |

### Automated checks

| Check | Final result |
| --- | --- |
| Backend `venv/bin/python -B -m pytest tests -q` | 78 passed, 310 warnings, 70.10 s |
| Frontend `npm run test -- --maxWorkers=1 --minWorkers=1` | 66 passed in 11 files, 84.43 s |
| Production `VITE_API_URL=/ npm run build` | Passed, 187 modules, 27.43 s |
| `npm run lint` | Exit 0, 0 errors, 8 warnings |
| `node tests/sos-browser.cjs --gps` | Passed both incidents and logout using the existing Playwright and Chromium installation |

New regressions in `backend/tests/test_tracking.py` cover consent, selection, approval, revocation, deactivation, invalid and stale fixes, older writes, all three terminal states, scoped SSE hints and routing failures. Rescue and SOS tests cover early stop, late callbacks, permission errors, transient provider loss, upload failure, zero-valued coordinates, direction and stale route suppression. An initial backend test exposed differing wire representations of the same UTC time. All location endpoints now use UTC with a Z suffix.

Warnings included dependency deprecations, React test synchronization messages, existing lint findings in test setup, Admin, Dashboard and Family tests, and Vite's chunk size warning (704.05 kB JavaScript before gzip). A separate whitespace check found existing whitespace in mixed working-tree changes to the SOS and evacuation routes and the SOS page. No unrelated cleanup was applied.

### Isolation and limitations

- All verification APIs used temporary database paths. No verification request targeted the existing development API. No original database migration, reset, fixture insertion or direct write was performed. **The original file changed during the work.** Its observed SHA-256 changed from `b39d759fabb6b78dea5cb27210cc8a310a7bc5846d2163e9e10a072c39750349` to `000c89f93db114e61d4b3db2de3f054153d57ffdca6f1a21551301df521d36fc`. A worker of the pre-existing Uvicorn server had the file open. The writer could not be established. The server and database were left in place. No commit, push, destructive Git command, paid service or new dependency was used.
- Automatic approval review rejected a live OSRM request because it would have sent precise coordinates to a public service. No live road path or driving time was verified. The browser used a deliberately unreachable loopback provider. Production routing uses the configured OSRM endpoint, which receives route endpoints. Third-party base tiles were not verified.
- Physical-device GPS accuracy, background behavior, forced browser termination and multiple backend workers remain unverified. Abrupt disconnection can prevent immediate stop delivery. A stale fix is withheld after five minutes. The server stores one sharing flag per responder, so stop or incident closure affects that responder across teams and tabs. A team member's fix does not confirm vehicle position or arrival.
- SSE subscribers are process-local. Other workers and interrupted streams rely on periodic reconciliation. The wider 02A completion claim remains open.

## Final status

**02B implementation complete for the tested application workflow.** Authenticated browser tracking, map synchronization, access rejection, polling, error handling, cancellation, resolution and logout passed against isolated SQLite. Field GPS and a successful live OSRM road route remain unverified.
