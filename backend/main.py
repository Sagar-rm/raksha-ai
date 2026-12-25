from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.security import HTTPBearer
from contextlib import asynccontextmanager
import os
from dotenv import load_dotenv
from database import init_db
from routes import risk, alerts, sos, evacuate, family, rescue, ai as ai_router, auth, admin, notifications
from utils.security import SECRET_KEY, ENVIRONMENT
from utils.rate_limiter import init_rate_limiters, close_rate_limiters, check_general_rate_limit
from services.gemini_service import close_client

load_dotenv()

# Development origins that are actually used
DEV_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
]

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173" if ENVIRONMENT != "production" else "")
# In development, always include known dev origins alongside configured ones
configured_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", FRONTEND_URL).split(",") if o.strip()]
if ENVIRONMENT == "development":
    # Merge configured origins with known dev origins, preserving order and deduplicating
    seen = set()
    ALLOWED_ORIGINS = []
    for origin in configured_origins + DEV_ORIGINS:
        if origin not in seen:
            seen.add(origin)
            ALLOWED_ORIGINS.append(origin)
else:
    # Production: ONLY use explicitly configured origins, no defaults
    if not configured_origins or "*" in configured_origins:
        raise RuntimeError("ALLOWED_ORIGINS must be set in production environment")
    ALLOWED_ORIGINS = configured_origins

# SECRET_KEY is validated in utils/security.py on import
# No duplicate validation needed here

bearer_scheme = HTTPBearer()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    # Initialize rate limiters
    await init_rate_limiters()
    yield
    # Cleanup
    await close_rate_limiters()
    await close_client()


app = FastAPI(
    title="RAKSHA AI API",
    description="India's AI-powered disaster prediction and emergency response backend",
    version="1.0.0",
    lifespan=lifespan,
)

# Trusted host protection
# Production: require explicit hosts via ALLOWED_HOSTS env var
# Development/Testing: allow localhost, 127.0.0.1, and testserver (for TestClient)
TEST_MODE = os.getenv("TEST_MODE", "false").lower() == "true"
if ENVIRONMENT == "production":
    if TEST_MODE:
        raise RuntimeError("TEST_MODE cannot be enabled in production")
    allowed_hosts_env = os.getenv("ALLOWED_HOSTS", "")
    allowed_hosts = [h.strip() for h in allowed_hosts_env.split(",") if h.strip()]
    if not allowed_hosts or "*" in allowed_hosts:
        raise RuntimeError("ALLOWED_HOSTS must be set in production environment")
else:
    allowed_hosts = ["localhost", "127.0.0.1", "0.0.0.0"]
    if TEST_MODE:
        allowed_hosts.append("testserver")

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=allowed_hosts,
)

# Secure CORS: restrict origins, no wildcard with credentials
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin"],
    expose_headers=["Content-Length"],
    max_age=600,
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    return response


# General API rate limiting middleware (applies to all non-auth endpoints)
@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    # Skip rate limiting for health checks, docs, and auth endpoints (they have their own limiters)
    path = request.url.path
    if path in ("/", "/health", "/docs", "/openapi.json", "/redoc") or path.startswith("/api/auth/"):
        return await call_next(request)

    # Skip rate limiting in test mode
    if os.getenv("TEST_MODE", "false").lower() == "true":
        return await call_next(request)

    # Get client identifier (IP + user agent for better granularity)
    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")[:50]
    identifier = f"{client_ip}:{user_agent}"

    try:
        allowed, count, ttl = await check_general_rate_limit(identifier, max_requests=100, window_seconds=60)
        if not allowed:
            from fastapi.responses import JSONResponse
            return JSONResponse(
                status_code=429,
                content={"detail": f"Rate limit exceeded. Try again in {ttl} seconds."},
                headers={"Retry-After": str(ttl)},
            )
    except Exception:
        # In development, allow request through if rate limiter fails
        if ENVIRONMENT != "development":
            from fastapi.responses import JSONResponse
            return JSONResponse(
                status_code=503,
                content={"detail": "Rate limiting service unavailable"},
                headers={"Retry-After": "60"},
            )

    response = await call_next(request)
    return response


def custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema
    openapi_schema = get_openapi(
        title="RAKSHA AI API",
        version="1.0.0",
        description="India's AI-powered disaster prediction and emergency response backend",
        routes=app.routes,
    )
    openapi_schema["components"]["securitySchemes"] = {
        "BearerAuth": {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "JWT access token obtained from /api/auth/login",
        }
    }
    # Require bearer auth on all routes except public ones
    public_paths = {"/", "/health", "/docs", "/openapi.json", "/api/auth/register", "/api/auth/login"}
    for path, methods in openapi_schema["paths"].items():
        if path in public_paths:
            continue
        for method in methods:
            if method.lower() in ("get", "post", "put", "patch", "delete", "options"):
                methods[method]["security"] = [{"BearerAuth": []}]
    app.openapi_schema = openapi_schema
    return app.openapi_schema


app.openapi = custom_openapi


from routes import updates
app.include_router(updates.router, prefix="/api/auth", tags=["Auth"])
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(admin.router, prefix="", tags=["Admin"])
app.include_router(risk.router, prefix="/api/risk", tags=["Risk"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts"])
app.include_router(sos.router, prefix="/api/sos", tags=["SOS"])
app.include_router(evacuate.router, prefix="/api/evacuate", tags=["Evacuation"])
app.include_router(family.router, prefix="/api/family", tags=["Family"])
app.include_router(rescue.router, prefix="/api/rescue", tags=["Rescue"])
app.include_router(ai_router.router, prefix="/api/ai", tags=["AI"])
app.include_router(notifications.router, prefix="/api/notifications", tags=["Notifications"])


@app.get("/")
def root():
    return {
        "status": "RAKSHA AI Backend Online",
        "version": "1.0.0",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "healthy"}
