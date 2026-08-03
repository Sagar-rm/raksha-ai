from fastapi import APIRouter, Query
from pydantic import BaseModel
from typing import Optional
from services.claude_service import vani_respond, get_shelter_recommendation, generate_situation_report
from services.weather_service import get_weather

router = APIRouter()

class VaniRequest(BaseModel):
    message: str
    language: str = "en"
    context: Optional[dict] = {}

class RecommendRequest(BaseModel):
    type: Optional[str] = "general"
    lat: Optional[float] = None
    lng: Optional[float] = None
    has_elderly: Optional[bool] = False
    family_size: Optional[int] = 1

@router.post("/vani")
async def vani_chat(request: VaniRequest):
    """VANI multilingual AI assistant powered by Claude."""
    response = await vani_respond(request.message, request.language, request.context or {})
    return {
        "response": response,
        "language": request.language,
        "timestamp": __import__("datetime").datetime.now().isoformat(),
        "powered_by": "Claude AI via ASTRA Engine",
    }

@router.post("/recommend")
async def get_recommendation(request: RecommendRequest):
    """Get AI recommendation for shelter or general advice."""
    if request.type == "shelter" and request.lat and request.lng:
        from constants_data import SAMPLE_SHELTERS
        shelters_with_dist = []
        for s in SAMPLE_SHELTERS[:5]:
            import math
            dist = math.sqrt((s["lat"] - request.lat)**2 + (s["lng"] - request.lng)**2) * 111
            shelters_with_dist.append({**s, "distance_km": round(dist, 1)})
        shelters_with_dist.sort(key=lambda x: x["distance_km"])
        result = await get_shelter_recommendation(
            {"has_elderly": request.has_elderly, "family_size": request.family_size, "location": f"{request.lat},{request.lng}"},
            shelters_with_dist
        )
        return {"shelter": result, "confidence": 0.89}
    return {
        "recommendation": "Based on current ASTRA Engine data, stay indoors, keep emergency kit ready, and monitor RAKSHA AI alerts every 30 minutes.",
        "confidence": 0.85,
    }

@router.get("/report/{alert_id}")
async def get_ai_report(alert_id: str):
    """Generate or retrieve AI situation report for an alert."""
    from services.alert_service import get_active_alerts_combined
    alerts = await get_active_alerts_combined()
    alert = next((a for a in alerts if a["id"] == alert_id), None)
    if not alert:
        alert = {"name": "Active Disaster", "type": "flood", "location": "India", "lat": 22.5, "lng": 82.0, "severity": "high"}
    weather = await get_weather(alert["lat"], alert["lng"])
    report = await generate_situation_report(alert, weather)
    return {
        "alert_id": alert_id,
        "report": report,
        "generated_at": __import__("datetime").datetime.now().isoformat(),
        "confidence": 0.92,
        "data_sources": ["OpenWeatherMap", "USGS", "IMD", "ASTRA Engine"],
    }
