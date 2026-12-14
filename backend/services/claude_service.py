import os
import anthropic
from dotenv import load_dotenv

load_dotenv()
ANTHROPIC_KEY = os.getenv("ANTHROPIC_API_KEY", "")

def get_client():
    if not ANTHROPIC_KEY:
        return None
    return anthropic.Anthropic(api_key=ANTHROPIC_KEY)

async def calculate_risk_score(weather_data: dict, location: str) -> dict:
    """Use Claude to calculate a 0-100 Jeevan Score based on weather data."""
    client = get_client()
    if not client:
        return _mock_risk_score(weather_data, location)

    prompt = f"""You are ASTRA, India's AI disaster risk engine for RAKSHA AI.
    
Calculate a Jeevan Score (0-100) for {location} based on this real-time data:
- Temperature: {weather_data.get('temperature')}°C
- Humidity: {weather_data.get('humidity')}%
- Wind Speed: {weather_data.get('wind_speed')} m/s
- Rainfall (last hour): {weather_data.get('rainfall_1h')} mm
- Cloud cover: {weather_data.get('clouds')}%
- Conditions: {weather_data.get('description')}

Return ONLY a JSON object with these exact fields:
{{"score": <number 0-100>, "level": "<Low|Moderate|High|Very High|Critical>", "primary_risk": "<flood|cyclone|heatwave|earthquake|none>", "recommendation": "<1 sentence action>"}}

Consider: score > 70 = immediate danger, 40-70 = prepare to evacuate, < 40 = watch and stay informed."""

    try:
        message = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=256,
            messages=[{"role": "user", "content": prompt}],
        )
        import json
        text = message.content[0].text.strip()
        # Extract JSON from response
        start = text.find("{")
        end = text.rfind("}") + 1
        return json.loads(text[start:end])
    except Exception:
        return _mock_risk_score(weather_data, location)

async def generate_situation_report(alert_data: dict, weather_data: dict) -> str:
    """Use Claude to write a 2-paragraph AI situation report."""
    client = get_client()
    if not client:
        return _mock_situation_report(alert_data)

    prompt = f"""You are ASTRA, writing an emergency situation report for RAKSHA AI.

Alert: {alert_data.get('name')} - {alert_data.get('severity')} severity
Location: {alert_data.get('location')}
Type: {alert_data.get('type')}
Affected population: {alert_data.get('affected_population', 'Unknown')}
Weather: Temp {weather_data.get('temperature')}°C, Rainfall {weather_data.get('rainfall_1h')}mm/hr, Wind {weather_data.get('wind_speed')}m/s

Write exactly 2 paragraphs (no headers, no bullet points) as a factual briefing like a news anchor:
Paragraph 1: Current situation on the ground with specific numbers.
Paragraph 2: NDRF response status and immediate public advisory.

Keep it under 200 words, factual, urgent but not panicked."""

    try:
        message = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=400,
            messages=[{"role": "user", "content": prompt}],
        )
        return message.content[0].text.strip()
    except Exception:
        return _mock_situation_report(alert_data)

async def get_shelter_recommendation(user_context: dict, shelters: list) -> dict:
    """Use Claude to recommend the best shelter for the user."""
    client = get_client()
    if not client:
        return {"shelter": shelters[0] if shelters else {}, "reason": "Nearest available shelter with required facilities."}

    shelter_summary = "\n".join([
        f"- {s.get('name')}: {s.get('occupancy', 0)}/{s.get('capacity', 0)} capacity, facilities: {s.get('facilities', [])}, distance: {s.get('distance_km', '?')} km"
        for s in shelters[:5]
    ])

    prompt = f"""You are VANI, RAKSHA AI's assistant. Recommend the best shelter.

User context:
- Family size: {user_context.get('family_size', 1)}
- Has elderly/disabled: {user_context.get('has_elderly', False)}
- Current location: {user_context.get('location', 'Unknown')}

Available shelters:
{shelter_summary}

Return ONLY a JSON: {{"shelter_name": "<name>", "reason": "<1-2 sentence reason mentioning specific factors>"}}"""

    try:
        message = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=200,
            messages=[{"role": "user", "content": prompt}],
        )
        import json
        text = message.content[0].text.strip()
        start = text.find("{")
        end = text.rfind("}") + 1
        return json.loads(text[start:end])
    except Exception:
        return {"shelter_name": shelters[0]["name"] if shelters else "", "reason": "Nearest available shelter."}

async def optimize_team_assignments(sos_requests: list, teams: list) -> dict:
    """Use Claude to suggest optimal rescue team assignments."""
    client = get_client()
    if not client:
        return _mock_optimize()

    prompt = f"""You are ASTRA, optimizing disaster rescue operations.

Active SOS Requests: {len(sos_requests)}
{[f"SOS {s.get('id')}: {s.get('lat')},{s.get('lng')} - {s.get('message', 'No details')}" for s in sos_requests[:5]]}

Available Teams: {len(teams)}
{[f"Team {t.get('name')}: lat {t.get('lat')}, lng {t.get('lng')}, status {t.get('status')}" for t in teams[:5]]}

Suggest optimal assignments to minimize total response time.
Return ONLY JSON: {{"assignments": [{{"team": "<name>", "sos_cluster": "<description>", "reason": "<brief>", "time_saved_minutes": <number>}}], "total_time_saved_minutes": <number>}}"""

    try:
        message = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=500,
            messages=[{"role": "user", "content": prompt}],
        )
        import json
        text = message.content[0].text.strip()
        start = text.find("{")
        end = text.rfind("}") + 1
        return json.loads(text[start:end])
    except Exception:
        return _mock_optimize()

async def vani_respond(message: str, language: str, context: dict) -> dict:
    """VANI multilingual AI response using Claude.
    Returns dict with 'response' and 'source' ('ai' or 'demo-fallback')."""
    client = get_client()
    if not client:
        return {"response": _mock_vani_response(language), "source": "demo-fallback"}

    lang_names = {
        "en": "English", "hi": "Hindi", "bn": "Bengali", "te": "Telugu",
        "ta": "Tamil", "mr": "Marathi", "gu": "Gujarati", "kn": "Kannada",
        "ml": "Malayalam", "pa": "Punjabi", "or": "Odia", "as": "Assamese",
        "ur": "Urdu", "bho": "Bhojpuri",
    }
    lang_name = lang_names.get(language, "English")

    prompt = f"""You are VANI (Voice & AI Navigation Intelligence), the emergency AI assistant for RAKSHA AI, India's disaster response platform.

The user is speaking in {lang_name}. ALWAYS respond in {lang_name}.

Current emergency context:
- Active disaster: {context.get('active_disaster', 'Brahmaputra Basin Flooding')}
- User location: {context.get('location', 'Guwahati, Assam')}
- Jeevan Score (risk level): {context.get('risk_score', 73)}/100 (Very High)
- Nearest shelter: {context.get('nearest_shelter', 'Kendriya Vidyalaya, 1.2 km away')}

User's message: "{message}"

Respond helpfully in {lang_name}. Be concise (2-3 sentences). If asking about risk, give the score and what to do. If asking about shelter, give name and distance. Always end with an offer to help further.

IMPORTANT: Respond ONLY in {lang_name}, not English (unless language is English)."""

    try:
        msg = client.messages.create(
            model="claude-opus-4-5",
            max_tokens=300,
            messages=[{"role": "user", "content": prompt}],
        )
        return {"response": msg.content[0].text.strip(), "source": "ai"}
    except Exception:
        return {"response": _mock_vani_response(language), "source": "demo-fallback"}

# ---- Mock Fallbacks ----

def _mock_risk_score(weather_data: dict, location: str) -> dict:
    rainfall = weather_data.get("rainfall_1h", 0)
    wind = weather_data.get("wind_speed", 0)
    score = min(95, max(15, int(rainfall * 2.5 + wind * 1.5 + 30)))
    level = "Critical" if score > 80 else "Very High" if score > 60 else "High" if score > 40 else "Moderate" if score > 20 else "Low"
    return {"score": score, "level": level, "primary_risk": "flood", "recommendation": "Stay indoors and monitor RAKSHA AI alerts."}

def _mock_situation_report(alert_data: dict) -> str:
    return f"As of current time, {alert_data.get('name', 'the active disaster')} continues to impact {alert_data.get('location', 'the affected region')}. Water levels are rising steadily and NDRF teams are actively conducting rescue operations across multiple zones. Residents in the high-risk zones are advised to move to designated shelters immediately and await official clearance before returning to their homes."

def _mock_vani_response(language: str) -> str:
    responses = {
        "en": "Based on ASTRA Engine data, your area is at Very High risk right now. I recommend moving to the nearest shelter immediately. Would you like directions to the Kendriya Vidyalaya Shelter, 1.2km away?",
        "hi": "ASTRA इंजन के डेटा के अनुसार, आपके क्षेत्र में अभी बहुत उच्च जोखिम है। मैं सुझाव देती हूँ कि आप तुरंत निकटतम आश्रय में जाएं। क्या आप केंद्रीय विद्यालय आश्रय (1.2 किमी) का रास्ता चाहते हैं?",
        "bn": "ASTRA ইঞ্জিনের তথ্য অনুসারে, আপনার এলাকায় এখন খুব বেশি ঝুঁকি রয়েছে। আমি সুপারিশ করি যে আপনি অবিলম্বে নিকটতম আশ্রয়ে যান।",
    }
    return responses.get(language, responses["en"])

def _mock_optimize() -> dict:
    return {
        "assignments": [
            {"team": "NDRF Alpha", "sos_cluster": "3 SOS requests within 200m of Uzanbazar", "reason": "Closest boat-equipped team", "time_saved_minutes": 12},
            {"team": "SDRF Unit 4", "sos_cluster": "Medical emergency at Paltan Bazar", "reason": "Already nearest, medical supplies available", "time_saved_minutes": 22},
        ],
        "total_time_saved_minutes": 34,
    }
