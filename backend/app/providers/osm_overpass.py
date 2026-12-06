"""OpenStreetMap Overpass API Provider Adapter.

Conforms to Section 11.B:
- Uses documented Overpass interpreter interface.
- Respects provider usage policies with caching and timeouts.
- Handles empty result sets gracefully without crashing.
- Preserves OpenStreetMap attribution (© OpenStreetMap contributors, ODbL).
"""
from typing import Dict, Any, List
import httpx
from datetime import datetime, timezone
from app.core.config import settings

_OSM_CACHE: Dict[str, Dict[str, Any]] = {}


class OverpassProvider:
    """Isolated provider for OpenStreetMap Overpass queries."""

    TIMEOUT_SECONDS = 6.0

    @classmethod
    async def find_sustainable_amenities(
        cls,
        lat: float,
        lng: float,
        radius_meters: int = 15000
    ) -> List[Dict[str, Any]]:
        """
        Finds drinking water refills, bicycle rentals, viewpoints, and nature amenities.
        """
        cache_key = f"{round(lat, 2)}_{round(lng, 2)}_{radius_meters}"
        now_ts = datetime.now(timezone.utc).timestamp()

        if cache_key in _OSM_CACHE:
            cached = _OSM_CACHE[cache_key]
            if now_ts - cached["timestamp"] < settings.OSM_CACHE_TTL_SECONDS:
                return cached["data"]

        # Overpass QL query
        query = f"""
        [out:json][timeout:5];
        (
          node["amenity"="drinking_water"](around:{radius_meters},{lat},{lng});
          node["tourism"="viewpoint"](around:{radius_meters},{lat},{lng});
          node["amenity"="bicycle_rental"](around:{radius_meters},{lat},{lng});
        );
        out body 10;
        """

        amenities = []
        try:
            async with httpx.AsyncClient(timeout=cls.TIMEOUT_SECONDS) as client:
                resp = await client.post(
                    settings.OVERPASS_API_URL,
                    data={"data": query},
                    headers={"User-Agent": "EcoRouteAI/1.0 (Educational Environmental Travel Planner)"}
                )
                if resp.status_code == 200:
                    data = resp.json()
                    elements = data.get("elements", [])
                    for el in elements:
                        tags = el.get("tags", {})
                        amenities.append({
                            "osm_id": el.get("id"),
                            "name": tags.get("name", tags.get("amenity", tags.get("tourism", "Amenity"))),
                            "type": tags.get("amenity", tags.get("tourism")),
                            "latitude": el.get("lat"),
                            "longitude": el.get("lon"),
                            "attribution": "© OpenStreetMap contributors (ODbL 1.0)"
                        })
        except Exception:
            pass

        _OSM_CACHE[cache_key] = {"timestamp": now_ts, "data": amenities}
        return amenities
