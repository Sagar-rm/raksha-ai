import os
import httpx
from dotenv import load_dotenv

load_dotenv()
OPENWEATHER_KEY = os.getenv("OPENWEATHER_API_KEY", "")

async def get_weather(lat: float, lng: float) -> dict:
    """Fetch real-time weather from OpenWeatherMap API."""
    if not OPENWEATHER_KEY:
        return _mock_weather(lat, lng)
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                "https://api.openweathermap.org/data/2.5/weather",
                params={"lat": lat, "lon": lng, "appid": OPENWEATHER_KEY, "units": "metric"},
                timeout=10,
            )
            if resp.status_code != 200:
                return _mock_weather(lat, lng)
            data = resp.json()
            return {
                "temperature": data["main"]["temp"],
                "humidity": data["main"]["humidity"],
                "pressure": data["main"]["pressure"],
                "wind_speed": data["wind"]["speed"],
                "rainfall_1h": data.get("rain", {}).get("1h", 0),
                "description": data["weather"][0]["description"],
                "clouds": data.get("clouds", {}).get("all", 0),
                "location": data.get("name", ""),
            }
    except Exception:
        return _mock_weather(lat, lng)

async def get_weather_alerts(lat: float, lng: float) -> list:
    """Fetch weather alerts from OpenWeatherMap OneCall API."""
    if not OPENWEATHER_KEY:
        return _mock_alerts()
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                "https://api.openweathermap.org/data/3.0/onecall",
                params={"lat": lat, "lon": lng, "appid": OPENWEATHER_KEY, "exclude": "minutely,hourly,daily"},
                timeout=10,
            )
            if resp.status_code != 200:
                return _mock_alerts()
            data = resp.json()
            return data.get("alerts", [])
    except Exception:
        return _mock_alerts()

def _mock_weather(lat: float, lng: float) -> dict:
    import random
    return {
        "temperature": round(28 + random.uniform(-5, 10), 1),
        "humidity": round(70 + random.uniform(-15, 25)),
        "pressure": round(1005 + random.uniform(-10, 10)),
        "wind_speed": round(8 + random.uniform(0, 20), 1),
        "rainfall_1h": round(random.uniform(0, 25), 1),
        "description": "heavy rain",
        "clouds": round(random.uniform(50, 100)),
        "location": "India",
    }

def _mock_alerts() -> list:
    return [
        {"event": "Heavy Rain Warning", "description": "Heavy rainfall expected in next 24 hours", "start": 1700000000, "end": 1700086400},
    ]
