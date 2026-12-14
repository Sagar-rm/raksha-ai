# CITIZEN + RESPONDER END-TO-END INTEGRATION AUDIT
## Phase 1: Read-Only Audit

**Project:** `/home/panther/Projects/raksha-ai`  
**Audit Date:** 2026-12-14  
**Scope:** Complete end-to-end SOS workflow from Citizen creation through Responder handling

---

## EXECUTIVE SUMMARY

| Metric | Status |
|--------|--------|
| Complete SOS Workflow | ✅ WORKING |
| Citizen → Responder Queue | ✅ WORKING |
| Claim & Acknowledgement | ✅ WORKING |
| Team Assignment | ⚠️ PARTIAL (API/Service mismatch) |
| Status Synchronization | ✅ WORKING |
| Citizen Live Updates (SSE) | ✅ WORKING |
| Incident History | ✅ WORKING |
| Security & Authorization | ✅ WORKING |
| Failure Handling | ⚠️ PARTIAL |

**Overall:** The integration is **functional but has one critical API mismatch** (team assignment endpoint signature) and several failure-handling gaps.

---

## 1. COMPLETE WORKFLOW ARCHITECTURE

### Data Flow Diagram

```
┌─────────────────┐     POST /api/sos      ┌──────────────────┐
│   CITIZEN       │ ─────────────────────► │    BACKEND       │
│   FRONTEND      │                        │    (SOSRequest)  │
│  (SOS.jsx)      │ ◄───────────────────── │   status: active │
└─────────────────┘   {id, status, msg}    └────────┬─────────┘
                                                     │
                                                     │ _notify_queue_event("sos_created")
                                                     ▼
┌─────────────────┐     SSE /queue/events    ┌──────────────────┐
│  RESPONDER      │ ◄──────────────────────── │    BACKEND       │
│   FRONTEND      │   {type: "queue_state",   │   (in-memory     │
│  (Rescue.jsx)   │    incidents: [...]}      │    queues)       │
└────────┬────────┘                           └──────────────────┘
         │
         │ PUT /api/sos/{id}/claim
         ▼
┌─────────────────┐     _notify_sos_event    ┌──────────────────┐
│    BACKEND      │ ────────────────────────► │    CITIZEN       │
│  (claim_sos)    │   {type: "claimed",      │    SSE           │
│  status: acknowledged    │   sos_id, claimed_by...}│ /api/sos/{id}/events
│  claimed_by: X  │                           │  (Citizen sees  │
└────────┬────────┘                           │  "Acknowledged"│
         │                                    └──────────────────┘
         │ PUT /api/sos/{id}/assign
         ▼
┌─────────────────┐     _notify_sos_event    ┌──────────────────┐
│    BACKEND      │ ────────────────────────► │    CITIZEN       │
│  (assign_sos)   │   {type: "team_assigned", │    SSE           │
│  status: responding  │   team: {...}}       │  (loads team    │
│  assigned_team_id   │                       │  details)       │
└────────┬────────┘                           └──────────────────┘
         │ PUT /api/sos/{id}/status
         ▼
┌─────────────────┐     _notify_sos_event    ┌──────────────────┐
│    BACKEND      │ ────────────────────────► │    CITIZEN       │
│ (update_status) │   {type: "status_change",│    SSE           │
│  status: resolved  │   status: resolved}   │  (phase→idle)    │
└─────────────────┘                           └──────────────────┘
```

---

## 2. API AND SSE EVENT MAPPING

### Citizen-Facing Endpoints

| Endpoint | Method | Auth | Purpose | Frontend Call |
|----------|--------|------|---------|---------------|
| `/api/sos` | POST | Citizen | Create SOS | `sendSOS()` → `SOS.jsx:243` |
| `/api/sos/my` | GET | Citizen | History | `fetchMySOS()` → `SOS.jsx:78` |
| `/api/sos/{id}` | GET | Citizen (owner) | Detail | `fetchSOSTeam()` → `SOS.jsx:99` |
| `/api/sos/{id}/team` | GET | Citizen (owner) | Team details | `fetchSOSTeam()` → `SOS.jsx:99` |
| `/api/sos/{id}/status` | PUT | Citizen (owner) | Cancel | `cancelSOS()` → `SOS.jsx:292` |
| `/api/sos/{id}/location` | PUT | Citizen (owner) | Update location | `updateSOSLocation()` |
| `/api/sos/{id}/events` | GET (SSE) | Citizen (owner) | Real-time updates | `useSSE()` → `SOS.jsx:137` |

### Responder-Facing Endpoints

| Endpoint | Method | Auth | Purpose | Frontend Call |
|----------|--------|------|---------|---------------|
| `/api/sos/active` | GET | Approved Responder | Incident queue | `fetchActiveSOS()` → `Rescue.jsx:66` |
| `/api/sos/queue/events` | GET (SSE) | Approved Responder | Queue updates | `getResponderQueueEventSource()` |
| `/api/sos/{id}/claim` | PUT | Approved Responder | Claim ownership | `claimSOS()` → `Rescue.jsx:256` |
| `/api/sos/{id}/acknowledge` | PUT | Approved Responder | Acknowledge | `acknowledgeSOS()` → `Rescue.jsx:276` |
| `/api/sos/{id}/assign` | PUT | Approved Responder | Assign team | `assignSOS()` → `Rescue.jsx:294` |
| `/api/sos/{id}/status` | PUT | Responder (claimant) | Update status | `updateSOSStatus()` → `Rescue.jsx:344` |
| `/api/sos/{id}/events` | GET (SSE) | Responder/Admin | Per-SOS updates | `getSOSEventSource()` |

### SSE Event Types

#### Responder Queue Events (`/api/sos/queue/events`)
| Event Type | Trigger | Payload | Frontend Handler |
|------------|---------|---------|------------------|
| `queue_state` | Initial connect | `{incidents: [...]}` | `handleQueueEvent` line 152 |
| `sos_created` | POST /api/sos | `{sos: {...}}` | `handleQueueEvent` line 156 |
| `sos_claimed` | PUT /claim | `{sos_id, claimed_by, claimed_at, status}` | `handleQueueEvent` line 159 |
| `sos_acknowledged` | PUT /acknowledge | `{sos_id, acknowledged_by, status}` | `handleQueueEvent` line 160 |
| `sos_assigned` | PUT /assign | `{sos_id, assigned_team_id, team_name}` | `handleQueueEvent` line 161 |
| `sos_status_change` | PUT /status | `{sos_id, status, updated_by}` | `handleQueueEvent` line 162 |
| `heartbeat` | 30s timeout | `{type: "heartbeat"}` | Ignored |

#### Citizen Per-SOS Events (`/api/sos/{id}/events`)
| Event Type | Trigger | Payload | Frontend Handler |
|------------|---------|---------|------------------|
| `state` | Initial connect | Full SOS state | `handleSSEMessage` line 107 |
| `status_change` | PUT /status | `{status, assigned_team_id, ...}` | `handleSSEMessage` line 107 |
| `team_assigned` | PUT /assign | `{status, assigned_team_id, team: {...}}` | `handleSSEMessage` line 123 |
| `claimed` | PUT /claim | `{claimed_by, claimed_at, status}` | Not explicitly handled |
| `acknowledged` | PUT /acknowledge | `{acknowledged_by, status}` | Not explicitly handled |
| `location_update` | PUT /location | `{lat, lng}` | Not explicitly handled |
| `heartbeat` | 30s timeout | `{type: "heartbeat"}` | Not handled |

---

## 3. CURRENT SYNCHRONIZATION STATUS

### ✅ WORKING - Complete Flow

| Step | Backend API | Frontend Integration | SSE Propagation |
|------|-------------|---------------------|-----------------|
| 1. Citizen creates SOS | `POST /api/sos` | `SOS.jsx:243` `sendSOS()` | `sos_created` → Responder queue |
| 2. Responder sees queue | `GET /api/sos/active` | `Rescue.jsx:66` `fetchActiveSOS()` | Initial `queue_state` |
| 3. Responder claims | `PUT /api/sos/{id}/claim` | `Rescue.jsx:256` `claimSOS()` | `sos_claimed` → queue + `claimed` → Citizen |
| 4. Responder acknowledges | `PUT /api/sos/{id}/acknowledge` | `Rescue.jsx:276` `acknowledgeSOS()` | `sos_acknowledged` → queue + `acknowledged` → Citizen |
| 5. Responder assigns team | `PUT /api/sos/{id}/assign` | `Rescue.jsx:294` `assignSOS()` | `sos_assigned` → queue + `team_assigned` → Citizen |
| 6. Responder resolves | `PUT /api/sos/{id}/status` | `Rescue.jsx:344` `updateSOSStatus()` | `status_change` → queue + Citizen SSE |
| 7. Citizen cancels | `PUT /api/sos/{id}/status` | `SOS.jsx:292` `cancelSOS()` | `status_change` → queue + Citizen SSE |

### ⚠️ PARTIAL - Team Assignment API Mismatch

**Critical Issue:** API signature mismatch between frontend service and backend endpoint.

| Component | Expected | Actual | File |
|-----------|----------|--------|------|
| `rescueService.js:34` | `PUT /api/sos/{id}/assign` with JSON `{ team_id }` | Backend expects `TeamAssignRequest` with `team_id` | `rescueService.js` |
| `sosService.js:44` | `PUT /api/sos/{id}/assign` with query param `?team_id=` | **Different from rescueService** | `sosService.js` |

**Backend** (`sos.py:51-52`):
```python
class TeamAssignRequest(BaseModel):
    team_id: int
```

**Responder Service** (`rescueService.js:33-35`): ✅ Correct
```javascript
export const assignSOS = async (id, teamId) => {
  const res = await api.put(`/api/sos/${id}/assign`, { team_id: teamId });
  return res.data;
};
```

**Citizen Service** (`sosService.js:43-46`): ❌ Wrong
```javascript
export const assignSOS = async (id, teamId) => {
  const res = await api.put(`/api/sos/${id}/assign`, null, { params: { team_id: teamId } });
  return res.data;
};
```

**Impact:** Citizen frontend cannot assign teams (not needed for citizen), but if `sosService.assignSOS` is ever called, it will send `team_id` as query param instead of JSON body.

### ✅ WORKING - Status Synchronization

| Status | Backend Value | Citizen Display | Responder Display | SSE Event |
|--------|---------------|-----------------|-------------------|-----------|
| Submitted | `active` | "SOS Submitted" (step 0) | "Active" | `sos_created` |
| Acknowledged | `acknowledged` | "Acknowledged" (step 1) | "Acknowledged" | `sos_claimed`/`sos_acknowledged` |
| Team Assigned | `responding` | "Team Assigned" (step 2) | "Responding" | `sos_assigned`/`team_assigned` |
| Resolved | `resolved` | "Resolved" (step 3) | "Resolved" | `status_change` |
| Cancelled | `cancelled` | N/A (clears phase) | "Cancelled" | `status_change` |

**Citizen Timeline Mapping** (`SOS.jsx:24-31`):
```javascript
function getStepIndex(status) {
  if (status === 'active') return 0;
  if (status === 'acknowledged') return 1;
  if (status === 'responding' || status === 'assigned') return 2;
  if (status === 'resolved') return 3;
  return 0;
}
```

---

## 4. MISSING OR MISMATCHED ENDPOINTS/EVENTS

### Missing SSE Event Handlers (Citizen)

| Event | Backend Emits | Citizen Handles | Status |
|-------|---------------|-----------------|--------|
| `claimed` | ✅ Yes (line 376) | ❌ No handler | **MISSING** |
| `acknowledged` | ✅ Yes (line 448) | ❌ No handler | **MISSING** |
| `location_update` | ✅ Yes (line 295) | ❌ No handler | **MISSING** |
| `heartbeat` | ✅ Yes | ❌ No handler | Minor |

**Impact:** Citizen only updates on `status_change` and `team_assigned`. Direct claim/acknowledge events are not processed, but status change covers the state transition.

### Missing Endpoint: Team Location Updates

| Need | Current | Gap |
|------|---------|-----|
| Real-time team position on Citizen map | No SSE event | Team position only fetched on demand via `/api/sos/{id}/team` |
| Responder team status change | Not emitted to queue | `team_status_change` documented but never emitted |

### Mismatched Assign Endpoint Signature

| Service | Method | Body Format |
|---------|--------|-------------|
| `rescueService.assignSOS` | PUT | JSON `{ team_id }` ✅ |
| `sosService.assignSOS` | PUT | Query param `?team_id=` ❌ |

---

## 5. DATA CONSISTENCY ISSUES

### Status Field Consistency

| Location | Values | Consistent? |
|----------|--------|-------------|
| Database (`SOSRequest.status`) | `active`, `acknowledged`, `responding`, `resolved`, `cancelled`, `failed` | ✅ |
| Backend `_serialize()` | Returns all statuses | ✅ |
| Citizen `STATUS_STEPS` | `submitted`, `acknowledged`, `assigned`, `resolved` | ⚠️ Maps `responding`→`assigned` |
| Responder `SOS_STATUS` | `active`, `acknowledged`, `responding`, `resolved`, `cancelled`, `failed` | ✅ |
| Citizen `getStepIndex()` | Maps `responding`→index 2 ("assigned") | ⚠️ Works but confusing |

### Timestamp Fields

| Field | Backend | Citizen Display | Responder Display |
|-------|---------|-----------------|-------------------|
| `created_at` | ✅ ISO string | ✅ `getTimeAgo()` | ✅ `getTimeAgo()` |
| `acknowledged_at` | ✅ ISO string | Not displayed | ✅ "Claimed At" |
| `claimed_at` | ✅ ISO string | Not displayed | ✅ "Claimed At" |
| `dispatched_at` | ✅ ISO string | Not displayed | Not displayed |
| `resolved_at` | ✅ ISO string | Not displayed | Not displayed |

**Gap:** Citizen doesn't show acknowledgment/claim/dispatch timestamps.

### Team Data Consistency

| Scenario | Citizen Gets | Responder Gets |
|----------|--------------|----------------|
| Team assigned, status `responding` | Full team + location | Full team + location |
| Team assigned, status `standby` | Team without location | Team without location |
| Team unassigned | `{assigned: false}` | N/A |

**Note:** Backend correctly filters team location by status (`sos.py:272-274`).

---

## 6. SECURITY AND AUTHORIZATION FINDINGS

### ✅ WORKING - Access Control Matrix

| Operation | Citizen (owner) | Citizen (other) | Responder (claimant) | Responder (other) | Admin |
|-----------|-----------------|-----------------|----------------------|-------------------|-------|
| Create SOS | ✅ | N/A | ❌ 403 | ❌ 403 | ✅ |
| View own SOS | ✅ | ❌ 403 | ✅ | ✅ | ✅ |
| View active queue | ❌ 403 | ❌ 403 | ✅ | ✅ | ✅ |
| Claim SOS | ❌ 403 | ❌ 403 | ✅ | ❌ 409 | ✅ |
| Acknowledge | ❌ 403 | ❌ 403 | ✅ | ❌ 403 | ✅ |
| Assign team | ❌ 403 | ❌ 403 | ✅ (if authorized) | ❌ 403 | ✅ |
| Update status (resolve) | ✅ (cancel only) | ❌ 403 | ✅ | ❌ 403 | ✅ |
| Cancel SOS | ✅ | ❌ 403 | ❌ 403 | ❌ 403 | ✅ |
| View team details | ✅ (own SOS) | ❌ 403 | ✅ (authorized) | ❌ 403 | ✅ |
| SSE queue events | ❌ 403 | ❌ 403 | ✅ | ✅ | ✅ |
| SSE per-SOS events | ✅ (own) | ❌ 403 | ✅ | ✅ | ✅ |

### ✅ IDOR Protection
- `GET /api/sos/{id}`: Citizen 403 if `sos.user_id != current_user.id`
- `GET /api/sos/{id}/team`: Citizen 403 if not owner
- `GET /api/sos/{id}/events`: Citizen 403 if not owner
- `PUT /api/sos/{id}/claim`: 409 if already claimed by other
- `PUT /api/sos/{id}/assign`: 403 if claimed by other responder
- `PUT /api/sos/{id}/status`: 403 if claimed by other responder

### ⚠️ Concern: Unapproved Responder Access
- `require_approved_responder` correctly blocks unapproved responders
- Test `test_12b_duplicate_claim_rejected` creates unapproved responder, verifies login works but queue access blocked

### ✅ No Private Citizen Data in Responder Queue
Queue events (`sos_created`, etc.) only include: `id`, `lat`, `lng`, `message`, `status`, `assigned_team_id`, `claimed_by`, timestamps — no `user_id`, phone, email.

---

## 7. FAILURE-HANDLING GAPS

### ✅ Handled Failures

| Scenario | Backend Response | Frontend Handling |
|----------|------------------|-------------------|
| Duplicate SOS (same user, nearby) | 409 with existing SOS ID | Not explicitly handled |
| Claim already claimed | 409 with claimant info | Toast "Incident already claimed by X" |
| Unauthorized team assign | 403 | Toast "Not authorized to assign this team" |
| Off-duty team assign | 400 | Toast "Cannot assign off-duty team" |
| Busy team assign | 409 | Toast "Team already assigned to another incident" |
| Resolve cancelled SOS | 400 | Not tested |
| Cancel resolved SOS | 400 | Not tested |
| Responder queue 401/403 | Redirect to login | `Rescue.jsx:74-76` |

### ❌ Missing/Incomplete Failure Handling

| Scenario | Gap |
|----------|-----|
| **Citizen network loss during SOS creation** | No offline queue; button shows "Sending…" but no retry |
| **SSE disconnect during active incident** | Responder: reconnection with backoff ✅; Citizen: basic reconnection (5 attempts) but no UI indicator |
| **SSE duplicate events** | Responder: deduplication via Set ✅; Citizen: no deduplication |
| **Team assignment fails after claim** | No rollback of claim; incident stuck in `acknowledged` |
| **Citizen cancels while responder claiming** | Race condition possible; both may succeed |
| **SOS resolved while citizen has stale data** | Citizen SSE receives `status_change` → clears phase ✅ |
| **503 backend unavailable** | Frontend shows error banner; falls back to demo teams only |
| **401 token expiry** | Redirect to login on auth endpoints; SSE silently fails |

### Critical Gap: Citizen Offline/Network Failure
- **No service worker offline SOS queue** (sw.js fails to register in dev)
- **No localStorage persistence** of pending SOS
- **No background sync** when connectivity restored

---

## 8. EXACT FILES REQUIRING CHANGES

### Priority 1: Critical Fixes

| File | Issue | Fix |
|------|-------|-----|
| `frontend/src/services/sosService.js:43-46` | Wrong assign signature | Change to JSON body `{ team_id }` |
| `frontend/src/pages/SOS/SOS.jsx:106-134` | Missing SSE handlers | Add handlers for `claimed`, `acknowledged`, `location_update` |
| `frontend/src/hooks/useSSE.js` | No deduplication | Add `processedEventIds` Set like Responder |
| `backend/routes/sos.py` | No `team_status_change` event | Emit when `updateTeamStatus` called |

### Priority 2: Synchronization Improvements

| File | Issue | Fix |
|------|-------|-----|
| `frontend/src/pages/SOS/SOS.jsx:24-31` | Confusing status mapping | Add `assigned` as explicit status or rename `responding`→`assigned` in UI |
| `frontend/src/pages/SOS/SOS.jsx:106-134` | No timestamp display | Show `acknowledged_at`, `claimed_at`, `dispatched_at` in timeline |
| `backend/routes/rescue.py:140` | Team status change no SSE | Call `_notify_queue_event("team_status_change", {...})` after commit |
| `frontend/src/services/sosService.js:18` | `/api/sos/nearby` not implemented | Remove or implement |

### Priority 3: Failure Handling

| File | Issue | Fix |
|------|-------|-----|
| `frontend/src/pages/SOS/SOS.jsx` | No offline SOS queue | Add localStorage persistence + background sync |
| `frontend/src/hooks/useSSE.js:10` | Only 5 reconnect attempts | Match Responder's 10 attempts |
| `frontend/src/pages/Rescue/Rescue.jsx:138` | No deduplication for per-SOS SSE | Add deduplication to `handleSOSEvent` |
| `backend/routes/sos.py:305-392` | No claim rollback on assign failure | Consider transaction or compensating action |

### Priority 4: Data Consistency

| File | Issue | Fix |
|------|-------|-----|
| `backend/routes/sos.py:100-114` | Missing `dispatched_at`, `dispatched_by` in `_serialize` | Add to serialization |
| `frontend/src/pages/SOS/SOS.jsx:565-599` | Team location only if `responding` | Match backend logic exactly |
| `frontend/src/pages/Rescue/Rescue.jsx:419` | Map markers use `color: 'red'` for SOS | Use proper SOS icon from MapView |

---

## 9. PRIORITIZED IMPLEMENTATION PLAN

### Phase 1: Critical Bug Fixes (Immediate)
1. **Fix `sosService.assignSOS` signature** — 1 line change
2. **Add missing Citizen SSE handlers** — 30 lines
3. **Add deduplication to Citizen SSE hook** — 15 lines

### Phase 2: Synchronization Parity (Short-term)
4. **Emit `team_status_change` on team status update** — 10 lines
5. **Add timestamps to Citizen timeline** — 20 lines
6. **Fix status naming consistency** (`responding` vs `assigned`) — 10 lines

### Phase 3: Resilience (Medium-term)
7. **Offline SOS queue with localStorage** — 100+ lines
8. **Background sync on reconnect** — 50 lines
9. **Improve SSE reconnection UX** (both sides) — 30 lines

### Phase 4: Polish (Long-term)
10. **Real-time team location on Citizen map** — requires new SSE event
11. **Push notifications** (FCM/APNs) for critical status changes
12. **Audit log viewer** for responders

---

## 10. EXISTING TESTS AND MISSING INTEGRATION TESTS

### ✅ Existing Tests (`backend/tests/test_api.py`)

| Test | Covers |
|------|--------|
| `test_07_create_sos` | Citizen creates SOS |
| `test_10_responder_active_sos_queue` | Responder sees queue |
| `test_12_responder_claim_sos` | Claim works |
| `test_12b_duplicate_claim_rejected` | 409 on duplicate claim |
| `test_13_responder_assign` | Assign works |
| `test_13b_assign_unauthorized_team_rejected` | 403 unauthorized team |
| `test_13c_assign_off_duty_team_rejected` | 400 off-duty |
| `test_13d_assign_busy_team_rejected` | 409 busy team |
| `test_14_citizen_cannot_assign` | 403 citizen assign |
| `test_15_citizen_sees_real_status` | Citizen sees "responding" |
| `test_18_idor_citizen_cannot_view_another_sos` | IDOR protection |

**Total: 30 tests, all passing**

### ❌ Missing Integration Tests

| Test Scenario | Priority |
|---------------|----------|
| Full Citizen→Responder→Citizen SSE flow | **HIGH** |
| Claim → Acknowledge → Assign → Resolve sequence | **HIGH** |
| Citizen cancel while responder claiming | **HIGH** |
| Responder disconnect/reconnect during active incident | **MEDIUM** |
| SSE duplicate event delivery | **MEDIUM** |
| Team status change propagates to queue | **MEDIUM** |
| Citizen network loss during SOS creation | **HIGH** |
| Unapproved responder rejected from queue SSE | **LOW** (tested manually) |
| Citizen SSE reconnection after disconnect | **MEDIUM** |
| Concurrent claim from two responders (race) | **HIGH** |
| Status transition validation (invalid states) | **MEDIUM** |

### Frontend Tests (Missing)
- No integration tests for `SOS.jsx` SSE handling
- No integration tests for `Rescue.jsx` queue SSE
- No E2E tests for complete workflow

---

## VERIFICATION MATRIX

| Area | Status | Evidence |
|------|--------|----------|
| **Citizen SOS Creation** | ✅ WORKING | `SOS.jsx:243`, `sos.py:145` |
| **Responder Queue Visibility** | ✅ WORKING | `Rescue.jsx:66`, `sos.py:204` |
| **SSE Queue Events** | ✅ WORKING | `Rescue.jsx:92`, `sos.py:631` |
| **Claim & Acknowledge** | ✅ WORKING | `Rescue.jsx:253`, `sos.py:305` |
| **Team Assignment** | ⚠️ PARTIAL | `rescueService.js` ✅, `sosService.js` ❌ |
| **Citizen Team Details** | ✅ WORKING | `SOS.jsx:63`, `sos.py:243` |
| **Status Sync (Responder→Citizen)** | ✅ WORKING | `SOS.jsx:106`, `sos.py:575` |
| **Citizen Cancel** | ✅ WORKING | `SOS.jsx:290`, `sos.py:553` |
| **Responder Resolve** | ✅ WORKING | `Rescue.jsx:340`, `sos.py:542` |
| **Incident History** | ✅ WORKING | `SOS.jsx:76`, `sos.py:216` |
| **Authorization** | ✅ WORKING | Multiple 403/409 tests |
| **SSE Reconnection (Responder)** | ✅ WORKING | `Rescue.jsx:125` |
| **SSE Reconnection (Citizen)** | ⚠️ PARTIAL | `useSSE.js:43` (5 attempts, no dedup) |
| **Failure Handling** | ⚠️ PARTIAL | Some gaps identified |

---

## FINAL ASSESSMENT

**The Citizen-Responder integration is functionally complete for the happy path.** A citizen can create an SOS, responders see it in real-time via SSE, claim/acknowledge/assign teams, and the citizen receives live updates through their own SSE connection. Security boundaries are properly enforced.

**One critical bug:** `sosService.assignSOS` uses wrong API signature (query param vs JSON body). This doesn't affect the Responder dashboard (which uses `rescueService`), but would break any Citizen-side team assignment.

**Key gaps:** Missing SSE event handlers on Citizen side, no deduplication on Citizen SSE, no `team_status_change` emission, and limited failure handling for offline/network scenarios.

**Recommendation:** Fix the critical bug and add missing SSE handlers before production. Defer offline queue and advanced failure handling to Phase 2.

---

*End of Integration Audit Report*