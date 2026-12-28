import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  BUGGY_STATUS_STYLES,
  BUGGY_STOPS,
  BuggyVehicle,
  RideBooking,
} from '../data/campusData';
import { useIsMobile } from '../hooks/useIsMobile';
import { api, WS_BASE_URL } from '../lib/api';
import { LeafletCampusMap } from '../components/LeafletCampusMap';
import { ComputedRouteSummary } from '../components/GpsRouteLayer';

interface ScannedQrData {
  booking_id: string;
  pickup?: string;
  pickup_code?: string;
  pickup_lat?: number;
  pickup_lng?: number;
  dropoff?: string;
  dropoff_code?: string;
  dropoff_lat?: number;
  dropoff_lng?: number;
  passengers?: number;
  issued_at?: string;
  status?: string;
}

interface JourneyInfo {
  bookingId: string;
  pickupName: string;
  dropoffName: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  passengers: number;
  status: string;
  validationError?: string;
}

const STATUS_OPTIONS: BuggyVehicle['status'][] = [
  'idle',
  'en_route',
  'charging',
  'maintenance',
  'offline',
];

function QrScannerModal({
  onResult,
  onClose,
}: {
  onResult: (data: ScannedQrData) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scannedRef = useRef(false); // prevent duplicate scan processing
  const [camError, setCamError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadJsQr(): Promise<
      (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null
    > {
      const win = window as Window & {
        jsQR?: (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
      };
      if (win.jsQR) return win.jsQR;
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
        script.onload = () => {
          if (win.jsQR) resolve(win.jsQR);
          else reject(new Error('QR decoder unavailable'));
        };
        script.onerror = () => reject(new Error('Failed to load QR scanner'));
        document.head.appendChild(script);
      });
    }

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const jsQR = await loadJsQr();

        const tick = () => {
          if (!active || scannedRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const result = jsQR(imgData.data, imgData.width, imgData.height);
              if (result) {
                try {
                  let parsed: ScannedQrData;
                  const raw = result.data.trim();
                  // New format: URL with ?b=<booking-id>
                  if (raw.startsWith('http')) {
                    const url = new URL(raw);
                    const bookingId = url.searchParams.get('b');
                    if (!bookingId) throw new Error('No booking_id in URL QR');
                    parsed = { booking_id: bookingId };
                  } else {
                    // Legacy JSON format (old QR codes)
                    parsed = JSON.parse(raw) as ScannedQrData;
                    if (!parsed.booking_id) throw new Error('No booking_id in QR');
                  }
                  scannedRef.current = true; // lock to prevent duplicate processing
                  // Stop the camera immediately on success
                  active = false;
                  if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
                  streamRef.current?.getTracks().forEach((t) => t.stop());
                  onResult(parsed);
                  return;
                } catch {
                  // ignore non-ESIC QR codes — keep scanning
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        setCamError('Camera access denied. Please allow camera permission to scan QR codes.');
      }
    }

    start();

    return () => {
      active = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.85)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          overflow: 'hidden',
          width: 340,
          maxWidth: '92vw',
          boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
        }}
      >
        <div
          style={{
            background: 'var(--esic-blue)',
            padding: '13px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ color: '#fff', fontWeight: 800, fontSize: '0.9rem' }}>
            Scan Ride QR Code
          </span>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18, lineHeight: 1 }}
          >
            ✕
          </button>
        </div>
        {camError ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--danger)', fontSize: '0.86rem', fontWeight: 600 }}>
            {camError}
          </div>
        ) : (
          <div style={{ position: 'relative' }}>
            <video ref={videoRef} style={{ width: '100%', display: 'block' }} muted playsInline />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  width: 190,
                  height: 190,
                  border: '3px solid #60A5FA',
                  borderRadius: 14,
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
                }}
              />
            </div>
          </div>
        )}
        <div style={{ padding: '10px 16px 14px', textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
          Point camera at passenger&apos;s QR code
        </div>
      </div>
    </div>
  );
}

export default function DriverPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [buggy, setBuggy] = useState<BuggyVehicle | null>(null);
  const [bookings, setBookings] = useState<RideBooking[]>([]);
  const [status, setStatus] = useState<BuggyVehicle['status']>('idle');
  const [battery, setBattery] = useState(100);
  const [seats, setSeats] = useState(6);
  const [wsConnected, setWsConnected] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [journey, setJourney] = useState<JourneyInfo | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  // Map state for the journey route display
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  // Which leg to navigate: 'pickup' = driver → visitor, 'dropoff' = visitor → destination
  const [activeLeg, setActiveLeg] = useState<'pickup' | 'dropoff'>('pickup');
  const buggyIdRef = useRef<string | undefined>(undefined);

  function loadBookings(buggyId?: string) {
    if (buggyId) {
      api
        .get<RideBooking[]>(`/booking/driver/${buggyId}`)
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            setBookings(data);
          } else {
            // Backend driver filter returns [] when buggy_id unset on booking rows.
            // Fall back to all confirmed bookings via local store.
            loadLocalBookings();
          }
        })
        .catch(() => loadLocalBookings());
    } else {
      loadLocalBookings();
    }
  }

  function loadLocalBookings() {
    try {
      const raw = localStorage.getItem('esic_bookings');
      const list: RideBooking[] = raw ? JSON.parse(raw) : [];
      // Show only bookings not yet completed or cancelled
      setBookings(list.filter((b) => b.status !== 'completed' && b.status !== 'cancelled'));
    } catch {
      setBookings([]);
    }
  }

  useEffect(() => {
    api
      .get<BuggyVehicle[]>('/buggy/live')
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const mine = list.find((v) => v.driver_name === user?.name) || list[0];
          buggyIdRef.current = mine.id;
          setBuggy(mine);
          setStatus(mine.status);
          setBattery(mine.battery_pct);
          setSeats(mine.available_seats);
          loadBookings(mine.id);
        } else {
          loadLocalBookings();
        }
      })
      .catch(() => {
        loadLocalBookings();
      });

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(WS_BASE_URL);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'NEW_BOOKING') {
            loadBookings(buggyIdRef.current);
          }
        } catch {
          // ignore malformed messages
        }
      };
    } catch {
      setWsConnected(false);
    }
    return () => {
      ws?.close();
    };
  }, [user?.name]);

  async function handleUpdateTelemetry() {
    if (buggy) {
      try {
        await api.patch(`/buggy/${buggy.id}/telemetry`, {
          status,
          battery_pct: battery,
          available_seats: seats,
        });
      } catch {
        // update local view even when remote backend sleeps
      }
      setBuggy((prev) => (prev ? { ...prev, status, battery_pct: battery, available_seats: seats } : prev));
    }
    setUpdateMsg('Status updated.');
    window.setTimeout(() => setUpdateMsg(''), 2500);
  }

  async function handleBookingStatus(id: string, nextStatus: RideBooking['status']) {
    try {
      await api.patch(`/booking/${id}/status`, { status: nextStatus });
    } catch {
      // fall through to local update
    }
    setBookings((prev) => {
      const updated = prev.map((b) => (b.id === id ? { ...b, status: nextStatus } : b));
      localStorage.setItem('esic_bookings', JSON.stringify(updated));
      return updated;
    });
  }

  async function handleQrScanned(data: ScannedQrData) {
    setJourneyLoading(true);
    setJourney(null);
    setRouteSummary(null);
    setActiveLeg('pickup');

    // Helper: resolve lat/lng from QR data or fall back to campusData BUGGY_STOPS
    function resolveStop(
      code: string | undefined,
      name: string | undefined,
      lat: number | undefined,
      lng: number | undefined,
    ): { lat: number; lng: number; name: string } | null {
      // If QR already carries coordinates, use them
      if (lat !== undefined && lng !== undefined && lat !== 0 && lng !== 0) {
        return { lat, lng, name: name || code || 'Unknown' };
      }
      // Look up from local campusData by stop code
      if (code) {
        const stop = BUGGY_STOPS.find((s) => s.code === code);
        if (stop) return { lat: stop.lat, lng: stop.lng, name: stop.name };
      }
      return null;
    }

    try {
      // 1. Validate with backend — fetch the full booking record
      let backendStatus = data.status || 'confirmed';
      let validationError: string | undefined;

      try {
        const remote = await api.get<{
          id: string;
          status: string;
          pickup_stop_id?: number;
          dropoff_stop_id?: number;
          pickup_stop_name?: string;
          dropoff_stop_name?: string;
          passenger_count?: number;
        }>(`/booking/${data.booking_id}`);

        backendStatus = remote.status;

        if (remote.status === 'cancelled') {
          validationError = 'This booking has been cancelled.';
        } else if (remote.status === 'completed') {
          validationError = 'This journey has already been completed.';
        }
      } catch {
        // Backend unreachable — proceed with QR data, flag as unverified
        validationError = 'Could not verify with server (offline). Using QR data.';
      }

      // 2. Resolve pickup coordinates
      const pickup = resolveStop(
        data.pickup_code,
        data.pickup,
        data.pickup_lat,
        data.pickup_lng,
      );

      // 3. Resolve dropoff coordinates
      const dropoff = resolveStop(
        data.dropoff_code,
        data.dropoff,
        data.dropoff_lat,
        data.dropoff_lng,
      );

      if (!pickup || !dropoff) {
        setJourney({
          bookingId: data.booking_id,
          pickupName: data.pickup || data.pickup_code || 'Unknown',
          dropoffName: data.dropoff || data.dropoff_code || 'Unknown',
          pickupLat: 0,
          pickupLng: 0,
          dropoffLat: 0,
          dropoffLng: 0,
          passengers: data.passengers || 1,
          status: backendStatus,
          validationError: 'Stop coordinates not found. Cannot show route.',
        });
        setJourneyLoading(false);
        return;
      }

      setJourney({
        bookingId: data.booking_id,
        pickupName: pickup.name,
        dropoffName: dropoff.name,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
        passengers: data.passengers || 1,
        status: backendStatus,
        validationError,
      });
    } catch {
      setJourney(null);
    } finally {
      setJourneyLoading(false);
    }
  }

  // Build map from/to points based on active leg
  // Leg 1 "Go to Pickup": show only the pickup marker, no route line
  //   (driver doesn't have GPS input here, so we just show where to go)
  // Leg 2 "Go to Destination": show pickup→dropoff route line
  const mapFromPoint = journey && journey.pickupLat !== 0 && activeLeg === 'dropoff'
    ? { lat: journey.pickupLat, lng: journey.pickupLng, label: `📍 Pickup: ${journey.pickupName}`, code: 'PICKUP' }
    : null;

  const mapToPoint = journey && journey.dropoffLat !== 0
    ? activeLeg === 'dropoff'
      ? { lat: journey.dropoffLat, lng: journey.dropoffLng, label: `🎯 Drop-off: ${journey.dropoffName}`, code: 'DROPOFF' }
      : { lat: journey.pickupLat, lng: journey.pickupLng, label: `📍 Pickup: ${journey.pickupName}`, code: 'PICKUP' }
    : null;

  // Camera centres on pickup first; shifts to dropoff when driver switches leg.
  const mapCameraTarget = journey && journey.pickupLat !== 0
    ? activeLeg === 'dropoff'
      ? { lat: journey.dropoffLat, lng: journey.dropoffLng }
      : { lat: journey.pickupLat, lng: journey.pickupLng }
    : null;

  // Only fire route calculation on leg 2 (pickup→dropoff).
  // Leg 1 just moves the camera to the pickup pin — no route needed.
  const mapRouteTrigger = journey && activeLeg === 'dropoff' && mapFromPoint && mapToPoint ? 2 : 0;
  const mapCameraTrigger = journey ? (activeLeg === 'pickup' ? 1 : 2) : 0;

  const stStyle = BUGGY_STATUS_STYLES[buggy?.status || status] || BUGGY_STATUS_STYLES.offline;

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: isMobile ? '1rem 0.75rem 2rem' : '1.5rem 1.5rem 2.5rem' }}>
      {scannerOpen && (
        <QrScannerModal
          onResult={(data) => {
            setScannerOpen(false);
            handleQrScanned(data);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '1.25rem',
          paddingBottom: '0.9rem',
          borderBottom: '1px solid var(--border)',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div>
          <h1 className="font-display" style={{ fontWeight: 800, fontSize: '1.5rem', color: 'var(--navy)' }}>
            Driver Dashboard
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: 2 }}>
            Logged in as <strong>{user?.name}</strong> · {buggy ? buggy.name : 'No buggy assigned from server'} · {wsConnected ? 'Live feed connected' : 'Offline mode'}
          </p>
        </div>
        <button
          onClick={() => setScannerOpen(true)}
          style={{
            padding: '9px 18px',
            background: 'var(--esic-blue)',
            color: '#fff',
            border: 'none',
            borderRadius: 'var(--r-sm)',
            fontWeight: 700,
            fontSize: '0.84rem',
          }}
        >
          📷 Scan Passenger QR
        </button>
      </div>

      {/* Journey panel — shown after QR scan */}
      {journeyLoading && (
        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 'var(--r-md)', padding: '14px 18px', marginBottom: '1.25rem', fontSize: '0.9rem', color: '#1E40AF', fontWeight: 600 }}>
          ⏳ Validating QR code with server…
        </div>
      )}

      {journey && !journeyLoading && (
        <div style={{ background: '#fff', border: `1.5px solid ${journey.validationError && journey.pickupLat === 0 ? '#FCA5A5' : '#4ADE80'}`, borderRadius: 'var(--r-md)', marginBottom: '1.25rem', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 800, color: journey.status === 'cancelled' ? '#B91C1C' : '#15803D', fontSize: '0.96rem' }}>
                {journey.status === 'cancelled' ? '❌ Cancelled Booking' : journey.status === 'completed' ? '✅ Already Completed' : '✅ QR Code Validated'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Booking #{journey.bookingId.slice(0, 8).toUpperCase()} · {journey.passengers} passenger{journey.passengers > 1 ? 's' : ''}
              </div>
            </div>
            <button onClick={() => { setJourney(null); setRouteSummary(null); }} style={{ background: 'none', border: 'none', fontSize: 18, color: 'var(--text-muted)' }}>✕</button>
          </div>

          {journey.validationError && (
            <div style={{ padding: '8px 18px', background: '#FFF8E1', fontSize: '0.78rem', color: '#92400E', fontWeight: 600 }}>
              ⚠ {journey.validationError}
            </div>
          )}

          {journey.pickupLat !== 0 && (
            <>
              <div style={{ padding: '12px 18px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#15803D', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Pickup Location</div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#14532D' }}>📍 {journey.pickupName}</div>
                  <div style={{ fontFamily: 'monospace', fontSize: '0.65rem', color: '#16A34A', marginTop: 2 }}>{journey.pickupLat.toFixed(5)}, {journey.pickupLng.toFixed(5)}</div>
                </div>
                <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#B91C1C', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Destination</div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#7F1D1D' }}>🎯 {journey.dropoffName}</div>
                  <div style={{ fontFamily: 'monospace', fontSize: '0.65rem', color: '#DC2626', marginTop: 2 }}>{journey.dropoffLat.toFixed(5)}, {journey.dropoffLng.toFixed(5)}</div>
                </div>
              </div>

              {/* Leg selector */}
              <div style={{ padding: '0 18px 12px', display: 'flex', gap: 8 }}>
                <button
                  onClick={() => { setActiveLeg('pickup'); setRouteSummary(null); setRouteError(null); }}
                  style={{
                    flex: 1, padding: '9px 0', fontWeight: 700, fontSize: '0.82rem',
                    background: activeLeg === 'pickup' ? 'var(--esic-blue)' : '#F1F5F9',
                    color: activeLeg === 'pickup' ? '#fff' : 'var(--text-muted)',
                    border: `1.5px solid ${activeLeg === 'pickup' ? 'var(--esic-blue)' : 'var(--border)'}`,
                    borderRadius: 7,
                  }}
                >
                  1 → Go to Pickup
                </button>
                <button
                  onClick={() => { setActiveLeg('dropoff'); setRouteSummary(null); setRouteError(null); }}
                  style={{
                    flex: 1, padding: '9px 0', fontWeight: 700, fontSize: '0.82rem',
                    background: activeLeg === 'dropoff' ? '#15803D' : '#F1F5F9',
                    color: activeLeg === 'dropoff' ? '#fff' : 'var(--text-muted)',
                    border: `1.5px solid ${activeLeg === 'dropoff' ? '#15803D' : 'var(--border)'}`,
                    borderRadius: 7,
                  }}
                >
                  2 → Go to Destination
                </button>
              </div>

              {/* Leaflet map showing the route */}
              <div style={{ height: 340, borderTop: '1px solid var(--border)' }}>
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
                <div style={{ padding: '10px 18px', fontSize: '0.8rem', color: '#1E40AF' }}>Calculating route…</div>
              )}
              {routeSummary && (
                <div style={{ padding: '10px 18px 14px', background: 'var(--navy)' }}>
                  <div style={{ display: 'flex', gap: 16, color: '#fff', fontSize: '0.88rem', fontWeight: 700, marginBottom: 6 }}>
                    <span>📏 {routeSummary.distanceMeters < 1000 ? `${routeSummary.distanceMeters}m` : `${(routeSummary.distanceMeters / 1000).toFixed(2)}km`}</span>
                    <span>⏱ ~{routeSummary.durationMins} min</span>
                    <span style={{ marginLeft: 'auto', fontSize: '0.72rem', color: '#94A3B8', fontWeight: 500 }}>
                      {routeSummary.source === 'routes-api' ? 'OSRM driving route' : 'Direct GPS path'}
                    </span>
                  </div>
                  {routeSummary.steps.slice(0, 4).map((step, i) => (
                    <div key={i} style={{ fontSize: '0.76rem', color: '#CBD5E1', marginBottom: 3 }}>
                      {i + 1}. {step.instruction}{step.distanceMeters ? ` (${step.distanceMeters}m)` : ''}
                    </div>
                  ))}
                </div>
              )}
              {routeError && (
                <div style={{ padding: '8px 18px', fontSize: '0.78rem', color: '#92400E', background: '#FFF8E1' }}>
                  ⚠ {routeError}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 360px', gap: '1.25rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div
            style={{
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-lg)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-xs)',
            }}
          >
            <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
              <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>My Buggy Status</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Current state: {stStyle.label} · Battery {battery}% · {seats} seats free
              </div>
            </div>
            <div style={{ padding: '16px 18px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 10, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    Update Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as BuggyVehicle['status'])}
                    style={{ width: '100%', padding: '8px 10px', border: '1.5px solid var(--border)', borderRadius: 'var(--r-sm)' }}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    Battery %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={battery}
                    onChange={(e) => setBattery(Number(e.target.value))}
                    style={{ width: '100%', padding: '8px 10px', border: '1.5px solid var(--border)', borderRadius: 'var(--r-sm)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    Available Seats
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value))}
                    style={{ width: '100%', padding: '8px 10px', border: '1.5px solid var(--border)', borderRadius: 'var(--r-sm)' }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button
                  onClick={handleUpdateTelemetry}
                  style={{
                    padding: '9px 22px',
                    background: 'var(--esic-blue)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 'var(--r-sm)',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                  }}
                >
                  Update Status
                </button>
                {updateMsg && <span style={{ fontSize: '0.8rem', color: '#15803D', fontWeight: 600 }}>{updateMsg}</span>}
              </div>
            </div>
          </div>

          <div
            style={{
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-lg)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-xs)',
            }}
          >
            <div
              style={{
                padding: '12px 18px',
                borderBottom: '1px solid var(--border)',
                background: 'var(--surface-2)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>Active Ride Bookings</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {bookings.length} booking{bookings.length === 1 ? '' : 's'}
                </div>
              </div>
              <button
                onClick={() => loadBookings(buggy?.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--esic-blue)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                Refresh
              </button>
            </div>
            <div style={{ padding: '14px 18px' }}>
              {bookings.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  No active bookings at this time.
                </p>
              ) : (
                bookings.map((b) => (
                  <div
                    key={b.id}
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r)',
                      padding: '12px 14px',
                      marginBottom: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {b.pickup_stop} → {b.dropoff_stop}
                      </div>
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'capitalize', color: 'var(--blue)' }}>
                        {b.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                      {b.passenger_count} passenger{b.passenger_count > 1 ? 's' : ''}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {b.status === 'confirmed' && (
                        <button
                          onClick={() => handleBookingStatus(b.id, 'picked_up')}
                          style={{ padding: '6px 12px', background: '#DCFCE7', border: '1px solid #86EFAC', borderRadius: 6, color: '#15803D', fontWeight: 700, fontSize: '0.75rem' }}
                        >
                          Mark Picked Up
                        </button>
                      )}
                      {b.status === 'picked_up' && (
                        <button
                          onClick={() => handleBookingStatus(b.id, 'completed')}
                          style={{ padding: '6px 12px', background: '#DBEAFE', border: '1px solid #93C5FD', borderRadius: 6, color: '#1D4ED8', fontWeight: 700, fontSize: '0.75rem' }}
                        >
                          Mark Completed
                        </button>
                      )}
                      {b.status !== 'completed' && b.status !== 'cancelled' && (
                        <button
                          onClick={() => handleBookingStatus(b.id, 'cancelled')}
                          style={{ padding: '6px 12px', background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: 6, color: '#B91C1C', fontWeight: 700, fontSize: '0.75rem' }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div
          style={{
            background: '#fff',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-lg)',
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xs)',
            height: 'fit-content',
          }}
        >
          <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
            <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>Campus Route Stops</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {BUGGY_STOPS.length} GPS stops across campus
            </div>
          </div>
          <div style={{ padding: '12px 14px', maxHeight: 460, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {BUGGY_STOPS.map((stop) => (
              <div
                key={stop.code}
                style={{
                  padding: '8px 10px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-sm)',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{stop.name}</div>
                <div className="font-mono-num" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  {stop.code} · {stop.lat.toFixed(5)}, {stop.lng.toFixed(5)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
