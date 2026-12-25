"""Deterministic, explainable Jeevan risk score (0-100, higher = more risk).

The score is computed from verified live inputs only:
  * Open-Meteo current/forecast weather (rainfall, wind, temperature),
  * Open-Meteo Flood river discharge forecast,
  * USGS reported earthquakes in the last 24 hours,
  * active, non-demo Raksha alerts stored in the database.

No AI provider is used. Every point of risk is attributable to a named
factor, and missing inputs are reported explicitly rather than replaced
with simulated values.
"""

from __future__ import annotations

from datetime import datetime, timezone
import math
from typing import Any

RISK_THRESHOLDS = [
    (20, "Low"),
    (40, "Moderate"),
    (60, "High"),
    (80, "Very High"),
    (100, "Critical"),
]


def _level_for_score(score: int) -> str:
    for upper, label in RISK_THRESHOLDS:
        if score <= upper:
            return label
    return "Critical"


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(min(1.0, a)))


def _rain_points(effective_mm: float) -> float:
    if effective_mm >= 50:
        return 35.0
    if effective_mm >= 20:
        return 25.0
    if effective_mm >= 10:
        return 15.0
    if effective_mm >= 2:
        return 8.0
    if effective_mm >= 0.5:
        return 3.0
    return 0.0


def _wind_points(kmh: float) -> float:
    if kmh >= 90:
        return 25.0
    if kmh >= 60:
        return 15.0
    if kmh >= 40:
        return 8.0
    if kmh >= 25:
        return 3.0
    return 0.0


def _temperature_points(temp_c: float) -> float:
    if temp_c >= 45:
        return 20.0
    if temp_c >= 42:
        return 14.0
    if temp_c >= 40:
        return 10.0
    if temp_c >= 38:
        return 6.0
    if temp_c >= 36:
        return 3.0
    if temp_c <= 0:
        return 10.0
    if temp_c <= 5:
        return 5.0
    return 0.0


def _discharge_points(discharge: float, trend: str | None) -> float:
    if discharge <= 0:
        return 0.0
    # Logarithmic scale: ~10 m3/s -> 0, 1,000 -> ~17, 10,000+ -> 25.
    base = _clamp((math.log10(discharge) - 1.0) / 3.0 * 25.0, 0.0, 25.0)
    if trend == "rising":
        base = min(25.0, base + 3.0)
    return round(base, 1)


def _alert_points(alerts: list[dict] | None, lat: float | None, lng: float | None) -> tuple[float, str | None, list[dict]]:
    if alerts is None:
        return 0.0, None, []
    relevant = []
    for alert in alerts:
        severity = (alert.get("severity") or "").lower()
        points = {"critical": 25.0, "high": 15.0, "moderate": 8.0, "low": 3.0}.get(severity, 0.0)
        if points <= 0:
            continue
        distance = None
        if lat is not None and lng is not None and alert.get("lat") is not None and alert.get("lng") is not None:
            try:
                distance = _haversine_km(float(lat), float(lng), float(alert["lat"]), float(alert["lng"]))
            except (TypeError, ValueError):
                distance = None
            if distance is not None and distance > 100:
                continue
        relevant.append({
            "id": alert.get("id"),
            "type": alert.get("disaster_type") or "other",
            "severity": severity,
            "location_name": alert.get("location_name"),
            "distance_km": round(distance, 1) if distance is not None else None,
            "points": points,
        })
    if not relevant:
        return 0.0, None, []
    relevant.sort(key=lambda item: item["points"], reverse=True)
    total = min(30.0, sum(item["points"] for item in relevant))
    return total, relevant[0]["type"], relevant


def calculate_jeevan_score(
    *,
    weather: dict | None = None,
    flood: dict | None = None,
    earthquakes: list[dict] | None = None,
    alerts: list[dict] | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> dict:
    factors: list[dict] = []
    missing: list[str] = []
    sources: list[str] = []
    total = 0.0
    risk_candidates: list[tuple[float, str]] = []

    # ---- Weather inputs ----
    if weather:
        current = weather.get("current") or {}
        temp = weather.get("temperature", current.get("temperature"))
        rain = weather.get("rain", current.get("rain"))
        if rain is None:
            rain = weather.get("precipitation", current.get("precipitation"))
        wind = weather.get("wind_speed", current.get("wind_speed"))
        sources.append("Open-Meteo Forecast")

        next6h = None
        hourly = weather.get("hourly") or []
        if hourly:
            values = [h.get("precipitation") for h in hourly[:6] if isinstance(h, dict) and isinstance(h.get("precipitation"), (int, float))]
            if values:
                next6h = round(sum(values), 2)

        if rain is None and next6h is None:
            missing.append("rainfall")
            factors.append({"key": "rainfall", "label": "Rainfall", "value": None, "unit": "mm", "points": 0, "status": "missing"})
        else:
            effective_rain = max(float(rain or 0), float(next6h or 0))
            pts = _rain_points(effective_rain)
            total += pts
            if pts:
                risk_candidates.append((pts, "flood"))
            factors.append({
                "key": "rainfall",
                "label": "Rainfall",
                "value": round(effective_rain, 2),
                "unit": "mm",
                "current_mm": round(float(rain), 2) if isinstance(rain, (int, float)) else None,
                "next_6h_mm": next6h,
                "points": round(pts, 1),
                "status": "measured",
            })

        if not isinstance(wind, (int, float)) or isinstance(wind, bool):
            missing.append("wind_speed")
            factors.append({"key": "wind", "label": "Wind speed", "value": None, "unit": "km/h", "points": 0, "status": "missing"})
        else:
            pts = _wind_points(float(wind))
            total += pts
            if pts:
                risk_candidates.append((pts, "cyclone"))
            factors.append({
                "key": "wind", "label": "Wind speed", "value": round(float(wind), 1),
                "unit": "km/h", "points": round(pts, 1), "status": "measured",
            })

        if not isinstance(temp, (int, float)) or isinstance(temp, bool):
            missing.append("temperature")
            factors.append({"key": "heat", "label": "Temperature", "value": None, "unit": "°C", "points": 0, "status": "missing"})
        else:
            pts = _temperature_points(float(temp))
            total += pts
            if pts:
                risk_candidates.append((pts, "heatwave"))
            factors.append({
                "key": "heat", "label": "Temperature", "value": round(float(temp), 1),
                "unit": "°C", "points": round(pts, 1), "status": "measured",
            })
    else:
        missing.append("weather")
        factors.append({"key": "rainfall", "label": "Rainfall", "value": None, "unit": "mm", "points": 0, "status": "missing"})
        factors.append({"key": "wind", "label": "Wind speed", "value": None, "unit": "km/h", "points": 0, "status": "missing"})
        factors.append({"key": "heat", "label": "Temperature", "value": None, "unit": "°C", "points": 0, "status": "missing"})

    # ---- River discharge ----
    if flood:
        discharge = flood.get("max_discharge") or flood.get("current_discharge")
        if isinstance(discharge, (int, float)) and not isinstance(discharge, bool):
            trend = flood.get("trend")
            pts = _discharge_points(float(discharge), trend)
            total += pts
            if pts:
                risk_candidates.append((pts, "flood"))
            sources.append("Open-Meteo Flood")
            factors.append({
                "key": "flood",
                "label": "River discharge",
                "value": round(float(flood.get("current_discharge", discharge)), 1),
                "max_forecast": round(float(discharge), 1),
                "trend": trend,
                "unit": "m³/s",
                "points": pts,
                "status": "stale" if flood.get("stale") else "measured",
                "source": flood.get("provider", "Open-Meteo Flood"),
                "timestamp": flood.get("fetch_time"),
            })
    else:
        missing.append("flood")
        factors.append({"key": "flood", "label": "River discharge", "value": None, "unit": "m³/s", "points": 0, "status": "missing"})

    # ---- Earthquakes ----
    if earthquakes is not None:
        sources.append("USGS")
        max_pts = 0.0
        closest = None
        for event in earthquakes:
            mag = event.get("magnitude")
            if not isinstance(mag, (int, float)) or isinstance(mag, bool):
                continue
            distance = event.get("distance_km")
            if distance is None and lat is not None and lng is not None and event.get("lat") is not None and event.get("lng") is not None:
                distance = _haversine_km(float(lat), float(lng), float(event["lat"]), float(event["lng"]))
            # Only nearby events affect the local score; without coordinates use magnitude only.
            if distance is not None:
                if distance > 200:
                    continue
                proximity = 1.0 if distance <= 50 else 0.5
            else:
                proximity = 0.6
            pts = _clamp((float(mag) - 3.5) / 3.0 * 20.0, 0.0, 20.0) * proximity
            if pts > max_pts:
                max_pts = pts
                closest = {
                    "magnitude": round(float(mag), 2),
                    "place": event.get("place") or event.get("title"),
                    "time": event.get("time"),
                    "distance_km": round(distance, 1) if distance is not None else None,
                }
        if max_pts > 0:
            total += max_pts
            risk_candidates.append((max_pts, "earthquake"))
        factors.append({
            "key": "earthquake",
            "label": "Seismic activity",
            "value": closest["magnitude"] if closest else 0,
            "unit": "magnitude (max nearby)",
            "points": round(max_pts, 1),
            "status": "measured",
            "detail": closest,
        })
    else:
        missing.append("earthquakes")
        factors.append({"key": "earthquake", "label": "Seismic activity", "value": None, "unit": "magnitude (max nearby)", "points": 0, "status": "missing"})

    # ---- Active alerts ----
    if alerts is not None:
        pts, alert_type, relevant = _alert_points(alerts, lat, lng)
        total += pts
        if pts:
            risk_candidates.append((pts, alert_type or "other"))
        sources.append("Raksha alerts")
        factors.append({
            "key": "alerts",
            "label": "Active alerts nearby",
            "value": len(relevant),
            "unit": "alerts",
            "points": round(pts, 1),
            "status": "measured",
            "alerts": relevant,
        })
    else:
        missing.append("alerts")
        factors.append({"key": "alerts", "label": "Active alerts nearby", "value": None, "unit": "alerts", "points": 0, "status": "missing"})

    # If there is no live environmental input at all, return an honest unavailable payload.
    available = weather is not None or flood is not None or bool(earthquakes)

    if not available:
        return {
            "available": False,
            "status": "unavailable",
            "score": None,
            "level": "Unknown",
            "primary_risk": "unknown",
            "recommendation": "Live weather, flood and seismic data are unavailable. No risk score can be calculated right now.",
            "factors": factors,
            "sources": sources,
            "missing_inputs": missing,
            "lat": lat,
            "lng": lng,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

    score = int(round(_clamp(total, 0.0, 100.0)))
    primary_risk = "none"
    if risk_candidates:
        risk_candidates.sort(key=lambda item: item[0], reverse=True)
        primary_risk = risk_candidates[0][1]

    if score <= 20:
        recommendation = "Conditions are currently calm. Stay informed and keep emergency contacts handy."
    elif score <= 40:
        recommendation = "Some risk factors are present. Monitor alerts and keep your emergency kit ready."
    elif score <= 60:
        recommendation = "Significant risk. Be ready to move to a shelter if conditions worsen and follow official guidance."
    elif score <= 80:
        recommendation = "High risk. Prepare to evacuate and move to safer ground if instructed."
    else:
        recommendation = "Critical risk. Move to a safe shelter or higher ground now and call 112 if in danger."

    return {
        "available": True,
        "status": "partial" if missing else "available",
        "score": score,
        "level": _level_for_score(score),
        "primary_risk": primary_risk,
        "recommendation": recommendation,
        "factors": factors,
        "sources": sources,
        "missing_inputs": missing,
        "lat": lat,
        "lng": lng,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
