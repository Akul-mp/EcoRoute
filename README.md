# EcoRoute AI

> **Biodiversity-Sensitive Travel Planner & Eco-Impact Twin Engine**  
> Scientifically defensible emission accounting, protected-area guardrails, explainable multi-attribute recommendations, and verified community directory.

---

## 1. Project Overview

EcoRoute AI is an environmental travel-planning web application built to prevent overtourism, curb transport emissions, and direct tourism benefits to local communities without greenwashing.

### Key Architectural Modules
1. **Dedicated Environmental Calculation Service**: Strictly distinguishes passenger-kilometre (`pkm`) factors from vehicle-kilometre (`vkm`) factors. Applies vehicle occupancy division only where appropriate. Prevents double-counting return journeys, tracks CO₂ vs CO₂e, and displays assumptions alongside `±%` uncertainty bounds. Never invents an arbitrary emission factor.
2. **Biodiversity-Sensitive Destination Guard**: Integrates GBIF occurrence records, iNaturalist research observations, and official Karnataka Forest Department protected area boundaries. Executes Point-in-Polygon (PIP) spatial checks via Shapely to identify protected sanctuary buffer overlaps and distinguish legal mandatory closures from seasonal advisories. Protects sensitive wildlife species by generalizing coordinates to a 0.1° (~11 km) grid.
3. **Eco-Season & Crowd Dispersal Engine**: Connects to the Open-Meteo live forecast & air quality APIs. Evaluates seasonal activity suitability rules and recommends low-impact alternatives without pushing tourists into fragile, unmanaged habitats.
4. **Local Benefit & Responsible Business Directory**: Evidence-based directory supporting homestays, indigenous guides, and refill points with four explicit verification states. Assigns a local benefit score only when sufficient documentation exists.
5. **Proof-of-Impact Travel Passport**: Logs actions with explicit verification tiers (`Self-reported`, `Evidence submitted`, `Partner verified`). Includes single-use cryptographic QR verification tokens.
6. **Explainable Recommendation Engine**: Standalone Python module executing a 7-dimension weighted utility ranking (Environmental: 30%, Preference: 25%, Biodiversity: 15%, Weather: 10%, Local Benefit: 10%, Affordability: 5%, Travel Time: 5%). Validates that weights sum to 1.0. Applies hard constraints (closures, budget ceilings, accessibility) before scoring.
7. **Eco-Impact Twin**: Evaluates user itineraries against lower-emission modal alternatives. Enforces a strict anti-greenwashing rule: an alternative with equal or higher emissions is never advertised as greener.

---

## 2. Technology Stack

- **Backend**: Python 3.11+, FastAPI, SQLAlchemy, SQLite (with PostGIS compatibility), Shapely (geospatial PIP), scikit-learn (interest vector similarity), Pydantic v2, pytest.
- **Frontend**: React 19, TypeScript, Vite, Vanilla CSS design system (design tokens, pale blue & warm sand cards, dark CartoDB map panel), Leaflet, Lucide icons.
- **External Providers**: Open-Meteo (Weather & Air Quality), OpenStreetMap Overpass API, GBIF, iNaturalist, OpenRouteService.

---

## 3. Quick Start (Local Development)

### Prerequisites
- Python 3.11+
- Node.js 20+ & npm

### Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv venv
# On Windows PowerShell:
.\venv\Scripts\Activate.ps1
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run automated test suite (14 tests covering emissions, PIP, constraints, seeding)
pytest -v

# Start FastAPI application server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

The backend automatically creates SQLite tables and seeds the curated Karnataka demonstration dataset on startup.
- Interactive OpenAPI documentation: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- Public configuration endpoint: [http://127.0.0.1:8000/api/v1/config/public](http://127.0.0.1:8000/api/v1/config/public)

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Run production bundle check
npm run build

# Start Vite development server
npm run dev
```

The frontend application is accessible at: [http://127.0.0.1:5173/](http://127.0.0.1:5173/)

---

## 4. Environment Variables (`.env`)

Copy `.env.example` to `.env`:

```env
APP_ENV=development
API_V1_PREFIX=/api/v1
FRONTEND_ORIGIN=http://localhost:5173
DATABASE_URL=sqlite:///./ecoroute_dev.db
JWT_SECRET_KEY=ecoroute-dev-secret-key-32-bytes-minimum-security-required
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=1440
OPENROUTESERVICE_API_KEY=
WEATHER_CACHE_TTL_SECONDS=3600
ROUTE_CACHE_TTL_SECONDS=86400
GBIF_BASE_URL=https://api.gbif.org/v1
```

*Note: The application is fully deterministic and operational out-of-the-box without requiring external paid API keys. If `OPENROUTESERVICE_API_KEY` is omitted, the empirical road-factor Haversine fallback activates automatically with explicit provenance disclosures.*

---

## 5. Automated Verification & Test Coverage

Run the backend test suite:
```bash
pytest -v backend/tests/test_all_ecoroute.py
```

### Verified Test Cases:
- `test_pkm_vs_vkm_occupancy`: Validates that passenger-km factors do not divide by occupancy, and vehicle-km factors properly divide by passengers.
- `test_missing_emission_factor_never_silently_invented`: Confirms that unknown transport modes return "Emission estimate unavailable" without dummy constants.
- `test_return_journey_doubles_distance_accurately`: Validates leg deduplication and return journey multipliers.
- `test_protected_area_intersection_and_legal_restrictions`: Validates Shapely PIP spatial checks for Bandipur National Park and asserts legal night road closures.
- `test_sensitive_species_coordinate_generalization`: Asserts that IUCN endangered species coordinates are generalized to 0.1° grids.
- `test_weights_sum_validation`: Validates that recommendation weights must sum to exactly 1.0.
- `test_hard_budget_constraint_filtering`: Tests that strict budgets filter out higher-cost destinations while retaining unverified costs with transparent notices.
- `test_higher_emission_alternative_never_advertised_as_greener`: Anti-greenwashing invariant test.
- `test_unverified_business_without_evidence_has_no_score`: Enforces that unverified listings without evidence do not receive fabricated scores.
- `test_user_trip_isolation`: Asserts user authorization boundaries on saved itineraries.
- `test_database_seed_idempotency`: Verifies repeatable database initialization without duplicates.

---

## 6. Scientific Documentation

- [Methodology & Calculation Rules](docs/methodology.md)
- [System Architecture & Data Flows](docs/architecture.md)
- [Data Sources & Licences](docs/data-sources.md)
