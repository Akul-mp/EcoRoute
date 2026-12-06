# EcoRoute AI — Engineering Audit Report

**Audit Date:** 2026-12-05  
**Scope:** Full-stack repository (`backend/`, `frontend/`, `api/`, `docs/`, infrastructure & scripts)  
**Baseline Verification:**
- `pytest backend/tests -v --tb=short`: **14 passed** (in 10.90s)
- `npm run lint` (`oxlint`): **0 errors, 22 warnings**
- `npm run build` (`tsc -b && vite build`): **Succeeded**

---

## 1. Existing Architecture

EcoRoute AI is a decoupled full-stack application:
- **Backend (`backend/app/`)**: FastAPI REST API (`/api/v1`) backed by SQLAlchemy ORM and SQLite (`ecoroute_dev.db` in dev, `DATABASE_URL` configurable for PostgreSQL). Domain logic is organized into 6 services (`emissions_service.py`, `biodiversity_service.py`, `eco_twin_service.py`, `recommendation_service.py`, `verification_service.py`, `ai_copilot_service.py`) and 4 external adapters (`open_meteo.py`, `osm_overpass.py`, `routing.py`, `gemini_provider.py`).
- **Frontend (`frontend/src/`)**: React 19 + TypeScript + Vite 8 SPA with custom CSS design tokens (light/dark themes), Leaflet maps, and a centralized fetch client (`src/lib/api.ts`).
- **Serverless / Container Entrypoints**: `api/index.py` (Vercel Python ASGI wrapper), `frontend/vercel.json` (SPA rewrite), and `docker-compose.yml`.

---

## 2. Module-by-Module Functionality

| Module | Path | Responsibility |
| :--- | :--- | :--- |
| App Entrypoint | `backend/app/main.py` | Lifespan DB init & seeding, CORS, global exception handler, v1 router |
| Auth & Security | `backend/app/api/v1/endpoints/auth.py`, `core/security.py` | JWT auth, bcrypt hashing, user registration, preferences |
| Destinations | `backend/app/api/v1/endpoints/destinations.py` | Destination listing/search, Nominatim place search, biodiversity panel, weather |
| Recommendations & Twin | `backend/app/api/v1/endpoints/recommendations.py` | Multi-attribute ranking, Eco-Twin comparison, AI Copilot synthesis |
| Trips & Routing | `backend/app/api/v1/endpoints/trips.py` | Leg emission estimation, SavedTrip CRUD, UserFeedback |
| Local Directory | `backend/app/api/v1/endpoints/businesses.py` | Vetted local businesses + OSM Overpass sustainable amenities |
| Impact Passport | `backend/app/api/v1/endpoints/passport.py` | User impact actions, evidence submission, QR verification tokens |
| Admin | `backend/app/api/v1/endpoints/admin.py` | Business tier verification, impact action approval |
| Frontend Shell | `frontend/src/App.tsx` | Tabbed navigation, theme toggle, hero slideshow, explore/planner views |

---

## 3. Confirmed Defects, Security Vulnerabilities, & Calculation Issues

### Critical & High Severity

#### `AUDIT-001` — Unauthenticated Requests Silently Impersonate Demo User
- **File:** `backend/app/api/v1/endpoints/auth.py` (`get_current_user`, lines 19–27)
- **Severity:** **Critical** (Security / Authorization)
- **Explanation:** When no `Authorization: Bearer` header is provided, `get_current_user` falls back to returning `traveler@ecoroute.ai` instead of raising `401 Unauthorized`. Any unauthenticated caller can read/modify `traveler@ecoroute.ai`'s preferences, saved trips, and impact passport.
- **Reproduction:** Call `GET /api/v1/trips` or `PUT /api/v1/auth/preferences` without an `Authorization` header; returns `200 OK` as `traveler@ecoroute.ai`.
- **Proposed Solution:** Raise `401 Unauthorized` when `token` is missing. Keep demo login explicit via `POST /api/v1/auth/login` (and optionally a clearly gated dev-only helper if needed, never silent impersonation).
- **Verification Method:** Pytest integration test asserting `401` on protected routes without a bearer token.

#### `AUDIT-002` — Unauthenticated QR Verification Token Minting
- **File:** `backend/app/api/v1/endpoints/passport.py` (`generate_partner_token`, lines 97–120)
- **Severity:** **Critical** (Security / Integrity)
- **Explanation:** `POST /api/v1/impact/token/generate` has no authentication or authorization dependency. Any anonymous user can mint valid single-use `Partner verified` tokens and redeem them to award themselves verified passport status and points.
- **Reproduction:** `POST /api/v1/impact/token/generate` without credentials returns a valid `ECO-VERIFY-...` token.
- **Proposed Solution:** Require authenticated admin/partner privileges (`require_admin_user` in production, or explicit `APP_ENV == "development"` demo simulation flag) and validate `action_type`.
- **Verification Method:** Pytest test verifying `401`/`403` for unauthenticated or non-admin callers.

#### `AUDIT-003` — `AICopilotService` Calls Non-Existent `OpenMeteoProvider.get_current_weather`
- **File:** `backend/app/services/ai_copilot_service.py` (line 332) vs. `backend/app/providers/open_meteo.py`
- **Severity:** **High** (Confirmed Bug / Data Integrity)
- **Explanation:** `AICopilotService.synthesize_plan` calls `OpenMeteoProvider.get_current_weather(dest_lat, dest_lng)`, which does not exist (`OpenMeteoProvider` only defines `get_forecast_and_air_quality`). The bare `except Exception: pass` on line 347 silently swallows `AttributeError` on every call, causing `weather_data` to always be `None` and `weather_temperature_c` to always return a fabricated `24` (line 476).
- **Reproduction:** Call `POST /api/v1/recommendations/copilot` and inspect `telemetry.weather_temperature_c`.
- **Proposed Solution:** Call `OpenMeteoProvider.get_forecast_and_air_quality(dest_lat, dest_lng)`, extract `current.temperature_celsius` and `current.wind_speed_kmh` when `is_live_forecast` is true, and return `None` (with an explicit unavailable message) when offline instead of fabricating `24°C`.
- **Verification Method:** Unit test with mocked `OpenMeteoProvider` verifying live weather parsing and `None` on offline failure.

#### `AUDIT-004` — Undefined `logger` Causes `NameError` in `AICopilotService`
- **File:** `backend/app/services/ai_copilot_service.py` (line 436)
- **Severity:** **High** (Confirmed Crash Bug)
- **Explanation:** `logger.warning(...)` is called in the `except Exception as e:` block around `GeminiProvider.synthesize_gemini_narrative`, but `logger` is never imported or defined in `ai_copilot_service.py`. Any exception from Gemini crashes the endpoint with `NameError` (500).
- **Reproduction:** Trigger an exception inside `GeminiProvider.synthesize_gemini_narrative` during `POST /api/v1/recommendations/copilot`.
- **Proposed Solution:** Define `logger = logging.getLogger("ecoroute-ai.copilot")` at module top.
- **Verification Method:** Unit test mocking `GeminiProvider.synthesize_gemini_narrative` to raise `RuntimeError` and asserting graceful fallback.

#### `AUDIT-005` — Misleading Gemini Claims, Fabricated Tree Equivalents, & `NoneType` Crash in Copilot
- **File:** `backend/app/services/ai_copilot_service.py` (lines 315, 445, 450, 472)
- **Severity:** **High** (Scientific Integrity / Bug)
- **Explanation:**
  1. Line 315 subtracts `em_res.emissions_kg_co2e` from `base_em_res.emissions_kg_co2e` without checking `is_available` (`NoneType` crash if mode factor is unavailable).
  2. Lines 445 & 450 label the output `"Google Gemini AI (3.5 Flash) Environmental Engine"` and `"This Gemini AI plan..."` even when `GEMINI_API_KEY` is empty and Gemini was never used.
  3. Line 472 computes `"trees_saved_equivalent": round(saved_kg / 21.7, 2)`, contradicting `verification_service.py` ("NEVER equated to literal carbon offsets or trees planted").
- **Proposed Solution:** Guard `is_available` before subtraction, accurately report `"Deterministic EcoRoute Engine"` when Gemini is not used, and remove/replace fabricated tree-planting equivalents with verified `emissions_saved_kg_co2e`.
- **Verification Method:** Unit tests for Copilot with `GEMINI_API_KEY=""` and unknown transport mode.

#### `AUDIT-006` — CORS Misconfiguration (`allow_origins=["*"]` with `allow_credentials=True`)
- **File:** `backend/app/main.py` (lines 46–52)
- **Severity:** **High** (Security)
- **Explanation:** `main.py` hardcodes `allow_origins=["*"]` alongside `allow_credentials=True`, ignoring `settings.CORS_ORIGINS` and `settings.FRONTEND_ORIGIN`.
- **Proposed Solution:** Use `settings.CORS_ORIGINS` (plus `settings.FRONTEND_ORIGIN` if not present) in `CORSMiddleware`.
- **Verification Method:** Inspect middleware config and test CORS headers in FastAPI `TestClient`.

#### `AUDIT-007` — Insecure Default `JWT_SECRET_KEY` & Demo Account Provisioning in Production
- **File:** `backend/app/core/config.py` (line 25), `backend/app/api/v1/endpoints/auth.py` (lines 72–105)
- **Severity:** **High** (Security)
- **Explanation:** `JWT_SECRET_KEY` defaults to a public hardcoded string with no production startup guard. `DEMO_ACCOUNTS` auto-provisioning/password-reset in `/login` also runs regardless of `APP_ENV`.
- **Proposed Solution:** Refuse startup in `lifespan` (or `Settings` validator) if `APP_ENV == "production"` and `JWT_SECRET_KEY` is the dev default or `< 32` chars. Restrict `DEMO_ACCOUNTS` auto-provisioning to `APP_ENV != "production"`.
- **Verification Method:** Unit test verifying `Settings` / startup rejects default secret when `APP_ENV=production`.

#### `AUDIT-008` — Email Case-Sensitivity Mismatch Between `register` and `login`
- **File:** `backend/app/api/v1/endpoints/auth.py` (`register`, lines 48–58)
- **Severity:** **High** (Confirmed Bug)
- **Explanation:** `register` stores `user_in.email` as-is (e.g., `User@Example.com`), while `login` queries `login_in.email.strip().lower()`. Users registering with uppercase letters cannot log in.
- **Reproduction:** Register `Test@Example.com`, then attempt login with `Test@Example.com` -> `401`.
- **Proposed Solution:** Normalize `email_clean = user_in.email.strip().lower()` in `register`.
- **Verification Method:** Pytest auth test registering mixed-case email and logging in.

---

### Medium Severity

#### `AUDIT-009` — Naive vs. Timezone-Aware `DateTime` Mismatch on SQLite
- **File:** `backend/app/models/__init__.py` (`VerificationToken.expires_at`, `APICacheRecord.expires_at`), `backend/app/api/v1/endpoints/passport.py` (line 46)
- **Severity:** **Medium** (Confirmed Risk / Bug)
- **Explanation:** SQLite strips timezone info on `DateTime` columns. Comparing naive DB datetimes with `datetime.now(timezone.utc)` in Python raises `TypeError` if ever compared directly.
- **Proposed Solution:** Add a helper to ensure UTC-aware comparison or store UTC naive consistently and normalize on read.
- **Verification Method:** Unit test for token expiration boundary conditions.

#### `AUDIT-010` — `submit_feedback` Causes 500 `IntegrityError` on Invalid `destination_id`
- **File:** `backend/app/api/v1/endpoints/trips.py` (`submit_feedback`, lines 153–169)
- **Severity:** **Medium** (Confirmed Bug)
- **Explanation:** Foreign key `PRAGMA foreign_keys=ON` is enabled, but `submit_feedback` does not check if `fb_in.destination_id` exists, causing an unhandled `IntegrityError` (500) instead of `404`.
- **Proposed Solution:** Query `Destination` first and return `404` if not found; also validate `rating` (1–5) in schema.
- **Verification Method:** API test posting feedback with nonexistent `destination_id` -> expects `404`.

#### `AUDIT-011` — Unvalidated `verified_tier` in Admin Endpoint
- **File:** `backend/app/api/v1/endpoints/admin.py` (`verify_business`, line 35)
- **Severity:** **Medium** (Input Validation)
- **Explanation:** `verified_tier` accepts any arbitrary string instead of restricting to valid tiers (`"Partner verified"`, `"Official certification verified"`).
- **Proposed Solution:** Validate `verified_tier` using `Literal` or `Enum` and return `400`/`422` for invalid values.
- **Verification Method:** API test passing invalid tier -> expects `422`/`400`.

#### `AUDIT-012` — Hardcoded `10.0%` Uncertainty in `estimate_route_leg`
- **File:** `backend/app/api/v1/endpoints/trips.py` (line 54)
- **Severity:** **Medium** (Calculation Accuracy)
- **Explanation:** `estimate_route_leg` hardcodes `"uncertainty_percentage": 10.0` instead of using the actual `EmissionFactor.uncertainty_percentage` (which is `0.0%` for bicycle, `8.0%` for petrol/diesel cars, `12.0%` for diesel rail/bus, `15.0%` for electric bus).
- **Proposed Solution:** Expose `uncertainty_percentage` on `CalculationResult` in `emissions_service.py` and return it from `estimate_route_leg`.
- **Verification Method:** API test checking `electric_bus` returns `15.0%` and `bicycle` returns `0.0%`.

#### `AUDIT-013` — Fabricated Offline Weather & OSM Amenities
- **File:** `backend/app/providers/open_meteo.py` (lines 78–96), `backend/app/providers/osm_overpass.py` (lines 76–94)
- **Severity:** **Medium** (Scientific / Data Integrity)
- **Explanation:** When Open-Meteo is unreachable, it returns hardcoded `24.5°C` and `pm2_5_ug_m3: 18.0`. When Overpass fails or returns empty, it fabricates 2 fake amenities at offset coordinates.
- **Proposed Solution:** Return `None` for unavailable weather metrics with `is_live_forecast: False`, and return an empty list `[]` with an explicit `"status": "unavailable"` / `"no_osm_results"` message rather than synthetic coordinates.
- **Verification Method:** Unit tests with mocked `httpx` timeouts/errors.

#### `AUDIT-014` — N+1 Queries in `get_recommendations`
- **File:** `backend/app/api/v1/endpoints/recommendations.py` (lines 32–56)
- **Severity:** **Medium** (Performance)
- **Explanation:** `db.query(Destination).all()` lazy-loads `d.indicators` and `d.businesses` for each destination inside a loop.
- **Proposed Solution:** Use `selectinload(Destination.indicators), selectinload(Destination.businesses)`.
- **Verification Method:** Verified via SQLAlchemy query count / endpoint test.

#### `AUDIT-015` — Infinite Re-Render / Fetch Loop Risk in `EcoImpactTwin.tsx`
- **File:** `frontend/src/components/twin/EcoImpactTwin.tsx` (lines 53–73, 177)
- **Severity:** **Medium** (Confirmed Frontend Bug — flagged by `oxlint`)
- **Explanation:** `currentDest` is constructed as a new object literal on every render when `customDest` is set, and `currentDest` is included in the `useEffect` dependency array on line 177, causing repeated `api.estimateRoute` calls.
- **Proposed Solution:** Memoize `currentDest` with `useMemo` keyed on `customDest` and `matchedDbDest`.
- **Verification Method:** `npm run lint` (`exhaustive-deps` warning resolved) and component test.

#### `AUDIT-016` — Silent Error Swallowing & Broken Feedback `destination_id` in Frontend
- **File:** `frontend/src/components/trips/SavedTripsList.tsx` (lines 23, 45), `ImpactPassport.tsx` (line 26), `LocalDirectory.tsx` (line 23)
- **Severity:** **Medium** (Frontend UX / Bug)
- **Explanation:** Empty `catch (_) {}` blocks hide API failures without error banners or retry actions. `SavedTripsList.tsx:45` falls back to `destination_id || 1` because `EcoTwinService` does not include `destination_id` in `baseline`.
- **Proposed Solution:** Add explicit error states + retry buttons; include `baseline_destination_id` in `EcoTwinService` response or `SavedTripsList` payload.
- **Verification Method:** Frontend unit/integration tests with mocked API failures.

#### `AUDIT-017` — Missing OSM Attribution & Leaflet Cleanup in `DestinationMap.tsx`
- **File:** `frontend/src/components/destinations/DestinationMap.tsx` (lines 82–95)
- **Severity:** **Medium** (Compliance / Memory Leak)
- **Explanation:** `attributionControl: false` hides OpenStreetMap attribution, and there is no `useEffect` cleanup calling `map.remove()` on unmount.
- **Proposed Solution:** Enable Leaflet attribution control with OSM ODbL credit and clean up `leafletMapRef.current?.remove()` on unmount.
- **Verification Method:** Component render/unmount test + visual check.

---

### Low Severity & Infrastructure

#### `AUDIT-018` — Root `package.json` `dev:backend` Fails on Windows
- **File:** `package.json` (line 5)
- **Severity:** **Low** (Developer Experience)
- **Explanation:** `./venv/bin/uvicorn` is POSIX-only and fails on Windows (`.\venv\Scripts\uvicorn.exe`).
- **Proposed Solution:** Document Windows vs. POSIX commands clearly or use a cross-platform node helper / script.

#### `AUDIT-019` — `/health` Endpoint Does Not Check Database Connectivity
- **File:** `backend/app/api/v1/endpoints/config.py` (lines 9–16)
- **Severity:** **Low** (Observability)
- **Explanation:** `/health` returns static JSON without executing `SELECT 1` against the DB.
- **Proposed Solution:** Inject `db: Session = Depends(get_db)` and report `"database": "connected" | "error"` (returning 503 if degraded).

#### `AUDIT-020` — Serverless Vercel Routing & SQLite Persistence Gap
- **File:** `api/index.py`, `frontend/vercel.json`, `backend/app/core/config.py`
- **Severity:** **Medium** (Deployment)
- **Explanation:** `api/index.py` exists, but there is no root `vercel.json` routing `/api/*` to `api/index.py` and building `frontend/dist`. Local SQLite (`ecoroute_dev.db`) is ephemeral on serverless platforms.
- **Proposed Solution:** Document PostgreSQL (`DATABASE_URL`) requirement and add/verify deployment configuration in `docs/DEPLOYMENT_GUIDE.md`.

---

## 4. Missing Tests
- Unauthenticated access rejection (`401`) on `/trips`, `/impact`, `/auth/me`, `/auth/preferences`.
- Admin RBAC enforcement (`403`) on `/admin/*` and `/impact/token/generate`.
- `emissions_service.py` edge cases: zero/negative distance, unknown mode, occupancy clamping (`0`, `1`, `8`, `20`), numerical precision.
- `biodiversity_service.py` edge cases: outside protected area, boundary touch, invalid/NaN coordinates.
- `ai_copilot_service.py` with mocked `OpenMeteoProvider`, `RoutingProvider`, and `GeminiProvider` (including failure/timeout fallbacks).
- Frontend unit/component tests (currently **0** frontend tests exist).

---

## 5. Prioritized Remediation Roadmap
1. **Phase 1 (Backend, Auth, DB):** Fix `AUDIT-001`, `002`, `006`, `007`, `008`, `009`, `010`, `011`, `014`, `019`.
2. **Phase 2 (Environmental & Biodiversity):** Fix `AUDIT-012`, validate `emissions_service`, `biodiversity_service`, `eco_twin_service`, add edge-case tests.
3. **Phase 3 (AI Copilot & Providers):** Fix `AUDIT-003`, `004`, `005`, `013`, add retries/timeouts & structured NLU extraction.
4. **Phase 4 (Recommendation Engine):** Verify weights, normalization, missing-data disclosure, and hard-constraint precedence.
5. **Phase 5 (Frontend & UI/UX):** Fix `AUDIT-015`, `016`, `017`, resolve `oxlint` warnings, add error/empty/retry states, polish UX & responsiveness.
6. **Phase 6–7 (Performance & Testing):** Expand pytest suite + add Vitest/React Testing Library tests + E2E traveler & admin flow tests.
7. **Phase 8–9 (Deployment & Docs):** Update `README.md`, `docs/*`, and create `BUG_FIX_REPORT.md`, `TEST_REPORT.md`, `DEPLOYMENT_GUIDE.md`, `FEATURE_ROADMAP.md`.

