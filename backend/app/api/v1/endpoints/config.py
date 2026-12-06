"""Public configuration and health status endpoints."""
from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.services.emissions_service import EmissionsService

router = APIRouter()


@router.get("/health", summary="Service Health Check")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    payload = {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "unavailable",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.APP_ENV
    }
    if not db_ok:
        return JSONResponse(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, content=payload)
    return payload


@router.get("/config/public", summary="Public Configuration & Methodology")
def public_config():
    """
    Returns public application parameters, active provider adapters,
    and verified emission factors registry without leaking private keys.
    """
    cfg = settings.get_public_config()
    cfg["verified_emission_factors"] = EmissionsService.list_factors()
    return cfg
