import { useEffect, useState } from 'react';
import {
  BUGGY_STATUS_STYLES,
  BUGGY_STOPS,
  BuggyStop,
  BuggyVehicle,
  DEMO_ACCOUNTS,
  RideBooking,
} from '../data/campusData';
import { useIsMobile } from '../hooks/useIsMobile';
import { api } from '../lib/api';

type TabKey = 'fleet' | 'bookings' | 'stops' | 'users';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'fleet', label: 'Fleet Management' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'stops', label: 'Campus Stops' },
  { key: 'users', label: 'User Accounts' },
];

export default function AdminPage() {
  const [tab, setTab] = useState<TabKey>('fleet');
  const [fleet, setFleet] = useState<BuggyVehicle[]>([]);
  const [stops, setStops] = useState<BuggyStop[]>(BUGGY_STOPS);
  const [bookings, setBookings] = useState<RideBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const isMobile = useIsMobile();

  async function refresh() {
    setLoading(true);
    try {
      const [liveFleet, liveStops] = await Promise.all([
        api.get<BuggyVehicle[]>('/buggy/live'),
        api.get<BuggyStop[]>('/buggy/stops'),
      ]);
      if (Array.isArray(liveFleet)) setFleet(liveFleet);
      if (Array.isArray(liveStops) && liveStops.length > 0) setStops(liveStops);
    } catch {
      setFleet([]);
      setStops(BUGGY_STOPS);
    } finally {
      try {
        const raw = localStorage.getItem('esic_bookings');
        setBookings(raw ? JSON.parse(raw) : []);
      } catch {
        setBookings([]);
      }
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleStatusChange(id: string, nextStatus: BuggyVehicle['status']) {
    try {
      await api.patch(`/buggy/${id}/telemetry`, { status: nextStatus });
    } catch {
      // keep UI synced locally
    }
    setFleet((prev) => prev.map((v) => (v.id === id ? { ...v, status: nextStatus } : v)));
  }

  const activeCount = fleet.filter((v) => ['idle', 'en_route'].includes(v.status)).length;
  const totalSeats = fleet.reduce((sum, v) => sum + (v.available_seats || 0), 0);

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: isMobile ? '1rem 0.75rem 2rem' : '1.5rem 1.5rem 2.5rem' }}>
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
            Admin Dashboard
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: 3 }}>
            ESIC Campus Navigation System · Fleet &amp; Booking Management
          </p>
        </div>
        <button
          onClick={refresh}
          disabled={loading}
          style={{
            padding: '9px 20px',
            background: 'var(--esic-blue)',
            color: '#fff',
            border: 'none',
            borderRadius: 'var(--r-sm)',
            fontWeight: 700,
            fontSize: '0.84rem',
          }}
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
          gap: 12,
          marginBottom: '1.25rem',
        }}
      >
        {[
          { label: 'Total Buggies', val: fleet.length, color: 'var(--esic-blue)' },
          { label: 'Available Now', val: activeCount, color: '#15803D' },
          { label: 'Total Free Seats', val: totalSeats, color: 'var(--esic-teal)' },
          { label: 'Campus GPS Stops', val: stops.length, color: '#B45309' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            style={{
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)',
              padding: '1rem 1.2rem',
              boxShadow: 'var(--shadow-xs)',
            }}
          >
            <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
              {kpi.label}
            </div>
            <div className="font-mono-num" style={{ fontSize: '1.9rem', fontWeight: 800, color: kpi.color, lineHeight: 1.1 }}>
              {kpi.val}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', borderBottom: '2px solid var(--border)', marginBottom: '1.1rem', overflowX: 'auto' }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: isMobile ? '8px 12px' : '10px 20px',
              border: 'none',
              background: 'none',
              fontWeight: tab === t.key ? 700 : 500,
              fontSize: isMobile ? '0.8rem' : '0.86rem',
              whiteSpace: 'nowrap',
              color: tab === t.key ? 'var(--esic-blue)' : 'var(--text-muted)',
              borderBottom: tab === t.key ? '2px solid var(--esic-blue)' : '2px solid transparent',
              marginBottom: -2,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'fleet' && (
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
            <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>E-Buggy Fleet</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {fleet.length > 0
                ? `${fleet.length} vehicles reported by backend API`
                : 'Backend telemetry server is currently unreachable. Refresh when online.'}
            </div>
          </div>
          {fleet.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
                    {['Vehicle', 'Driver', 'Phone', 'Status', 'Battery', 'Seats', 'Update'].map((h) => (
                      <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fleet.map((v, i) => {
                    const st = BUGGY_STATUS_STYLES[v.status] || BUGGY_STATUS_STYLES.offline;
                    return (
                      <tr key={v.id} style={{ borderBottom: '1px solid var(--border)', background: i % 2 === 0 ? '#fff' : 'var(--surface-2)' }}>
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ fontWeight: 700 }}>{v.name}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{v.vehicle_no}</div>
                        </td>
                        <td style={{ padding: '11px 14px' }}>{v.driver_name}</td>
                        <td style={{ padding: '11px 14px', color: 'var(--text-muted)' }}>{v.driver_phone}</td>
                        <td style={{ padding: '11px 14px', fontWeight: 600, color: st.color }}>{st.label}</td>
                        <td className="font-mono-num" style={{ padding: '11px 14px', fontWeight: 600 }}>{v.battery_pct}%</td>
                        <td className="font-mono-num" style={{ padding: '11px 14px', fontWeight: 600 }}>{v.available_seats}/{v.total_seats}</td>
                        <td style={{ padding: '11px 14px' }}>
                          <select
                            value={v.status}
                            onChange={(e) => handleStatusChange(v.id, e.target.value as BuggyVehicle['status'])}
                            style={{ padding: '5px 8px', border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', fontSize: '0.78rem' }}
                          >
                            {['idle', 'en_route', 'charging', 'maintenance', 'offline'].map((opt) => (
                              <option key={opt} value={opt}>
                                {opt.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'bookings' && (
        <div
          style={{
            background: '#fff',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-lg)',
            padding: 20,
            boxShadow: 'var(--shadow-xs)',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.94rem', marginBottom: 12 }}>Booking Records</div>
          {bookings.length === 0 ? (
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              No bookings recorded in this session yet. Book an E-Buggy ride to see records here.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
                    {['Booking ID', 'Pickup', 'Drop-off', 'Passengers', 'Status'].map((h) => (
                      <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td className="font-mono-num" style={{ padding: '10px 14px', fontWeight: 600 }}>#{b.booking_id.slice(0, 8)}</td>
                      <td style={{ padding: '10px 14px' }}>{b.pickup_stop}</td>
                      <td style={{ padding: '10px 14px' }}>{b.dropoff_stop}</td>
                      <td className="font-mono-num" style={{ padding: '10px 14px' }}>{b.passenger_count}</td>
                      <td style={{ padding: '10px 14px', textTransform: 'capitalize', fontWeight: 600 }}>{b.status.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'stops' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
          {stops.map((stop) => (
            <div
              key={stop.code}
              style={{
                background: '#fff',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-md)',
                padding: '12px 14px',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--navy)' }}>{stop.name}</div>
              <div className="font-mono-num" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {stop.code} · {stop.lat.toFixed(5)}, {stop.lng.toFixed(5)}
              </div>
              {stop.description && (
                <div style={{ fontSize: '0.74rem', color: 'var(--text-2)', marginTop: 4 }}>{stop.description}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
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
            <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>System User Accounts</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {import.meta.env.VITE_ENABLE_DEMO_AUTH === 'true'
                ? 'Pre-seeded demo accounts (passwords are hidden in the UI)'
                : 'User accounts are managed by the backend authentication service'}
            </div>
          </div>
          {import.meta.env.VITE_ENABLE_DEMO_AUTH === 'true' ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
                    {['Full Name', 'Email Address', 'Role'].map((h) => (
                      <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 700, color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DEMO_ACCOUNTS.map((acc) => (
                    <tr key={acc.email} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '11px 16px', fontWeight: 700 }}>{acc.name}</td>
                      <td className="font-mono-num" style={{ padding: '11px 16px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{acc.email}</td>
                      <td style={{ padding: '11px 16px', fontWeight: 700, color: acc.color, textTransform: 'capitalize' }}>{acc.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: '2rem 1.5rem', textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Demo accounts are disabled in production. Manage users through the backend API.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
