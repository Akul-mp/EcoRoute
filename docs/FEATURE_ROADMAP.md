# EcoRoute AI — Feature Roadmap

1. **Frontend Automated Testing (Vitest + React Testing Library + Playwright)**: Add component unit tests for auth, Eco-Twin, and passport flows, plus browser E2E tests.
2. **Database Migrations (Alembic)**: Introduce Alembic migrations for schema evolution on production PostgreSQL instances.
3. **Live GBIF / iNaturalist Sync Worker**: Periodic background refresh of verified species occurrence records with automatic `0.1°` grid generalization for IUCN CR/EN/CITES taxa.
4. **Multi-Leg Itinerary Builder**: Chain origin -> intermediate hub -> destination legs with per-leg mode selection and combined uncertainty propagation.
5. **Partner Portal**: Dedicated authenticated portal for verified homestays and eco-guides to manage QR check-in tokens and sustainability evidence.

