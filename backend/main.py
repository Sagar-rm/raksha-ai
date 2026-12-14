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
from utils.security import SECRET_KEY
from utils.rate_limiter import init_rate_limiters, close_rate_limiters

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

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
# In development, always include known dev origins alongside configured ones
configured_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", FRONTEND_URL).split(",") if o.strip()]
if os.getenv("ENVIRONMENT", "development") == "development":
    # Merge configured origins with known dev origins, preserving order and deduplicating
    seen = set()
    ALLOWED_ORIGINS = []
    for origin in configured_origins + DEV_ORIGINS:
        if origin not in seen:
            seen.add(origin)
            ALLOWED_ORIGINS.append(origin)
else:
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


app = FastAPI(
    title="RAKSHA AI API",
    description="India's AI-powered disaster prediction and emergency response backend",
    version="1.0.0",
    lifespan=lifespan,
)

# Trusted host protection
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["*"] if os.getenv("ENVIRONMENT", "development") == "development" else ["localhost", "127.0.0.1"],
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
