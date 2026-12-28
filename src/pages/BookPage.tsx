import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { BUGGY_STOPS, BuggyVehicle, RideBooking } from '../data/campusData';
import { api } from '../lib/api';

const fieldLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  marginBottom: 7,
};

function saveLocalBooking(booking: RideBooking) {
  try {
    const raw = localStorage.getItem('esic_bookings');
    const existing: RideBooking[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem('esic_bookings', JSON.stringify([booking, ...existing].slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

export default function BookPage() {
  const { user } = useAuth();
  const [pickupCode, setPickupCode] = useState('');
  const [dropoffCode, setDropoffCode] = useState('');
  const [passengers, setPassengers] = useState(1);
  const [nearest, setNearest] = useState<BuggyVehicle[]>([]);
  const [confirmation, setConfirmation] = useState<RideBooking | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const qrRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickupCode) {
      setNearest([]);
      return;
    }
    api
      .get<BuggyVehicle[]>(`/buggy/nearest/${pickupCode}`)
      .then((data) => setNearest(Array.isArray(data) ? data : []))
      .catch(() => setNearest([]));
  }, [pickupCode]);

  const pickupStop = BUGGY_STOPS.find((s) => s.code === pickupCode);
  const dropoffStop = BUGGY_STOPS.find((s) => s.code === dropoffCode);

  function handleDownloadQr() {
    const svg = qrRef.current?.querySelector('svg');
    if (!svg || !confirmation) return;
    const serialized = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 320, 320);
      ctx.drawImage(img, 0, 0, 320, 320);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `ESIC-Ride-${confirmation.booking_id.slice(0, 8).toUpperCase()}.png`;
      a.click();
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(serialized)));
  }

  async function handleConfirm() {
    if (!pickupCode || !dropoffCode) {
      setError('Please select both pickup and drop-off stops.');
      return;
    }
    if (pickupCode === dropoffCode) {
      setError('Pickup and drop-off stop cannot be the same.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const data = await api.post<RideBooking>('/booking', {
        pickup_stop_code: pickupCode,
        dropoff_stop_code: dropoffCode,
        passenger_count: passengers,
      });
      setConfirmation(data);
      saveLocalBooking(data);
    } catch {
      const id = `ESIC-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      const localBooking: RideBooking = {
        id,
        booking_id: id,
        pickup_stop: pickupStop?.name || pickupCode,
        pickup_stop_code: pickupCode,
        dropoff_stop: dropoffStop?.name || dropoffCode,
        dropoff_stop_code: dropoffCode,
        passenger_count: passengers,
        status: 'confirmed',
        estimated_wait: '3–5 minutes',
        created_at: new Date().toISOString(),
        booked_by: user?.name || 'Visitor',
      };
      setConfirmation(localBooking);
      saveLocalBooking(localBooking);
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmation) {
    const shortId = confirmation.booking_id.slice(0, 8).toUpperCase();
    const isConfirmed = confirmation.status === 'confirmed';
    // QR encodes a URL with all stop data embedded as params.
    // The driver's scan page reads params directly — no backend lookup needed for the map.
    const params = new URLSearchParams({
      b: confirmation.booking_id,
      pk: pickupStop?.name || confirmation.pickup_stop,
      pc: pickupStop?.code || confirmation.pickup_stop_code || '',
      plat: String(pickupStop?.lat ?? ''),
      plng: String(pickupStop?.lng ?? ''),
      dk: dropoffStop?.name || confirmation.dropoff_stop,
      dc: dropoffStop?.code || confirmation.dropoff_stop_code || '',
      dlat: String(dropoffStop?.lat ?? ''),
      dlng: String(dropoffStop?.lng ?? ''),
      pax: String(passengers),
    });
    const qrPayload = `https://esic-campus-navigator-gulbarga.vercel.app/driver/scan?${params.toString()}`;

    return (
      <div style={{ maxWidth: 600, margin: '2rem auto', padding: '0 1.25rem' }}>
        <div style={{ marginBottom: '1.25rem', paddingBottom: '0.9rem', borderBottom: '1px solid var(--border)' }}>
          <h1 style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--text-primary)' }}>Ride Confirmation</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 3 }}>Your booking has been received</p>
        </div>

        <div
          style={{
            background: isConfirmed ? '#DCFCE7' : '#FEF3C7',
            border: `1px solid ${isConfirmed ? '#86EFAC' : '#FDE68A'}`,
            borderRadius: 'var(--r-md)',
            padding: '14px 18px',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span style={{ fontSize: 28 }}>{isConfirmed ? '✅' : '⏳'}</span>
          <div>
            <div style={{ fontWeight: 800, color: isConfirmed ? '#15803D' : '#92400E', fontSize: '1rem' }}>
              Ride {isConfirmed ? 'Confirmed' : 'Queued for Confirmation'}
            </div>
            <div style={{ fontSize: '0.78rem', color: isConfirmed ? '#166534' : '#78350F', marginTop: 2 }}>
              {isConfirmed
                ? 'Present the QR code below to your e-buggy driver.'
                : 'A buggy will be assigned shortly. Keep this QR code ready.'}
            </div>
          </div>
        </div>

        <div
          style={{
            background: '#fff',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-lg)',
            overflow: 'hidden',
            boxShadow: 'var(--shadow-md)',
            marginBottom: '1rem',
          }}
        >
          <div style={{ background: 'var(--esic-blue)', padding: '13px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ color: '#fff', fontWeight: 800, fontSize: '0.95rem' }}>E-Buggy Ride QR Code</div>
              <div style={{ color: 'rgba(255,255,255,.75)', fontSize: '0.72rem', marginTop: 1 }}>
                Driver scans this to verify your booking and get drop-off location
              </div>
            </div>
            <span
              style={{
                background: 'rgba(255,255,255,.18)',
                color: '#fff',
                padding: '3px 10px',
                borderRadius: 20,
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'capitalize',
              }}
            >
              {confirmation.status}
            </span>
          </div>

          <div style={{ padding: 24, display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <div ref={qrRef} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  padding: 14,
                  background: '#fff',
                  border: '3px solid var(--esic-blue)',
                  borderRadius: 12,
                  boxShadow: '0 0 0 6px var(--primary-pale)',
                }}
              >
                <QRCodeSVG value={qrPayload} size={180} level="H" fgColor="#0F1C2E" bgColor="#FFFFFF" />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', maxWidth: 210 }}>
                Valid for single journey · ESIC Campus Kalaburagi
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--esic-blue)', marginBottom: 12, letterSpacing: '.04em' }}>
                #{shortId}
              </div>
              {[
                { icon: '📍', label: 'Pickup Stop', val: confirmation.pickup_stop || pickupStop?.name },
                { icon: '🎯', label: 'Drop-off Stop', val: confirmation.dropoff_stop || dropoffStop?.name },
                { icon: '👥', label: 'Passengers', val: `${passengers} passenger${passengers > 1 ? 's' : ''}` },
                { icon: '⏱', label: 'Estimated Wait', val: confirmation.estimated_wait || '3–5 minutes' },
                { icon: '👤', label: 'Booked By', val: user?.name || 'Visitor' },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '7px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: '0.84rem',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>
                    {row.icon} {row.label}
                  </span>
                  <strong style={{ color: 'var(--text-primary)', maxWidth: 160, textAlign: 'right' }}>{row.val}</strong>
                </div>
              ))}
              <div style={{ marginTop: 12, background: '#1E293B', borderRadius: 8, padding: '10px 12px' }}>
                <div
                  style={{
                    fontSize: '0.65rem',
                    color: '#64748B',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '.07em',
                    marginBottom: 5,
                  }}
                >
                  Driver will see
                </div>
                <div style={{ color: '#4ADE80', fontWeight: 800, fontSize: '0.9rem' }}>
                  🎯 DROP: {confirmation.dropoff_stop || dropoffStop?.name}
                </div>
                <div style={{ color: '#94A3B8', fontSize: '0.72rem', marginTop: 3 }}>
                  Booking #{shortId} · {passengers} pax
                </div>
              </div>
            </div>
          </div>

          <div style={{ padding: '0 24px 20px', display: 'flex', gap: 8 }}>
            <button
              onClick={handleDownloadQr}
              style={{
                flex: 1,
                padding: 10,
                background: 'var(--esic-blue)',
                color: '#fff',
                border: 'none',
                borderRadius: 'var(--r-sm)',
                fontWeight: 700,
                fontSize: '0.84rem',
              }}
            >
              ⬇ Download QR
            </button>
            <button
              onClick={() => window.print()}
              style={{
                flex: 1,
                padding: 10,
                background: 'var(--esic-teal)',
                color: '#fff',
                border: 'none',
                borderRadius: 'var(--r-sm)',
                fontWeight: 700,
                fontSize: '0.84rem',
              }}
            >
              🖨 Print
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <Link
            to="/my-rides"
            style={{
              flex: 1,
              textAlign: 'center',
              padding: 12,
              background: 'var(--esic-blue)',
              color: '#fff',
              borderRadius: 'var(--r-sm)',
              fontWeight: 700,
              fontSize: '0.9rem',
            }}
          >
            My Rides
          </Link>
          <button
            onClick={() => {
              setPickupCode('');
              setDropoffCode('');
              setPassengers(1);
              setConfirmation(null);
              setNearest([]);
              setError('');
            }}
            style={{
              flex: 1,
              padding: 12,
              background: '#fff',
              color: 'var(--esic-blue)',
              border: '1.5px solid var(--esic-blue)',
              borderRadius: 'var(--r-sm)',
              fontWeight: 700,
              fontSize: '0.9rem',
            }}
          >
            + Book Another Ride
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 640, margin: '2rem auto', padding: '0 1.25rem' }}>
      <div style={{ marginBottom: '1.25rem', paddingBottom: '0.9rem', borderBottom: '1px solid var(--border)' }}>
        <h1 style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--text-primary)' }}>Book an E-Buggy Ride</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 3 }}>
          ESIC Campus Kalaburagi · Instant booking with QR confirmation
        </p>
      </div>

      <div
        style={{
          background: '#fff',
          border: '1px solid var(--border)',
          borderRadius: 'var(--r-lg)',
          overflow: 'hidden',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div style={{ background: 'var(--esic-blue)', padding: '13px 20px' }}>
          <div style={{ color: '#fff', fontWeight: 800, fontSize: '0.9rem' }}>Ride Booking Form</div>
          <div style={{ color: 'rgba(255,255,255,.75)', fontSize: '0.72rem', marginTop: 1 }}>
            Select stops and number of passengers below
          </div>
        </div>

        <div style={{ padding: 20 }}>
          <div style={{ marginBottom: 18 }}>
            <label style={fieldLabelStyle}>
              📍 Pickup Stop <span style={{ color: '#B91C1C' }}>*</span>
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {BUGGY_STOPS.map((stop) => (
                <button
                  key={stop.code}
                  type="button"
                  onClick={() => setPickupCode(stop.code === pickupCode ? '' : stop.code)}
                  style={{
                    padding: '7px 13px',
                    borderRadius: 20,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    border: `1.5px solid ${pickupCode === stop.code ? 'var(--esic-blue)' : 'var(--border)'}`,
                    background: pickupCode === stop.code ? 'var(--primary-pale)' : 'var(--surface-2)',
                    color: pickupCode === stop.code ? 'var(--esic-blue)' : 'var(--text-muted)',
                  }}
                >
                  {stop.name}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <label style={fieldLabelStyle}>
              🎯 Drop-off Stop <span style={{ color: '#B91C1C' }}>*</span>
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {BUGGY_STOPS.filter((s) => s.code !== pickupCode).map((stop) => (
                <button
                  key={stop.code}
                  type="button"
                  onClick={() => setDropoffCode(stop.code === dropoffCode ? '' : stop.code)}
                  style={{
                    padding: '7px 13px',
                    borderRadius: 20,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    border: `1.5px solid ${dropoffCode === stop.code ? 'var(--esic-teal)' : 'var(--border)'}`,
                    background: dropoffCode === stop.code ? '#F0FDFA' : 'var(--surface-2)',
                    color: dropoffCode === stop.code ? 'var(--esic-teal)' : 'var(--text-muted)',
                  }}
                >
                  {stop.name}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <label style={fieldLabelStyle}>👥 Number of Passengers</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPassengers(n)}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 'var(--r-sm)',
                    fontWeight: 800,
                    fontSize: '0.95rem',
                    border: `1.5px solid ${passengers === n ? 'var(--esic-blue)' : 'var(--border)'}`,
                    background: passengers === n ? 'var(--esic-blue)' : 'var(--surface-2)',
                    color: passengers === n ? '#fff' : 'var(--text-muted)',
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {nearest.length > 0 && (
            <div
              style={{
                background: 'var(--primary-pale)',
                border: '1px solid #BFDBFE',
                borderRadius: 'var(--r-sm)',
                padding: '10px 14px',
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  fontWeight: 800,
                  fontSize: '0.76rem',
                  color: 'var(--esic-blue)',
                  marginBottom: 7,
                  textTransform: 'uppercase',
                  letterSpacing: '.05em',
                }}
              >
                Nearest Available Buggies
              </div>
              {nearest.map((b) => (
                <div
                  key={b.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.8rem',
                    padding: '4px 0',
                    borderBottom: '1px solid #BFDBFE',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {b.name} &nbsp;·&nbsp; 💺 {b.available_seats} seats
                  </span>
                  <span style={{ color: '#15803D', fontWeight: 700 }}>~{b.eta_minutes ?? 3} min away</span>
                </div>
              ))}
            </div>
          )}

          {pickupCode && dropoffCode && (
            <div
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-sm)',
                padding: '10px 14px',
                marginBottom: 14,
                fontSize: '0.84rem',
                display: 'flex',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>Journey Summary:</span>
              <span>{pickupStop?.name}</span>
              <span style={{ color: 'var(--text-muted)' }}>→</span>
              <span>{dropoffStop?.name}</span>
              <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>👥 {passengers}</span>
            </div>
          )}

          {error && (
            <div
              style={{
                background: 'var(--danger-pale)',
                border: '1px solid #FCA5A5',
                borderRadius: 'var(--r-sm)',
                padding: '10px 12px',
                marginBottom: 14,
                fontSize: '0.82rem',
                color: 'var(--danger)',
                fontWeight: 600,
              }}
            >
              ⚠ {error}
            </div>
          )}

          <button
            onClick={handleConfirm}
            disabled={submitting || !pickupCode || !dropoffCode}
            style={{
              width: '100%',
              padding: 13,
              background: !submitting && pickupCode && dropoffCode ? 'var(--esic-blue)' : '#93C5FD',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--r-sm)',
              fontWeight: 700,
              fontSize: '0.95rem',
              cursor: !submitting && pickupCode && dropoffCode ? 'pointer' : 'not-allowed',
              boxShadow: !submitting && pickupCode && dropoffCode ? '0 3px 12px rgba(26,60,110,.22)' : 'none',
            }}
          >
            {submitting ? 'Processing booking…' : '🚌 Confirm Booking & Get QR'}
          </button>
        </div>
      </div>
    </div>
  );
}
