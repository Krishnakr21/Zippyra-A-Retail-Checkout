'use client';

import React, { useState } from 'react';
import {
  RevenueTrendChart,
  FunnelChart,
  SalesPeriodData,
  FunnelStageItem,
} from '@zippyra/ui';
import { LoadError } from '../../components/LoadError';
import { useChainData } from '../../lib/useChainData';

interface StoreBreakdownItem {
  store_id: string;
  store_name?: string;
  revenue_paise: number;
  order_count: number;
}

export default function HQAnalyticsPage() {
  const defaultTo = new Date().toISOString().split('T')[0];
  const defaultFrom = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [dateFrom, setDateFrom] = useState<string>(defaultFrom);
  const [dateTo, setDateTo] = useState<string>(defaultTo);
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');

  // Selected store for drill-down view (null = chain-wide summary view)
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);

  const range = `date_from=${dateFrom}&date_to=${dateTo}`;

  const sales = useChainData<SalesPeriodData[]>(
    `/v1/chain-hq/analytics/sales?${range}&granularity=${granularity}${selectedStoreId ? `&store_id=${selectedStoreId}` : ''}`,
    (json) =>
      (Array.isArray(json) ? json : json.data || []).map((item: any) => ({
        period: item.period,
        revenuePaise: item.revenue_paise || 0,
        orderCount: item.order_count || 0,
        discountPaise: item.discount_paise || 0,
      })),
    []
  );

  const breakdown = useChainData<StoreBreakdownItem[]>(
    `/v1/chain-hq/analytics/chain-summary?${range}`,
    (json) => json.by_store || [],
    []
  );

  // Only loaded once a store is selected
  const funnel = useChainData<FunnelStageItem[]>(
    selectedStoreId ? `/v1/analytics/funnel?store_id=${selectedStoreId}&${range}` : null,
    (json) =>
      (Array.isArray(json) ? json : json.stages || []).map((item: any) => ({
        stage: item.stage,
        sessionCount: item.session_count || 0,
        conversionFromPreviousPercent: item.conversion_from_previous_percent || 0,
      })),
    []
  );

  return (
    <div className="space-y-8" data-testid="hq-analytics-page">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Cross-Store Sales Analytics</h1>
          <p className="text-xs text-slate-400 mt-1">
            {selectedStoreId
              ? `Filtered drill-down for Store ID: ${selectedStoreId}`
              : 'Multi-store aggregate revenue trends and performance breakdowns across your chain'}
          </p>
        </div>

        {/* Global Date Range & Reset Filters */}
        <div className="flex flex-wrap items-center gap-3">
          {selectedStoreId && (
            <button
              data-testid="reset-store-filter-btn"
              onClick={() => setSelectedStoreId(null)}
              className="px-3 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
            >
              ← Back to Chain View
            </button>
          )}

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <span className="text-xs font-semibold text-slate-400">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-xs text-slate-200 font-mono focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <span className="text-xs font-semibold text-slate-400">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-xs text-slate-200 font-mono focus:outline-none"
            />
          </div>
        </div>
      </div>

      <LoadError message={sales.error || breakdown.error || funnel.error} />

      {/* Chain-wide Revenue Trend */}
      <section data-testid="section-hq-revenue-trend">
        <RevenueTrendChart
          data={sales.data}
          granularity={granularity}
          onGranularityChange={(g) => setGranularity(g)}
          loading={sales.loading}
          title={selectedStoreId ? `Store Revenue Trend (${selectedStoreId})` : 'Chain Aggregate Revenue & Order Trends'}
        />
      </section>

      {/* Drill-down Funnel Chart (if store selected) */}
      {selectedStoreId && (
        <section data-testid="section-store-funnel-drilldown">
          <FunnelChart
            stages={funnel.data}
            loading={funnel.loading}
            title={`Store Conversion Funnel (${selectedStoreId})`}
          />
        </section>
      )}

      {/* Per-Store Revenue Breakdown Table */}
      <section data-testid="section-per-store-breakdown" className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div>
          <h3 className="text-lg font-bold text-white">Per-Store Revenue & Volume Breakdown</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Compare performance across all active retail outlets in the chain
          </p>
        </div>

        {breakdown.loading ? (
          <div className="h-48 flex items-center justify-center text-slate-400 text-sm">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500 mr-3" />
            Loading store breakdown...
          </div>
        ) : breakdown.data.length === 0 ? (
          <div className="h-32 flex items-center justify-center text-slate-500 text-sm border border-dashed border-slate-800 rounded-xl">
            No store metrics returned for selected date range.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm text-slate-200">
              <thead className="bg-slate-950 text-xs font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Store ID</th>
                  <th className="px-4 py-3">Store Name</th>
                  <th className="px-4 py-3 text-right">Order Count</th>
                  <th className="px-4 py-3 text-right">Total Revenue</th>
                  <th className="px-4 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 bg-slate-900/60">
                {breakdown.data.map((s) => (
                  <tr
                    key={s.store_id}
                    className={`hover:bg-slate-800/40 transition-colors ${
                      selectedStoreId === s.store_id ? 'bg-indigo-950/40 border-l-4 border-indigo-500' : ''
                    }`}
                    data-testid={`store-row-${s.store_id}`}
                  >
                    <td className="px-4 py-3.5 font-mono text-xs text-indigo-400 font-bold">
                      {s.store_id}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-white">
                      {s.store_name || `Store ${s.store_id}`}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-200">
                      {s.order_count.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-extrabold text-emerald-400">
                      ₹{(s.revenue_paise / 100).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        data-testid={`view-store-detail-btn-${s.store_id}`}
                        onClick={() => setSelectedStoreId(s.store_id)}
                        className="px-3 py-1 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition-colors"
                      >
                        View store detail →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
