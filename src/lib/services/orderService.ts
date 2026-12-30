import { OrderStage, ServiceType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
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
  const rawOrders = await prisma.order.findMany({
    orderBy: { receivedOn: 'asc' },
  });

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
  const order = await prisma.order.findUnique({
    where: { reference: normalizedRef },
    include: {
      history: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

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

export async function advanceOrderStage(
  reference: string,
  options: { targetStage?: OrderStage; changedBy?: string } = {}
) {
  const normalizedRef = normalizeReference(reference);
  const changedBy = options.changedBy?.trim() || 'Operations Lead';
  const referenceDate = getReferenceDate();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { reference: normalizedRef },
    });

    if (!existing) {
      throw new DomainValidationError(`Order ${normalizedRef} not found.`, 404);
    }

    const nextStage = validateStageTransition(
      existing.stage,
      options.targetStage
    );

    const order = await tx.order.update({
      where: { id: existing.id },
      data: {
        stage: nextStage,
        stageSince: referenceDate,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: existing.id,
        action: 'STAGE_ADVANCED',
        previousStage: existing.stage,
        newStage: nextStage,
        reason: null,
        changedBy,
      },
    });

    return order;
  });

  return enrichOrder(updated, referenceDate);
}

export async function placeOrderOnHold(
  reference: string,
  reason: unknown,
  changedBy = 'Operations Lead'
) {
  const normalizedRef = normalizeReference(reference);
  const actor = changedBy.trim() || 'Operations Lead';
  const referenceDate = getReferenceDate();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { reference: normalizedRef },
    });

    if (!existing) {
      throw new DomainValidationError(`Order ${normalizedRef} not found.`, 404);
    }

    const validReason = validateHoldOrder(existing.stage, reason);

    const order = await tx.order.update({
      where: { id: existing.id },
      data: {
        stage: 'ON_HOLD',
        heldFrom: existing.stage,
        holdReason: validReason,
        stageSince: referenceDate,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: existing.id,
        action: 'PLACED_ON_HOLD',
        previousStage: existing.stage,
        newStage: 'ON_HOLD',
        reason: validReason,
        changedBy: actor,
      },
    });

    return order;
  });

  return enrichOrder(updated, referenceDate);
}

export async function removeOrderFromHold(
  reference: string,
  changedBy = 'Operations Lead'
) {
  const normalizedRef = normalizeReference(reference);
  const actor = changedBy.trim() || 'Operations Lead';
  const referenceDate = getReferenceDate();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { reference: normalizedRef },
    });

    if (!existing) {
      throw new DomainValidationError(`Order ${normalizedRef} not found.`, 404);
    }

    const restoredStage = validateResumeOrder(existing.stage, existing.heldFrom);

    const order = await tx.order.update({
      where: { id: existing.id },
      data: {
        stage: restoredStage,
        heldFrom: null,
        holdReason: null,
        stageSince: referenceDate,
      },
    });

    await tx.orderHistory.create({
      data: {
        orderId: existing.id,
        action: 'REMOVED_FROM_HOLD',
        previousStage: 'ON_HOLD',
        newStage: restoredStage,
        reason: existing.holdReason
          ? `Resolved hold: ${existing.holdReason}`
          : 'Hold removed',
        changedBy: actor,
      },
    });

    return order;
  });

  return enrichOrder(updated, referenceDate);
}

export async function getDashboardStats() {
  const referenceDate = getReferenceDate();
  const orders = await prisma.order.findMany();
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
  const orders = await prisma.order.findMany();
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

  const order = await prisma.order.findUnique({
    where: { reference: normalizedRef },
  });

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
    heldFrom: null, // Never expose internal hold origin to customer
    status: enriched.status,
    receivedOn: enriched.receivedOn,
    expectedCompletionDate: enriched.dueDate,
    isDelayed: enriched.isDelayed,
    isOnHold: enriched.isOnHold,
  };
}
