'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { StepUpPrompt } from '../components/StepUpPrompt';
import { adminSession, type AdminUser } from '../lib/session';

const navSections = [
  {
    label: 'Platform',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: '📊' },
      { label: 'Chains', href: '/dashboard/chains', icon: '🔗' },
      { label: 'Stores', href: '/dashboard/stores', icon: '🏪' },
      { label: 'Products', href: '/dashboard/products', icon: '📦' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Users', href: '/dashboard/users', icon: '👤' },
      { label: 'Audit Log', href: '/dashboard/audit', icon: '📋' },
      { label: 'Privacy & DPDP', href: '/dashboard/privacy', icon: '🔒' },
      { label: 'System', href: '/dashboard/system', icon: '⚙️' },
    ],
  },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [admin, setAdmin] = useState<AdminUser | null>(null);

  useEffect(() => {
    const saved = adminSession.user();
    setAdmin(saved);
    if (!saved) {
      // The cookie can outlive the saved login, for example after clearing site data.
      adminSession.clear();
      router.replace('/login');
    }
  }, [router]);

  const handleLogout = async () => {
    await adminSession.fetch('/v1/admin-auth/logout', { method: 'POST' }).catch(() => null);
    adminSession.clear();
    router.push('/login');
  };

  const displayName = admin?.name || admin?.email || 'Admin';
  const initials = displayName.split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('');

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon">Z</div>
          <div>
            <h1>Zippyra</h1>
            <span>Admin Console</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navSections.map((section) => (
            <React.Fragment key={section.label}>
              <div className="sidebar-section-label">{section.label}</div>
              {section.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href)) ? 'active' : ''}
                >
                  <span className="icon">{item.icon}</span>
                  {item.label}
                </Link>
              ))}
            </React.Fragment>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="btn btn-secondary btn-sm" onClick={handleLogout} style={{ width: '100%', justifyContent: 'center' }}>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="main-content">
        <header className="topnav">
          <div className="topnav-left" />
          <div className="topnav-right">
            <span style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
              {displayName}{admin ? ` (${admin.role.replace('_', ' ').toLowerCase()})` : ''}
            </span>
            <div className="topnav-avatar">{initials}</div>
          </div>
        </header>

        <div className="page-content">
          {children}
        </div>
      </div>
      <StepUpPrompt />
    </div>
  );
}
