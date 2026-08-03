from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from database import init_db
from routes import risk, alerts, sos, evacuate, family, rescue, ai as ai_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(
    title="RAKSHA AI API",
    description="India's AI-powered disaster prediction and emergency response backend",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(risk.router, prefix="/api/risk", tags=["Risk"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts"])
app.include_router(sos.router, prefix="/api/sos", tags=["SOS"])
app.include_router(evacuate.router, prefix="/api/evacuate", tags=["Evacuation"])
app.include_router(family.router, prefix="/api/family", tags=["Family"])
app.include_router(rescue.router, prefix="/api/rescue", tags=["Rescue"])
app.include_router(ai_router.router, prefix="/api/ai", tags=["AI"])

@app.get("/")
def root():
    return {
        "status": "RAKSHA AI Backend Online",
        "version": "1.0.0",
        "astra_engine": "Active",
        "docs": "/docs",
    }

@app.get("/health")
def health():
    return {"status": "healthy", "database": "connected"}
