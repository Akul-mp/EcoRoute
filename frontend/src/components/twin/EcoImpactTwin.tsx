import React, { useState, useEffect, useMemo } from 'react';
import type { DestinationSummary, ItineraryTwinComparison } from '../../types';
import { api } from '../../lib/api';
import { Bookmark, CheckCircle2, ChevronDown, ChevronUp, Train, Car, Plane, Zap, IndianRupee, Leaf, Check } from 'lucide-react';
import { DestinationMap } from '../destinations/DestinationMap';
import { computeMultiRoutes } from '../../lib/routeComparison';

const ORIGIN_HUBS: Record<string, { name: string; lat: number; lng: number }> = {
  "delhi": { name: "Delhi NCR (Northern Hub)", lat: 28.6139, lng: 77.2090 },
  "bengaluru": { name: "Bengaluru (Southern Hub)", lat: 12.9716, lng: 77.5946 },
  "mumbai": { name: "Mumbai (Western Hub)", lat: 19.0760, lng: 72.8777 },
  "kolkata": { name: "Kolkata (Eastern Hub)", lat: 22.5726, lng: 88.3639 },
  "chennai": { name: "Chennai (Coromandel Hub)", lat: 13.0827, lng: 80.2707 },
  "hyderabad": { name: "Hyderabad (Deccan Hub)", lat: 17.3850, lng: 78.4867 },
  "pune": { name: "Pune (Sahyadri Hub)", lat: 18.5204, lng: 73.8567 },
  "kochi": { name: "Kochi (Malabar Hub)", lat: 9.9312, lng: 76.2673 },
  "jaipur": { name: "Jaipur (Aravalli Hub)", lat: 26.9124, lng: 75.7873 },
  "chandigarh": { name: "Chandigarh (Foothills Hub)", lat: 30.7333, lng: 76.7794 },
  "guwahati": { name: "Guwahati (North-East Hub)", lat: 26.1445, lng: 91.7362 }
};

interface Props {
  destinations: DestinationSummary[];
  initialDestination?: DestinationSummary | null;
  onTripSaved?: () => void;
}

export const EcoImpactTwin: React.FC<Props> = ({
  destinations,
  initialDestination,
  onTripSaved
}) => {
  const [selectedDestId, setSelectedDestId] = useState<number>(
    initialDestination ? initialDestination.id : (destinations[0]?.id || 1)
  );
  const [originKey, setOriginKey] = useState<string>("delhi");
  const [baselineMode, setBaselineMode] = useState<string>("diesel_suv");
  const [occupancy, setOccupancy] = useState<number>(1);
  const [comparison, setComparison] = useState<ItineraryTwinComparison | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [showAssumptions, setShowAssumptions] = useState<boolean>(false);

  // Live Multi-Route Map State in Simulator
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [roadDistanceKm, setRoadDistanceKm] = useState<number>(0);
  const [isRoadVerified, setIsRoadVerified] = useState<boolean>(false);
  const [activeRouteFilter, setActiveRouteFilter] = useState<'all' | 'fastest' | 'economical' | 'greenest'>('all');

  const currentDest = destinations.find(d => d.id === selectedDestId) || destinations[0];
  const currentOrigin = ORIGIN_HUBS[originKey] || ORIGIN_HUBS["delhi"];

  useEffect(() => {
    if (initialDestination) {
      setSelectedDestId(initialDestination.id);
    }
  }, [initialDestination]);

  // Run Backend Eco-Twin Simulation
  useEffect(() => {
    if (!selectedDestId) return;

    let isMounted = true;
    async function runComparison() {
      setLoading(true);
      setSavedSuccess(false);
      try {
        const origin = ORIGIN_HUBS[originKey] || ORIGIN_HUBS["delhi"];
        const res = await api.compareEcoTwin({
          baseline_destination_id: selectedDestId,
          baseline_mode: baselineMode,
          baseline_occupancy: occupancy,
          origin_lat: origin.lat,
          origin_lng: origin.lng
        });
        if (isMounted) {
          setComparison(res);
          setLoading(false);
        }
      } catch (err) {
        if (isMounted) setLoading(false);
      }
    }

    runComparison();
    return () => { isMounted = false; };
  }, [selectedDestId, originKey, baselineMode, occupancy]);

  // Fetch OpenRouteService Route Coordinates for Map
  useEffect(() => {
    if (!currentDest || !currentOrigin) return;

    let isMounted = true;
    async function fetchSimulatorRoadRoute() {
      try {
        const est = await api.estimateRoute({
          origin_name: currentOrigin.name,
          dest_name: currentDest.name,
          origin_lat: currentOrigin.lat,
          origin_lng: currentOrigin.lng,
          dest_lat: currentDest.latitude,
          dest_lng: currentDest.longitude,
          mode: 'petrol_car',
          is_return: false
        });
        if (isMounted) {
          setRoadDistanceKm(est.distance_km);
          setRouteCoords((est.route_coordinates as [number, number][]) || []);
          setIsRoadVerified(est.is_road_network_route || false);
        }
      } catch (err) {
        console.warn("Could not fetch simulator road geometry:", err);
      }
    }

    fetchSimulatorRoadRoute();
    return () => { isMounted = false; };
  }, [selectedDestId, originKey, currentDest]);

  // Compute Multi-Route Details (Fastest, Economical, Greenest)
  const multiRoutes = useMemo(() => {
    if (!currentDest || !currentOrigin) return null;
    return computeMultiRoutes({
      originCoords: [currentOrigin.lat, currentOrigin.lng],
      destCoords: [currentDest.latitude, currentDest.longitude],
      distanceKm: roadDistanceKm || comparison?.baseline.distance_km || 250,
      baseRouteCoords: routeCoords
    });
  }, [currentDest, currentOrigin, roadDistanceKm, comparison, routeCoords]);

  const handleSaveTrip = async () => {
    if (!comparison) return;
    try {
      await api.saveTrip({
        title: `Trip to ${comparison.twin.destination_name}`,
        trip_data_json: comparison,
        notes: `Selected Eco-Twin: Saves ${comparison.comparison.emissions_saved_kg_co2e || 0} kg CO2e.`
      });
      setSavedSuccess(true);
      if (onTripSaved) onTripSaved();
    } catch (err) {
      alert("Failed to save trip: " + (err as Error).message);
    }
  };

  return (
    <div className="content-container" style={{ padding: '40px 24px 80px' }}>
      {/* Editorial Header */}
      <div style={{ marginBottom: '36px' }}>
        <span className="eyebrow">Interactive Simulation Engine</span>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)' }}>
          Eco-Twin <span className="italic-accent">Simulator</span>
        </h1>
        <p style={{ marginTop: '8px', fontSize: '1.05rem' }}>
          Simulate multi-modal transit across the subcontinent. Compare fastest, most economical, and low-carbon routes with live OpenRouteService geometry.
        </p>
      </div>

      {/* Two-Column Layout: Left Controls, Right Live Results with Map */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(320px, 400px) 1fr',
        gap: '32px',
        alignItems: 'start'
      }}>
        {/* Left Column: Form & Inputs */}
        <div className="editorial-card" style={{ padding: '28px' }}>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '20px', paddingBottom: '12px', borderBottom: '1px solid var(--border-hairline)' }}>
            Journey Parameters
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Departure Hub */}
            <div className="field-input-group">
              <label className="field-label">Departure Hub (Pan-India)</label>
              <select
                value={originKey}
                onChange={(e) => setOriginKey(e.target.value)}
                className="field-select"
              >
                {Object.entries(ORIGIN_HUBS).map(([key, info]) => (
                  <option key={key} value={key}>
                    {info.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Destination Selector */}
            <div className="field-input-group">
              <label className="field-label">Target Destination</label>
              <select
                value={selectedDestId}
                onChange={(e) => setSelectedDestId(Number(e.target.value))}
                className="field-select"
              >
                {destinations.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.state} • {d.primary_category})
                  </option>
                ))}
              </select>
            </div>

            {/* Segmented Mode Selector */}
            <div className="field-input-group">
              <label className="field-label">Baseline Transport Mode</label>
              <div className="segmented-control" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <button
                  type="button"
                  onClick={() => setBaselineMode('diesel_suv')}
                  className={`segmented-btn ${baselineMode === 'diesel_suv' ? 'active' : ''}`}
                >
                  Diesel SUV
                </button>
                <button
                  type="button"
                  onClick={() => setBaselineMode('petrol_car')}
                  className={`segmented-btn ${baselineMode === 'petrol_car' ? 'active' : ''}`}
                >
                  Petrol Car
                </button>
                <button
                  type="button"
                  onClick={() => setBaselineMode('diesel_bus')}
                  className={`segmented-btn ${baselineMode === 'diesel_bus' ? 'active' : ''}`}
                >
                  Intercity Bus
                </button>
                <button
                  type="button"
                  onClick={() => setBaselineMode('carpool_ev')}
                  className={`segmented-btn ${baselineMode === 'carpool_ev' ? 'active' : ''}`}
                >
                  Carpool EV
                </button>
              </div>
            </div>

            {/* Occupancy Slider */}
            <div className="field-input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="field-label" style={{ margin: 0 }}>Vehicle Occupancy</label>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                  {occupancy} {occupancy === 1 ? 'Passenger' : 'Passengers'}
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="6"
                value={occupancy}
                onChange={(e) => setOccupancy(Number(e.target.value))}
                className="field-slider"
                style={{ marginTop: '8px' }}
              />
              <span style={{ fontSize: '0.74rem', color: 'var(--color-ink-subtle)', marginTop: '4px' }}>
                Vehicle emissions are apportioned equally across passenger count (vkm factors).
              </span>
            </div>

            {/* Quick Route Priority Shortcut */}
            <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-hairline)' }}>
              <label className="field-label" style={{ marginBottom: '8px', display: 'block' }}>Map Route Priority</label>
              <div className="segmented-control" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <button
                  type="button"
                  onClick={() => setActiveRouteFilter('fastest')}
                  className={`segmented-btn ${activeRouteFilter === 'fastest' ? 'active' : ''}`}
                  style={{ color: activeRouteFilter === 'fastest' ? '#0284C7' : undefined }}
                >
                  ⚡ Fastest
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRouteFilter('economical')}
                  className={`segmented-btn ${activeRouteFilter === 'economical' ? 'active' : ''}`}
                  style={{ color: activeRouteFilter === 'economical' ? '#D97706' : undefined }}
                >
                  💰 Economical
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRouteFilter('greenest')}
                  className={`segmented-btn ${activeRouteFilter === 'greenest' ? 'active' : ''}`}
                  style={{ color: activeRouteFilter === 'greenest' ? '#059669' : undefined }}
                >
                  🌱 Greenest
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRouteFilter('all')}
                  className={`segmented-btn ${activeRouteFilter === 'all' ? 'active' : ''}`}
                >
                  Show All 3
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Results with Map & Route Comparison */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* 1. Interactive Simulator Map showing Fastest, Economical, and Greenest routes */}
          {currentDest && (
            <div className="editorial-card" style={{ padding: '4px', overflow: 'hidden' }}>
              <DestinationMap
                destinations={destinations}
                selectedDestination={currentDest}
                onSelectDestination={(d) => setSelectedDestId(d.id)}
                originName={currentOrigin.name}
                originCoords={[currentOrigin.lat, currentOrigin.lng]}
                destName={currentDest.name}
                distanceKm={roadDistanceKm || comparison?.baseline.distance_km || 250}
                routeCoords={routeCoords}
                isRoadVerified={isRoadVerified}
                activeRouteType={activeRouteFilter}
                onRouteChange={(r) => setActiveRouteFilter(r)}
                height="380px"
                showComparisonPanel={true}
              />
            </div>
          )}

          {/* 2. Multi-Route Corridor Comparison Cards */}
          {multiRoutes && (
            <div className="editorial-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <span className="eyebrow" style={{ margin: 0 }}>Corridor Transit Options</span>
                  <h3 style={{ fontSize: '1.2rem', margin: '4px 0 0' }}>
                    Fastest, Most Economical & Greenest Comparison
                  </h3>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--color-ink-muted)' }}>
                  Click card to inspect route on map
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
                {/* Fastest Route Card */}
                <div
                  onClick={() => setActiveRouteFilter('fastest')}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: activeRouteFilter === 'fastest' ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-surface-warm)',
                    border: `2px solid ${activeRouteFilter === 'fastest' ? '#38BDF8' : 'var(--border-hairline)'}`,
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                    position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{
                      backgroundColor: '#0284C7',
                      color: '#FFFFFF',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <Zap size={11} /> FASTEST ROUTE
                    </span>
                    {activeRouteFilter === 'fastest' && <Check size={14} color="#0284C7" />}
                  </div>

                  <h4 style={{ fontSize: '0.96rem', margin: '6px 0 10px' }}>
                    {multiRoutes.fastest.modeLabel}
                  </h4>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Duration:</span>
                      <b style={{ color: '#0284C7', fontSize: '0.92rem' }}>{multiRoutes.fastest.durationFormatted}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Est. Fare:</span>
                      <b>{multiRoutes.fastest.costFormatted}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Emissions:</span>
                      <span>{multiRoutes.fastest.emissionsFormatted}</span>
                    </div>
                  </div>
                </div>

                {/* Most Economical Route Card */}
                <div
                  onClick={() => setActiveRouteFilter('economical')}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: activeRouteFilter === 'economical' ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-surface-warm)',
                    border: `2px solid ${activeRouteFilter === 'economical' ? '#F59E0B' : 'var(--border-hairline)'}`,
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                    position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{
                      backgroundColor: '#D97706',
                      color: '#FFFFFF',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <IndianRupee size={11} /> MOST ECONOMICAL
                    </span>
                    {activeRouteFilter === 'economical' && <Check size={14} color="#D97706" />}
                  </div>

                  <h4 style={{ fontSize: '0.96rem', margin: '6px 0 10px' }}>
                    {multiRoutes.economical.modeLabel}
                  </h4>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Est. Fare:</span>
                      <b style={{ color: '#D97706', fontSize: '0.92rem' }}>{multiRoutes.economical.costFormatted}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Duration:</span>
                      <b>{multiRoutes.economical.durationFormatted}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Emissions:</span>
                      <span>{multiRoutes.economical.emissionsFormatted}</span>
                    </div>
                  </div>
                </div>

                {/* Greenest Route Card */}
                <div
                  onClick={() => setActiveRouteFilter('greenest')}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: activeRouteFilter === 'greenest' ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-surface-warm)',
                    border: `2px solid ${activeRouteFilter === 'greenest' ? '#10B981' : 'var(--border-hairline)'}`,
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                    position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{
                      backgroundColor: '#059669',
                      color: '#FFFFFF',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '2px 7px',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <Leaf size={11} /> GREENEST (ECOROUTE)
                    </span>
                    {activeRouteFilter === 'greenest' && <Check size={14} color="#059669" />}
                  </div>

                  <h4 style={{ fontSize: '0.96rem', margin: '6px 0 10px' }}>
                    {multiRoutes.greenest.modeLabel}
                  </h4>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Emissions:</span>
                      <b style={{ color: '#059669', fontSize: '0.92rem' }}>{multiRoutes.greenest.emissionsFormatted}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Duration:</span>
                      <b>{multiRoutes.greenest.durationFormatted}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Est. Fare:</span>
                      <b>{multiRoutes.greenest.costFormatted}</b>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. Before/After Baseline vs Twin Simulation Cards */}
          {loading ? (
            <div className="editorial-card" style={{ padding: '60px 24px', textAlign: 'center' }}>
              <div style={{ color: 'var(--color-ink-muted)' }}>Computing OpenRouteService transit geometry & CEA emission factors...</div>
            </div>
          ) : comparison ? (
            <>
              {/* Comparative Stat Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                {/* Baseline Card */}
                <div className="editorial-card" style={{ padding: '24px', borderLeft: '3px solid var(--color-caution)' }}>
                  <span className="eyebrow" style={{ color: 'var(--color-caution)' }}>Current Target</span>
                  <h3 style={{ fontSize: '1.25rem', margin: '4px 0 16px' }}>{comparison.baseline.destination_name}</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.88rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Mode:</span>
                      <b>{comparison.baseline.mode.replace('_', ' ').toUpperCase()}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Distance:</span>
                      <b>{comparison.baseline.distance_km} km</b>
                    </div>
                  </div>

                  <div style={{
                    marginTop: '16px',
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--bg-surface-warm)',
                    textAlign: 'center'
                  }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-ink-muted)' }}>Passenger Footprint</span>
                    <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--color-ink)', margin: '4px 0' }}>
                      {comparison.baseline.emissions_kg_co2e} <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>kg CO₂e</span>
                    </div>
                  </div>
                </div>

                {/* Eco-Twin Alternative Card */}
                <div className="editorial-card" style={{ padding: '24px', borderLeft: '3px solid var(--color-primary)' }}>
                  <span className="eyebrow" style={{ color: 'var(--color-primary)' }}>Recommended Eco-Twin</span>
                  <h3 style={{ fontSize: '1.25rem', margin: '4px 0 16px' }}>{comparison.twin.destination_name}</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.88rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Optimized Mode:</span>
                      <b style={{ color: 'var(--color-primary)' }}>{comparison.twin.mode.replace('_', ' ').toUpperCase()}</b>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--color-ink-muted)' }}>Distance:</span>
                      <b>{comparison.twin.distance_km} km</b>
                    </div>
                  </div>

                  <div style={{
                    marginTop: '16px',
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-primary-tint)',
                    textAlign: 'center'
                  }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                      Saves {comparison.comparison.reduction_percentage}% CO₂e
                    </span>
                    <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--color-primary)', margin: '4px 0' }}>
                      {comparison.twin.emissions_kg_co2e} <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>kg CO₂e</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-Mode Before/After Comparison Chart */}
              <div className="editorial-card" style={{ padding: '24px' }}>
                <h4 style={{ fontSize: '1.05rem', marginBottom: '16px' }}>
                  Subcontinent Transit Footprint Comparison (kg CO₂e / passenger)
                </h4>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {/* Flight Benchmark */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '4px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Plane size={15} strokeWidth={1.5} /> Domestic Flight (0.133 kg/pkm + LTO)
                      </span>
                      <b>~{Math.round(comparison.baseline.distance_km * 0.133 + 28)} kg CO₂e</b>
                    </div>
                    <div style={{ height: '8px', background: 'var(--border-hairline)', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: '100%', height: '100%', background: '#EF4444' }} />
                    </div>
                  </div>

                  {/* Selected Baseline */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '4px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Car size={15} strokeWidth={1.5} /> {comparison.baseline.mode.replace('_', ' ').toUpperCase()} (Baseline)
                      </span>
                      <b>{comparison.baseline.emissions_kg_co2e} kg CO₂e</b>
                    </div>
                    <div style={{ height: '8px', background: 'var(--border-hairline)', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, Math.round(((comparison.baseline.emissions_kg_co2e || 0) / (comparison.baseline.distance_km * 0.133 + 28)) * 100))}%`,
                        height: '100%',
                        background: 'var(--color-terracotta)'
                      }} />
                    </div>
                  </div>

                  {/* Eco-Twin Rail / Low-Carbon Route */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '4px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-primary)', fontWeight: 600 }}>
                        <Train size={15} strokeWidth={1.5} /> {comparison.twin.destination_name} via {comparison.twin.mode.replace('_', ' ').toUpperCase()} (Eco-Twin)
                      </span>
                      <b style={{ color: 'var(--color-primary)' }}>{comparison.twin.emissions_kg_co2e || 0} kg CO₂e</b>
                    </div>
                    <div style={{ height: '8px', background: 'var(--border-hairline)', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, Math.max(8, Math.round(((comparison.twin.emissions_kg_co2e || 0) / (comparison.baseline.distance_km * 0.133 + 28)) * 100)))}%`,
                        height: '100%',
                        background: 'var(--color-primary)'
                      }} />
                    </div>
                  </div>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '20px',
                  paddingTop: '16px',
                  borderTop: '1px solid var(--border-hairline)'
                }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-ink-muted)' }}>
                    Saved footprint equals ~{(((comparison.comparison.emissions_saved_kg_co2e || 0)) * 1.8).toFixed(0)} days of average Indian residential power.
                  </span>

                  <button
                    onClick={handleSaveTrip}
                    className="btn-primary"
                    disabled={savedSuccess}
                  >
                    {savedSuccess ? (
                      <>
                        <CheckCircle2 size={16} strokeWidth={1.5} />
                        <span>Saved to My Trips</span>
                      </>
                    ) : (
                      <>
                        <Bookmark size={16} strokeWidth={1.5} />
                        <span>Save Journey</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Collapsible Assumptions Used */}
              <div className="editorial-card" style={{ padding: '18px 24px' }}>
                <button
                  type="button"
                  onClick={() => setShowAssumptions(!showAssumptions)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    textAlign: 'left'
                  }}
                >
                  <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-ink)' }}>
                    How this is calculated (Assumptions & Data Sources)
                  </span>
                  {showAssumptions ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>

                {showAssumptions && (
                  <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-hairline)', fontSize: '0.84rem', color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                    <p style={{ marginBottom: '8px' }}>
                      • <b>Empirical Highway Geometry:</b> Routing calculated via OpenRouteService driving-car profile, capturing true road curvature rather than great-circle (straight-line) distance.
                    </p>
                    <p style={{ marginBottom: '8px' }}>
                      • <b>Central Electricity Authority (CEA) Baseline:</b> Electric rail and EV charging factors correspond to CEA India CO₂ Baseline Database User Guide v19.0 (0.716 kg CO₂/kWh national grid average).
                    </p>
                    <p>
                      • <b>Pkm vs Vkm Rule:</b> Public transport coach factors (0.068 kg CO₂e/pkm) are pre-apportioned per passenger and not subject to occupancy division.
                    </p>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
