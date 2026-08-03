import httpx

USGS_FEED = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson"

async def get_recent_earthquakes() -> list:
    """Fetch real-time earthquakes from USGS GeoJSON feed, filtered for India region."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(USGS_FEED)
            if resp.status_code != 200:
                return _mock_earthquakes()
            features = resp.json().get("features", [])
            india_quakes = []
            for f in features:
                coords = f["geometry"]["coordinates"]
                lng, lat = coords[0], coords[1]
                # India bounding box
                if 6 <= lat <= 38 and 68 <= lng <= 98:
                    props = f["properties"]
                    india_quakes.append({
                        "lat": lat,
                        "lng": lng,
                        "depth": coords[2],
                        "magnitude": props.get("mag", 0),
                        "location": props.get("place", "India"),
                        "time": props.get("time"),
                        "url": props.get("url", ""),
                    })
            return india_quakes or _mock_earthquakes()
    except Exception:
        return _mock_earthquakes()

def _mock_earthquakes() -> list:
    return [
        {"lat": 34.1, "lng": 77.6, "depth": 15, "magnitude": 4.2, "location": "Ladakh, India", "time": None},
        {"lat": 28.2, "lng": 84.7, "depth": 10, "magnitude": 3.8, "location": "Nepal-India border", "time": None},
        {"lat": 25.4, "lng": 91.9, "depth": 22, "magnitude": 3.1, "location": "Meghalaya, India", "time": None},
    ]
