"""Regression, Security, Environmental Edge-Case, Provider Mock, and E2E Tests for EcoRoute AI."""
import sys
import math
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend directory is on path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.main import app
from app.core.config import Settings
from app.db.session import Base, get_db
from app.db.seed_data import seed_database
from app.services.emissions_service import EmissionsService
from app.services.biodiversity_service import BiodiversityService
from app.services.ai_copilot_service import AICopilotService
from app.providers.open_meteo import OpenMeteoProvider
from app.providers.osm_overpass import OverpassProvider


@pytest.fixture(scope="module")
def api_client():
    """Isolated SQLite DB + FastAPI TestClient for API & E2E tests."""
    engine = create_engine("sqlite:///./test_ecoroute_e2e.db", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    seed_database(db)
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    engine.dispose()
    db_file = Path("./test_ecoroute_e2e.db")
    if db_file.exists():
        db_file.unlink()


# --- 1. AUTHENTICATION, AUTHORIZATION & SECURITY TESTS ---

def test_unauthenticated_access_rejected(api_client):
    """AUDIT-001 & AUDIT-002: Protected endpoints must reject unauthenticated requests with 401."""
    assert api_client.get("/api/v1/trips").status_code == 401
    assert api_client.get("/api/v1/impact/actions").status_code == 401
    assert api_client.get("/api/v1/auth/me").status_code == 401
    assert api_client.put("/api/v1/auth/preferences", json={"accessibility_required": True}).status_code == 401
    assert api_client.post("/api/v1/impact/token/generate").status_code == 401


def test_mixed_case_email_register_and_login(api_client):
    """AUDIT-008: Registering with mixed-case email normalizes and allows login."""
    reg = api_client.post("/api/v1/auth/register", json={
        "email": "MixedCase.User@Example.COM",
        "password": "StrongPassword123!",
        "full_name": "Mixed Case User"
    })
    assert reg.status_code == 201
    assert reg.json()["user"]["email"] == "mixedcase.user@example.com"

    login = api_client.post("/api/v1/auth/login", json={
        "email": "MIXEDCASE.USER@example.com",
        "password": "StrongPassword123!"
    })
    assert login.status_code == 200
    assert "access_token" in login.json()


def test_production_rejects_default_jwt_secret():
    """AUDIT-007: Production environment refuses startup with default JWT_SECRET_KEY."""
    prod_settings = Settings(APP_ENV="production")
    with pytest.raises(RuntimeError, match="Insecure JWT_SECRET_KEY"):
        prod_settings.validate_production_security()


def test_admin_rbac_and_tier_validation(api_client):
    """AUDIT-011: Non-admin receives 403; admin receives 400 on invalid verification tier."""
    traveler_login = api_client.post("/api/v1/auth/login", json={
        "email": "traveler@ecoroute.ai",
        "password": "Traveler@2026"
    })
    t_token = traveler_login.json()["access_token"]
    assert api_client.get(
        "/api/v1/admin/unverified-businesses",
        headers={"Authorization": f"Bearer {t_token}"}
    ).status_code == 403

    admin_login = api_client.post("/api/v1/auth/login", json={
        "email": "admin@ecoroute.in",
        "password": "Admin@EcoRoute2026"
    })
    a_token = admin_login.json()["access_token"]
    bad_tier = api_client.post(
        "/api/v1/admin/businesses/1/verify?verified_tier=FakeTier",
        headers={"Authorization": f"Bearer {a_token}"}
    )
    assert bad_tier.status_code == 400


# --- 2. BACKEND HEALTH, FEEDBACK & UNCERTAINTY TESTS ---

def test_health_endpoint_checks_database(api_client):
    """AUDIT-019: /health reports database connectivity."""
    res = api_client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json()["database"] == "connected"


def test_feedback_nonexistent_destination_returns_404(api_client):
    """AUDIT-010: Submitting feedback for missing destination returns 404, not 500."""
    login = api_client.post("/api/v1/auth/login", json={
        "email": "traveler@ecoroute.ai",
        "password": "Traveler@2026"
    })
    token = login.json()["access_token"]
    res = api_client.post(
        "/api/v1/feedback",
        json={"destination_id": 999999, "rating": 5, "comment": "Test"},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert res.status_code == 404


def test_route_estimate_returns_factor_specific_uncertainty(api_client):
    """AUDIT-012: /routes/estimate returns the emission factor's actual uncertainty_percentage."""
    res_bus = api_client.post("/api/v1/routes/estimate", json={
        "origin_name": "Bengaluru",
        "dest_name": "Mysuru",
        "origin_lat": 12.9716,
        "origin_lng": 77.5946,
        "dest_lat": 12.2958,
        "dest_lng": 76.6394,
        "mode": "electric_bus",
        "occupancy": 1,
        "is_return": False
    })
    assert res_bus.status_code == 200
    assert res_bus.json()["uncertainty_percentage"] == 15.0

    res_bike = api_client.post("/api/v1/routes/estimate", json={
        "origin_name": "Bengaluru",
        "dest_name": "Mysuru",
        "origin_lat": 12.9716,
        "origin_lng": 77.5946,
        "dest_lat": 12.2958,
        "dest_lng": 76.6394,
        "mode": "bicycle",
        "occupancy": 1,
        "is_return": False
    })
    assert res_bike.status_code == 200
    assert res_bike.json()["uncertainty_percentage"] == 0.0


# --- 3. ENVIRONMENTAL & BIODIVERSITY EDGE-CASE TESTS ---

def test_emissions_edge_cases():
    """Zero, negative, NaN distances and occupancy clamping behave safely."""
    assert EmissionsService.calculate_leg_emissions(0.0, "electric_rail").is_available is False
    assert EmissionsService.calculate_leg_emissions(-10.0, "petrol_car").is_available is False
    assert EmissionsService.calculate_leg_emissions(float("nan"), "petrol_car").is_available is False

    # Occupancy clamped to [1, 8]
    res_zero_occ = EmissionsService.calculate_leg_emissions(100.0, "petrol_car", occupancy=0)
    assert res_zero_occ.occupancy_used == 1
    res_high_occ = EmissionsService.calculate_leg_emissions(100.0, "petrol_car", occupancy=20)
    assert res_high_occ.occupancy_used == 8


def test_biodiversity_spatial_edge_cases():
    """Test outside PA, invalid coordinates, and buffer zone proximity."""
    # Bengaluru city center: outside protected areas
    is_in, pa = BiodiversityService.check_protected_area_intersection(12.9716, 77.5946)
    assert is_in is False
    assert pa is None

    # Invalid / NaN coordinates
    is_in_nan, _ = BiodiversityService.check_protected_area_intersection(float("nan"), 77.5946)
    assert is_in_nan is False
    panel_invalid = BiodiversityService.get_destination_context_panel("Invalid", 999.0, 77.0, "Nature")
    assert len(panel_invalid["warnings_and_advisories"]["data_uncertainty"]) > 0

    # Just outside Bandipur polygon (76.45..76.75, 11.60..11.85) -> ~3 km south at 11.57, 76.60
    buf = BiodiversityService.check_buffer_zone_proximity(11.57, 76.60, buffer_km=10.0)
    assert buf is not None
    assert "Bandipur" in buf["name"]


# --- 4. AI COPILOT & PROVIDER RESILIENCE TESTS (MOCKED) ---

@pytest.mark.asyncio
async def test_copilot_weather_and_gemini_fallback():
    """AUDIT-003, AUDIT-004, AUDIT-005: Live weather parsed, Gemini exception handled, no fabricated trees."""
    sample_pool = [{
        "id": 1, "name": "Coorg (Kodagu) & Brahmagiri", "slug": "coorg-madikeri",
        "state": "Karnataka", "region": "Western Ghats", "latitude": 12.4244, "longitude": 75.7382,
        "short_description": "Coffee & forest", "description": "Coffee & forest",
        "primary_category": "Nature", "activities": []
    }]

    mock_live_weather = {
        "provider": "Open-Meteo Live Forecast API",
        "is_live_forecast": True,
        "status_message": "Real-time forecast successfully retrieved.",
        "current": {"temperature_celsius": 21.3, "wind_speed_kmh": 9.5}
    }

    with patch.object(OpenMeteoProvider, "get_forecast_and_air_quality", new=AsyncMock(return_value=mock_live_weather)), \
         patch("app.providers.gemini_provider.GeminiProvider.synthesize_gemini_narrative", new=AsyncMock(side_effect=RuntimeError("Quota exceeded"))):
        plan = await AICopilotService.synthesize_plan(
            prompt="I want to travel from Bengaluru to Coorg for 3 days. Budget ₹8,000. 2 travelers. Nature and trekking.",
            destinations_pool=sample_pool
        )

    assert plan["telemetry"]["weather_temperature_c"] == 21.3
    assert plan["telemetry"]["weather_is_live"] is True
    assert "trees_saved_equivalent" not in plan["telemetry"]
    assert plan["prompt_understood"]["budget_inr"] == 8000
    assert plan["prompt_understood"]["travelers"] == 2
    assert "nature" in plan["prompt_understood"]["preferences"]
    assert "Deterministic EcoRoute Engine" in plan["ai_engine_version"]


@pytest.mark.asyncio
async def test_copilot_offline_weather_returns_none():
    """AUDIT-003 & AUDIT-013: Offline weather returns None instead of fabricated 24C."""
    sample_pool = [{
        "id": 1, "name": "Coorg", "slug": "coorg-madikeri",
        "state": "Karnataka", "region": "Western Ghats", "latitude": 12.4244, "longitude": 75.7382,
        "short_description": "Coffee", "description": "Coffee",
        "primary_category": "Nature", "activities": []
    }]
    mock_offline = {
        "provider": "Open-Meteo (Unavailable)",
        "is_live_forecast": False,
        "status_message": "Live forecast provider currently unavailable; weather readings omitted.",
        "current": {"temperature_celsius": None, "wind_speed_kmh": None}
    }
    with patch.object(OpenMeteoProvider, "get_forecast_and_air_quality", new=AsyncMock(return_value=mock_offline)), \
         patch("app.providers.gemini_provider.GeminiProvider.synthesize_gemini_narrative", new=AsyncMock(return_value={})):
        plan = await AICopilotService.synthesize_plan("3 days from Bengaluru to Coorg", sample_pool)

    assert plan["telemetry"]["weather_temperature_c"] is None
    assert plan["telemetry"]["weather_is_live"] is False


@pytest.mark.asyncio
async def test_overpass_offline_returns_empty_not_fabricated():
    """AUDIT-013: Overpass failure returns [] rather than synthetic coordinates."""
    with patch("httpx.AsyncClient.post", side_effect=RuntimeError("Network down")):
        res = await OverpassProvider.find_sustainable_amenities(12.9716, 77.5946, radius_meters=5000)
    assert res == []


# --- 5. END-TO-END TRAVELER & ADMIN JOURNEY ---

def test_e2e_traveler_and_admin_journey(api_client):
    """Full E2E flow: register -> login -> explore -> compare -> save trip -> passport -> admin verify -> cleanup."""
    # 1. Register & Login
    reg = api_client.post("/api/v1/auth/register", json={
        "email": "e2e.traveler@example.com",
        "password": "E2EPassword@2026",
        "full_name": "E2E Traveler"
    })
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Explore & Search destinations
    dests = api_client.get("/api/v1/destinations").json()
    assert len(dests) > 0
    first_dest = dests[0]
    search = api_client.get(f"/api/v1/destinations/search?q={first_dest['name'][:5]}")
    assert search.status_code == 200

    # 3. Eco-Twin Comparison
    comp = api_client.post("/api/v1/recommendations/compare", json={
        "baseline_destination_id": first_dest["id"],
        "baseline_mode": "diesel_suv",
        "baseline_occupancy": 1,
        "origin_lat": 12.9716,
        "origin_lng": 77.5946
    })
    assert comp.status_code == 200
    comp_json = comp.json()
    assert comp_json["baseline"]["destination_id"] == first_dest["id"]

    # 4. Save Trip
    saved = api_client.post("/api/v1/trips", json={
        "title": f"E2E Trip to {first_dest['name']}",
        "trip_data_json": comp_json,
        "notes": "Automated E2E test"
    }, headers=headers)
    assert saved.status_code == 201
    trip_id = saved.json()["id"]

    # 5. Record Impact Action
    act = api_client.post("/api/v1/impact/actions", json={
        "action_type": "public_transport_journey",
        "title": "Took electric train",
        "trip_id": trip_id
    }, headers=headers)
    assert act.status_code == 201
    act_id = act.json()["id"]
    assert act.json()["verification_status"] == "Self-reported"

    # 6. Admin approves impact action
    admin_login = api_client.post("/api/v1/auth/login", json={
        "email": "admin@ecoroute.in",
        "password": "Admin@EcoRoute2026"
    })
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    approved = api_client.post(f"/api/v1/admin/impact-actions/{act_id}/approve", headers=admin_headers)
    assert approved.status_code == 200
    assert approved.json()["verification_status"] == "Partner verified"

    # 7. Delete Trip
    deleted = api_client.delete(f"/api/v1/trips/{trip_id}", headers=headers)
    assert deleted.status_code == 204

