'use client';

import React, { useState, useEffect, useRef } from 'react';
import { errorMessage } from '@zippyra/auth';
import {
  RevenueTrendChart,
  FunnelChart,
  PeakHoursHeatmap,
  TopProductsTable,
  SalesPeriodData,
  FunnelStageItem,
  PeakHourCell,
  TopProductItem,
} from '@zippyra/ui';
import { retailerSession, useSignedInStaff } from '../../lib/session';

/** Loads one section on its own, so a slow or failing answer does not hold back the others. */
function useSection(
  url: string,
  show: (json: any) => void,
  setLoading: (loading: boolean) => void,
  setError: (error: string | null) => void
) {
  const latest = useRef({ show, setLoading, setError });

  useEffect(() => {
    latest.current = { show, setLoading, setError };
  });

  useEffect(() => {
    const { setLoading, setError } = latest.current;
    let active = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await retailerSession.fetch(url);
        if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
        const json = await res.json();
        if (active) latest.current.show(json);
      } catch (err: any) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [url]);
}

export default function RetailerAnalyticsPage() {
  // Date Range state at top (affects all sections)
  const defaultTo = new Date().toISOString().split('T')[0];
  const defaultFrom = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [dateFrom, setDateFrom] = useState<string>(defaultFrom);
  const [dateTo, setDateTo] = useState<string>(defaultTo);
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');

  // Independent Section States (slow queries for one section don't block others)
  const [salesData, setSalesData] = useState<SalesPeriodData[]>([]);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState<string | null>(null);

  const [funnelData, setFunnelData] = useState<FunnelStageItem[]>([]);
  const [funnelLoading, setFunnelLoading] = useState(true);
  const [funnelError, setFunnelError] = useState<string | null>(null);

  const [peakHoursData, setPeakHoursData] = useState<PeakHourCell[]>([]);
  const [peakHoursLoading, setPeakHoursLoading] = useState(true);
  const [peakHoursError, setPeakHoursError] = useState<string | null>(null);

  const [topProductsData, setTopProductsData] = useState<TopProductItem[]>([]);
  const [topProductsLoading, setTopProductsLoading] = useState(true);
  const [topProductsError, setTopProductsError] = useState<string | null>(null);

  const { store_id: storeId } = useSignedInStaff();

  // Section 1: Sales Trend (refetches on date range or granularity change)
  useSection(
    `/v1/analytics/sales?store_id=${storeId}&date_from=${dateFrom}&date_to=${dateTo}&granularity=${granularity}`,
    (json) =>
      setSalesData(
        (json.sales || []).map((item: any) => ({
          period: item.period,
          revenuePaise: item.revenue_paise || 0,
          orderCount: item.order_count || 0,
          discountPaise: item.discount_paise || 0,
        }))
      ),
    setSalesLoading,
    setSalesError
  );

  // Section 2: Conversion Funnel (refetches on date range change)
  useSection(
    `/v1/analytics/funnel?store_id=${storeId}&date_from=${dateFrom}&date_to=${dateTo}`,
    (json) =>
      setFunnelData(
        (json.stages || []).map((item: any) => ({
          stage: item.stage,
          sessionCount: item.session_count || 0,
          conversionFromPreviousPercent: item.conversion_from_previous_percent || 0,
        }))
      ),
    setFunnelLoading,
    setFunnelError
  );

  // Section 3: Peak Hours Heatmap (refetches independently)
  useSection(
    `/v1/analytics/peak-hours?store_id=${storeId}&weeks_lookback=4`,
    (json) =>
      setPeakHoursData(
        (json.grid || []).map((item: any) => ({
          dayOfWeek: item.day_of_week,
          hour: item.hour,
          avgTransactionsPerWeek: item.avg_transactions_per_week || 0,
          recommendedStaff: item.recommended_staff || 1,
        }))
      ),
    setPeakHoursLoading,
    setPeakHoursError
  );

  // Section 4: Top Products (refetches on date range change)
  useSection(
    `/v1/analytics/top-products?store_id=${storeId}&date_from=${dateFrom}&date_to=${dateTo}&limit=10`,
    (json) =>
      setTopProductsData(
        (json.products || []).map((item: any) => ({
          barcode: item.barcode,
          productName: item.product_name || 'Product ' + item.barcode,
          qty: item.qty_sold || 0,
          revenuePaise: item.total_revenue_paise || 0,
        }))
      ),
    setTopProductsLoading,
    setTopProductsError
  );

  return (
    <div className="space-y-8" data-testid="retailer-analytics-page">
      {/* Header & Date Range Picker */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Analytics & Insights</h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time store sales velocity, conversion funnels, peak staffing, and product performance
          </p>
        </div>

        {/* Global Date Range Controls */}
        <div className="flex flex-wrap items-center gap-3" data-testid="date-range-picker">
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <span className="text-xs font-semibold text-slate-400">From:</span>
            <input
              type="date"
              data-testid="date-from-input"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-xs text-slate-200 font-mono focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <span className="text-xs font-semibold text-slate-400">To:</span>
            <input
              type="date"
              data-testid="date-to-input"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-xs text-slate-200 font-mono focus:outline-none"
            />
          </div>
          <button
            data-testid="preset-30d-btn"
            onClick={() => {
              setDateTo(new Date().toISOString().split('T')[0]);
              setDateFrom(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          >
            Last 30 Days
          </button>
        </div>
      </div>

      {/* 4 Independent Sections */}

      {/* Section 1: Sales Trend Chart */}
      <section data-testid="section-sales-trend">
        {salesError ? (
          <div className="bg-rose-500/10 border border-rose-500/30 p-4 rounded-xl text-rose-300 text-xs">
            Failed to load revenue trends: {salesError}
          </div>
        ) : (
          <RevenueTrendChart
            data={salesData}
            granularity={granularity}
            onGranularityChange={(g) => setGranularity(g)}
            loading={salesLoading}
          />
        )}
      </section>

      {/* Section 2 & 4: Conversion Funnel and Top Products Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <section data-testid="section-funnel">
          {funnelError ? (
            <div className="bg-rose-500/10 border border-rose-500/30 p-4 rounded-xl text-rose-300 text-xs">
              Failed to load conversion funnel: {funnelError}
            </div>
          ) : (
            <FunnelChart stages={funnelData} loading={funnelLoading} />
          )}
        </section>

        <section data-testid="section-top-products">
          {topProductsError ? (
            <div className="bg-rose-500/10 border border-rose-500/30 p-4 rounded-xl text-rose-300 text-xs">
              Failed to load top products: {topProductsError}
            </div>
          ) : (
            <TopProductsTable products={topProductsData} loading={topProductsLoading} />
          )}
        </section>
      </div>

      {/* Section 3: Peak Hours Heatmap */}
      <section data-testid="section-peak-hours">
        {peakHoursError ? (
          <div className="bg-rose-500/10 border border-rose-500/30 p-4 rounded-xl text-rose-300 text-xs">
            Failed to load peak hours heatmap: {peakHoursError}
          </div>
        ) : (
          <PeakHoursHeatmap grid={peakHoursData} loading={peakHoursLoading} />
        )}
      </section>
    </div>
  );
}
