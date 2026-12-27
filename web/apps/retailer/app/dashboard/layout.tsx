'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Sidebar, TopNav, NavItem } from '@zippyra/ui';
import { StepUpPrompt } from '../components/StepUpPrompt';
import { retailerSession, StaffContext, type Staff } from '../lib/session';

const managersOnly = ['MANAGER'];

const navItems: NavItem[] = [
  { label: 'Overview', href: '/dashboard' },
  { label: 'Inventory', href: '/dashboard/inventory' },
  { label: 'Orders', href: '/dashboard/orders' },
  { label: 'Catalog', href: '/dashboard/catalog' },
  { label: 'Settings', href: '/dashboard/settings', allowedRoles: managersOnly },
  { label: 'Staff Management', href: '/dashboard/staff', allowedRoles: managersOnly },
  { label: 'Analytics', href: '/dashboard/analytics' },
  { label: 'Device Management', href: '/dashboard/devices' },
  { label: 'Offers & Rules', href: '/dashboard/offers', allowedRoles: managersOnly },
  { label: 'Coupons', href: '/dashboard/coupons', allowedRoles: managersOnly },
  { label: 'Privacy & DPDP', href: '/dashboard/privacy' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [staff, setStaff] = useState<Staff | null>(null);
  const [storeName, setStoreName] = useState('');

  useEffect(() => {
    const saved = retailerSession.user();
    if (saved) {
      setStaff(saved);
      return;
    }
    // The cookie can outlive the saved login, for example after clearing site data.
    retailerSession.clear();
    router.replace('/login');
  }, [router]);

  const storeId = staff?.store_id;
  useEffect(() => {
    if (!storeId) return;
    retailerSession
      .fetch(`/v1/store/${storeId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((store) => setStoreName(store?.name || ''))
      .catch(() => {});
  }, [storeId]);

  const page = navItems.find((item) => item.allowedRoles && pathname.startsWith(item.href));
  const refused = Boolean(staff && page && !page.allowedRoles!.includes(staff.role));
  useEffect(() => {
    if (refused) router.replace('/dashboard');
  }, [refused, router]);

  if (!staff || refused) return null;

  const handleLogout = async () => {
    await retailerSession.fetch('/v1/retailer-auth/logout', { method: 'POST' }).catch(() => null);
    retailerSession.clear();
    router.push('/login');
  };

  return (
    <StaffContext.Provider value={staff}>
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar
          items={navItems}
          currentPath={pathname}
          userRole={staff.role}
          onNavigate={(href) => router.push(href)}
        />
        <div className="flex-1 flex flex-col min-w-0">
          <TopNav
            staffName={staff.name}
            role={staff.role}
            storeName={storeName || `Store ${staff.store_id}`}
            onLogout={handleLogout}
          />
          <main className="p-8 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
      <StepUpPrompt />
    </StaffContext.Provider>
  );
}
