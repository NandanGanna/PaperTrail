import { OrderStage, ServiceType } from '@prisma/client';
import { readDatabase, writeDatabase } from '@/lib/database';
import { getReferenceDate } from '@/lib/config';
import { OrderRiskStatus } from '@/lib/domain/constants';
import {
  DomainValidationError,
  EnrichedOrder,
  enrichOrder,
  normalizeEmail,
  normalizeReference,
  validateHoldOrder,
  validateResumeOrder,
  validateStageTransition,
} from '@/lib/domain/orders';
import { buildPriorityQueue } from '@/lib/domain/priority';

export interface ListOrdersParams {
  search?: string;
  service?: ServiceType | 'ALL';
  stage?: OrderStage | 'ALL';
  status?: OrderRiskStatus | 'ALL';
  sortBy?: 'dueDate' | 'receivedOn' | 'reference';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export async function listOrders(params: ListOrdersParams = {}) {
  const referenceDate = getReferenceDate();
  const rawOrders = await readDatabase((db) => db.order.findMany({
    orderBy: { receivedOn: 'asc' },
  }));

  let enriched: EnrichedOrder[] = rawOrders.map((o) =>
    enrichOrder(o, referenceDate)
  );

  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    enriched = enriched.filter(
      (o) =>
        o.reference.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q)
    );
  }

  if (params.service && params.service !== 'ALL') {
    enriched = enriched.filter((o) => o.service === params.service);
  }

  if (params.stage && params.stage !== 'ALL') {
    enriched = enriched.filter((o) => o.stage === params.stage);
  }

  if (params.status && params.status !== 'ALL') {
    enriched = enriched.filter((o) => o.status === params.status);
  }

  const sortBy = params.sortBy ?? 'dueDate';
  const sortOrder = params.sortOrder ?? 'asc';
  const direction = sortOrder === 'desc' ? -1 : 1;

  enriched.sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    if (valA !== valB) {
      return valA.localeCompare(valB) * direction;
    }
    return a.reference.localeCompare(b.reference) * direction;
  });

  const total = enriched.length;
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, Math.min(100, params.limit ?? 50));
  const start = (page - 1) * limit;
  const items = enriched.slice(start, start + limit);

  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    referenceDate: referenceDate.toISOString().slice(0, 10),
  };
}

export async function getOrderByReference(reference: string) {
  const normalizedRef = normalizeReference(reference);
  const order = await readDatabase((db) => db.order.findUnique({
    where: { reference: normalizedRef },
    include: {
      history: {
        orderBy: { createdAt: 'desc' },
      },
    },
  }));

  if (!order) {
    throw new DomainValidationError(`Order ${normalizedRef} not found.`, 404);
  }

  const referenceDate = getReferenceDate();
  return {
    ...enrichOrder(order, referenceDate),
    history: order.history.map((h) => ({
      id: h.id,
      orderId: h.orderId,
      action: h.action,
      previousStage: h.previousStage,
      newStage: h.newStage,
      reason: h.reason,
      changedBy: h.changedBy,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

interface Actor {
  changedBy: string;
  expectedStage: OrderStage;
}

type Change = Actor & (
  | { action: 'STAGE_ADVANCED'; targetStage: OrderStage }
  | { action: 'PLACED_ON_HOLD'; reason: string }
  | { action: 'REMOVED_FROM_HOLD' }
);

async function changeOrder(reference: string, change: Change) {
  const referenceDate = getReferenceDate();
  const changedBy = change.changedBy.trim();
  if (!changedBy) throw new DomainValidationError('A staff name is required.');

  const updated = await writeDatabase(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { reference: normalizeReference(reference) },
      include: { history: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!existing) throw new DomainValidationError('Order not found.', 404);
    if (existing.stage !== change.expectedStage) {
      throw new DomainValidationError('The stage has changed. Refresh and try again.', 409);
    }

    let stage: OrderStage;
    let reason: string | null = null;
    switch (change.action) {
      case 'STAGE_ADVANCED':
        stage = validateStageTransition(existing.stage, change.targetStage);
        break;
      case 'PLACED_ON_HOLD':
        stage = 'ON_HOLD';
        reason = validateHoldOrder(existing.stage, change.reason);
        break;
      case 'REMOVED_FROM_HOLD':
        stage = validateResumeOrder(existing.stage, existing.heldFrom);
        reason = existing.holdReason ? 'Resolved hold: ' + existing.holdReason : 'Hold removed';
        break;
    }

    // Attach UTC time of day to the simulated date. Preserve history order if
    // multiple events share a millisecond or the wall clock rolls past midnight.
    const previous = existing.history[0]?.createdAt.getTime() ?? 0;
    const simulated = referenceDate.getTime() + Date.now() % 86_400_000;
    const createdAt = new Date(Math.max(simulated, previous + 1));

    return tx.order.update({
      where: { id: existing.id, stage: change.expectedStage },
      data: {
        stage,
        stageSince: referenceDate,
        heldFrom: stage === 'ON_HOLD' ? existing.stage : null,
        holdReason: stage === 'ON_HOLD' ? reason : null,
        history: {
          create: {
            action: change.action, previousStage: existing.stage, newStage: stage,
            reason, changedBy, createdAt,
          },
        },
      },
    });
  });
  return enrichOrder(updated, referenceDate);
}

export function advanceOrderStage(reference: string, options: Actor & { targetStage: OrderStage }) {
  return changeOrder(reference, { ...options, action: 'STAGE_ADVANCED' });
}

export function placeOrderOnHold(reference: string, options: Actor & { reason: string }) {
  return changeOrder(reference, { ...options, action: 'PLACED_ON_HOLD' });
}

export function removeOrderFromHold(reference: string, options: Actor) {
  return changeOrder(reference, { ...options, action: 'REMOVED_FROM_HOLD' });
}

export async function getDashboardStats() {
  const referenceDate = getReferenceDate();
  const orders = await readDatabase((db) => db.order.findMany());
  const enriched = orders.map((o) => enrichOrder(o, referenceDate));

  return {
    referenceDate: referenceDate.toISOString().slice(0, 10),
    totalOrders: enriched.length,
    activeOrders: enriched.filter((o) => o.stage !== 'DELIVERED').length,
    deliveredOrders: enriched.filter((o) => o.stage === 'DELIVERED').length,
    lateOrders: enriched.filter((o) => o.status === 'LATE').length,
    atRiskOrders: enriched.filter((o) => o.status === 'AT_RISK').length,
    onHoldOrders: enriched.filter((o) => o.isOnHold).length,
    dataQualityWarnings: enriched.filter((o) => o.dataQualityWarning !== null)
      .length,
  };
}

export async function getPriorityQueue() {
  const referenceDate = getReferenceDate();
  const orders = await readDatabase((db) => db.order.findMany());
  return buildPriorityQueue(orders, referenceDate, 10);
}

export async function verifyCustomerOrder(reference: string, email: string) {
  if (!reference?.trim() || !email?.trim()) {
    throw new DomainValidationError(
      'Please provide both your order reference and email address.',
      400
    );
  }

  const normalizedRef = normalizeReference(reference);
  const normalizedInputEmail = normalizeEmail(email);

  const order = await readDatabase((db) => db.order.findUnique({
    where: { reference: normalizedRef },
  }));

  if (!order || normalizeEmail(order.email) !== normalizedInputEmail) {
    throw new DomainValidationError(
      'We could not find an order matching that reference and email address.',
      404
    );
  }

  const enriched = enrichOrder(order, getReferenceDate());
  return {
    reference: enriched.reference,
    service: enriched.service,
    serviceLabel: enriched.serviceLabel,
    stage: enriched.stage,
    status: enriched.status,
    receivedOn: enriched.receivedOn,
    expectedCompletionDate: enriched.dueDate,
    isDelayed: enriched.isDelayed,
    isOnHold: enriched.isOnHold,
  };
}
