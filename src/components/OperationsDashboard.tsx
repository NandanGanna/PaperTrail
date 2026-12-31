'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  ListChecks,
  PauseCircle,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { OrderStage, ServiceType } from '@prisma/client';
import { OrderRiskStatus, STAGE_LABELS } from '@/lib/domain/constants';
import type { EnrichedOrder } from '@/lib/domain/orders';
import { RiskStatusBadge, ServiceBadge, StageBadge } from './StatusBadge';
import { OrderDetailDrawer } from './OrderDetailDrawer';
import { ConfirmDialog } from './ConfirmDialog';
import { useToast } from './ToastProvider';

interface DashboardStats {
  referenceDate: string;
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  lateOrders: number;
  atRiskOrders: number;
  onHoldOrders: number;
  dataQualityWarnings: number;
}

interface OrdersResponse {
  items: EnrichedOrder[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function OperationsDashboard() {
  const { addToast } = useToast();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [ordersData, setOrdersData] = useState<OrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState<ServiceType | 'ALL'>('ALL');
  const [stageFilter, setStageFilter] = useState<OrderStage | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<OrderRiskStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Selection & Quick Action
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [quickActionOrder, setQuickActionOrder] = useState<EnrichedOrder | null>(
    null
  );
  const [isQuickSubmitting, setIsQuickSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        sortBy: 'dueDate',
        sortOrder,
        page: String(page),
        limit: '10',
      });
      if (search.trim()) params.set('search', search.trim());
      if (serviceFilter !== 'ALL') params.set('service', serviceFilter);
      if (stageFilter !== 'ALL') params.set('stage', stageFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const [statsRes, ordersRes] = await Promise.all([
        fetch('/api/dashboard/stats'),
        fetch(`/api/orders?${params.toString()}`),
      ]);

      if (!statsRes.ok || !ordersRes.ok) {
        throw new Error('Failed to load operations dashboard data.');
      }

      const [statsJson, ordersJson] = await Promise.all([
        statsRes.json(),
        ordersRes.json(),
      ]);

      setStats(statsJson);
      setOrdersData(ordersJson);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [search, serviceFilter, stageFilter, statusFilter, sortOrder, page]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      sortBy: 'dueDate',
      sortOrder,
      page: String(page),
      limit: '10',
    });
    if (search.trim()) params.set('search', search.trim());
    if (serviceFilter !== 'ALL') params.set('service', serviceFilter);
    if (stageFilter !== 'ALL') params.set('stage', stageFilter);
    if (statusFilter !== 'ALL') params.set('status', statusFilter);

    Promise.all([
      fetch('/api/dashboard/stats'),
      fetch(`/api/orders?${params.toString()}`),
    ])
      .then(async ([statsRes, ordersRes]) => {
        if (!statsRes.ok || !ordersRes.ok) {
          throw new Error('Failed to load operations dashboard data.');
        }
        const [statsJson, ordersJson] = await Promise.all([
          statsRes.json(),
          ordersRes.json(),
        ]);
        if (active) {
          setStats(statsJson);
          setOrdersData(ordersJson);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load dashboard.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, serviceFilter, stageFilter, statusFilter, sortOrder, page]);

  const handleQuickAction = async () => {
    if (!quickActionOrder) return;
    setIsQuickSubmitting(true);
    try {
      const isUnhold = quickActionOrder.isOnHold;
      const url = isUnhold
        ? `/api/orders/${encodeURIComponent(quickActionOrder.reference)}/unhold`
        : `/api/orders/${encodeURIComponent(quickActionOrder.reference)}/stage`;

      const res = await fetch(url, {
        method: isUnhold ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedStage: quickActionOrder.stage,
          targetStage: isUnhold ? undefined : quickActionOrder.nextStage,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Action failed.');
      }

      addToast(
        isUnhold
          ? `${quickActionOrder.reference} removed from hold.`
          : `${quickActionOrder.reference} moved to ${
              STAGE_LABELS[data.stage as OrderStage]
            }.`,
        'success'
      );
      setQuickActionOrder(null);
      await loadData();
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Unable to update order.',
        'error'
      );
    } finally {
      setIsQuickSubmitting(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setServiceFilter('ALL');
    setStageFilter('ALL');
    setStatusFilter('ALL');
    setPage(1);
  };

  const statCards = [
    {
      label: 'Total Orders',
      value: stats?.totalOrders ?? '—',
      icon: FileCheck2,
      tone: 'text-slate-700 bg-slate-100',
    },
    {
      label: 'Active Orders',
      value: stats?.activeOrders ?? '—',
      icon: TrendingUp,
      tone: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Delivered Orders',
      value: stats?.deliveredOrders ?? '—',
      icon: FileCheck2,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Late Orders',
      value: stats?.lateOrders ?? '—',
      icon: ShieldAlert,
      tone: 'text-rose-700 bg-rose-50',
    },
    {
      label: 'At-Risk Orders',
      value: stats?.atRiskOrders ?? '—',
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Orders On Hold',
      value: stats?.onHoldOrders ?? '—',
      icon: PauseCircle,
      tone: 'text-orange-700 bg-orange-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor document processing SLAs, manage stages, and resolve holds.
          </p>
        </div>
        <Link
          href="/priority-queue"
          className="inline-flex items-center gap-2 self-start rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-slate-800 transition-colors"
        >
          <ListChecks className="h-4 w-4" />
          <span>Open Today&apos;s Priority Queue</span>
        </Link>
      </div>

      {/* Data Quality Banner */}
      {stats && stats.dataQualityWarnings > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-medium">
              Data-Quality Alert: {stats.dataQualityWarnings} legacy on-hold{' '}
              {stats.dataQualityWarnings === 1 ? 'order has' : 'orders have'} a
              missing hold reason.
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              Review flagged orders in the table below. All new hold actions
              require a mandatory reason.
            </p>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {card.label}
                </span>
                <span className={`rounded-md p-1.5 ${card.tone}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
                {card.value}
              </div>
            </div>
          );
        })}
      </section>

      {/* Filters & Search */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by reference (PT-1001) or customer name..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <select
            aria-label="Filter by service"
            value={serviceFilter}
            onChange={(e) => {
              setServiceFilter(e.target.value as ServiceType | 'ALL');
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="ALL">All Services</option>
            <option value="POLICE_CERT">Police Certificate</option>
            <option value="APOSTILLE">Apostille</option>
            <option value="FINGERPRINT">Fingerprinting</option>
          </select>

          <select
            aria-label="Filter by stage"
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value as OrderStage | 'ALL');
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="ALL">All Stages</option>
            <option value="RECEIVED">Received</option>
            <option value="DOCS_CHECKED">Docs Checked</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ISSUED">Issued</option>
            <option value="DELIVERED">Delivered</option>
            <option value="ON_HOLD">On Hold</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as OrderRiskStatus | 'ALL');
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="LATE">Late</option>
            <option value="AT_RISK">At Risk</option>
            <option value="ON_TRACK">On Track</option>
            <option value="DELIVERED">Delivered</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <span>
            Showing {ordersData?.items.length ?? 0} of {ordersData?.total ?? 0}{' '}
            orders
          </span>
          <div className="flex items-center gap-3">
            {(search ||
              serviceFilter !== 'ALL' ||
              stageFilter !== 'ALL' ||
              statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-slate-700 hover:text-slate-900 underline"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>
                Due Date ({sortOrder === 'asc' ? 'Earliest first' : 'Latest first'})
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadData}
            className="rounded-md bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Orders Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Received</th>
                <th className="px-4 py-3">Current Stage</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Days Left</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              )}

              {!loading && ordersData && ordersData.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      No orders match your current filters.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try clearing your search or status filter.
                    </p>
                  </td>
                </tr>
              )}

              {!loading &&
                ordersData?.items.map((order) => {
                  const rowAccent =
                    order.status === 'LATE'
                      ? 'border-l-4 border-l-rose-500 bg-rose-50/20'
                      : order.status === 'AT_RISK'
                      ? 'border-l-4 border-l-amber-400 bg-amber-50/15'
                      : 'border-l-4 border-l-transparent';

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedRef(order.reference)}
                      className={`cursor-pointer transition-colors hover:bg-slate-50 ${rowAccent}`}
                    >
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{order.reference}</span>
                          {order.dataQualityWarning && (
                            <span
                              title={order.dataQualityWarning}
                              className="text-amber-600"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                        {order.customerName}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <ServiceBadge service={order.service} />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {order.receivedOn}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StageBadge stage={order.stage} />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {order.dueDate}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs whitespace-nowrap">
                        {order.status === 'DELIVERED' ? (
                          <span className="text-slate-400">—</span>
                        ) : order.workingDaysRemaining < 0 ? (
                          <span className="font-semibold text-rose-600">
                            {Math.abs(order.workingDaysRemaining)}d overdue
                          </span>
                        ) : order.workingDaysRemaining === 0 ? (
                          <span className="font-semibold text-amber-700">
                            Due today
                          </span>
                        ) : (
                          <span className="text-slate-700">
                            {order.workingDaysRemaining}d
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <RiskStatusBadge status={order.status} />
                      </td>
                      <td
                        className="px-4 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {order.isOnHold ? (
                            <button
                              type="button"
                              onClick={() => setQuickActionOrder(order)}
                              className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              Resume
                            </button>
                          ) : order.nextStageLabel ? (
                            <button
                              type="button"
                              onClick={() => setQuickActionOrder(order)}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Next Stage
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedRef(order.reference)}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                            >
                              Details
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {ordersData && ordersData.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {ordersData.page} of {ordersData.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= ordersData.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(ordersData.totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Slide-over Order Details */}
      <OrderDetailDrawer
        key={selectedRef ?? 'none'}
        reference={selectedRef}
        onClose={() => setSelectedRef(null)}
        onOrderUpdated={loadData}
      />

      {/* Quick Action Confirmation */}
      <ConfirmDialog
        open={!!quickActionOrder}
        title={
          quickActionOrder?.isOnHold
            ? `Remove hold on ${quickActionOrder.reference}?`
            : `Advance ${quickActionOrder?.reference ?? ''}?`
        }
        description={
          quickActionOrder?.isOnHold
            ? `Restore ${quickActionOrder.reference} to ${
                quickActionOrder.heldFrom
                  ? STAGE_LABELS[quickActionOrder.heldFrom]
                  : 'previous stage'
              } and clear the active hold.`
            : `Move ${quickActionOrder?.reference} from ${
                quickActionOrder?.stageLabel ?? ''
              } to ${quickActionOrder?.nextStageLabel ?? ''}?`
        }
        confirmLabel={
          quickActionOrder?.isOnHold
            ? 'Remove Hold'
            : `Move to ${quickActionOrder?.nextStageLabel ?? 'Next Stage'}`
        }
        isSubmitting={isQuickSubmitting}
        onConfirm={handleQuickAction}
        onCancel={() => setQuickActionOrder(null)}
      />
    </div>
  );
}
