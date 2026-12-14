from fastapi import APIRouter, Query
from services.weather_service import get_weather
from services.claude_service import calculate_risk_score
from services.earthquake_service import get_recent_earthquakes
import math

router = APIRouter()

def _get_risk_color(score: int) -> str:
    if score > 80: return "#ff3b5c"
    if score > 60: return "#ff6b35"
    if score > 40: return "#f5a623"
    if score > 20: return "#2dd4f5"
    return "#00e5a0"

@router.get("/score")
async def get_risk_score(lat: float = Query(...), lng: float = Query(...)):
    """Calculate Jeevan Score for a location using weather data + Claude AI."""
    weather = await get_weather(lat, lng)
    result = await calculate_risk_score(weather, f"{lat},{lng}")
    return {
        "score": result.get("score", 50),
        "level": result.get("level", "High"),
        "primary_risk": result.get("primary_risk", "flood"),
        "recommendation": result.get("recommendation", "Stay alert and monitor conditions."),
        "weather": weather,
        "location": weather.get("location", ""),
        "lat": lat, "lng": lng,
        "source": result.get("source", "claude-ai" if result.get("score") else "demo-fallback"),
    }

@router.get("/map")
async def get_risk_map():
    """Return risk hexagons for the India map view.
    NOTE: This is simulated demo data. Replace with real risk model in production.
    """
    hotspots = [
        {"lat": 26.14, "lng": 91.74, "risk": 85, "name": "Guwahati"},
        {"lat": 26.75, "lng": 94.20, "risk": 78, "name": "Jorhat"},
        {"lat": 24.83, "lng": 92.78, "risk": 72, "name": "Silchar"},
        {"lat": 19.81, "lng": 85.83, "risk": 68, "name": "Puri"},
        {"lat": 20.27, "lng": 85.84, "risk": 65, "name": "Bhubaneswar"},
        {"lat": 22.57, "lng": 88.36, "risk": 55, "name": "Kolkata"},
        {"lat": 19.08, "lng": 72.88, "risk": 42, "name": "Mumbai"},
        {"lat": 13.08, "lng": 80.27, "risk": 35, "name": "Chennai"},
        {"lat": 28.61, "lng": 77.21, "risk": 25, "name": "Delhi"},
        {"lat": 26.85, "lng": 80.95, "risk": 48, "name": "Lucknow"},
        {"lat": 25.61, "lng": 85.14, "risk": 62, "name": "Patna"},
        {"lat": 17.69, "lng": 83.22, "risk": 38, "name": "Visakhapatnam"},
        {"lat": 15.34, "lng": 75.14, "risk": 30, "name": "Hubli"},
        {"lat": 23.26, "lng": 77.41, "risk": 33, "name": "Bhopal"},
    ]
    hexagons = []
    import random
    for spot in hotspots:
        for i in range(6):
            hexagons.append({
                "lat": spot["lat"] + (random.random() - 0.5) * 0.8,
                "lng": spot["lng"] + (random.random() - 0.5) * 0.8,
                "risk": max(10, min(95, spot["risk"] + int((random.random() - 0.5) * 20))),
                "name": f"{spot['name']} Zone {i+1}",
                "color": _get_risk_color(spot["risk"]),
                "source": "demo",
            })
    return hexagons

@router.get("/location")
async def get_risk_by_city(city: str = Query(...)):
    """Get risk score for a named city."""
    city_coords = {
        "guwahati": (26.14, 91.74), "delhi": (28.61, 77.21),
        "mumbai": (19.08, 72.88), "chennai": (13.08, 80.27),
        "kolkata": (22.57, 88.36), "bangalore": (12.97, 77.59),
        "hyderabad": (17.38, 78.49), "pune": (18.52, 73.86),
        "patna": (25.61, 85.14), "bhubaneswar": (20.27, 85.84),
    }
    coords = city_coords.get(city.lower().strip(), (22.5, 82.0))
    return await get_risk_score(lat=coords[0], lng=coords[1])

@router.get("/earthquakes")
async def get_earthquakes():
    """Fetch real-time earthquake data from USGS for India."""
    return await get_recent_earthquakes()
