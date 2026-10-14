"""Destination discovery, environmental guard, and weather endpoints."""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models import Destination, EnvironmentalIndicator, BiodiversityRecord
from app.schemas import DestinationSummary, DestinationDetail
from app.services.biodiversity_service import BiodiversityService
from app.providers.open_meteo import OpenMeteoProvider

router = APIRouter()


@router.get("", response_model=List[DestinationSummary])
def list_destinations(
    query: Optional[str] = Query(None, description="Search by name, region, or description"),
    category: Optional[str] = Query(None, description="Category filter (Nature, Trekking, Wildlife, etc.)"),
    region: Optional[str] = Query(None, description="Region filter"),
    accessible_only: bool = Query(False, description="Filter for gentle gradient / wheelchair accessibility"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db)
):
    q = db.query(Destination)

    if query:
        search_pattern = f"%{query}%"
        q = q.filter(
            (Destination.name.ilike(search_pattern)) |
            (Destination.region.ilike(search_pattern)) |
            (Destination.short_description.ilike(search_pattern))
        )

    if category:
        q = q.filter(Destination.primary_category.ilike(f"%{category}%"))

    if region:
        q = q.filter(Destination.region.ilike(f"%{region}%"))

    if accessible_only:
        q = q.filter(Destination.is_accessible == True)

    destinations = q.offset(skip).limit(limit).all()
    return destinations


@router.get("/search", response_model=List[DestinationSummary])
def search_destinations(
    q: str = Query(..., min_length=2),
    db: Session = Depends(get_db)
):
    pattern = f"%{q}%"
    results = db.query(Destination).filter(
        (Destination.name.ilike(pattern)) |
        (Destination.region.ilike(pattern)) |
        (Destination.short_description.ilike(pattern))
    ).limit(10).all()
    return results


@router.get("/{destination_id}", response_model=DestinationDetail)
def get_destination(destination_id: int, db: Session = Depends(get_db)):
    dest = db.query(Destination).filter(Destination.id == destination_id).first()
    if not dest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found.")
    return dest


@router.get("/{destination_id}/environment")
def get_destination_environment(destination_id: int, db: Session = Depends(get_db)):
    """
    Returns the comprehensive environmental context panel:
    - Protected area Point-in-Polygon overlap
    - Sensitivity levels
    - Legal restrictions vs cautionary advisories
    - Masked/fuzzed biodiversity observation records
    """
    dest = db.query(Destination).filter(Destination.id == destination_id).first()
    if not dest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found.")

    bio_records = [
        {
            "provider": b.provider,
            "species_common_name": b.species_common_name,
            "scientific_name": b.scientific_name,
            "taxonomic_group": b.taxonomic_group,
            "iucn_category": b.iucn_category,
            "is_sensitive": b.is_sensitive,
            "observation_date": b.observation_date.isoformat() if b.observation_date else None,
            "license": b.license,
            "confidence_rating": b.confidence_rating
        }
        for b in dest.biodiversity_records
    ]

    panel = BiodiversityService.get_destination_context_panel(
        destination_name=dest.name,
        lat=dest.latitude,
        lng=dest.longitude,
        primary_category=dest.primary_category,
        known_biodiversity_records=bio_records
    )
    return panel


@router.get("/{destination_id}/weather")
async def get_destination_weather(destination_id: int, db: Session = Depends(get_db)):
    """
    Retrieves real-time weather forecasts and air quality from Open-Meteo.
    """
    dest = db.query(Destination).filter(Destination.id == destination_id).first()
    if not dest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found.")

    weather_report = await OpenMeteoProvider.get_forecast_and_air_quality(
        latitude=dest.latitude,
        longitude=dest.longitude
    )
    weather_report["destination_name"] = dest.name
    return weather_report
