'use client';

import React, { useEffect, useRef, useState } from 'react';
import { retailerSession, sendLoginCode, signInWithCode, useSignedInStaff } from '../lib/session';

/** Texts a new login code when a service asks for one, then the request is sent again. */
export function StepUpPrompt() {
  const { phone } = useSignedInStaff();
  const [open, setOpen] = useState(false);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const answer = useRef<(confirmed: boolean) => void>(() => {});

  useEffect(() => {
    retailerSession.onStepUp(
      () =>
        new Promise((resolve) => {
          answer.current = resolve;
          setOtp('');
          setError('');
          setOpen(true);
          sendLoginCode(phone).catch((err) => setError(err.message));
        })
    );
    return () => retailerSession.onStepUp(null);
  }, [phone]);

  if (!open) return null;

  const close = (confirmed: boolean) => {
    setOpen(false);
    answer.current(confirmed);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError('');
    try {
      await signInWithCode(phone, otp);
      close(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-labelledby="step-up-title"
        className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl border border-gray-200 space-y-4"
      >
        <h2 id="step-up-title" className="text-lg font-bold text-gray-900">
          Confirm it is you
        </h2>
        <p className="text-sm text-gray-600">Enter the code we sent to {phone}.</p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <input
          type="text"
          aria-label="Login code"
          value={otp}
          onChange={(e) => setOtp(e.target.value.trim())}
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          autoFocus
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-center font-mono tracking-widest focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        />
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => close(false)}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={checking}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {checking ? 'Checking...' : 'Confirm'}
          </button>
        </div>
      </form>
    </div>
  );
}
