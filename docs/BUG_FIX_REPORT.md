# EcoRoute AI — Bug Fix Report

**Branch:** `audit/engineering-enhancements`  
**Date:** 2026-12-05

## Summary of Resolved Issues

| Audit ID | File(s) Modified | Fix Summary |
| :--- | :--- | :--- |
| `AUDIT-001` | `backend/app/api/v1/endpoints/auth.py` | Removed silent `traveler@ecoroute.ai` fallback in `get_current_user`; unauthenticated requests now return `401 Unauthorized`. |
| `AUDIT-002` | `backend/app/api/v1/endpoints/passport.py` | Added `get_current_user` dependency to `/impact/token/generate` and restricted token minting to admins when `APP_ENV=production`. |
| `AUDIT-003` | `backend/app/services/ai_copilot_service.py` | Replaced non-existent `OpenMeteoProvider.get_current_weather()` call with `get_forecast_and_air_quality()`; removed fabricated `24°C` fallback. |
| `AUDIT-004` | `backend/app/services/ai_copilot_service.py` | Imported `logging` and defined `logger` to prevent `NameError` when Gemini fallback triggers. |
| `AUDIT-005` | `backend/app/services/ai_copilot_service.py` | Guarded `is_available` before emission subtraction, removed fabricated `trees_saved_equivalent`, and accurately labeled deterministic engine vs. Gemini. |
| `AUDIT-006` | `backend/app/main.py` | Replaced `allow_origins=["*"]` with `settings.CORS_ORIGINS` + `settings.FRONTEND_ORIGIN`. |
| `AUDIT-007` | `backend/app/core/config.py`, `backend/app/main.py`, `auth.py` | Added `validate_production_security()` to refuse default `JWT_SECRET_KEY` in production; gated `DEMO_ACCOUNTS` auto-provisioning to non-production. |
| `AUDIT-008` | `backend/app/api/v1/endpoints/auth.py` | Normalized email (`strip().lower()`) in `/auth/register` to match `/auth/login`. |
| `AUDIT-009` | `backend/app/api/v1/endpoints/passport.py` | Normalized naive SQLite `expires_at` to UTC before comparing with `datetime.now(timezone.utc)`. |
| `AUDIT-010` | `backend/app/api/v1/endpoints/trips.py` | Added `Destination` existence check in `/feedback` to return `404` instead of `500 IntegrityError`. |
| `AUDIT-011` | `backend/app/api/v1/endpoints/admin.py` | Validated `verified_tier` against `{"Partner verified", "Official certification verified"}`. |
| `AUDIT-012` | `backend/app/services/emissions_service.py`, `trips.py` | Exposed `uncertainty_percentage` on `CalculationResult` and returned it from `/routes/estimate`. |
| `AUDIT-013` | `backend/app/providers/open_meteo.py`, `osm_overpass.py` | Replaced fabricated offline weather numbers and synthetic OSM amenities with explicit `None` / `[]` unavailable responses. |
| `AUDIT-014` | `backend/app/api/v1/endpoints/recommendations.py` | Added `selectinload` for `indicators`, `businesses`, and `activities` to eliminate N+1 queries. |
| `AUDIT-015` | `frontend/src/components/twin/EcoImpactTwin.tsx` | Memoized `currentDest` and `matchedDbDest` with `useMemo` to stop repeated route re-fetches. |
| `AUDIT-016` | `SavedTripsList.tsx`, `ImpactPassport.tsx`, `LocalDirectory.tsx`, `EcoTwinService` | Added explicit error states + retry buttons; included `destination_id` in `EcoTwinService` baseline output. |
| `AUDIT-017` | `frontend/src/components/destinations/DestinationMap.tsx` | Enabled OpenStreetMap ODbL attribution and added Leaflet `map.remove()` cleanup on unmount. |
| `AUDIT-019` | `backend/app/api/v1/endpoints/config.py` | Updated `/api/v1/health` to execute `SELECT 1` and return `503` if DB is unreachable. |

