import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdvancedMarker, APIProvider, Map as GoogleMap } from '@vis.gl/react-google-maps';
import {
  BUGGY_STOPS,
  Building,
  CAMPUS_BUILDINGS,
  CAMPUS_CENTER,
  formatDistance,
  haversineMeters,
} from '../data/campusData';
import { useIsMobile } from '../hooks/useIsMobile';
import { useLiveGps } from '../hooks/useLiveGps';
import {
  ComputedRouteSummary,
  GpsAccuracyCircle,
  GpsRouteLayer,
  MapCameraController,
} from '../components/GpsRouteLayer';

interface RouteEndpoint {
  lat: number;
  lng: number;
  label: string;
  code: string;
  isGps?: boolean;
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
const MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';

export default function MapPage() {
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const gps = useLiveGps(true);

  const [selected, setSelected] = useState<Building | null>(null);
  const [fromPoint, setFromPoint] = useState<RouteEndpoint | null>(null);
  const [toPoint, setToPoint] = useState<RouteEndpoint | null>(null);
  const [routeTrigger, setRouteTrigger] = useState(0);
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [pickingMode, setPickingMode] = useState<'from' | 'to' | null>(null);
  const [query, setQuery] = useState('');
  const [showStops, setShowStops] = useState(true);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(true);
  const [mapTypeId, setMapTypeId] = useState<'hybrid' | 'roadmap'>('hybrid');

  const [cameraTarget, setCameraTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [cameraZoom, setCameraZoom] = useState(17);
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [pendingGpsAction, setPendingGpsAction] = useState<'center' | 'setFrom' | null>(null);

  const distFromCampus = gps.position
    ? haversineMeters(gps.position.lat, gps.position.lng, CAMPUS_CENTER.lat, CAMPUS_CENTER.lng)
    : null;

  // Keep Route Planner's "From: My GPS" synced with live movement
  useEffect(() => {
    if (!gps.position || !fromPoint?.isGps) return;
    const moved = haversineMeters(fromPoint.lat, fromPoint.lng, gps.position.lat, gps.position.lng);
    if (moved < 20 && fromPoint.label === `My GPS (±${gps.position.accuracy}m)`) return;
    setFromPoint({
      lat: gps.position.lat,
      lng: gps.position.lng,
      label: `My GPS (±${gps.position.accuracy}m)`,
      code: 'MY_GPS',
      isGps: true,
    });
  }, [gps.position?.lat, gps.position?.lng, gps.position?.accuracy, fromPoint?.isGps]);

  // Automatically draw the route on the map as soon as both start & destination are selected
  useEffect(() => {
    if (fromPoint && toPoint) {
      setRouteTrigger((n) => n + 1);
    } else {
      setRouteTrigger(0);
      setRouteSummary(null);
      setRouteError(null);
    }
  }, [fromPoint?.code, fromPoint?.lat, fromPoint?.lng, toPoint?.code, toPoint?.lat, toPoint?.lng]);

  // Complete a queued "Center on GPS" or "Use My GPS" click as soon as a fix arrives
  useEffect(() => {
    if (!gps.position || !pendingGpsAction) return;
    if (pendingGpsAction === 'center') {
      panToPoint(gps.position.lat, gps.position.lng, gps.position.accuracy > 250 ? 15 : 18);
    } else if (pendingGpsAction === 'setFrom') {
      setFromPoint({
        lat: gps.position.lat,
        lng: gps.position.lng,
        label: `My GPS (±${gps.position.accuracy}m)`,
        code: 'MY_GPS',
        isGps: true,
      });
      setPickingMode(null);
      if (!toPoint) {
        panToPoint(gps.position.lat, gps.position.lng, gps.position.accuracy > 250 ? 15 : 18);
      }
    }
    setPendingGpsAction(null);
  }, [gps.position, pendingGpsAction, toPoint]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (!q) return;
    const match = CAMPUS_BUILDINGS.find((b) =>
      b.name.toLowerCase().includes(q.toLowerCase()) ||
      b.short.toLowerCase().includes(q.toLowerCase())
    );
    if (match) {
      setSelected(match);
      setCameraTarget({ lat: match.lat, lng: match.lng });
      setCameraZoom(18);
      setCameraTrigger((n) => n + 1);
    }
  }, [searchParams]);

  const searchResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length < 2) return [];
    return CAMPUS_BUILDINGS.filter(
      (b) =>
        b.name.toLowerCase().includes(trimmed) ||
        b.short.toLowerCase().includes(trimmed) ||
        b.category.toLowerCase().includes(trimmed)
    ).slice(0, 8);
  }, [query]);

  function panToPoint(lat: number, lng: number, zoom = 18) {
    setCameraTarget({ lat, lng });
    setCameraZoom(zoom);
    setCameraTrigger((n) => n + 1);
  }

  function handleSelectBuilding(b: Building) {
    if (pickingMode === 'from') {
      setFromPoint({ lat: b.lat, lng: b.lng, label: b.name, code: b.code });
      setPickingMode(null);
      setQuery('');
      setRouteTrigger(0);
      setRouteSummary(null);
      return;
    }
    if (pickingMode === 'to') {
      setToPoint({ lat: b.lat, lng: b.lng, label: b.name, code: b.code });
      setPickingMode(null);
      setQuery('');
      setRouteTrigger(0);
      setRouteSummary(null);
      return;
    }
    setSelected(b);
    panToPoint(b.lat, b.lng, 18);
    if (isMobile) setMobilePanelOpen(true);
  }

  function handleUseMyGps() {
    if (!gps.position) {
      setPendingGpsAction('setFrom');
      gps.startTracking();
      return;
    }
    setFromPoint({
      lat: gps.position.lat,
      lng: gps.position.lng,
      label: `My GPS (±${gps.position.accuracy}m)`,
      code: 'MY_GPS',
      isGps: true,
    });
    setPickingMode(null);
    if (!toPoint) {
      panToPoint(gps.position.lat, gps.position.lng, gps.position.accuracy > 250 ? 15 : 18);
    }
  }

  function handleCenterOnGps() {
    if (!gps.position) {
      setPendingGpsAction('center');
      gps.startTracking();
      return;
    }
    panToPoint(gps.position.lat, gps.position.lng, gps.position.accuracy > 250 ? 15 : 18);
  }

  function handleEndpointSelect(kind: 'from' | 'to', value: string) {
    setPickingMode(null);
    setRouteTrigger(0);
    setRouteSummary(null);
    setRouteError(null);

    const setter = kind === 'from' ? setFromPoint : setToPoint;
    if (!value) {
      setter(null);
      return;
    }

    if (value === 'MY_GPS') {
      if (kind === 'from') {
        handleUseMyGps();
        return;
      }
      if (!gps.position) {
        gps.startTracking();
        return;
      }
      setter({
        lat: gps.position.lat,
        lng: gps.position.lng,
        label: `My GPS (±${gps.position.accuracy}m)`,
        code: 'MY_GPS',
        isGps: true,
      });
      panToPoint(gps.position.lat, gps.position.lng, gps.position.accuracy > 250 ? 15 : 18);
      return;
    }

    const building = CAMPUS_BUILDINGS.find((b) => b.code === value);
    if (building) {
      setter({ lat: building.lat, lng: building.lng, label: building.name, code: building.code });
      const otherSet = kind === 'from' ? Boolean(toPoint) : Boolean(fromPoint);
      if (!otherSet) panToPoint(building.lat, building.lng, 18);
      return;
    }

    const stop = BUGGY_STOPS.find((s) => s.code === value);
    if (stop) {
      setter({ lat: stop.lat, lng: stop.lng, label: `${stop.name} (Stop)`, code: stop.code });
      const otherSet = kind === 'from' ? Boolean(toPoint) : Boolean(fromPoint);
      if (!otherSet) panToPoint(stop.lat, stop.lng, 18);
    }
  }

  function handleSwapRoute() {
    setFromPoint(toPoint);
    setToPoint(fromPoint);
    setRouteTrigger(0);
    setRouteSummary(null);
    setRouteError(null);
  }

  function handleClearRoute() {
    setFromPoint(null);
    setToPoint(null);
    setRouteTrigger(0);
    setRouteSummary(null);
    setRouteError(null);
  }

  const sidebar = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '11px 14px', background: 'var(--navy)', color: '#fff', flexShrink: 0 }}>
        <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>Campus Map</div>
        <div style={{ fontSize: '0.65rem', opacity: 0.8, marginTop: 1 }}>
          ESIC Medical College &amp; Hospital, Kalaburagi
        </div>
      </div>

      {/* Live GPS Coordinates */}
      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid var(--border)',
          background: gps.status === 'active' ? '#E8F5E9' : '#FFF8E1',
          fontSize: '0.74rem',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <strong style={{ color: gps.status === 'active' ? '#1B5E20' : '#92400E' }}>
            {gps.status === 'active' && gps.position
              ? gps.position.mode === 'network' && gps.position.accuracy > 100
                ? `Approx. Location (±${gps.position.accuracy}m)`
                : `Live GPS (±${gps.position.accuracy}m)`
              : gps.status === 'locating'
              ? 'Finding GPS location...'
              : 'GPS unavailable'}
          </strong>
          <button
            onClick={gps.startTracking}
            style={{
              padding: '2px 8px',
              fontSize: '0.68rem',
              fontWeight: 700,
              background: '#fff',
              border: '1px solid var(--border-dark)',
              borderRadius: 4,
              color: 'var(--text)',
            }}
          >
            {gps.status === 'active' ? 'Refresh' : 'Retry'}
          </button>
        </div>
        {gps.status === 'active' && gps.position && (
          <>
            <div style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: '#2E7D32', marginTop: 2 }}>
              {gps.position.lat.toFixed(6)}, {gps.position.lng.toFixed(6)}
            </div>
            {distFromCampus !== null && distFromCampus > 1000 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, gap: 6 }}>
                <span style={{ fontSize: '0.68rem', color: '#1B5E20' }}>
                  {formatDistance(distFromCampus)} from campus
                </span>
                <button
                  onClick={handleCenterOnGps}
                  style={{
                    padding: '2px 7px',
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    background: '#1565C0',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                  }}
                >
                  Show Me
                </button>
              </div>
            )}
          </>
        )}
        {pendingGpsAction && gps.status === 'locating' && (
          <div style={{ fontSize: '0.68rem', color: '#92400E', marginTop: 2 }}>
            Waiting for first GPS fix…
          </div>
        )}
        {gps.errorMessage && (
          <div style={{ fontSize: '0.68rem', color: '#B71C1C', marginTop: 2 }}>{gps.errorMessage}</div>
        )}
      </div>

      {/* Search */}
      <div style={{ padding: 10, borderBottom: '1px solid var(--border)', position: 'relative', flexShrink: 0 }}>
        {pickingMode && (
          <div
            style={{
              background: '#FFF8E1',
              border: '1px solid #FFE082',
              borderRadius: 6,
              padding: '6px 10px',
              marginBottom: 7,
              fontSize: '0.76rem',
              color: '#B8860B',
              fontWeight: 700,
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>Select {pickingMode === 'from' ? 'start' : 'destination'}</span>
            <button
              onClick={() => setPickingMode(null)}
              style={{ background: 'none', border: 'none', color: '#B8860B', fontWeight: 900, fontSize: 16, lineHeight: 1 }}
            >
              ×
            </button>
          </div>
        )}
        <div style={{ position: 'relative' }}>
          <svg
            style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }}
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="2.5"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search buildings..."
            style={{
              width: '100%',
              padding: '9px 28px 9px 28px',
              border: '1.5px solid var(--border)',
              borderRadius: 7,
              fontSize: '15px',
              outline: 'none',
              background: 'var(--surface-2)',
              color: 'var(--text)',
            }}
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: 18,
                lineHeight: 1,
              }}
            >
              ×
            </button>
          )}
        </div>
        {searchResults.length > 0 && (
          <div
            style={{
              position: 'absolute',
              left: 10,
              right: 10,
              top: pickingMode ? 96 : 52,
              zIndex: 9999,
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 8,
              boxShadow: 'var(--shadow-lg)',
              maxHeight: 220,
              overflowY: 'auto',
            }}
          >
            {searchResults.map((b) => (
              <button
                key={b.code}
                onClick={() => {
                  handleSelectBuilding(b);
                  setQuery('');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  width: '100%',
                  padding: '9px 12px',
                  background: 'none',
                  border: 'none',
                  borderBottom: '1px solid var(--border)',
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    background: b.color,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    fontWeight: 900,
                    flexShrink: 0,
                  }}
                >
                  {b.num}
                </div>
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text)' }}>{b.name}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                    {b.category.replace('_', ' ')}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Route Planner */}
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text)' }}>Route Planner</span>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {(fromPoint || toPoint) && (
              <button
                type="button"
                onClick={handleSwapRoute}
                title="Swap start and destination"
                style={{ background: 'none', border: 'none', color: 'var(--blue)', fontSize: '0.74rem', fontWeight: 700 }}
              >
                ⇅ Swap
              </button>
            )}
            {(fromPoint || toPoint) && (
              <button
                type="button"
                onClick={handleClearRoute}
                style={{ background: 'none', border: 'none', color: 'var(--red)', fontSize: '0.74rem', fontWeight: 700 }}
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
          <select
            aria-label="Start location"
            value={fromPoint?.code || ''}
            onChange={(e) => handleEndpointSelect('from', e.target.value)}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '9px 10px',
              border: `1.5px solid ${fromPoint ? '#2E7D32' : 'var(--border)'}`,
              borderRadius: 7,
              background: fromPoint ? '#E8F5E9' : '#fff',
              fontSize: '0.82rem',
              fontWeight: fromPoint ? 700 : 400,
              color: fromPoint ? '#1B5E20' : 'var(--text-muted)',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value="">Select start location...</option>
            <optgroup label="Live Location">
              <option value="MY_GPS">
                {gps.position ? `My GPS Location (±${gps.position.accuracy}m)` : 'My Live GPS Location'}
              </option>
            </optgroup>
            <optgroup label="Campus Buildings (17)">
              {CAMPUS_BUILDINGS.map((b) => (
                <option key={b.code} value={b.code} disabled={toPoint?.code === b.code}>
                  {b.num}. {b.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="E-Buggy Stops (14)">
              {BUGGY_STOPS.map((s) => (
                <option key={s.code} value={s.code} disabled={toPoint?.code === s.code}>
                  Stop {s.num}: {s.name}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            type="button"
            onClick={handleUseMyGps}
            title="Use my live GPS location as start"
            style={{
              padding: '0 9px',
              border: '1.5px solid var(--blue)',
              borderRadius: 7,
              background: fromPoint?.isGps ? 'var(--blue)' : 'var(--blue-light)',
              color: fromPoint?.isGps ? '#fff' : 'var(--blue)',
              fontSize: '0.72rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            GPS
          </button>
        </div>
        <select
          aria-label="Destination"
          value={toPoint?.code || ''}
          onChange={(e) => handleEndpointSelect('to', e.target.value)}
          style={{
            display: 'block',
            width: '100%',
            padding: '9px 10px',
            marginBottom: 8,
            border: `1.5px solid ${toPoint ? '#C62828' : 'var(--border)'}`,
            borderRadius: 7,
            background: toPoint ? '#FFEBEE' : '#fff',
            fontSize: '0.82rem',
            fontWeight: toPoint ? 700 : 400,
            color: toPoint ? '#B71C1C' : 'var(--text-muted)',
            cursor: 'pointer',
            outline: 'none',
          }}
        >
          <option value="">Select destination...</option>
          <optgroup label="Campus Buildings (17)">
            {CAMPUS_BUILDINGS.map((b) => (
              <option key={b.code} value={b.code} disabled={fromPoint?.code === b.code}>
                {b.num}. {b.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="E-Buggy Stops (14)">
            {BUGGY_STOPS.map((s) => (
              <option key={s.code} value={s.code} disabled={fromPoint?.code === s.code}>
                Stop {s.num}: {s.name}
              </option>
            ))}
          </optgroup>
        </select>
        <button
          onClick={() => {
            if (!fromPoint || !toPoint) return;
            setRouteTrigger((n) => n + 1);
            if (isMobile) setMobilePanelOpen(false);
          }}
          disabled={!fromPoint || !toPoint || routeLoading}
          style={{
            width: '100%',
            padding: 10,
            background: fromPoint && toPoint ? 'var(--navy)' : 'var(--border)',
            color: fromPoint && toPoint ? '#fff' : 'var(--text-muted)',
            border: 'none',
            borderRadius: 7,
            fontWeight: 700,
            fontSize: '0.86rem',
            cursor: fromPoint && toPoint ? 'pointer' : 'not-allowed',
          }}
        >
          {routeLoading ? 'Calculating...' : 'Get Directions'}
        </button>

        {routeError && (
          <div style={{ marginTop: 8, fontSize: '0.72rem', color: '#92400E', background: '#FFF8E1', borderRadius: 5, padding: '5px 8px' }}>
            {routeError}
          </div>
        )}

        {routeSummary && (
          <div style={{ marginTop: 10, background: '#fff', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ background: 'var(--navy)', color: '#fff', padding: '8px 11px', fontSize: '0.78rem', fontWeight: 700, display: 'flex', gap: 12 }}>
              <span>{formatDistance(routeSummary.distanceMeters)}</span>
              <span>~{routeSummary.durationMins} min walk</span>
            </div>
            <div style={{ padding: '8px 10px', maxHeight: 150, overflowY: 'auto' }}>
              {routeSummary.steps.map((step, i) => (
                <div key={i} style={{ display: 'flex', gap: 7, marginBottom: 7, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      background: 'var(--blue-light)',
                      color: 'var(--blue)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.68rem',
                      fontWeight: 900,
                      flexShrink: 0,
                      marginTop: 1,
                    }}
                  >
                    {i + 1}
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-2)', lineHeight: 1.5 }}>{step.instruction}</span>
                </div>
              ))}
              {toPoint && (
                <div style={{ marginTop: 6, padding: '6px 8px', background: '#E8F5E9', borderRadius: 5, fontSize: '0.76rem', color: '#1B5E20', fontWeight: 700 }}>
                  Destination: {toPoint.label}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: '7px 12px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.8rem', cursor: 'pointer', userSelect: 'none' }}>
          <input type="checkbox" checked={showStops} onChange={(e) => setShowStops(e.target.checked)} style={{ accentColor: 'var(--navy)', width: 14, height: 14 }} />
          <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Show E-Buggy Stops</span>
        </label>
      </div>

      {selected && !pickingMode && (
        <div style={{ margin: 8, background: 'var(--blue-light)', border: '1px solid #90CAF9', borderRadius: 8, padding: '10px 12px', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: selected.color,
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  fontWeight: 900,
                  flexShrink: 0,
                  marginTop: 1,
                }}
              >
                {selected.num}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--navy)' }}>{selected.name}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2, textTransform: 'capitalize' }}>
                  {selected.category.replace('_', ' ')}
                  {gps.position ? ` · ${formatDistance(haversineMeters(gps.position.lat, gps.position.lng, selected.lat, selected.lng))} away` : ''}
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '0.67rem', color: 'var(--text-2)', marginTop: 2 }}>
                  {selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}
                </div>
              </div>
            </div>
            <button onClick={() => setSelected(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 16, lineHeight: 1 }}>
              ×
            </button>
          </div>
          <div style={{ display: 'flex', gap: 7, marginTop: 9 }}>
            <button
              onClick={() => {
                setFromPoint({ lat: selected.lat, lng: selected.lng, label: selected.name, code: selected.code });
                setSelected(null);
              }}
              style={{ flex: 1, padding: 6, background: '#E8F5E9', border: '1px solid #A5D6A7', borderRadius: 5, fontSize: '0.76rem', color: '#1B5E20', fontWeight: 700 }}
            >
              Set as Start
            </button>
            <button
              onClick={() => {
                setToPoint({ lat: selected.lat, lng: selected.lng, label: selected.name, code: selected.code });
                setSelected(null);
              }}
              style={{ flex: 1, padding: 6, background: '#FFEBEE', border: '1px solid #EF9A9A', borderRadius: 5, fontSize: '0.76rem', color: '#B71C1C', fontWeight: 700 }}
            >
              Set as Destination
            </button>
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div
          style={{
            padding: '5px 12px 3px',
            fontSize: '0.66rem',
            fontWeight: 800,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '.07em',
          }}
        >
          {CAMPUS_BUILDINGS.length} Buildings
        </div>
        {CAMPUS_BUILDINGS.map((b) => {
          const isSel = selected?.code === b.code;
          const isFrom = fromPoint?.code === b.code;
          const isTo = toPoint?.code === b.code;
          return (
            <button
              key={b.code}
              onClick={() => handleSelectBuilding(b)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                width: '100%',
                padding: '8px 12px',
                background: isSel || isFrom || isTo ? 'var(--blue-light)' : 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--border)',
                borderLeft: isSel
                  ? '3px solid var(--navy)'
                  : isFrom
                  ? '3px solid #2E7D32'
                  : isTo
                  ? '3px solid #C62828'
                  : '3px solid transparent',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: b.color,
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 10,
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {b.num}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {b.name}
                </div>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  {b.lat.toFixed(5)}, {b.lng.toFixed(5)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', height: isMobile ? 'auto' : 'calc(100vh - 115px)' }}>
      {!isMobile && (
        <aside
          style={{
            width: 290,
            background: '#fff',
            borderRight: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
            overflow: 'hidden',
          }}
        >
          {sidebar}
        </aside>
      )}

      <div style={{ flex: 1, position: 'relative', height: isMobile ? '62vh' : '100%', minHeight: 380, background: '#1a2435' }}>
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            zIndex: 100,
            display: 'flex',
            background: '#fff',
            borderRadius: 6,
            overflow: 'hidden',
            boxShadow: 'var(--shadow)',
            border: '1px solid var(--border)',
          }}
        >
          <button
            onClick={() => setMapTypeId('hybrid')}
            style={{
              padding: '6px 12px',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 700,
              background: mapTypeId === 'hybrid' ? 'var(--navy)' : '#fff',
              color: mapTypeId === 'hybrid' ? '#fff' : 'var(--text-2)',
            }}
          >
            Satellite GPS
          </button>
          <button
            onClick={() => setMapTypeId('roadmap')}
            style={{
              padding: '6px 12px',
              border: 'none',
              fontSize: '0.75rem',
              fontWeight: 700,
              background: mapTypeId === 'roadmap' ? 'var(--navy)' : '#fff',
              color: mapTypeId === 'roadmap' ? '#fff' : 'var(--text-2)',
            }}
          >
            Road Map
          </button>
        </div>

        <div style={{ position: 'absolute', top: 10, right: 10, zIndex: 100, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            onClick={handleCenterOnGps}
            title="Center on My GPS"
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: gps.status === 'active' ? '#1565C0' : '#fff',
              color: gps.status === 'active' ? '#fff' : 'var(--text)',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 15,
              fontWeight: 700,
              boxShadow: 'var(--shadow)',
            }}
          >
            ◎
          </button>
          <button
            onClick={() => panToPoint(CAMPUS_CENTER.lat, CAMPUS_CENTER.lng, 17)}
            title="Reset Campus View"
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: '#fff',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 15,
              color: 'var(--text)',
              boxShadow: 'var(--shadow)',
            }}
          >
            ⊙
          </button>
        </div>

        {routeSummary && fromPoint && toPoint && (
          <div
            style={{
              position: 'absolute',
              bottom: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 100,
              background: 'rgba(10,35,66,0.94)',
              color: '#fff',
              borderRadius: 8,
              padding: '8px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: '0.78rem',
              fontWeight: 600,
              boxShadow: 'var(--shadow-md)',
              border: '1px solid rgba(255,255,255,0.2)',
              maxWidth: '92%',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: isMobile ? 160 : 280 }}>
              {fromPoint.label} → {toPoint.label}
            </span>
            <span style={{ color: '#90CAF9', fontWeight: 800 }}>
              {formatDistance(routeSummary.distanceMeters)}
            </span>
            <span style={{ color: '#A5D6A7', fontWeight: 700 }}>
              ~{routeSummary.durationMins} min
            </span>
          </div>
        )}

        {MAPS_API_KEY ? (
          <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
            <GoogleMap
              defaultCenter={CAMPUS_CENTER}
              defaultZoom={17}
              mapId={MAPS_MAP_ID}
              mapTypeId={mapTypeId}
              gestureHandling="greedy"
              mapTypeControl={false}
              streetViewControl={false}
              fullscreenControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <MapCameraController target={cameraTarget} targetZoom={cameraZoom} trigger={cameraTrigger} />
              <GpsAccuracyCircle gpsPosition={gps.position} />
              <GpsRouteLayer
                gpsPosition={gps.position}
                origin={fromPoint}
                destination={toPoint}
                routeTrigger={routeTrigger}
                onSummaryChange={setRouteSummary}
                onLoadingChange={setRouteLoading}
                onErrorChange={setRouteError}
              />

              {/* Live Device GPS Dot */}
              {gps.position && (
                <AdvancedMarker
                  position={{ lat: gps.position.lat, lng: gps.position.lng }}
                  title={`My GPS Location (±${gps.position.accuracy}m)`}
                  zIndex={100}
                >
                  <div style={{ position: 'relative', width: 18, height: 18 }}>
                    <div className="gps-pulse-ring" />
                    <div
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        background: '#1976D2',
                        border: '3px solid #fff',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
                      }}
                    />
                  </div>
                </AdvancedMarker>
              )}

              {/* All 17 Campus Locations with Permanent GPS Labels */}
              {CAMPUS_BUILDINGS.map((b) => {
                const isSel = selected?.code === b.code;
                const isFrom = fromPoint?.code === b.code;
                const isTo = toPoint?.code === b.code;
                const isActive = isSel || isFrom || isTo;
                const bg = isFrom ? '#2E7D32' : isTo ? '#C62828' : b.color;
                return (
                  <AdvancedMarker
                    key={b.code}
                    position={{ lat: b.lat, lng: b.lng }}
                    title={`${b.num}. ${b.name} (${b.lat}, ${b.lng})`}
                    zIndex={isActive ? 90 : 30}
                    onClick={() => handleSelectBuilding(b)}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' }}>
                      <div
                        style={{
                          marginBottom: 2,
                          background: isFrom
                            ? 'rgba(27,94,32,.95)'
                            : isTo
                            ? 'rgba(183,28,28,.95)'
                            : isSel
                            ? 'rgba(21,101,192,.95)'
                            : 'rgba(10,20,38,.82)',
                          color: '#fff',
                          padding: isActive ? '3px 8px' : '2px 6px',
                          borderRadius: 4,
                          border: isActive ? '1.5px solid #fff' : '1px solid rgba(255,255,255,.22)',
                          fontSize: isActive ? '11px' : '9.5px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          boxShadow: '0 2px 6px rgba(0,0,0,.45)',
                        }}
                      >
                        {isFrom ? 'FROM: ' : isTo ? 'TO: ' : ''}
                        {b.num}. {b.short}
                      </div>
                      <div
                        style={{
                          width: isActive ? 26 : 20,
                          height: isActive ? 26 : 20,
                          borderRadius: '50%',
                          background: bg,
                          color: '#fff',
                          border: '2px solid #fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: isActive ? 11 : 9,
                          fontWeight: 900,
                          boxShadow: '0 2px 6px rgba(0,0,0,.5)',
                        }}
                      >
                        {b.num}
                      </div>
                    </div>
                  </AdvancedMarker>
                );
              })}

              {/* All 14 E-Buggy Stops (always show stops currently chosen as Start or Destination) */}
              {BUGGY_STOPS.filter((s) => showStops || fromPoint?.code === s.code || toPoint?.code === s.code).map((stop) => {
                const isFrom = fromPoint?.code === stop.code;
                const isTo = toPoint?.code === stop.code;
                const isActive = isFrom || isTo;
                const stopBg = isFrom ? '#2E7D32' : isTo ? '#C62828' : '#00695C';
                return (
                  <AdvancedMarker
                    key={stop.code}
                    position={{ lat: stop.lat, lng: stop.lng }}
                    title={`Stop ${stop.num}: ${stop.name} (${stop.code})`}
                    zIndex={isActive ? 95 : 15}
                    onClick={() => {
                      if (pickingMode === 'from') {
                        setFromPoint({ lat: stop.lat, lng: stop.lng, label: `${stop.name} (Stop)`, code: stop.code });
                        setPickingMode(null);
                      } else if (pickingMode === 'to') {
                        setToPoint({ lat: stop.lat, lng: stop.lng, label: `${stop.name} (Stop)`, code: stop.code });
                        setPickingMode(null);
                      } else {
                        panToPoint(stop.lat, stop.lng, 18);
                      }
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' }}>
                      {isActive && (
                        <div
                          style={{
                            marginBottom: 2,
                            background: isFrom ? 'rgba(27,94,32,.95)' : 'rgba(183,28,28,.95)',
                            color: '#fff',
                            padding: '3px 8px',
                            borderRadius: 4,
                            border: '1.5px solid #fff',
                            fontSize: '11px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            boxShadow: '0 2px 6px rgba(0,0,0,.45)',
                          }}
                        >
                          {isFrom ? 'FROM: ' : 'TO: '}Stop {stop.num}. {stop.name}
                        </div>
                      )}
                      <div
                        style={{
                          width: isActive ? 22 : 14,
                          height: isActive ? 22 : 14,
                          borderRadius: '50%',
                          border: '2px solid #fff',
                          background: stopBg,
                          boxShadow: '0 2px 6px rgba(0,0,0,.5)',
                        }}
                      />
                    </div>
                  </AdvancedMarker>
                );
              })}
            </GoogleMap>
          </APIProvider>
        ) : (
          <div
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              textAlign: 'center',
              padding: '2rem',
              gap: 10,
            }}
          >
            <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              Google Maps API Key Required
            </div>
            <div style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.78)', maxWidth: 420, lineHeight: 1.5 }}>
              Set <code style={{ background: 'rgba(255,255,255,0.14)', padding: '2px 6px', borderRadius: 4 }}>VITE_GOOGLE_MAPS_API_KEY</code> in your deployment environment variables and rebuild to enable the live GPS map.
            </div>
          </div>
        )}
      </div>

      {isMobile && (
        <div
          style={{
            background: '#fff',
            borderTop: '1px solid var(--border)',
            maxHeight: mobilePanelOpen ? '55vh' : 'auto',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <button
            onClick={() => setMobilePanelOpen((p) => !p)}
            style={{
              width: '100%',
              padding: '11px 14px',
              background: 'var(--navy)',
              color: '#fff',
              border: 'none',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexShrink: 0,
            }}
          >
            <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
              {selected ? selected.name : fromPoint && toPoint ? `${fromPoint.label} → ${toPoint.label}` : 'Campus Map — Tap to search'}
            </span>
            <span>{mobilePanelOpen ? '▲' : '▼'}</span>
          </button>
          {mobilePanelOpen && <div style={{ flex: 1, overflowY: 'auto' }}>{sidebar}</div>}
        </div>
      )}
    </div>
  );
}
