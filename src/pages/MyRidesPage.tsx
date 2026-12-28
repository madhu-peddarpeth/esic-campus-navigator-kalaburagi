import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../context/AuthContext';
import { BUGGY_STOPS, RideBooking } from '../data/campusData';
import { api } from '../lib/api';

const STATUS_BADGE: Record<
  RideBooking['status'],
  { label: string; bg: string; color: string; border: string }
> = {
  confirmed: { label: 'Confirmed', bg: '#DCFCE7', color: '#15803D', border: '#86EFAC' },
  queued: { label: 'Queued', bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
  picked_up: { label: 'Picked Up', bg: '#DBEAFE', color: '#1D4ED8', border: '#93C5FD' },
  completed: { label: 'Completed', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
  cancelled: { label: 'Cancelled', bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5' },
};

function readLocalBookings(): RideBooking[] {
  try {
    const raw = localStorage.getItem('esic_bookings');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function MyRidesPage() {
  const { user } = useAuth();
  const [rides, setRides] = useState<RideBooking[]>(readLocalBookings);
  const [selectedQr, setSelectedQr] = useState<RideBooking | null>(null);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    const local = readLocalBookings();
    try {
      const remote = await api.get<RideBooking[]>('/booking/my');
      if (Array.isArray(remote) && remote.length > 0) {
        const seen = new Set(remote.map((r) => r.booking_id));
        const merged = [...remote, ...local.filter((l) => !seen.has(l.booking_id))];
        setRides(merged);
        localStorage.setItem('esic_bookings', JSON.stringify(merged.slice(0, 50)));
      } else {
        setRides(local);
      }
    } catch {
      setRides(local);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleCancel(id: string) {
    try {
      await api.patch(`/booking/${id}/status`, { status: 'cancelled' });
    } catch {
      // fall through to local update when remote API sleeps
    }
    setRides((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, status: 'cancelled' as const } : r));
      localStorage.setItem('esic_bookings', JSON.stringify(next));
      return next;
    });
    setSelectedQr((curr) => (curr && curr.id === id ? { ...curr, status: 'cancelled' } : curr));
  }

  const canManageDriver = user && ['driver', 'admin'].includes(user.role);

  return (
    <div style={{ maxWidth: 820, margin: '2rem auto', padding: '0 1.25rem 3rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: '1.25rem',
          paddingBottom: '0.9rem',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div>
          <h1 style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--navy)' }}>My Rides</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 3 }}>
            View your booked E-Buggy rides, boarding QR codes, and trip status
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canManageDriver && (
            <Link
              to="/driver"
              style={{
                padding: '9px 16px',
                background: 'var(--gold-light)',
                color: '#7A5800',
                border: '1px solid #FDE68A',
                borderRadius: 'var(--r-sm)',
                fontWeight: 700,
                fontSize: '0.82rem',
              }}
            >
              Driver Dashboard
            </Link>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            style={{
              padding: '9px 14px',
              background: '#fff',
              color: 'var(--text-2)',
              border: '1px solid var(--border-dark)',
              borderRadius: 'var(--r-sm)',
              fontWeight: 600,
              fontSize: '0.82rem',
            }}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link
            to="/book"
            style={{
              padding: '9px 18px',
              background: 'var(--esic-blue)',
              color: '#fff',
              borderRadius: 'var(--r-sm)',
              fontWeight: 700,
              fontSize: '0.82rem',
            }}
          >
            + Book Ride
          </Link>
        </div>
      </div>

      {rides.length === 0 ? (
        <div
          style={{
            background: '#fff',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-lg)',
            padding: '3rem 1.5rem',
            textAlign: 'center',
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 10 }}>🚐</div>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy)', marginBottom: 6 }}>
            No rides booked yet
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', maxWidth: 360, margin: '0 auto 1.25rem' }}>
            Book a free campus E-Buggy ride and your QR boarding pass will appear here.
          </p>
          <Link
            to="/book"
            style={{
              display: 'inline-block',
              padding: '10px 24px',
              background: 'var(--esic-blue)',
              color: '#fff',
              borderRadius: 'var(--r-sm)',
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            Book Your First Ride
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {rides.map((ride) => {
            const st = STATUS_BADGE[ride.status] || STATUS_BADGE.confirmed;
            const shortId = ride.booking_id.slice(0, 8).toUpperCase();
            const createdLabel = ride.created_at
              ? new Date(ride.created_at).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return (
              <div
                key={ride.id}
                style={{
                  background: '#fff',
                  border: '1px solid var(--border)',
                  borderLeft: `4px solid ${st.color}`,
                  borderRadius: 'var(--r-md)',
                  padding: '16px 20px',
                  boxShadow: 'var(--shadow-xs)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--navy)' }}>
                    #{shortId}
                  </div>
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: 20,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: st.bg,
                      color: st.color,
                      border: `1px solid ${st.border}`,
                    }}
                  >
                    {st.label}
                  </span>
                </div>

                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                  📍 {ride.pickup_stop} &nbsp;→&nbsp; 🎯 {ride.dropoff_stop}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 14,
                    fontSize: '0.78rem',
                    color: 'var(--text-muted)',
                    marginBottom: 12,
                  }}
                >
                  <span>
                    👥 {ride.passenger_count} passenger{ride.passenger_count > 1 ? 's' : ''}
                  </span>
                  {ride.estimated_wait && <span>⏱ ETA: {ride.estimated_wait}</span>}
                  {createdLabel && <span>🕒 {createdLabel}</span>}
                  {ride.booked_by && <span>👤 {ride.booked_by}</span>}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedQr(ride)}
                    style={{
                      padding: '7px 14px',
                      background: 'var(--primary-pale)',
                      color: 'var(--esic-blue)',
                      border: '1px solid #BFDBFE',
                      borderRadius: 'var(--r-sm)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                    }}
                  >
                    Show QR Code
                  </button>
                  {ride.status !== 'completed' && ride.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleCancel(ride.id)}
                      style={{
                        padding: '7px 14px',
                        background: '#FEE2E2',
                        color: '#B91C1C',
                        border: '1px solid #FCA5A5',
                        borderRadius: 'var(--r-sm)',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                      }}
                    >
                      Cancel Ride
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedQr && (
        <div
          onClick={() => setSelectedQr(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10,35,66,0.65)',
            zIndex: 2000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: 'var(--r-lg)',
              overflow: 'hidden',
              width: 340,
              maxWidth: '94vw',
              boxShadow: 'var(--shadow-lg)',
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
                Ride Pass #{selectedQr.booking_id.slice(0, 8).toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => setSelectedQr(null)}
                style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18, lineHeight: 1 }}
              >
                ✕
              </button>
            </div>
            <div style={{ padding: 24, textAlign: 'center' }}>
              <div
                style={{
                  display: 'inline-block',
                  padding: 14,
                  background: '#fff',
                  border: '3px solid var(--esic-blue)',
                  borderRadius: 12,
                  marginBottom: 14,
                }}
              >
                <QRCodeSVG
                  value={(() => {
                    const pickup = BUGGY_STOPS.find((s) => s.code === selectedQr.pickup_stop_code);
                    const dropoff = BUGGY_STOPS.find((s) => s.code === selectedQr.dropoff_stop_code);
                    const params = new URLSearchParams({
                      b: selectedQr.booking_id,
                      pk: selectedQr.pickup_stop,
                      pc: selectedQr.pickup_stop_code || '',
                      plat: String(pickup?.lat ?? ''),
                      plng: String(pickup?.lng ?? ''),
                      dk: selectedQr.dropoff_stop,
                      dc: selectedQr.dropoff_stop_code || '',
                      dlat: String(dropoff?.lat ?? ''),
                      dlng: String(dropoff?.lng ?? ''),
                      pax: String(selectedQr.passenger_count),
                    });
                    return `https://esic-campus-navigator-gulbarga.vercel.app/driver/scan?${params.toString()}`;
                  })()}
                  size={180}
                  level="H"
                  fgColor="#0F1C2E"
                  bgColor="#FFFFFF"
                />
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--navy)' }}>
                {selectedQr.pickup_stop} → {selectedQr.dropoff_stop}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
                Show this QR code to your E-Buggy driver
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
