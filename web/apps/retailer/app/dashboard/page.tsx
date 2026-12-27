'use client';

import React, { useEffect, useState } from 'react';
import { StatCard } from '@zippyra/ui';
import { useInventory, usePurchaseOrders } from '@zippyra/hooks';
import { retailerSession, useSignedInStaff } from '../lib/session';

type Figure = number | null;

const UNKNOWN = '—';

export default function DashboardPage() {
  const { store_id: storeId } = useSignedInStaff();
  const { getLowStockItems } = useInventory();
  const { getPurchaseOrders } = usePurchaseOrders();
  const [lowStockCount, setLowStockCount] = useState<Figure>(null);
  const [openPurchaseOrders, setOpenPurchaseOrders] = useState<Figure>(null);
  const [ordersToday, setOrdersToday] = useState<Figure>(null);
  const [salesTodayPaise, setSalesTodayPaise] = useState<Figure>(null);

  // A figure that cannot be loaded stays unknown.
  useEffect(() => {
    getLowStockItems(storeId)
      .then((res) => setLowStockCount(res.items.length))
      .catch(() => {});
    getPurchaseOrders(storeId, 'SUBMITTED')
      .then((res) => setOpenPurchaseOrders(res.items.length))
      .catch(() => {});

    const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
    retailerSession
      .fetch(`/v1/analytics/sales?store_id=${storeId}&date_from=${today}&date_to=${today}&granularity=day`)
      .then(async (res) => {
        if (!res.ok) return;
        const days: { order_count: number; revenue_paise: number }[] = (await res.json()).sales || [];
        setOrdersToday(days.reduce((sum, day) => sum + day.order_count, 0));
        setSalesTodayPaise(days.reduce((sum, day) => sum + day.revenue_paise, 0));
      })
      .catch(() => {});
    // The hooks return new functions on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard Overview</h1>
        <p className="text-sm text-gray-500 mt-1">Real-time status of store operations and inventory</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Low Stock Alerts"
          value={lowStockCount ?? UNKNOWN}
          subtitle="Items below reorder point"
        />
        <StatCard
          title="Open Purchase Orders"
          value={openPurchaseOrders ?? UNKNOWN}
          subtitle="Submitted and waiting for delivery"
        />
        <StatCard
          title="Today's Orders"
          value={ordersToday ?? UNKNOWN}
          subtitle="Orders processed today"
        />
        <StatCard
          title="Today's Sales"
          value={salesTodayPaise === null ? UNKNOWN : `₹${(salesTodayPaise / 100).toLocaleString('en-IN')}`}
          subtitle="Total of today's orders"
        />
      </div>

      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900 mb-2">Quick Navigation</h2>
        <p className="text-sm text-gray-500 mb-6">Access key operational features for your store</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <a
            href="/dashboard/inventory/low-stock"
            className="p-4 rounded-lg bg-blue-50 border border-blue-100 hover:bg-blue-100 transition-colors"
          >
            <h3 className="font-semibold text-blue-900">Low Stock Reorders</h3>
            <p className="text-xs text-blue-700 mt-1">Review items needing PO creation</p>
          </a>
          <a
            href="/dashboard/inventory/grn"
            className="p-4 rounded-lg bg-purple-50 border border-purple-100 hover:bg-purple-100 transition-colors"
          >
            <h3 className="font-semibold text-purple-900">GRN Receive & QC</h3>
            <p className="text-xs text-purple-700 mt-1">Process warehouse deliveries</p>
          </a>
          <a
            href="/dashboard/orders"
            className="p-4 rounded-lg bg-emerald-50 border border-emerald-100 hover:bg-emerald-100 transition-colors"
          >
            <h3 className="font-semibold text-emerald-900">Store Orders</h3>
            <p className="text-xs text-emerald-700 mt-1">View order history and return requests</p>
          </a>
        </div>
      </div>
    </div>
  );
}
