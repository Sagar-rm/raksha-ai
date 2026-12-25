# STEP_01_VANI_SECURITY_FIX_REPORT

**Issue:** ISS-001 — Unauthenticated VANI AI Endpoint  
**Project:** RAKSHA AI (`/home/panther/Projects/raksha-ai`)  
**Branch:** `main`  
**Status:** COMPLETE — security fix implemented, tested, and verified  
**Reference:** `RAKSHA_AI_MASTER_STATUS_AUDIT_REPORT.md` (ISS-001, P1; `backend/routes/ai.py:27`)

---

## Root Cause

The `POST /api/ai/vani` route in `backend/routes/ai.py` was defined with no authentication dependency:

```python
@router.post("/vani")
async def vani_chat(request: VaniRequest):
```

Unlike the other protected routes in the application (which use `Depends(require_user)` or a role-based variant from `backend/dependencies.py`), the VANI endpoint did not call `get_current_user` / `require_user`. As a result:

- **Unauthenticated** requests (no `Authorization` header) reached the AI provider path and returned 200.
- **Invalid-token** requests were not rejected.
- **Inactive/deactivated** users (whose JWT should be rejected via the `is_active` check in `get_current_user`, `dependencies.py:33-34`) could still call the endpoint.

This matches the audit finding P1: "VANI endpoint `/api/ai/vani` has NO auth dependency (`ai.py:24-35`). P1 — unauthenticated AI endpoint."

No chargeable Anthropic API requests were made during this fix. The local `backend/.env` contains a non-empty `ANTHROPIC_API_KEY`, so the automated tests explicitly clear `ANTHROPIC_API_KEY` before importing the app and mock `routes.ai.vani_respond`; the AI provider is never called.

---

## Files Modified

| File | Change |
|------|--------|
| `backend/routes/ai.py` | Added `Depends(require_user)` and per-user rate limiting to `POST /api/ai/vani`. |
| `backend/utils/rate_limiter.py` | Reused the existing `RateLimiter`; added `_vani_limiter`, wired it into lifecycle helpers, and added `check_vani_rate_limit()`. |
| `backend/tests/test_api.py` | Cleared the Anthropic key in test setup, mocked the AI provider, and added 6 VANI security tests (`test_27`–`test_32`). |
| `frontend/src/services/aiService.js` | Re-throws 401 errors from VANI so the page can show a login requirement; other errors keep the demo fallback. |
| `frontend/src/pages/Vani/Vani.jsx` | Added an authentication gate and 401 error handling in `sendMessage`. |
| `frontend/src/pages/Vani/Vani.test.jsx` | **New:** tests the unauthenticated login gate, authenticated chat flow, and 401 handling. |

---

## Authentication Changes

### Backend (`backend/routes/ai.py`)

The `/vani` handler now requires an authenticated, active user:

```python
@router.post("/vani")
async def vani_chat(
    request: VaniRequest,
    current_user: User = Depends(require_user),
    http_request: Request = None,
):
```

`require_user` (`backend/dependencies.py:38-46`) delegates to `get_current_user`:

1. No `Authorization: Bearer <token>` header → `get_current_user` returns `None` → `require_user` raises **401** (`Authentication required`, with `WWW-Authenticate: Bearer`).
2. Invalid or undecodable token → `decode_token` returns `None` → **401**.
3. Missing user or `is_active == False` → **401**. This covers inactive and deactivated users; old tokens are rejected after deactivation (same behavior verified by `test_25`).
4. Active user → request proceeds.

The existing axios request interceptor (`frontend/src/services/api.js`) attaches the stored JWT to every request, so authenticated users' VANI calls include the token automatically.

### Frontend (`frontend/src/pages/Vani/Vani.jsx`, `aiService.js`)

- Added `isAuthenticated` from `useAppStore`.
- When **not authenticated**, the page renders a clear "Login Required" view with "Sign In" → `/login` and "Go Home" → `/` buttons instead of the chat UI. The existing VANI UI, layout, theme, and functionality are preserved for authenticated users.
- `chatWithVani` now re-throws 401 errors instead of returning a fake demo answer; it keeps the demo fallback for other errors.
- In `sendMessage`, the `catch` block checks `error?.response?.status === 401` and shows: "Your session has expired or you are not signed in. Please sign in to use VANI AI." Other errors keep the previous generic message. This handles token expiry mid-session.

No unrelated components were modified. VANI UI, layout, theme, and behavior are unchanged for authenticated users.

---

## Rate-Limiting Behavior

Reused the existing rate-limiting infrastructure (`backend/utils/rate_limiter.py` — the `RateLimiter` class with Redis backend and in-memory development fallback). No new infrastructure or external service was introduced.

- Added `_vani_limiter = RateLimiter("vani")`, following the same pattern as `_login_limiter`, `_register_limiter`, and `_general_limiter`.
- Wired it into `init_rate_limiters()`, `close_rate_limiters()`, and `reset_all_rate_limits()`.
- Added `check_vani_rate_limit(identifier, max_requests=20, window_seconds=60)` — **20 requests per 60 seconds per authenticated user** (identifier = `user:<id>:ip:<client_ip>`).
- Applied in the `/vani` handler: returns **429** (`Too many VANI requests` + `Retry-After`) when the limit is exceeded, and **503** if the rate-limiting service is unavailable.
- In `TEST_MODE` (automated tests), the limiter passes through, consistent with the existing auth endpoints. The endpoint 429 test temporarily disables `TEST_MODE` for the real limiter check.
- The existing general API middleware in `backend/main.py` still applies to all non-auth endpoints; VANI additionally gets its own dedicated limit.

---

## Exact Test Results

### Backend (`pytest`, temp SQLite, `ANTHROPIC_API_KEY` cleared, AI provider mocked)

Command: `cd backend && ANTHROPIC_API_KEY= TEST_MODE=true ./venv/bin/python -m pytest tests -q`

```
44 passed, 84 warnings in 14.19s
```

Breakdown:
- 38 pre-existing tests (auth, SOS lifecycle, RBAC, IDOR, admin, weather) — all still pass.
- 6 new VANI security tests:
  - `test_27_vani_requires_authentication` — unauthenticated POST → **401**
  - `test_28_vani_rejects_invalid_token` — `Bearer invalid-token-12345` → **401**
  - `test_29_vani_rejects_inactive_user` — deactivated user's old token → **401**
  - `test_30_vani_authorized_user_can_access` — authenticated citizen → **200**; mocked `routes.ai.vani_respond` asserts called once, no chargeable Claude call
  - `test_31_vani_rate_limiter_enforces_limit` — in-memory limiter allows 3, denies 2 beyond the limit
  - `test_32_vani_endpoint_rate_limit_returns_429` — real VANI limiter through the endpoint: first 20 requests → **200**, 21st → **429** with `Retry-After`; mocked provider called exactly 20 times

### Frontend (`vitest`)

Command: `cd frontend && npm test -- --run`

```
Test Files  6 passed (6)
Tests       27 passed (27)
Duration    10.14s
```

Includes 3 new tests in `frontend/src/pages/Vani/Vani.test.jsx`:
- Unauthenticated user sees "Login Required", a Sign In link to `/login`, and no chat input.
- Authenticated user sends a message through the real `aiService` + mocked HTTP boundary and sees the response; the chat UI stays usable.
- A 401 response shows the sign-in message and not the generic network error message.

### Production Build (`vite build`)

Command: `cd frontend && npm run build`

```
✓ 184 modules transformed.
dist/index.html                   1.30 kB │ gzip:   0.66 kB
dist/assets/index-B66L74vj.css   72.81 kB │ gzip:  15.90 kB
dist/assets/index-zJEjVyl6.js   694.86 kB │ gzip: 204.26 kB
✓ built in 8.35s
```

Only the pre-existing non-fatal chunk-size warning appeared.

### Lint (`oxlint`)

Command: `cd frontend && npm run lint`

```
Found 12 warnings and 0 errors.
```

All warnings are pre-existing in unrelated files (`src/test/setup.js`, `Family.test.jsx`, `Admin.jsx`, `Rescue.jsx`).

---

## Regression Verification

- Existing authentication and protected routes remain functional: all 38 pre-existing backend tests pass, including `test_06_me_requires_auth`, `test_20_unauthenticated_protected_endpoints_rejected`, `test_25_inactive_user_cannot_access_protected_endpoints`, and `test_26_existing_admin_can_access_admin_endpoints`.
- Existing frontend tests all pass (24 pre-existing + 3 new).
- `/api/ai/recommend` and `/api/ai/report/{alert_id}` were **not** modified (out of scope for this fix); they are reported below as additional findings.
- Original database (`backend/raksha_ai.db`) was not reset or modified; tests use a temporary SQLite database created by the test files.
- No commit or push was performed. No destructive Git commands were used.

---

## Additional Findings (reported separately, not implemented)

Per requirement 4, the other AI endpoints were inspected for the same vulnerability:

| Endpoint | File:Line | Auth? | Finding |
|----------|-----------|-------|---------|
| `POST /api/ai/vani` | `ai.py:27` | ❌ (now fixed) | Fixed in this step. |
| `POST /api/ai/recommend` | `ai.py:61` | ❌ | No authentication dependency. Same unauthenticated-AI vulnerability. |
| `GET /api/ai/report/{alert_id}` | `ai.py:82` | ❌ | Only `Depends(get_db)`; no user auth. Same vulnerability. |

**Recommendation:** apply the same `Depends(require_user)` pattern to `/recommend` and `/report/{alert_id}` in a follow-up step. These were intentionally left untouched here to keep this fix's scope limited to ISS-001 (VANI), per KISS/YAGNI/incremental development.

---

## Remaining Limitations

1. **Browser/end-to-end verification (pending):** No browser automation tooling is installed (`playwright`, `puppeteer`, `cypress`, `selenium` absent from `frontend/node_modules`; no `chromedriver`). A Chrome binary exists at `/usr/bin/google-chrome`, but no automation driver is available. Authenticated browser verification of the VANI login gate and 401 flow was **not** performed and remains pending.
2. **Rate limiting in production:** Uses Redis if configured (`REDIS_URL`); otherwise falls back to in-memory in development, and fails fast in production without Redis (existing behavior, unchanged). Not tested against a live Redis instance.
3. **VANI live AI:** The Anthropic model ID `claude-opus-4-5` is unverified, and the real key was not called (chargeable); tests mock the provider. This is a pre-existing condition (ISS-002) outside this fix's scope.
4. **Frontend 401 handling:** Relies on the axios error `response.status`; if the network fails before a response, the generic error message is shown (pre-existing behavior).
5. **Other AI endpoints:** `/recommend` and `/report/{alert_id}` remain unauthenticated (see Additional Findings).

---

## Completion Status

**COMPLETE**

ISS-001 is resolved:
- `POST /api/ai/vani` is secured with the existing `require_user` authenticated-user dependency.
- Unauthenticated, invalid-token, and inactive users are rejected (401); authorized users can access (200).
- Existing rate-limiting infrastructure protects VANI (20 requests/60s per user); the 21st request returns 429 with `Retry-After`.
- Frontend shows a clear login requirement to unauthenticated users and handles 401 errors; VANI UI/layout/theme/functionality is preserved for authenticated users.
- No chargeable Anthropic API requests were made; tests clear the key and mock the AI provider.
- Backend: 44/44 tests pass. Frontend: 27/27 tests pass. Production build succeeds. Lint: 0 errors (12 pre-existing warnings).
- Regression verified: all pre-existing auth and protected-route tests still pass. Original database untouched. No commits/pushes.

Only ISS-001 was addressed; no unrelated functionality was modified. Browser verification is pending due to unavailable automation tooling.
