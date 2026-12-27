'use client';

import React, { useEffect, useState } from 'react';
import { errorMessage } from '@zippyra/auth';
import { adminSession } from '../lib/session';

interface AuditAction {
  id: string;
  actor_name?: string;
  action_type: string;
  source_service: string;
  created_at: string;
}

async function load(path: string) {
  const res = await adminSession.fetch(path);
  if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
  return res.json();
}

export default function DashboardOverview() {
  // null: not loaded, or the service did not answer.
  const [totalStores, setTotalStores] = useState<number | null>(null);
  const [activeStores, setActiveStores] = useState<number | null>(null);
  const [totalChains, setTotalChains] = useState<number | null>(null);
  const [activity, setActivity] = useState<AuditAction[] | null>(null);
  const [activityError, setActivityError] = useState('');

  useEffect(() => {
    load('/v1/admin-store/stores?page_size=1').then((data) => setTotalStores(data.total ?? 0)).catch(() => {});
    load('/v1/admin-store/stores?page_size=1&status=ACTIVE').then((data) => setActiveStores(data.total ?? 0)).catch(() => {});
    load('/v1/admin-store/chains').then((data) => setTotalChains((data.chains || []).length)).catch(() => {});
    load('/v1/audit/actions?page=1&page_size=6')
      .then((data) => setActivity(data.actions || []))
      .catch((err) => setActivityError(err.message));
  }, []);

  const metricCards = [
    { label: 'Total Stores', value: totalStores, icon: '🏪', accent: '#6366f1' },
    { label: 'Active Stores', value: activeStores, icon: '✅', accent: '#22c55e' },
    { label: 'Chains', value: totalChains, icon: '🔗', accent: '#a855f7' },
  ];

  const activityNote = activityError
    ? `Could not load the audit log: ${activityError}`
    : activity === null
      ? 'Loading...'
      : activity.length === 0
        ? 'No activity yet.'
        : '';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Platform Overview</h1>
          <p>Stores, chains and the latest administrative actions</p>
        </div>
      </div>

      <div className="metric-grid">
        {metricCards.map((m) => (
          <div key={m.label} className="card metric-card" style={{ '--accent': m.accent } as React.CSSProperties}>
            <div className="metric-value">{m.value ?? '—'}</div>
            <div className="metric-label">{m.label}</div>
            <div className="metric-icon" style={{ background: `${m.accent}15`, fontSize: '1.25rem' }}>
              {m.icon}
            </div>
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--color-border)' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Recent Activity</h2>
        </div>
        {activityNote && (
          <p style={{ padding: '1.25rem 1.5rem', color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>{activityNote}</p>
        )}
        {activity?.map((item) => (
          <div key={item.id} style={{ display: 'flex', gap: '0.75rem', padding: '0.875rem 1.5rem', borderBottom: '1px solid rgba(51,65,85,0.5)', fontSize: '0.875rem' }}>
            <span style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', minWidth: 120, paddingTop: 2 }}>
              {new Date(item.created_at).toLocaleString('en-IN')}
            </span>
            <span style={{ fontWeight: 600 }}>{item.actor_name || item.source_service}</span>
            <span style={{ color: 'var(--color-text-muted)' }}>{item.action_type}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
