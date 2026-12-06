# EcoRoute AI — Project Guide

**EcoRoute AI** is a full-stack, biodiversity-sensitive, low-carbon travel planner for India. It combines empirical transport emission accounting, spatial protected-area guardrails, AI-assisted itinerary synthesis, explainable multi-attribute recommendations, and a verified local business directory.

---

## 1. Architecture & Tech Stack

| Layer | Stack |
| :--- | :--- |
| **Backend** | Python 3.11+, FastAPI, SQLAlchemy, SQLite (`ecoroute_dev.db`), Pydantic v2, Shapely, scikit-learn (TF-IDF), `python-jose` (JWT), `passlib`/`bcrypt`, `httpx`, `pytest` |
| **Frontend** | React 19, TypeScript, Vite 8, Leaflet, Lucide Icons, custom CSS, `oxlint` |
| **External APIs** | Open-Meteo (weather & air quality), OpenStreetMap Overpass, GBIF & iNaturalist (biodiversity), OpenRouteService (optional), Google Gemini (optional) |

---

## 2. Repository Layout

```text
EcoRoute/
├── api/index.py                  # Vercel serverless FastAPI entrypoint
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/     # auth, admin, businesses, config, destinations, passport, recommendations, trips
│   │   ├── core/                 # config.py (env settings), security.py (JWT & password hashing)
│   │   ├── db/                   # session.py (SQLite/SQLAlchemy), seed_data.py (demo data)
│   │   ├── models/               # SQLAlchemy ORM models
│   │   ├── providers/            # gemini_provider.py, open_meteo.py, osm_overpass.py, routing.py
│   │   ├── schemas/              # Pydantic v2 request/response schemas
│   │   └── services/             # Core business logic (see Section 3)
│   ├── tests/test_all_ecoroute.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/           # auth, copilot, destinations, directory, methodology, passport, presentation, trips, twin, ui
│   │   ├── lib/                  # api.ts, routeComparison.ts, useScrollReveal.ts
│   │   ├── styles/index.css
│   │   └── App.tsx
│   ├── vercel.json               # SPA rewrite rules
│   └── package.json
├── docs/                         # architecture.md, data-sources.md, methodology.md
├── docker-compose.yml            # Local container setup
└── package.json                  # Root scripts (dev, build, lint)
```

---

## 3. Core Backend Services

1. **Environmental Calculation (`emissions_service.py`)**
   - Distinguishes passenger-km (`pkm`) vs. vehicle-km (`vkm`) emission factors; applies occupancy division only to `vkm` modes.
   - Prevents double-counting return legs, reports CO₂ vs. CO₂e with `±%` uncertainty ranges, and returns `"Emission estimate unavailable"` rather than inventing missing factors.
2. **Biodiversity Guard (`biodiversity_service.py`)**
   - Uses Shapely Point-in-Polygon (PIP) checks across `INDIA_PROTECTED_AREAS` (e.g., Bandipur, Nagarhole, Kudremukh, Agumbe, Jim Corbett, Valley of Flowers, Kaziranga, Sundarbans, Ranthambore, Periyar, Hemis, Kaas Plateau, Kanha).
   - Separates mandatory legal restrictions from cautionary advisories and generalizes sensitive species coordinates to a `0.1°` (~11 km) grid.
3. **AI Trip Copilot & Telemetry (`ai_copilot_service.py`)**
   - Parses natural-language trip requests into multi-day low-carbon itineraries with optional Gemini narrative enrichment, OpenRouteService routing (Haversine + empirical road-factor fallback when no key is set), and Open-Meteo weather/air-quality data.
4. **Explainable Recommendation Engine (`recommendation_service.py`)**
   - Enforces hard constraints (closures, accessibility, budget ceilings) before scoring across 7 weighted dimensions summing to `1.0`:
     `environmental_impact` (30%), `preference_match` (25%, TF-IDF), `biodiversity_sensitivity` (15%), `weather_suitability` (10%), `local_community_benefit` (10%), `affordability` (5%), `travel_time_convenience` (5%).
5. **Eco-Impact Twin (`eco_twin_service.py`)**
   - Compares baseline itineraries against lower-emission rail/bus/EV alternatives and less-crowded ecological twins; never advertises an equal- or higher-emission option as greener.
6. **Local Directory & Proof-of-Impact Passport (`verification_service.py`)**
   - Tracks local businesses across 4 verification tiers (`Unverified submission`, `Evidence submitted`, `Partner verified`, `Official certification verified`) and logs traveler impact actions with single-use QR verification tokens.

---

## 4. Running Locally

### Prerequisites
- Python 3.11+
- Node.js 20+ & npm

### Backend (FastAPI on `http://127.0.0.1:8000`)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\pip.exe install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- **API Docs**: `http://127.0.0.1:8000/docs`
- **Public Config**: `http://127.0.0.1:8000/api/v1/config/public`

### Frontend (Vite on `http://localhost:5173`)
```powershell
cd frontend
npm install
npm run dev
```
*(Note: Root `package.json` `npm run dev` uses `./venv/bin/uvicorn`, which is POSIX-only; on Windows, run the backend and frontend commands above.)*

### Demo Accounts
- **Admin**: `admin@ecoroute.in` / `Admin@EcoRoute2026`
- **Traveler**: `aarav.sharma@gmail.com` / `AaravEco@2026`
- **Demo Default**: `traveler@ecoroute.ai` / `Traveler@2026`

### Tests & Checks
- **Backend**: `.\backend\venv\Scripts\pytest.exe backend/tests -v --tb=short`
- **Frontend**: `npm run lint` and `npm run build` (from root)

---

## 5. Configuration & Deployment

- **Environment Variables**: Loaded from `.env` or `../.env` via `backend/app/core/config.py`. Runs out-of-the-box without paid API keys (`OPENROUTESERVICE_API_KEY`, `GEMINI_API_KEY` are optional).
- **Deployment Status**: Not currently deployed. `api/index.py` and `frontend/vercel.json` provide initial Vercel scaffolding, and `docker-compose.yml` supports local containers. For production serverless deployment, configure a persistent database (`DATABASE_URL` pointing to PostgreSQL instead of local SQLite) and set `JWT_SECRET_KEY` and `FRONTEND_ORIGIN`.

