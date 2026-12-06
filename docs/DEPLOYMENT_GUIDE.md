# EcoRoute AI — Deployment Guide

## 1. Local Development

### Windows (PowerShell)
```powershell
# Backend (FastAPI on http://127.0.0.1:8000)
cd E:\projects\evs\EcoRoute\backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Frontend (Vite on http://localhost:5173)
npm --prefix E:\projects\evs\EcoRoute\frontend run dev
```

### Linux / macOS
```bash
npm run dev
```

## 2. Production Requirements & Environment Variables

Set these environment variables before running in production (`APP_ENV=production`):

| Variable | Required in Prod | Notes |
| :--- | :--- | :--- |
| `APP_ENV` | Yes | Set to `production`. Enables strict JWT secret validation and disables demo account auto-provisioning. |
| `JWT_SECRET_KEY` | Yes | Must be a random 32+ character secret. Startup refuses the dev default in production. |
| `DATABASE_URL` | Yes | Use a persistent PostgreSQL URL (`postgresql+psycopg2://...`). **Do not use local SQLite in serverless environments** (ephemeral filesystem). |
| `FRONTEND_ORIGIN` | Yes | Exact production frontend origin (e.g., `https://ecoroute.example.com`) for CORS. |
| `OPENROUTESERVICE_API_KEY` | Optional | Enables live road network geometry; falls back to labeled Haversine + detour factor if omitted. |
| `GEMINI_API_KEY` | Optional | Enables Gemini narrative synthesis; falls back to deterministic EcoRoute Engine if omitted. |

## 3. Vercel / Serverless Notes
- `api/index.py` wraps `app.main:app` for Vercel Python serverless functions.
- `frontend/vercel.json` handles SPA routing to `/index.html`.
- For unified Vercel deployment, add a root `vercel.json` routing `/api/(.*)` to `api/index.py` and serving `frontend/dist` as static output, backed by a managed PostgreSQL database.

