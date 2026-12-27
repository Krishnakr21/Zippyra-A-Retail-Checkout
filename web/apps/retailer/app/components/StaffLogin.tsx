'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sendLoginCode, signInWithCode, signInWithPin } from '../lib/session';

const inputClass =
  'w-full px-3 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
const labelClass = 'block text-xs font-semibold text-slate-400 mb-1';
const buttonClass =
  'w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl transition-all shadow-lg shadow-indigo-600/30 disabled:opacity-50';

/** Signs store staff in with a texted code, or with the PIN they set earlier. */
export function StaffLogin() {
  const router = useRouter();
  const [mode, setMode] = useState<'OTP' | 'PIN'>('OTP');
  const [codeSent, setCodeSent] = useState(false);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const phoneNumber = phone.replace(/[\s-]/g, '');

  const submit = (action: () => Promise<void>) => async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await action();
    } catch (err: any) {
      setError(err?.message || 'Could not reach the login service');
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = submit(async () => {
    await sendLoginCode(phoneNumber);
    setOtp('');
    setCodeSent(true);
  });

  const handleVerifyCode = submit(async () => {
    await signInWithCode(phoneNumber, otp);
    router.push('/dashboard');
  });

  const handlePinLogin = submit(async () => {
    await signInWithPin(phoneNumber, pin);
    router.push('/dashboard');
  });

  const switchMode = (next: 'OTP' | 'PIN') => {
    setMode(next);
    setCodeSent(false);
    setError('');
  };

  const phoneField = (
    <div>
      <label htmlFor="identifier-input" className={labelClass}>
        Phone Number
      </label>
      <input
        type="tel"
        id="identifier-input"
        data-testid="identifier-input"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="+919876543210"
        autoComplete="tel"
        required
        autoFocus
        className={inputClass}
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center py-12 sm:px-6 lg:px-8 text-slate-100">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 font-extrabold text-2xl shadow-lg shadow-indigo-500/10">
          Z
        </div>
        <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white">Zippyra Retailer Dashboard</h2>
        <p className="mt-2 text-sm text-slate-400">Store Manager & Staff Operations Console</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-slate-900 border border-slate-800 py-8 px-4 shadow-2xl sm:rounded-2xl sm:px-10">
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl mb-6 border border-slate-800">
            {(['OTP', 'PIN'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => switchMode(option)}
                data-testid={`mode-${option.toLowerCase()}-btn`}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  mode === option ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                {option === 'OTP' ? 'Text Message Code' : 'Quick Staff PIN'}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              data-testid="login-error-banner"
              className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs"
            >
              {error}
            </div>
          )}

          {mode === 'PIN' ? (
            <form onSubmit={handlePinLogin} className="space-y-4">
              {phoneField}
              <div>
                <label htmlFor="pin-input" className={labelClass}>
                  Staff PIN
                </label>
                <input
                  type="password"
                  id="pin-input"
                  data-testid="pin-input"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  inputMode="numeric"
                  autoComplete="current-password"
                  required
                  className={`${inputClass} font-mono tracking-widest`}
                />
              </div>
              <button type="submit" disabled={loading} data-testid="pin-login-btn" className={buttonClass}>
                {loading ? 'Signing in...' : 'Sign In with Quick PIN'}
              </button>
            </form>
          ) : codeSent ? (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <p className="text-xs text-slate-400">We sent a code to {phoneNumber}.</p>
              <div>
                <label htmlFor="otp-input" className={labelClass}>
                  6-Digit Code
                </label>
                <input
                  type="text"
                  id="otp-input"
                  data-testid="otp-input"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.trim())}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  autoFocus
                  className={`${inputClass} font-mono text-center tracking-widest text-lg`}
                />
              </div>
              <button
                type="button"
                onClick={() => setCodeSent(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                ← Change number or send a new code
              </button>
              <button type="submit" disabled={loading} data-testid="verify-otp-btn" className={buttonClass}>
                {loading ? 'Checking...' : 'Verify & Enter Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSendCode} className="space-y-4">
              {phoneField}
              <button type="submit" disabled={loading} data-testid="send-otp-btn" className={buttonClass}>
                {loading ? 'Sending code...' : 'Send Login Code'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
