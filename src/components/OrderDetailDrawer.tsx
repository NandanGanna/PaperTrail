'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  History,
  Mail,
  PauseCircle,
  PlayCircle,
  User,
  X,
} from 'lucide-react';
import { OrderStage } from '@prisma/client';
import { PROCESSING_STAGES, STAGE_LABELS } from '@/lib/domain/constants';
import type { EnrichedOrder } from '@/lib/domain/orders';
import { RiskStatusBadge, ServiceBadge, StageBadge } from './StatusBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { useToast } from './ToastProvider';

interface OrderHistoryEntry {
  id: string;
  orderId: string;
  action: string;
  previousStage: OrderStage | null;
  newStage: OrderStage;
  reason: string | null;
  changedBy: string;
  createdAt: string;
}

interface OrderDetail extends EnrichedOrder {
  history: OrderHistoryEntry[];
}

interface OrderDetailDrawerProps {
  reference: string | null;
  onClose: () => void;
  onOrderUpdated: () => void;
}

export function OrderDetailDrawer({
  reference,
  onClose,
  onOrderUpdated,
}: OrderDetailDrawerProps) {
  const { addToast } = useToast();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(reference));
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [dialogMode, setDialogMode] = useState<
    'advance' | 'hold' | 'unhold' | null
  >(null);

  const fetchDetail = useCallback(async () => {
    if (!reference) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(reference)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load order details.');
      }
      setOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order.');
    } finally {
      setLoading(false);
    }
  }, [reference]);

  useEffect(() => {
    if (!reference) return;
    let active = true;
    fetch(`/api/orders/${encodeURIComponent(reference)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load order details.');
        }
        return data;
      })
      .then((data) => {
        if (active) {
          setOrder(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load order.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reference]);

  if (!reference) return null;

  const handleAdvanceStage = async () => {
    if (!order) return;
    setIsMutating(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.reference)}/stage`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expectedStage: order.stage, targetStage: order.nextStage }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not advance stage.');
      }
      addToast(
        `${order.reference} moved to ${STAGE_LABELS[data.stage as OrderStage]}.`,
        'success'
      );
      setDialogMode(null);
      await fetchDetail();
      onOrderUpdated();
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Failed to advance stage.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handlePutOnHold = async (reason?: string) => {
    if (!order) return;
    setIsMutating(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.reference)}/hold`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason, expectedStage: order.stage }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not place order on hold.');
      }
      addToast(`${order.reference} placed on hold.`, 'success');
      setDialogMode(null);
      await fetchDetail();
      onOrderUpdated();
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Failed to place order on hold.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleRemoveHold = async () => {
    if (!order) return;
    setIsMutating(true);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.reference)}/unhold`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expectedStage: order.stage }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not remove hold.');
      }
      addToast(
        `${order.reference} restored to ${STAGE_LABELS[data.stage as OrderStage]}.`,
        'success'
      );
      setDialogMode(null);
      await fetchDetail();
      onOrderUpdated();
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Failed to remove hold.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const effectiveTimelineStage =
    order?.stage === 'ON_HOLD' ? order.heldFrom : order?.stage;
  const activeStageIndex = effectiveTimelineStage
    ? PROCESSING_STAGES.indexOf(effectiveTimelineStage)
    : -1;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside
        className="fixed inset-y-0 right-0 z-40 w-full max-w-xl overflow-y-auto border-l border-slate-200 bg-white shadow-2xl"
        aria-label="Order Details"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 font-mono">
              {reference}
            </h2>
            <p className="text-xs text-slate-500">Order Details & Audit Trail</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close details"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {loading && (
            <div className="space-y-3 animate-pulse">
              <div className="h-6 w-1/3 rounded bg-slate-200" />
              <div className="h-24 rounded-lg bg-slate-100" />
              <div className="h-40 rounded-lg bg-slate-100" />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          )}

          {order && !loading && (
            <>
              {/* Badges & Data-Quality Warning */}
              <div className="flex flex-wrap items-center gap-2">
                <RiskStatusBadge status={order.status} />
                <StageBadge stage={order.stage} />
                <ServiceBadge service={order.service} />
              </div>

              {order.dataQualityWarning && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <p className="font-medium">Data-Quality Warning</p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      {order.dataQualityWarning}
                    </p>
                  </div>
                </div>
              )}

              {/* Hold Information */}
              {order.isOnHold && (
                <div className="rounded-lg border border-orange-200 bg-orange-50/70 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-orange-800">
                    <PauseCircle className="h-4 w-4" />
                    <span>Order On Hold</span>
                  </div>
                  <p className="text-sm text-slate-800">
                    <span className="font-medium">Reason:</span>{' '}
                    {order.holdReason ? (
                      order.holdReason
                    ) : (
                      <span className="italic text-amber-700">
                        Not recorded (legacy import)
                      </span>
                    )}
                  </p>
                  {order.heldFrom && (
                    <p className="text-xs text-slate-600">
                      Held from stage:{' '}
                      <span className="font-medium text-slate-800">
                        {STAGE_LABELS[order.heldFrom]}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {/* Customer & Order Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Customer
                  </h3>
                  <div className="flex items-center gap-2 text-sm text-slate-900 font-medium">
                    <User className="h-4 w-4 text-slate-400" />
                    <span>{order.customerName}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600 break-all">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{order.email}</span>
                  </div>
                  {order.neededBy && (
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>
                        Needed by:{' '}
                        <strong className="text-slate-900">
                          {order.neededBy}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    SLA & Dates
                  </h3>
                  <div className="text-xs text-slate-600 flex items-center justify-between">
                    <span>Received On</span>
                    <span className="font-mono font-medium text-slate-900">
                      {order.receivedOn}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center justify-between">
                    <span>SLA Due Date</span>
                    <span className="font-mono font-medium text-slate-900">
                      {order.dueDate}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center justify-between">
                    <span>Working Days Left</span>
                    <span
                      className={`font-mono font-semibold ${
                        order.status === 'DELIVERED'
                          ? 'text-slate-600'
                          : order.workingDaysRemaining < 0
                          ? 'text-rose-600'
                          : order.workingDaysRemaining <= 2
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {order.status === 'DELIVERED'
                        ? 'Completed'
                        : order.workingDaysRemaining < 0
                        ? `${Math.abs(order.workingDaysRemaining)}d overdue`
                        : order.workingDaysRemaining === 0
                        ? 'Due today'
                        : `${order.workingDaysRemaining}d`}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center justify-between">
                    <span>In Stage Since</span>
                    <span className="font-mono text-slate-800">
                      {order.stageSince} ({order.daysInCurrentStage}d)
                    </span>
                  </div>
                </div>
              </div>

              {/* 5-Stage Timeline */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Processing Timeline
                </h3>
                <ol className="space-y-2.5">
                  {PROCESSING_STAGES.map((stage, index) => {
                    const isCompleted =
                      activeStageIndex > index || order.stage === 'DELIVERED';
                    const isCurrent =
                      !order.isOnHold &&
                      order.stage !== 'DELIVERED' &&
                      activeStageIndex === index;
                    const isPausedHere =
                      order.isOnHold && activeStageIndex === index;

                    return (
                      <li
                        key={stage}
                        className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm ${
                          isCurrent
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : isPausedHere
                            ? 'border-orange-300 bg-orange-50 text-orange-900'
                            : isCompleted
                            ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold ${
                              isCurrent
                                ? 'bg-white text-slate-900'
                                : isPausedHere
                                ? 'bg-orange-200 text-orange-900'
                                : isCompleted
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              index + 1
                            )}
                          </span>
                          <span className="font-medium">
                            {STAGE_LABELS[stage]}
                          </span>
                        </div>
                        <span className="text-xs opacity-80">
                          {isCurrent
                            ? 'Current'
                            : isPausedHere
                            ? 'Paused (On Hold)'
                            : isCompleted
                            ? 'Completed'
                            : 'Pending'}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* Management Actions */}
              {order.stage !== 'DELIVERED' && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Order Actions
                  </h3>
                  <div className="flex flex-wrap gap-2.5">
                    {!order.isOnHold && order.nextStageLabel && (
                      <button
                        type="button"
                        onClick={() => setDialogMode('advance')}
                        className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
                      >
                        <span>Move to {order.nextStageLabel}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}

                    {!order.isOnHold ? (
                      <button
                        type="button"
                        onClick={() => setDialogMode('hold')}
                        className="inline-flex items-center gap-2 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-sm font-medium text-orange-800 hover:bg-orange-100 transition-colors"
                      >
                        <PauseCircle className="h-4 w-4" />
                        <span>Put On Hold</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDialogMode('unhold')}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800 transition-colors"
                      >
                        <PlayCircle className="h-4 w-4" />
                        <span>
                          Remove Hold (Restore{' '}
                          {order.heldFrom ? STAGE_LABELS[order.heldFrom] : ''})
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Audit History */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <History className="h-4 w-4 text-slate-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Order History ({order.history.length})
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {order.history.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">
                          {entry.action.replace(/_/g, ' ')}
                        </span>
                        <span className="flex items-center gap-1 text-slate-500 font-mono">
                          <Clock className="h-3 w-3" />
                          {entry.createdAt.slice(0, 19).replace('T', ' ')} UTC
                        </span>
                      </div>
                      <div className="mt-1 text-slate-600">
                        {entry.previousStage
                          ? `${STAGE_LABELS[entry.previousStage]} → ${
                              STAGE_LABELS[entry.newStage]
                            }`
                          : `Initialized at ${STAGE_LABELS[entry.newStage]}`}
                      </div>
                      {entry.reason && (
                        <div className="mt-1 text-slate-700">
                          Reason: <span className="italic">{entry.reason}</span>
                        </div>
                      )}
                      <div className="mt-1 text-[11px] text-slate-400">
                        By {entry.changedBy}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={dialogMode === 'advance' && !!order}
        title={`Advance ${order?.reference ?? ''}?`}
        description={`Confirm moving ${order?.reference} from ${
          order ? STAGE_LABELS[order.stage] : ''
        } to ${order?.nextStageLabel ?? ''}. This action is recorded in order history.`}
        confirmLabel={`Move to ${order?.nextStageLabel ?? 'Next Stage'}`}
        isSubmitting={isMutating}
        onConfirm={handleAdvanceStage}
        onCancel={() => setDialogMode(null)}
      />

      <ConfirmDialog
        open={dialogMode === 'hold' && !!order}
        title={`Put ${order?.reference ?? ''} on hold?`}
        description="Placing an order on hold pauses stage progression while preserving the original SLA due date. A hold reason is mandatory."
        confirmLabel="Confirm Hold"
        variant="warning"
        requireReason
        reasonLabel="Hold Reason"
        reasonPlaceholder="e.g., Passport scan blurry, awaiting customer resubmission"
        isSubmitting={isMutating}
        onConfirm={handlePutOnHold}
        onCancel={() => setDialogMode(null)}
      />

      <ConfirmDialog
        open={dialogMode === 'unhold' && !!order}
        title={`Remove hold on ${order?.reference ?? ''}?`}
        description={`This will restore the order to its previous stage (${
          order?.heldFrom ? STAGE_LABELS[order.heldFrom] : ''
        }) and clear the active hold reason.`}
        confirmLabel="Remove Hold"
        isSubmitting={isMutating}
        onConfirm={handleRemoveHold}
        onCancel={() => setDialogMode(null)}
      />
    </>
  );
}
