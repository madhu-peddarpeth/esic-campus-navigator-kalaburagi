import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DEMO_ACCOUNTS, UserProfile } from '../data/campusData';
import { api } from '../lib/api';

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  marginBottom: 5,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1.5px solid var(--border)',
  borderRadius: 'var(--r-sm)',
  fontSize: '16px',
  outline: 'none',
  background: 'var(--surface-2)',
  color: 'var(--text-primary)',
  transition: 'border .15s',
};

const DEMO_AUTH_ENABLED = import.meta.env.VITE_ENABLE_DEMO_AUTH === 'true';
const HELPLINE = (import.meta.env.VITE_HELPLINE as string | undefined)?.trim();

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  function redirectByRole(role: string) {
    navigate(role === 'admin' ? '/admin' : role === 'driver' ? '/driver' : '/');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.post<{ user: UserProfile; token: string }>('/auth/login', {
        email,
        password,
      });
      login(data.user, data.token);
      redirectByRole(data.user.role);
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      if (DEMO_AUTH_ENABLED && !apiErr.status) {
        const demo = DEMO_ACCOUNTS.find(
          (acc) => acc.email.toLowerCase() === email.trim().toLowerCase()
        );
        if (demo) {
          login({ name: demo.name, email: demo.email, role: demo.role }, `demo-${demo.role}`);
          redirectByRole(demo.role);
          return;
        }
      }
      setError(
        apiErr.status
          ? apiErr.message || 'Invalid credentials. Please try again.'
          : 'Unable to reach authentication server. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F4F6FA', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: 'var(--esic-blue)', borderBottom: '3px solid var(--esic-gold)', padding: '7px 2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <span style={{ color: 'rgba(255,255,255,.9)', fontSize: '0.72rem', fontWeight: 500 }}>
            Employees&apos; State Insurance Corporation — Ministry of Labour &amp; Employment, Govt. of India
          </span>
          <span style={{ color: 'rgba(255,255,255,.65)', fontSize: '0.68rem' }}>
            ESIC Medical College &amp; Hospital, Kalaburagi
          </span>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem' }}>
        <div style={{ width: '100%', maxWidth: 440 }}>
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div
              style={{
                width: 70,
                height: 70,
                borderRadius: 16,
                background: 'var(--esic-blue)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 36,
                margin: '0 auto 14px',
              }}
            >
              🏥
            </div>
            <h1 style={{ fontWeight: 900, fontSize: '1.4rem', color: 'var(--esic-blue)', lineHeight: 1.2 }}>
              ESIC Campus Navigator
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: 5 }}>
              ESIC Medical College &amp; Hospital · Kalaburagi (Gulbarga), Karnataka
            </p>
          </div>

          <div
            style={{
              background: '#fff',
              borderRadius: 'var(--r-lg)',
              boxShadow: 'var(--shadow-md)',
              overflow: 'hidden',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ background: 'var(--esic-blue)', padding: '16px 24px' }}>
              <h2 style={{ color: '#fff', fontWeight: 700, fontSize: '1rem' }}>User Sign In</h2>
              <p style={{ color: 'rgba(255,255,255,.75)', fontSize: '0.75rem', marginTop: 2 }}>
                Authorised personnel only. All access is logged.
              </p>
            </div>
            <div style={{ padding: 24 }}>
              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: 16 }}>
                  <label style={labelStyle}>
                    Email Address <span style={{ color: '#B91C1C' }}>*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@esic.in"
                    required
                    autoFocus
                    style={inputStyle}
                  />
                </div>
                <div style={{ marginBottom: 20, position: 'relative' }}>
                  <label style={labelStyle}>
                    Password <span style={{ color: '#B91C1C' }}>*</span>
                  </label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    style={{
                      position: 'absolute',
                      right: 12,
                      bottom: 11,
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                    }}
                  >
                    {showPw ? 'Hide' : 'Show'}
                  </button>
                </div>

                {error && (
                  <div
                    style={{
                      marginBottom: 16,
                      padding: '10px 12px',
                      background: 'var(--danger-pale)',
                      border: '1px solid #FCA5A5',
                      borderRadius: 'var(--r-sm)',
                      color: 'var(--danger)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                    }}
                  >
                    ⚠ {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: 12,
                    borderRadius: 'var(--r-sm)',
                    background: loading ? '#93C5FD' : 'var(--esic-blue)',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    letterSpacing: '.01em',
                    boxShadow: '0 3px 12px rgba(26,60,110,.25)',
                    cursor: loading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {loading ? 'Signing in…' : 'Sign In →'}
                </button>
              </form>

              <div style={{ marginTop: 14, textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                New visitor / patient?{' '}
                <Link to="/register" style={{ color: 'var(--esic-blue)', fontWeight: 700 }}>
                  Register here
                </Link>
              </div>
            </div>
          </div>

          {/* Quick Login — always visible so users can sign in on the live site */}
          <div
            style={{
              marginTop: 20,
              background: '#fff',
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--border)',
              padding: '16px 20px',
              boxShadow: 'var(--shadow-xs)',
            }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '.08em',
                marginBottom: 10,
              }}
            >
              Quick Login — Click to fill credentials
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[
                { role: 'Admin',   email: 'admin@esic.in',   password: 'admin123',   color: '#991B1B', bg: '#FEE2E2' },
                { role: 'Driver',  email: 'driver@esic.in',  password: 'driver123',  color: '#92400E', bg: '#FEF3C7' },
                { role: 'Staff',   email: 'staff@esic.in',   password: 'staff123',   color: '#065F46', bg: '#D1FAE5' },
                { role: 'Patient', email: 'patient@esic.in', password: 'patient123', color: '#1E40AF', bg: '#DBEAFE' },
              ].map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                  style={{
                    padding: '9px 12px',
                    border: `1px solid ${acc.color}25`,
                    borderLeft: `3px solid ${acc.color}`,
                    borderRadius: 'var(--r-sm)',
                    background: acc.bg,
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', color: acc.color }}>{acc.role}</div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 1 }}>{acc.email}</div>
                </button>
              ))}
            </div>
          </div>

          {DEMO_AUTH_ENABLED && (
            <div
              style={{
                marginTop: 20,
                background: '#fff',
                borderRadius: 'var(--r-md)',
                border: '1px solid var(--border)',
                padding: '16px 20px',
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '.08em',
                  marginBottom: 10,
                }}
              >
                Demo Access — Click to Auto-Fill
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                    }}
                    style={{
                      padding: '9px 12px',
                      border: `1px solid ${acc.color}25`,
                      borderLeft: `3px solid ${acc.color}`,
                      borderRadius: 'var(--r-sm)',
                      background: acc.bg,
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: acc.color }}>{acc.label}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 1 }}>{acc.email}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p style={{ textAlign: 'center', marginTop: 16, fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            {HELPLINE ? <>Helpline: {HELPLINE} &nbsp;|&nbsp; </> : null}
            esic.gov.in &nbsp;|&nbsp; Kalaburagi Campus Navigation v1.0
          </p>
        </div>
      </div>
    </div>
  );
}
