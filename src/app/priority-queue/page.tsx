'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Info,
  ListChecks,
  PauseCircle,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  RiskStatusBadge,
  ServiceBadge,
  StageBadge,
} from '@/components/StatusBadge';
import { OrderDetailDrawer } from '@/components/OrderDetailDrawer';
import type {
  HeldQueueItem,
  PrioritizedOrder,
  PriorityQueueResult,
} from '@/lib/domain/priority';

export default function PriorityQueuePage() {
  const [queue, setQueue] = useState<PriorityQueueResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/priority-queue');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load priority queue.');
      }
      setQueue(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load priority queue.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/priority-queue')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load priority queue.');
        }
        return data;
      })
      .then((data) => {
        if (active) {
          setQueue(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load priority queue.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-slate-800" />
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Today&apos;s Priority Queue
              </h1>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Top 10 actionable orders ranked by SLA urgency, customer
              needed-by dates, and stage stagnation.
            </p>
          </div>
          <button
            type="button"
            onClick={loadQueue}
            disabled={loading}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>

        {/* Decision-Support Notice */}
        <section className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-950">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 shrink-0 text-indigo-600 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-semibold">
                Decision-Support Tool — Not an Automatic Decision-Maker
              </p>
              <p className="text-xs text-indigo-900 leading-relaxed">
                This queue recommends which open orders to review first based on
                transparent scoring rules. Operations staff should apply
                contextual judgment (e.g., VIP escalations, external agency
                closures, or bundled family applications) before acting.
                Delivered orders are excluded, and On-Hold orders are separated
                below so normal processing actions are never suggested for
                blocked orders.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-medium text-indigo-900">
                <span className="rounded bg-white/80 px-2 py-0.5 border border-indigo-200">
                  Late: +100 (+15/day overdue)
                </span>
                <span className="rounded bg-white/80 px-2 py-0.5 border border-indigo-200">
                  Due Today: +80
                </span>
                <span className="rounded bg-white/80 px-2 py-0.5 border border-indigo-200">
                  Due ≤2 Working Days: +50 to +60
                </span>
                <span className="rounded bg-white/80 px-2 py-0.5 border border-indigo-200">
                  Needed-By Approaching: +15 to +40
                </span>
                <span className="rounded bg-white/80 px-2 py-0.5 border border-indigo-200">
                  Stage Stagnation (≥3d / ≥5d): +10 / +20
                </span>
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Recommended Top 10 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Recommended Top 10 Actionable Orders
            </h2>
            {queue && (
              <span className="text-xs text-slate-500">
                {queue.recommendedOrders.length} active prioritized (out of{' '}
                {queue.totalOpenOrders} open orders)
              </span>
            )}
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Calculating priority scores...
            </div>
          ) : queue && queue.recommendedOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No active actionable orders in the queue.
            </div>
          ) : (
            <div className="space-y-3">
              {queue?.recommendedOrders.map((item: PrioritizedOrder) => (
                <div
                  key={item.order.id}
                  onClick={() => setSelectedRef(item.order.reference)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50/50"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-mono text-sm font-semibold text-white">
                        #{item.rank}
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {item.order.reference}
                          </span>
                          <span className="text-sm font-medium text-slate-800">
                            {item.order.customerName}
                          </span>
                          <ServiceBadge service={item.order.service} />
                          <StageBadge stage={item.order.stage} />
                          <RiskStatusBadge status={item.order.status} />
                        </div>

                        <p className="text-xs text-slate-600">
                          <span className="font-medium text-slate-700">
                            Why prioritized:
                          </span>{' '}
                          {item.reasons.join(' • ')}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {item.scoreBreakdown.map((factor, idx) => (
                            <span
                              key={idx}
                              className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600"
                            >
                              {factor.label}: +{factor.points}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                      <div className="text-left lg:text-right">
                        <div className="text-[11px] uppercase tracking-wider text-slate-400">
                          Priority Score
                        </div>
                        <div className="font-mono text-xl font-bold text-slate-900">
                          {item.score}
                        </div>
                      </div>

                      <div className="text-right space-y-1">
                        <div className="text-xs font-mono text-slate-600">
                          Due: <strong>{item.order.dueDate}</strong>
                        </div>
                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-900/5 px-2.5 py-1 text-xs font-medium text-slate-800">
                          <span>{item.suggestedNextAction}</span>
                          <ArrowRight className="h-3 w-3" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* On-Hold Orders Separated */}
        {queue && queue.heldOrders.length > 0 && (
          <section className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <PauseCircle className="h-4 w-4 text-orange-600" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                On-Hold Orders (Excluded from Normal Processing)
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {queue.heldOrders.map((held: HeldQueueItem) => (
                <div
                  key={held.order.id}
                  onClick={() => setSelectedRef(held.order.reference)}
                  className="cursor-pointer rounded-xl border border-orange-200 bg-orange-50/40 p-4 hover:bg-orange-50/80 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {held.order.reference}
                      </span>
                      <span className="text-sm font-medium text-slate-800">
                        {held.order.customerName}
                      </span>
                      {held.order.dataQualityWarning && (
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      )}
                    </div>
                    <RiskStatusBadge status={held.order.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-700">{held.reason}</p>
                  <p className="mt-1 text-xs font-medium text-orange-900">
                    Suggested: {held.suggestedNextAction}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    SLA Due Date: {held.order.dueDate}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <OrderDetailDrawer
        key={selectedRef ?? 'none'}
        reference={selectedRef}
        onClose={() => setSelectedRef(null)}
        onOrderUpdated={loadQueue}
      />
    </AppShell>
  );
}
