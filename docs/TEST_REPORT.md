# EcoRoute AI — Test Report

**Date:** 2026-12-05  
**Branch:** `audit/engineering-enhancements`

## 1. Backend Test Suite (`pytest`)
**Command:** `.\backend\venv\Scripts\pytest.exe backend/tests -v --tb=short`  
**Result:** **27 passed, 0 failed** (in 17.50s)

- `backend/tests/test_all_ecoroute.py` (14/14 passed):
  - `pkm` vs `vkm` occupancy rules, missing emission factor guard, return-leg doubling, CO₂ vs CO₂e reporting.
  - Protected-area PIP intersection & legal restrictions, sensitive species coordinate generalization.
  - Recommendation weights sum validation, hard budget/closure filtering, preference-driven re-ranking.
  - Anti-greenwashing invariant, unverified business score guard, user trip isolation, seed idempotency.
- `backend/tests/test_audit_regressions_and_e2e.py` (13/13 passed):
  - Unauthenticated `401` enforcement on `/trips`, `/impact/actions`, `/auth/me`, `/auth/preferences`, `/impact/token/generate`.
  - Mixed-case email registration & login, production `JWT_SECRET_KEY` guard, admin RBAC & tier validation.
  - `/health` DB connectivity check, `/feedback` `404` on invalid destination, factor-specific `uncertainty_percentage`.
  - Emissions edge cases (zero/negative/NaN distance, occupancy clamping) & biodiversity buffer-zone/NaN checks.
  - Mocked `OpenMeteoProvider`, `GeminiProvider`, and `OverpassProvider` failure/fallback paths.
  - Full E2E traveler + admin journey via FastAPI `TestClient`.

## 2. Frontend Checks (`oxlint`, `tsc -b`, `vite build`)
- **`npm run lint` (`oxlint`)**: **0 errors**, 15 warnings (reduced from 22 warnings).
- **`npm run build` (`tsc -b && vite build`)**: **Succeeded** in 551ms (`dist/` bundle generated cleanly).

## 3. Not Executed / Limitations
- **Frontend Unit/DOM Runner (Vitest)**: Not installed in `frontend/package.json`; frontend verification covered TypeScript type-checking (`tsc -b`), static analysis (`oxlint`), and production bundling (`vite build`).
- **Live Paid External APIs**: `OPENROUTESERVICE_API_KEY` and `GEMINI_API_KEY` were not configured; fallback and mocked provider paths were verified instead.

