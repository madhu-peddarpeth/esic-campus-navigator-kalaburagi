import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserProfile } from '../data/campusData';
import { useIsMobile } from '../hooks/useIsMobile';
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
  fontSize: '15px',
  outline: 'none',
  background: 'var(--surface-2)',
  color: 'var(--text-primary)',
};

export default function RegisterPage() {
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
    role: 'visitor' as 'visitor' | 'patient',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  function setField<K extends keyof typeof form>(field: K) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await api.post<{ user: UserProfile; token: string }>('/auth/register', {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: form.role,
      });
      login(data.user, data.token);
      navigate('/map');
    } catch (err) {
      const apiErr = err as Error & { status?: number };
      if (import.meta.env.VITE_ENABLE_DEMO_AUTH === 'true' && !apiErr.status) {
        login(
          {
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            role: form.role,
          },
          `local-user-${Date.now()}`
        );
        navigate('/map');
      } else {
        setError(
          apiErr.status
            ? apiErr.message || 'Registration failed. Please check your details.'
            : 'Unable to reach registration server. Please try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          background: 'var(--esic-blue)',
          borderBottom: '3px solid var(--esic-gold)',
          padding: '7px 2rem',
        }}
      >
        <span style={{ color: 'rgba(255,255,255,.92)', fontSize: '0.72rem' }}>
          ESIC — Ministry of Labour &amp; Employment, Government of India
        </span>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 1rem',
        }}
      >
        <div style={{ width: '100%', maxWidth: 500 }}>
          <div style={{ textAlign: 'center', marginBottom: 22 }}>
            <h1 className="font-display" style={{ fontWeight: 800, fontSize: '1.45rem', color: 'var(--navy)' }}>
              Create Account
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: 4 }}>
              ESIC Campus Navigator · Kalaburagi
            </p>
          </div>

          <div
            style={{
              background: '#fff',
              borderRadius: 'var(--r-lg)',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border)',
              overflow: 'hidden',
            }}
          >
            <div style={{ background: 'var(--esic-blue)', padding: '14px 24px' }}>
              <h2 style={{ color: '#fff', fontWeight: 700, fontSize: '0.96rem' }}>
                New User Registration
              </h2>
              <p style={{ color: 'rgba(255,255,255,.75)', fontSize: '0.74rem', marginTop: 2 }}>
                All fields marked * are mandatory
              </p>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: 24 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                  gap: 14,
                  marginBottom: 14,
                }}
              >
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelStyle}>
                    Full Name <span style={{ color: '#B91C1C' }}>*</span>
                  </label>
                  <input value={form.name} onChange={setField('name')} placeholder="As per official records" required style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>
                    Email Address <span style={{ color: '#B91C1C' }}>*</span>
                  </label>
                  <input type="email" value={form.email} onChange={setField('email')} placeholder="email@example.com" required style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Mobile Number</label>
                  <input type="tel" value={form.phone} onChange={setField('phone')} placeholder="+91 XXXXXXXXXX" style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>
                    Password <span style={{ color: '#B91C1C' }}>*</span>
                  </label>
                  <input type="password" value={form.password} onChange={setField('password')} placeholder="Min 6 characters" required style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>
                    Confirm Password <span style={{ color: '#B91C1C' }}>*</span>
                  </label>
                  <input type="password" value={form.confirm} onChange={setField('confirm')} placeholder="Re-enter password" required style={inputStyle} />
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={labelStyle}>
                  Registering as <span style={{ color: '#B91C1C' }}>*</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
                  {(
                    [
                      ['visitor', 'Visitor / Guest'],
                      ['patient', 'Patient'],
                    ] as const
                  ).map(([value, label]) => (
                    <label
                      key={value}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 9,
                        padding: '10px 12px',
                        border: `1.5px solid ${form.role === value ? 'var(--esic-blue)' : 'var(--border)'}`,
                        borderRadius: 'var(--r-sm)',
                        cursor: 'pointer',
                        background: form.role === value ? 'var(--primary-pale)' : '#fff',
                      }}
                    >
                      <input
                        type="radio"
                        value={value}
                        checked={form.role === value}
                        onChange={setField('role')}
                        style={{ accentColor: 'var(--esic-blue)' }}
                      />
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: '0.85rem',
                          color: form.role === value ? 'var(--esic-blue)' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {error && (
                <div
                  style={{
                    marginBottom: 14,
                    padding: '10px 12px',
                    background: 'var(--danger-pale)',
                    border: '1px solid #FCA5A5',
                    borderRadius: 'var(--r-sm)',
                    color: 'var(--danger)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: 12,
                  background: loading ? '#93C5FD' : 'var(--esic-blue)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 'var(--r-sm)',
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                {loading ? 'Creating account...' : 'Register'}
              </button>

              <p style={{ textAlign: 'center', marginTop: 12, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Already registered?{' '}
                <Link to="/login" style={{ color: 'var(--esic-blue)', fontWeight: 700 }}>
                  Sign in
                </Link>
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
