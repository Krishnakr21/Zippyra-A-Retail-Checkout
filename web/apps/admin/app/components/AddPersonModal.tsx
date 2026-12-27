'use client';

import React, { useState } from 'react';

interface AddPersonModalProps {
  title: string;
  hint: string;
  submitLabel: string;
  /** Creates the account. An error it throws is shown in the form. */
  onSubmit: (person: { name: string; phone: string }) => Promise<void>;
  onClose: () => void;
}

export function AddPersonModal({ title, hint, submitLabel, onSubmit, onClose }: AddPersonModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), phone: phone.replace(/[\s-]/g, '') });
    } catch (err: any) {
      setError(err?.message || 'Could not create the account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={title} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 40, padding: '1rem',
    }}>
      <div className="card" style={{ width: '100%', maxWidth: 440 }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem' }}>{title}</h2>
        <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>{hint}</p>
        {error && (
          <div role="alert" style={{ color: '#fca5a5', fontSize: '0.8125rem', marginBottom: '1rem' }}>{error}</div>
        )}
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gap: '1rem', marginBottom: '1.5rem' }}>
            <div>
              <label className="input-label" htmlFor="person-name">Full name</label>
              <input id="person-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="input-label" htmlFor="person-phone">Mobile number with country code</label>
              <input
                id="person-phone"
                className="input"
                type="tel"
                placeholder="+919876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
