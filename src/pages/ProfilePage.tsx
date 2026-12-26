import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLE_STYLES } from '../data/campusData';
import { useIsMobile } from '../hooks/useIsMobile';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const isMobile = useIsMobile();

  if (!user) return null;

  const roleMeta = ROLE_STYLES[user.role] || ROLE_STYLES.visitor;
  const initials =
    user.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'U';

  return (
    <div style={{ minHeight: 'calc(100vh - 120px)' }}>
      <div style={{ position: 'relative', height: isMobile ? 180 : 260, overflow: 'hidden' }}>
        <img
          src="/images/hero-hospital.jpg"
          alt="ESIC Campus"
          style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(.6)' }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to bottom, transparent 50%, rgba(10,35,66,.7) 100%)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 16,
            left: isMobile ? '1rem' : '2rem',
            color: 'rgba(255,255,255,.8)',
            fontSize: '0.75rem',
            fontWeight: 500,
          }}
        >
          ESIC Medical College &amp; Hospital, Kalaburagi
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: isMobile ? '0 1rem 2rem' : '0 1.5rem 3rem' }}>
        <div
          className="anim-scale-in"
          style={{
            background: '#fff',
            borderRadius: 'var(--r-lg)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-md)',
            padding: isMobile ? '1.5rem' : '2rem',
            marginTop: -40,
            position: 'relative',
            zIndex: 10,
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: isMobile ? 14 : 20, flexWrap: 'wrap' }}>
            <div
              style={{
                width: isMobile ? 72 : 88,
                height: isMobile ? 72 : 88,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--navy), var(--blue))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontWeight: 900,
                fontSize: isMobile ? '1.4rem' : '1.75rem',
                flexShrink: 0,
                border: '4px solid #fff',
                boxShadow: 'var(--shadow)',
                fontFamily: 'Playfair Display, serif',
              }}
            >
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 style={{ fontWeight: 800, fontSize: isMobile ? '1.2rem' : '1.5rem', color: 'var(--navy)', marginBottom: 5 }}>
                {user.name}
              </h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '3px 11px',
                    borderRadius: 20,
                    background: roleMeta.bg,
                    color: roleMeta.color,
                  }}
                >
                  {roleMeta.label}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>ESIC Campus Navigation System</span>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.6, maxWidth: 500 }}>
                {roleMeta.desc}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
              <Link
                to={user.role === 'driver' ? '/driver' : '/map'}
                style={{
                  padding: '8px 18px',
                  background: 'var(--navy)',
                  color: '#fff',
                  borderRadius: 'var(--r-sm)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                }}
              >
                {user.role === 'driver' ? 'My Dashboard' : 'Open Map'}
              </Link>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '1.25rem' }}>
          <div
            className="anim-fade-up"
            style={{
              background: '#fff',
              borderRadius: 'var(--r-lg)',
              border: '1px solid var(--border)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-xs)',
            }}
          >
            <div
              style={{
                padding: '12px 18px',
                borderBottom: '1px solid var(--border)',
                background: 'var(--surface-2)',
                fontWeight: 800,
                fontSize: '0.88rem',
                color: 'var(--navy)',
              }}
            >
              Account Information
            </div>
            <div style={{ padding: '16px 18px' }}>
              {[
                { label: 'Full Name', val: user.name },
                { label: 'Email', val: user.email || '—' },
                { label: 'Phone', val: user.phone || '—' },
                { label: 'Role', val: roleMeta.label },
                { label: 'Institution', val: 'ESIC Medical College & Hospital, Kalaburagi' },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '9px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: '0.84rem',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{row.label}</span>
                  <span style={{ fontWeight: 600, color: 'var(--text)', textAlign: 'right', maxWidth: 250, wordBreak: 'break-word' }}>
                    {row.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="anim-fade-up delay-1" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              style={{
                background: '#fff',
                borderRadius: 'var(--r-lg)',
                border: '1px solid var(--border)',
                overflow: 'hidden',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <div
                style={{
                  padding: '12px 18px',
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--surface-2)',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  color: 'var(--navy)',
                }}
              >
                Quick Actions
              </div>
              <div style={{ padding: '8px 0' }}>
                {[
                  { to: '/map', label: 'Campus Map & Navigation', desc: 'Find departments, get directions' },
                  { to: '/my-rides', label: 'My Rides', desc: 'View booked rides and QR passes' },
                  ...(['visitor', 'patient', 'staff', 'admin'].includes(user.role)
                    ? [{ to: '/book', label: 'Book E-Buggy Ride', desc: 'Instant booking with QR confirmation' }]
                    : []),
                  ...(['driver', 'admin'].includes(user.role)
                    ? [{ to: '/driver', label: 'Driver Dashboard', desc: 'Manage rides, scan QR codes' }]
                    : []),
                  ...(user.role === 'admin'
                    ? [{ to: '/admin', label: 'Administration', desc: 'Fleet, bookings, user management' }]
                    : []),
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="card-hover"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '11px 18px',
                      borderBottom: '1px solid var(--border)',
                      textDecoration: 'none',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--navy)' }}>{item.label}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 1 }}>{item.desc}</div>
                    </div>
                    <span style={{ color: 'var(--text-light)', fontSize: 16 }}>›</span>
                  </Link>
                ))}
              </div>
            </div>

            <div style={{ borderRadius: 'var(--r-lg)', overflow: 'hidden', position: 'relative', height: 160, boxShadow: 'var(--shadow)' }}>
              <img src="/campus-satellite.jpg" alt="ESIC Campus" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(to top, rgba(10,35,66,.85) 0%, transparent 60%)',
                }}
              />
              <div style={{ position: 'absolute', bottom: 14, left: 16, color: '#fff' }}>
                <div style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: 2 }}>ESIC Campus, Kalaburagi</div>
                <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,.75)' }}>Sedam Road · 50.26 acres · Karnataka</div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
          <button
            onClick={logout}
            style={{
              padding: '10px 28px',
              background: '#fff',
              border: '1.5px solid var(--border-dark)',
              borderRadius: 'var(--r-sm)',
              fontWeight: 600,
              fontSize: '0.84rem',
              color: 'var(--text-2)',
              transition: 'var(--transition)',
            }}
          >
            Sign Out of ESIC Campus Navigator
          </button>
        </div>
      </div>
    </div>
  );
}
