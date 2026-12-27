'use client';

import React, { useEffect, useState } from 'react';
import { errorMessage } from '@zippyra/auth';
import { GoogleSignInButton } from '../../components/GoogleSignInButton';
import { adminSession } from '../../lib/session';

const AUTH = '/v1/admin-auth';

// signIn: prove who you are with Google.
// setup:  first login, connect an authenticator app.
// verify: enter the code from the authenticator app.
type Step = 'signIn' | 'setup' | 'verify';

async function post(path: string, body: object, token?: string) {
  const res = await fetch(`${AUTH}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorMessage(res, `Sign-in failed (HTTP ${res.status})`));
  return res.json();
}

export default function LoginPage() {
  const [step, setStep] = useState<Step>('signIn');
  const [stepToken, setStepToken] = useState('');
  const [setupKey, setSetupKey] = useState({ uri: '', secret: '' });
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isLocal, setIsLocal] = useState(false);
  const [localEmail, setLocalEmail] = useState('');

  useEffect(() => {
    setIsLocal(['localhost', '127.0.0.1'].includes(window.location.hostname));
  }, []);

  const attempt = async (action: () => Promise<void>) => {
    setError('');
    setLoading(true);
    try {
      await action();
    } catch (err: any) {
      setError(err?.message || 'Could not reach the login service');
    } finally {
      setLoading(false);
    }
  };

  const signIn = (idToken: string) =>
    attempt(async () => {
      const data = await post('/login/google', { id_token: idToken });
      setCode('');
      if (data.setup_required) {
        const setup = await post('/totp/setup', {}, data.setup_token);
        setSetupKey({ uri: setup.otpauth_uri, secret: setup.secret_display });
        setStepToken(data.setup_token);
        setStep('setup');
      } else {
        setStepToken(data.verify_token);
        setStep('verify');
      }
    });

  const submitLocal = (e: React.FormEvent) => {
    e.preventDefault();
    const email = localEmail.trim().toLowerCase();
    signIn(`mock-google-token-${email}:local-${email}`);
  };

  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    attempt(async () => {
      const data = await post(step === 'setup' ? '/totp/confirm' : '/totp/verify', { code }, stepToken);
      adminSession.save(data.access_token, data.admin);
      window.location.assign('/dashboard');
    });
  };

  const startAgain = () => {
    setStep('signIn');
    setStepToken('');
    setCode('');
    setError('');
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)',
      padding: '1rem',
    }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div className="card" style={{ padding: '2.5rem' }}>
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div style={{
              width: 56, height: 56, margin: '0 auto 1rem',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
              borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, fontSize: 20, color: 'white',
            }}>Z</div>
            <h1 style={{
              fontSize: '1.5rem', fontWeight: 800,
              background: 'linear-gradient(135deg, #f1f5f9, #cbd5e1)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>Admin Console</h1>
            <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
              Zippyra Internal Operations
            </p>
          </div>

          {error && (
            <div role="alert" style={{
              padding: '0.75rem 1rem', marginBottom: '1rem', borderRadius: '0.5rem',
              background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
              color: '#fca5a5', fontSize: '0.8125rem',
            }}>{error}</div>
          )}

          {step === 'signIn' && (
            <>
              <GoogleSignInButton onToken={signIn} />
              {isLocal && (
                <form onSubmit={submitLocal} style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--color-border)' }}>
                  <label className="input-label" htmlFor="local-email">Local development: work email</label>
                  <input
                    id="local-email"
                    className="input"
                    type="email"
                    placeholder="you@zippyra.com"
                    value={localEmail}
                    onChange={(e) => setLocalEmail(e.target.value)}
                    required
                  />
                  <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', margin: '0.5rem 0 1rem' }}>
                    Skips Google. Works only while the services run in local development mode.
                  </p>
                  <button className="btn btn-secondary" type="submit" disabled={loading}
                    style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}>
                    {loading ? <span className="spinner" /> : 'Continue without Google'}
                  </button>
                </form>
              )}
            </>
          )}

          {step !== 'signIn' && (
            <form onSubmit={submitCode}>
              {step === 'setup' && (
                <div style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>
                  <p style={{ marginBottom: '0.75rem' }}>
                    First login: add this key to an authenticator app such as Google Authenticator
                    (choose &quot;Enter a setup key&quot;, time based).
                  </p>
                  <code data-testid="totp-secret" style={{
                    display: 'block', padding: '0.75rem', marginBottom: '0.75rem', borderRadius: '0.5rem',
                    background: 'var(--color-surface)', border: '1px solid var(--color-border)',
                    color: '#a5b4fc', wordBreak: 'break-all', textAlign: 'center',
                  }}>{setupKey.secret}</code>
                  <a href={setupKey.uri} style={{ color: '#a5b4fc' }}>On this phone? Open the authenticator app</a>
                </div>
              )}
              <div style={{ marginBottom: '1.5rem' }}>
                <label className="input-label" htmlFor="totp-code">6-digit code from your authenticator app</label>
                <input
                  id="totp-code"
                  className="input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  autoFocus
                  style={{ letterSpacing: '0.5em', textAlign: 'center', fontSize: '1.5rem', fontWeight: 700 }}
                />
              </div>
              <button className="btn btn-primary" type="submit" disabled={loading || code.length !== 6}
                style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}>
                {loading ? <span className="spinner" /> : 'Verify & Sign In'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={startAgain}
                style={{ width: '100%', justifyContent: 'center', marginTop: '0.75rem' }}>
                ← Use another account
              </button>
            </form>
          )}

          <div style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.75rem', color: '#94a3b8' }}>
            Lost access to your phone or authenticator? <br />
            Contact your Lead Platform Administrator to request a credential reset.
          </div>
        </div>
      </div>
    </div>
  );
}
