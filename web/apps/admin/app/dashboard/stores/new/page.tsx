'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { errorMessage } from '@zippyra/auth';
import { adminSession } from '../../../lib/session';

type WizardStep = 'basics' | 'location' | 'hours' | 'payment' | 'review';

const STEPS: { key: WizardStep; label: string }[] = [
  { key: 'basics', label: 'Basic Info' },
  { key: 'location', label: 'Location & Geofence' },
  { key: 'hours', label: 'Operating Hours' },
  { key: 'payment', label: 'Payment Setup' },
  { key: 'review', label: 'Review & Create' },
];

interface Chain {
  id: string;
  name: string;
  status: string;
}

interface StoreForm {
  name: string;
  chain_id: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  lat: string;
  lng: string;
  geofence_radius: string;
  opening_time: string;
  closing_time: string;
  capacity_max: string;
  razorpay_account_id: string;
}

const initialForm: StoreForm = {
  name: '', chain_id: '', address: '', city: '', state: '', pincode: '',
  lat: '', lng: '', geofence_radius: '500', opening_time: '08:00', closing_time: '22:00',
  capacity_max: '50', razorpay_account_id: '',
};

export default function NewStorePage() {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>('basics');
  const [form, setForm] = useState<StoreForm>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [chains, setChains] = useState<Chain[]>([]);

  useEffect(() => {
    adminSession
      .fetch('/v1/admin-store/chains')
      .then(async (res) => {
        if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
        const data = await res.json();
        setChains((data.chains || []).filter((chain: Chain) => chain.status === 'ACTIVE'));
      })
      .catch((err) => setError(`Could not load chains: ${err.message}`));
  }, []);

  const stepIndex = STEPS.findIndex(s => s.key === step);
  const update = (field: keyof StoreForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [field]: e.target.value }));

  const missing = {
    basics: !form.name.trim() || !form.chain_id ? 'Enter a store name and choose its chain.' : '',
    location:
      !form.address.trim() || !form.city.trim() || !form.state.trim() || !form.pincode.trim() ||
      !Number.isFinite(parseFloat(form.lat)) || !Number.isFinite(parseFloat(form.lng))
        ? 'Enter the full address with latitude and longitude. Customers check in by location.'
        : '',
    hours: '',
    payment: '',
    review: '',
  }[step];

  const nextStep = () => {
    setError(missing);
    if (missing) return;
    const next = STEPS[stepIndex + 1];
    if (next) setStep(next.key);
  };
  const prevStep = () => {
    const prev = STEPS[stepIndex - 1];
    if (prev) setStep(prev.key);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await adminSession.fetch('/v1/admin-store/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          chain_id: form.chain_id,
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
          lat: parseFloat(form.lat),
          lng: parseFloat(form.lng),
          geofence_radius_meters: parseInt(form.geofence_radius, 10) || 500,
          opening_time: form.opening_time,
          closing_time: form.closing_time,
          timezone: 'Asia/Kolkata',
          capacity_max: parseInt(form.capacity_max, 10) || 50,
        }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
      const store = await res.json();
      if (form.razorpay_account_id.trim()) {
        const payment = await adminSession.fetch(`/v1/admin-store/stores/${store.id}/payment-setup`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ razorpay_account_id: form.razorpay_account_id.trim(), razorpay_kyc_status: 'PENDING' }),
        });
        if (!payment.ok) alert('The store was created, but its payment account was not saved. Add it from the store page.');
      }
      router.push(`/dashboard/stores/${store.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create store');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Onboard New Store</h1>
          <p>Multi-step wizard to create and configure a store</p>
        </div>
      </div>

      {/* Wizard Steps */}
      <div className="wizard-steps">
        {STEPS.map((s, i) => (
          <div
            key={s.key}
            className={`wizard-step ${s.key === step ? 'active' : ''} ${i < stepIndex ? 'completed' : ''}`}
            onClick={() => i <= stepIndex && setStep(s.key)}
          >
            <span className="step-num">{i < stepIndex ? '✓' : i + 1}</span>
            {s.label}
          </div>
        ))}
      </div>

      {error && (
        <div style={{
          padding: '0.75rem 1rem', marginBottom: '1rem', borderRadius: '0.5rem',
          background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
          color: '#fca5a5', fontSize: '0.8125rem',
        }}>{error}</div>
      )}

      <div className="card" style={{ maxWidth: 680 }}>
        {/* Step: Basics */}
        {step === 'basics' && (
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '1.5rem' }}>Basic Information</h2>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div>
                <label className="input-label">Store Name *</label>
                <input className="input" value={form.name} onChange={update('name')} placeholder="e.g. Reliance Fresh — Koramangala" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label className="input-label" htmlFor="store-chain">Chain *</label>
                  <select id="store-chain" className="select" value={form.chain_id} onChange={update('chain_id')}>
                    <option value="">Choose a chain</option>
                    {chains.map((chain) => <option key={chain.id} value={chain.id}>{chain.name}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step: Location */}
        {step === 'location' && (
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '1.5rem' }}>Location & Geofence</h2>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div>
                <label className="input-label">Full Address *</label>
                <input className="input" value={form.address} onChange={update('address')} placeholder="4th Block, Koramangala" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                <div><label className="input-label">City *</label><input className="input" value={form.city} onChange={update('city')} /></div>
                <div><label className="input-label">State *</label><input className="input" value={form.state} onChange={update('state')} /></div>
                <div><label className="input-label">PIN Code *</label><input className="input" value={form.pincode} onChange={update('pincode')} maxLength={6} /></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                <div><label className="input-label">Latitude *</label><input className="input" value={form.lat} onChange={update('lat')} placeholder="12.9352" /></div>
                <div><label className="input-label">Longitude *</label><input className="input" value={form.lng} onChange={update('lng')} placeholder="77.6245" /></div>
                <div><label className="input-label">Geofence Radius (m)</label><input className="input" type="number" value={form.geofence_radius} onChange={update('geofence_radius')} /></div>
              </div>
              <div className="map-container">🗺 Map preview — requires Google Maps API key</div>
            </div>
          </div>
        )}

        {/* Step: Hours */}
        {step === 'hours' && (
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '1.5rem' }}>Operating Hours & Capacity</h2>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><label className="input-label">Opening Time</label><input className="input" type="time" value={form.opening_time} onChange={update('opening_time')} /></div>
                <div><label className="input-label">Closing Time</label><input className="input" type="time" value={form.closing_time} onChange={update('closing_time')} /></div>
              </div>
              <div>
                <label className="input-label">Customers at the same time</label>
                <input className="input" type="number" value={form.capacity_max} onChange={update('capacity_max')} />
                <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                  New customers wait once this many are shopping in the store
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Step: Payment */}
        {step === 'payment' && (
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '1.5rem' }}>Payment Configuration</h2>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div>
                <label className="input-label">Razorpay Sub-Merchant Account ID</label>
                <input className="input" value={form.razorpay_account_id} onChange={update('razorpay_account_id')} placeholder="acc_XXXXXXXXXXXXXX" />
                <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                  Leave blank to configure later.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Step: Review */}
        {step === 'review' && (
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '1.5rem' }}>Review & Create</h2>
            <div className="json-viewer">
              {JSON.stringify({
                name: form.name, chain: chains.find((chain) => chain.id === form.chain_id)?.name, city: form.city, state: form.state,
                geofence_radius: `${form.geofence_radius}m`, hours: `${form.opening_time} – ${form.closing_time}`,
                capacity: form.capacity_max, razorpay: form.razorpay_account_id || 'Not configured',
              }, null, 2)}
            </div>
          </div>
        )}

        {/* Navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--color-border)' }}>
          {stepIndex > 0 ? (
            <button className="btn btn-secondary" onClick={prevStep}>← Back</button>
          ) : <div />}
          {step === 'review' ? (
            <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
              {submitting ? <span className="spinner" /> : 'Create Store →'}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={nextStep}>Continue →</button>
          )}
        </div>
      </div>
    </div>
  );
}
