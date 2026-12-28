/**
 * DriverScanPage — opened automatically when a driver's camera scans
 * the visitor's QR code.
 *
 * URL: /driver/scan?b=<booking-uuid>
 *
 * The page fetches the booking from the backend, resolves GPS coordinates
 * for both stops, and renders the OpenStreetMap route.
 * No login required — the booking UUID is the access token.
 */
import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { BUGGY_STOPS } from '../data/campusData';
import { api } from '../lib/api';
import { LeafletCampusMap } from '../components/LeafletCampusMap';
import { ComputedRouteSummary } from '../components/GpsRouteLayer';

interface BookingDetail {
  id: string;
  status: string;
  passenger_count: number;
  pickup_stop_name: string;
  dropoff_stop_name: string;
  pickup_stop_id?: number;
  dropoff_stop_id?: number;
  pickup_stop_code?: string;
  dropoff_stop_code?: string;
  created_at: string;
}

interface Stop {
  name: string;
  code: string;
  lat: number;
  lng: number;
}

function resolveStop(
  id: number | undefined,
  code: string | undefined,
  name: string,
): Stop | null {
  // 1. Match by backend stop ID → maps to BUGGY_STOPS array index (1-based num)
  if (id) {
    const s = BUGGY_STOPS.find((x) => x.num === id);
    if (s) return { name: s.name, code: s.code, lat: s.lat, lng: s.lng };
  }
  // 2. Match by stop code
  if (code) {
    const s = BUGGY_STOPS.find((x) => x.code === code);
    if (s) return { name: s.name, code: s.code, lat: s.lat, lng: s.lng };
  }
  // 3. Fuzzy match by name — split into words and check overlap
  const words = (name || '').toLowerCase().split(/\W+/).filter(Boolean);
  let best: (typeof BUGGY_STOPS)[0] | null = null;
  let bestScore = 0;
  for (const s of BUGGY_STOPS) {
    const sWords = s.name.toLowerCase().split(/\W+/).filter(Boolean);
    const score = words.filter((w) => sWords.some((sw) => sw.includes(w) || w.includes(sw))).length;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  if (best && bestScore > 0) return { name: best.name, code: best.code, lat: best.lat, lng: best.lng };
  return null;
}

export default function DriverScanPage() {
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get('b') || '';

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [pickup, setPickup] = useState<Stop | null>(null);
  const [dropoff, setDropoff] = useState<Stop | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeLeg, setActiveLeg] = useState<'pickup' | 'dropoff'>('pickup');
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) {
      setError('No booking ID in URL. Please scan a valid QR code.');
      setLoading(false);
      return;
    }

    // Read stop data directly from URL params (embedded by visitor's QR generator).
    // This works instantly with no backend call needed for the map.
    const pickupName = searchParams.get('pk') || '';
    const pickupCode = searchParams.get('pc') || '';
    const pickupLat = parseFloat(searchParams.get('plat') || '');
    const pickupLng = parseFloat(searchParams.get('plng') || '');
    const dropoffName = searchParams.get('dk') || '';
    const dropoffCode = searchParams.get('dc') || '';
    const dropoffLat = parseFloat(searchParams.get('dlat') || '');
    const dropoffLng = parseFloat(searchParams.get('dlng') || '');
    const pax = parseInt(searchParams.get('pax') || '1', 10);

    // If coords are in URL, use them immediately — no backend roundtrip
    if (!isNaN(pickupLat) && !isNaN(pickupLng) && pickupLat !== 0 && !isNaN(dropoffLat) && !isNaN(dropoffLng) && dropoffLat !== 0) {
      setPickup({ name: pickupName || pickupCode || 'Pickup', code: pickupCode, lat: pickupLat, lng: pickupLng });
      setDropoff({ name: dropoffName || dropoffCode || 'Destination', code: dropoffCode, lat: dropoffLat, lng: dropoffLng });
      setBooking({ id: bookingId, status: 'confirmed', passenger_count: pax, pickup_stop_name: pickupName, dropoff_stop_name: dropoffName, created_at: '' });
      setLoading(false);
      // Still validate status in background (don't block map display)
      api.get<BookingDetail>(`/booking/${bookingId}`).then((data) => {
        if (data.status === 'cancelled') setError('This booking has been cancelled.');
        else if (data.status === 'completed') setError('This journey has already been completed.');
        setBooking((prev) => prev ? { ...prev, status: data.status, passenger_count: data.passenger_count || pax } : prev);
      }).catch(() => {}); // ignore — map already showing
      return;
    }

    // Fallback: fetch from backend and resolve by stop ID
    api
      .get<BookingDetail>(`/booking/${bookingId}`)
      .then((data) => {
        if (!data || !data.id) { setError('Booking not found.'); return; }
        if (data.status === 'cancelled') { setError('This booking has been cancelled.'); return; }
        if (data.status === 'completed') { setError('This journey has already been completed.'); return; }
        setBooking(data);
        const p = resolveStop(data.pickup_stop_id, data.pickup_stop_code, data.pickup_stop_name);
        const d = resolveStop(data.dropoff_stop_id, data.dropoff_stop_code, data.dropoff_stop_name);
        if (!p || !d) {
          setError(`Could not find GPS coordinates.\nPickup: "${data.pickup_stop_name}" | Drop-off: "${data.dropoff_stop_name}"`);
          return;
        }
        setPickup(p);
        setDropoff(d);
      })
      .catch(() => setError('Could not reach the server. Check your internet connection.'))
      .finally(() => setLoading(false));
  }, [bookingId]);

  // Map points
  const mapFromPoint = activeLeg === 'dropoff' && pickup
    ? { lat: pickup.lat, lng: pickup.lng, label: `📍 Pickup: ${pickup.name}`, code: 'PICKUP' }
    : null;

  const mapToPoint = pickup && dropoff
    ? activeLeg === 'dropoff'
      ? { lat: dropoff.lat, lng: dropoff.lng, label: `🎯 Drop-off: ${dropoff.name}`, code: 'DROPOFF' }
      : { lat: pickup.lat, lng: pickup.lng, label: `📍 Pickup: ${pickup.name}`, code: 'PICKUP' }
    : null;

  const mapCameraTarget = activeLeg === 'dropoff' && dropoff
    ? { lat: dropoff.lat, lng: dropoff.lng }
    : pickup
    ? { lat: pickup.lat, lng: pickup.lng }
    : null;

  const mapRouteTrigger = activeLeg === 'dropoff' && mapFromPoint && mapToPoint ? 2 : 0;
  const mapCameraTrigger = activeLeg === 'pickup' ? 1 : 2;

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 36 }}>⏳</div>
        <div style={{ fontWeight: 700, color: 'var(--navy)', fontSize: '1rem' }}>Loading booking details…</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Connecting to server</div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: 480, margin: '3rem auto', padding: '0 1.25rem', textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>❌</div>
        <h1 style={{ fontWeight: 800, fontSize: '1.2rem', color: '#B91C1C', marginBottom: 10 }}>Cannot Open Booking</h1>
        <div style={{ background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: 10, padding: '14px 18px', fontSize: '0.86rem', color: '#7F1D1D', whiteSpace: 'pre-line', marginBottom: 20 }}>
          {error}
        </div>
        <Link
          to="/"
          style={{ display: 'inline-block', padding: '10px 24px', background: 'var(--esic-blue)', color: '#fff', borderRadius: 8, fontWeight: 700, fontSize: '0.9rem' }}
        >
          Go to Home Page
        </Link>
      </div>
    );
  }

  if (!booking || !pickup || !dropoff) return null;

  const shortId = booking.id.slice(0, 8).toUpperCase();

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: '1rem 1rem 3rem' }}>
      {/* Header */}
      <div style={{ marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontWeight: 800, fontSize: '1.3rem', color: 'var(--navy)', margin: 0 }}>
            🚌 E-Buggy Navigation
          </h1>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
            Booking #{shortId} · {booking.passenger_count} passenger{booking.passenger_count > 1 ? 's' : ''}
          </div>
        </div>
        <Link to="/driver" style={{ fontSize: '0.78rem', color: 'var(--esic-blue)', fontWeight: 700 }}>
          ← Driver Dashboard
        </Link>
      </div>

      {/* Pickup + Dropoff cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
        <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#15803D', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Pickup</div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#14532D' }}>📍 {pickup.name}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '0.65rem', color: '#16A34A', marginTop: 3 }}>
            {pickup.lat.toFixed(5)}, {pickup.lng.toFixed(5)}
          </div>
        </div>
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#B91C1C', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Destination</div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#7F1D1D' }}>🎯 {dropoff.name}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '0.65rem', color: '#DC2626', marginTop: 3 }}>
            {dropoff.lat.toFixed(5)}, {dropoff.lng.toFixed(5)}
          </div>
        </div>
      </div>

      {/* Leg selector */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 0 }}>
        <button
          onClick={() => { setActiveLeg('pickup'); setRouteSummary(null); setRouteError(null); }}
          style={{
            flex: 1, padding: '10px 0', fontWeight: 700, fontSize: '0.84rem',
            background: activeLeg === 'pickup' ? 'var(--esic-blue)' : '#F1F5F9',
            color: activeLeg === 'pickup' ? '#fff' : 'var(--text-muted)',
            border: `1.5px solid ${activeLeg === 'pickup' ? 'var(--esic-blue)' : 'var(--border)'}`,
            borderRadius: '8px 8px 0 0',
          }}
        >
          1 → Go to Pickup
        </button>
        <button
          onClick={() => { setActiveLeg('dropoff'); setRouteSummary(null); setRouteError(null); }}
          style={{
            flex: 1, padding: '10px 0', fontWeight: 700, fontSize: '0.84rem',
            background: activeLeg === 'dropoff' ? '#15803D' : '#F1F5F9',
            color: activeLeg === 'dropoff' ? '#fff' : 'var(--text-muted)',
            border: `1.5px solid ${activeLeg === 'dropoff' ? '#15803D' : 'var(--border)'}`,
            borderRadius: '8px 8px 0 0',
          }}
        >
          2 → Go to Destination
        </button>
      </div>

      {/* Map */}
      <div style={{ height: 380, border: '1.5px solid var(--border)', borderTop: 'none', borderRadius: '0 0 10px 10px', overflow: 'hidden' }}>
        <LeafletCampusMap
          mapTypeId="roadmap"
          gpsPosition={null}
          selected={null}
          fromPoint={mapFromPoint}
          toPoint={mapToPoint}
          showStops={true}
          pickingMode={null}
          cameraTarget={mapCameraTarget}
          cameraZoom={17}
          cameraTrigger={mapCameraTrigger}
          routeTrigger={mapRouteTrigger}
          onSelectBuilding={() => {}}
          onSelectStop={() => {}}
          onRouteSummaryChange={setRouteSummary}
          onRouteLoadingChange={setRouteLoading}
          onRouteErrorChange={setRouteError}
        />
      </div>

      {/* Route summary */}
      {routeLoading && (
        <div style={{ padding: '10px 14px', fontSize: '0.82rem', color: '#1E40AF', background: '#EFF6FF', borderRadius: '0 0 8px 8px' }}>
          Calculating route…
        </div>
      )}
      {routeSummary && (
        <div style={{ background: 'var(--navy)', borderRadius: '0 0 10px 10px', padding: '12px 16px' }}>
          <div style={{ display: 'flex', gap: 20, color: '#fff', fontSize: '0.92rem', fontWeight: 700, marginBottom: 8 }}>
            <span>
              📏 {routeSummary.distanceMeters < 1000
                ? `${routeSummary.distanceMeters} m`
                : `${(routeSummary.distanceMeters / 1000).toFixed(2)} km`}
            </span>
            <span>⏱ ~{routeSummary.durationMins} min</span>
            <span style={{ marginLeft: 'auto', fontSize: '0.7rem', color: '#94A3B8', fontWeight: 500 }}>
              {routeSummary.source === 'routes-api' ? 'OSRM driving route' : 'Direct GPS path'}
            </span>
          </div>
          {routeSummary.steps.slice(0, 5).map((step, i) => (
            <div key={i} style={{ fontSize: '0.76rem', color: '#CBD5E1', marginBottom: 4 }}>
              {i + 1}. {step.instruction}{step.distanceMeters ? ` (${step.distanceMeters} m)` : ''}
            </div>
          ))}
        </div>
      )}
      {routeError && (
        <div style={{ padding: '8px 14px', fontSize: '0.78rem', color: '#92400E', background: '#FFF8E1', borderRadius: '0 0 8px 8px' }}>
          ⚠ {routeError}
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <a
          href={`https://www.openstreetmap.org/directions?engine=osrm_car&route=${pickup.lat},${pickup.lng};${dropoff.lat},${dropoff.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ flex: 1, padding: '11px 0', background: '#2563EB', color: '#fff', borderRadius: 8, fontWeight: 700, fontSize: '0.86rem', textAlign: 'center', textDecoration: 'none' }}
        >
          🗺 Open in OSM
        </a>
        <a
          href={`https://maps.google.com/maps?saddr=${pickup.lat},${pickup.lng}&daddr=${dropoff.lat},${dropoff.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ flex: 1, padding: '11px 0', background: '#16A34A', color: '#fff', borderRadius: 8, fontWeight: 700, fontSize: '0.86rem', textAlign: 'center', textDecoration: 'none' }}
        >
          🧭 Google Maps
        </a>
      </div>
    </div>
  );
}
