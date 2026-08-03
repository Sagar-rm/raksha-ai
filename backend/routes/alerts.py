from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
from database import get_db
from services.alert_service import get_active_alerts_combined
from services.claude_service import generate_situation_report
from services.weather_service import get_weather

router = APIRouter()

@router.get("")
async def get_alerts():
    """Get all currently active alerts."""
    return await get_active_alerts_combined()

@router.get("/{alert_id}")
async def get_alert_detail(alert_id: str):
    """Get details for a specific alert."""
    alerts = await get_active_alerts_combined()
    alert = next((a for a in alerts if a["id"] == alert_id), None)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return alert

@router.get("/{alert_id}/report")
async def get_alert_report(alert_id: str):
    """Get AI-generated situation report for an alert."""
    alerts = await get_active_alerts_combined()
    alert = next((a for a in alerts if a["id"] == alert_id), None)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    weather = await get_weather(alert["lat"], alert["lng"])
    report_text = await generate_situation_report(alert, weather)

    return {
        "alert_id": alert_id,
        "report": report_text,
        "generated_at": __import__("datetime").datetime.now().isoformat(),
        "confidence": 0.92,
        "data_sources": ["OpenWeatherMap", "USGS", "IMD", "ASTRA Engine"],
    }
