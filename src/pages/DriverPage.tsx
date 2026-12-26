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

interface ScannedQrData {
  booking_id?: string;
  pickup?: string;
  dropoff?: string;
  dropoff_code?: string;
  passengers?: number;
  issued_at?: string;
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
          if (!active) return;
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
                  onResult(JSON.parse(result.data) as ScannedQrData);
                  return;
                } catch {
                  // ignore non-JSON QR codes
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
  const [scannedData, setScannedData] = useState<ScannedQrData | null>(null);
  const [updateMsg, setUpdateMsg] = useState('');
  const buggyIdRef = useRef<string | undefined>(undefined);

  function loadBookings(buggyId?: string) {
    if (buggyId) {
      api
        .get<RideBooking[]>(`/booking/driver/${buggyId}`)
        .then((data) => {
          if (Array.isArray(data)) setBookings(data);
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
      setBookings(list);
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

  const stStyle = BUGGY_STATUS_STYLES[buggy?.status || status] || BUGGY_STATUS_STYLES.offline;

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: isMobile ? '1rem 0.75rem 2rem' : '1.5rem 1.5rem 2.5rem' }}>
      {scannerOpen && (
        <QrScannerModal
          onResult={(data) => {
            setScannerOpen(false);
            setScannedData(data);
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
          Scan Passenger QR
        </button>
      </div>

      {scannedData && (
        <div
          style={{
            background: '#fff',
            border: '1.5px solid #4ADE80',
            borderRadius: 'var(--r-md)',
            padding: '16px 20px',
            marginBottom: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 800, color: '#15803D', fontSize: '0.96rem' }}>
              QR Code Scanned Successfully
            </div>
            <button onClick={() => setScannedData(null)} style={{ background: 'none', border: 'none', fontSize: 16 }}>
              ✕
            </button>
          </div>
          <div style={{ fontSize: '0.9rem', color: 'var(--text)' }}>
            Drop-off: <strong>{scannedData.dropoff || '—'}</strong> · Pickup: {scannedData.pickup || '—'} ·{' '}
            {scannedData.passengers ?? 1} passenger{(scannedData.passengers ?? 1) > 1 ? 's' : ''} · #{scannedData.booking_id || '—'}
          </div>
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
