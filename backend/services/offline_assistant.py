"""Offline disaster assistance knowledge base.

Provides verified general safety guidance when the Gemini AI provider is
unavailable. All content is general preparedness advice from official
sources (NDMA, Red Cross, WHO, FEMA, etc.) with source references.

This knowledge base does NOT provide live disaster information, rescue
availability, weather conditions, or location-specific emergency instructions.
It is intentionally static and clearly labeled as offline assistance.

Translations: Where the frontend UI catalog already contains a validated
translation for a given English label, that translation is used. All other
content is provided in English and must be reviewed by native speakers before
being relied upon in non-English contexts.
"""
import logging
import re
from typing import Optional

logger = logging.getLogger(__name__)

# Emergency helplines (India, verified public numbers)
EMERGENCY_HELPLINES = [
    ("National Emergency", "112"),
    ("NDMA Helpline", "1078"),
    ("Ambulance", "108"),
    ("Fire & Rescue", "101"),
    ("Police", "100"),
    ("Flood Relief", "1800-180-5999"),
    ("Women Helpline", "181"),
    ("Child Helpline", "1098"),
    ("Senior Citizen Helpline", "14567"),
]

# ---------------------------------------------------------------------------
# Knowledge base entries
# Each entry: (topic, keywords[], english text, source)
# ---------------------------------------------------------------------------

KB_ENTRIES = [
    # ---- Emergency helplines ----
    (
        "emergency_helplines",
        ["helpline", "emergency number", "call", "sos number", "contact"],
        "Emergency helplines in India: "
        + "; ".join(f"{name} — {num}" for name, num in EMERGENCY_HELPLINES)
        + ". For life-threatening emergencies, call 112 immediately.",
        "NDMA / Government of India",
    ),

    # ---- Earthquakes ----
    (
        "earthquake_safety",
        ["earthquake", "seismic", "tremor", "quake", " shaking"],
        "Earthquake safety: Drop, Cover, and Hold On. Drop to your hands and knees, "
        "cover your head and neck under a sturdy table or desk, and hold on until "
        "the shaking stops. Stay away from windows, heavy furniture, and glass. "
        "Do not run outside during shaking. After the shaking stops, check for "
        "injuries, expect aftershocks, and evacuate if the building is damaged.",
        "NDMA Earthquake Safety Guidelines; Red Cross",
    ),

    # ---- Floods ----
    (
        "flood_safety",
        ["flood", "flooding", "water", "inundation", "river"],
        "Flood safety: Move to higher ground immediately. Do not walk, swim, or "
        "drive through floodwaters — just 15 cm of moving water can knock you down. "
        "Avoid electrical wires and submerged appliances. If trapped in a building, "
        "move to the highest floor and signal for help. Listen to official alerts "
        "and follow evacuation orders from local authorities.",
        "NDMA Flood Guidelines; Red Cross",
    ),

    # ---- Cyclones ----
    (
        "cyclone_safety",
        ["cyclone", "hurricane", "typhoon", "storm", "wind"],
        "Cyclone safety: Stay indoors away from windows. Secure loose objects "
        "outside. Stock water, food, medicines, and a torch with batteries. "
        "Charge your phone. Follow official evacuation orders if issued. "
        "After the cyclone, avoid flooded roads and downed power lines.",
        "NDMA Cyclone Guidelines; IMD",
    ),

    # ---- Heavy rainfall ----
    (
        "heavy_rainfall_safety",
        ["heavy rain", "rainfall", "cloudburst", "downpour"],
        "Heavy rainfall safety: Avoid low-lying areas and waterlogged roads. "
        "Do not attempt to cross flooded streams or roads. Watch for landslide "
        "warning signs on hillsides (cracked soil, unusual sounds). "
        "Stay informed through official weather alerts and local news.",
        "IMD; NDMA",
    ),

    # ---- Landslides ----
    (
        "landslide_safety",
        ["landslide", "land slip", "mudslide", "hillside"],
        "Landslide safety: If you live on or near a hillside, watch for warning "
        "signs: cracking soil, tilting trees, unusual sounds, or sudden changes "
        "in water flow. Move to higher ground away from the slope. Do not try to "
        "cross a landslide area. Evacuate if authorities advise it.",
        "NDMA Landslide Guidelines",
    ),

    # ---- Fire emergencies ----
    (
        "fire_safety",
        ["fire", "burn", "flame", "smoke", "wildfire"],
        "Fire safety: If a fire starts indoors, get out immediately and stay out. "
        "Call 101 (Fire & Rescue) or 112. Crawl low under smoke. Test doors with "
        "the back of your hand before opening. If trapped, go to a window, signal "
        "for help, and call emergency services. Do not use elevators during a fire.",
        "National Fire Service; Red Cross",
    ),

    # ---- Emergency preparedness ----
    (
        "emergency_preparedness",
        ["preparedness", "kit", "emergency kit", "plan", "prepare"],
        "Emergency preparedness: Prepare a 72-hour kit with water (4 L/person/day), "
        "non-perishable food, medicines, torch, batteries, mobile charger, "
        "important documents in a waterproof bag, whistle, and first-aid supplies. "
        "Make a family plan: agree on a meeting point and an out-of-area contact. "
        "Practice evacuation routes. Keep emergency helplines saved.",
        "NDMA; Red Cross",
    ),

    # ---- Evacuation ----
    (
        "evacuation_safety",
        ["evacuate", "evacuation", "shelter", "leave", "move"],
        "Evacuation guidance: Follow official evacuation orders immediately. Take "
        "your emergency kit, medications, documents, and mobile phone. Lock your "
        "home. Use recommended routes — avoid shortcuts that may be blocked. "
        "Go to the nearest open shelter or a safe location with family/friends. "
        "Register at the shelter so family can find you.",
        "NDMA; Local Authorities",
    ),

    # ---- First aid basics ----
    (
        "first_aid",
        ["first aid", "injury", "bleeding", "burn", "cpr", "medical"],
        "First aid basics: For bleeding, apply direct pressure with a clean cloth. "
        "For burns, cool with clean running water for at least 10 minutes — do not "
        "apply ice, butter, or ointment. For choking, encourage coughing; if the "
        "person cannot breathe, call 108/112. For unconscious but breathing, place "
        "in recovery position. Always seek professional medical help for serious "
        "injuries.",
        "Red Cross; WHO",
    ),

    # ---- SOS assistance ----
    (
        "sos_assistance",
        ["sos", "emergency signal", "help me", "rescue", "distress"],
        "SOS assistance: Press and hold the SOS button in RAKSHA AI for 2 seconds "
        "to confirm, then submit. Your GPS location and message are sent to the "
        "responder queue. Responders can acknowledge, assign a rescue team, and "
        "update status. You can cancel the SOS once safe. Dispatch is not "
        "guaranteed — for immediate danger, call 112 directly.",
        "RAKSHA AI Documentation",
    ),

    # ---- RAKSHA AI application usage ----
    (
        "raksha_ai_usage",
        ["raksha ai", "app", "how to use", "dashboard", "features"],
        "RAKSHA AI helps you prepare for and respond to disasters: check live risk "
        "score and weather, view active alerts and nearby shelters, plan evacuation "
        "routes, send an SOS with GPS location, create family groups for safety "
        "check-ins, and chat with VANI for guidance. Shelter data is reference "
        "information — confirm availability before travelling. VANI provides "
        "guidance only and cannot dispatch help.",
        "RAKSHA AI Documentation",
    ),

    # ---- General safety / unknown ----
    (
        "general_safety",
        ["safety", "what to do", "guidance", "advice"],
        "General safety guidance: Stay calm and assess the situation. For "
        "life-threatening emergencies, call 112. Follow instructions from local "
        "authorities and emergency services. Avoid spreading unverified information. "
        "If you are in a disaster-affected area, move to a safe location and "
        "contact your family group using RAKSHA AI check-in.",
        "NDMA; General best practice",
    ),
]


# Build lookup: keyword -> list of matching entries
_KEYWORD_INDEX: dict[str, list[tuple[str, str, str]]] = {}
for topic, keywords, text, source in KB_ENTRIES:
    for kw in keywords:
        _KEYWORD_INDEX.setdefault(kw.lower(), []).append((topic, text, source))


def _match_topic(message: str) -> Optional[tuple[str, str, str]]:
    """Return the best matching KB entry for a user message, or None."""
    msg = message.lower()
    best = None
    best_score = 0
    for kw, entries in _KEYWORD_INDEX.items():
        if kw in msg:
            # Score by keyword length (longer, more specific matches win)
            score = len(kw)
            if score > best_score:
                best_score = score
                best = entries[0]
    return best


def _translate_label(text: str, language: str, ui_translations: dict) -> str:
    """If a validated UI translation exists for this English text, return it.

    Otherwise return the English text unchanged (pending native review).
    """
    if language == "en":
        return text
    # Look up by exact English match in the UI catalog
    for key, value in ui_translations.items():
        if value == text and key != text:
            return value
    return text


class OfflineAssistant:
    """Local knowledge base assistant with multilingual support."""

    def __init__(self):
        self.enabled = True

    def respond(self, message: str, language: str = "en",
                context: Optional[dict] = None,
                ui_translations: Optional[dict] = None) -> str:
        """Return offline assistance text for the given message.

        ``ui_translations`` maps UI catalog keys to translated values in the
        selected language, used to translate known labels where available.
        """
        match = _match_topic(message)
        if match is None:
            # general_safety is the last entry: (topic, keywords, text, source)
            topic, text, source = KB_ENTRIES[-1][0], KB_ENTRIES[-1][2], KB_ENTRIES[-1][3]
        else:
            topic, text, source = match

        # Translate known UI labels where possible
        if ui_translations:
            text = _translate_label(text, language, ui_translations)

        lines = [text, "", f"Source: {source}"]
        lines.append("Mode: Offline Assistance (local knowledge base)")
        lines.append("This is general safety guidance. It does not provide live "
                     "disaster information, rescue status, or weather conditions.")

        # Append helplines for life-threatening or emergency topics
        if topic in ("sos_assistance", "general_safety", "fire_safety",
                     "earthquake_safety", "flood_safety"):
            lines.append("")
            lines.append("Emergency helplines:")
            for name, num in EMERGENCY_HELPLINES[:5]:
                lines.append(f"  • {name}: {num}")
            lines.append("For immediate danger, call 112.")

        return "\n".join(lines)

    def is_supported_topic(self, message: str) -> bool:
        """Return True if the message matches a known safety topic."""
        return _match_topic(message) is not None


offline_assistant = OfflineAssistant()
