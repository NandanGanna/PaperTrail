import { Order, OrderStage, ServiceType } from '@prisma/client';
import { getReferenceDate } from '@/lib/config';
import {
  OrderRiskStatus,
  PROCESSING_STAGES,
  SERVICE_LABELS,
  SERVICE_TARGETS,
  STAGE_LABELS,
} from './constants';
import {
  addWorkingDays,
  countCalendarDaysBetween,
  countWorkingDaysBetween,
  toIsoDateString,
} from './dates';

export class DomainValidationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'DomainValidationError';
    this.statusCode = statusCode;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function calculateDueDate(
  receivedOn: Date | string,
  service: ServiceType
): Date {
  const targetDays = SERVICE_TARGETS[service];
  return addWorkingDays(receivedOn, targetDays);
}

export function calculateOrderStatus(
  order: Pick<Order, 'stage' | 'receivedOn' | 'service' | 'holdReason'>,
  referenceDate: Date = getReferenceDate()
) {
  const dueDate = calculateDueDate(order.receivedOn, order.service);
  const workingDaysRemaining = countWorkingDaysBetween(referenceDate, dueDate);
  const isOnHold = order.stage === 'ON_HOLD';

  let status: OrderRiskStatus;
  if (order.stage === 'DELIVERED') {
    status = 'DELIVERED';
  } else if (workingDaysRemaining < 0) {
    status = 'LATE';
  } else if (workingDaysRemaining <= 2) {
    status = 'AT_RISK';
  } else {
    status = 'ON_TRACK';
  }

  const dataQualityWarning =
    isOnHold && (!order.holdReason || order.holdReason.trim().length === 0)
      ? 'Legacy on-hold order is missing a hold reason.'
      : null;

  return {
    dueDate,
    dueDateIso: toIsoDateString(dueDate),
    workingDaysRemaining,
    status,
    isDelayed: status === 'LATE',
    isOnHold,
    dataQualityWarning,
  };
}

export function getNextStage(currentStage: OrderStage): OrderStage | null {
  const idx = PROCESSING_STAGES.indexOf(currentStage);
  if (idx === -1 || idx >= PROCESSING_STAGES.length - 1) {
    return null;
  }
  return PROCESSING_STAGES[idx + 1];
}

export function validateStageTransition(
  currentStage: OrderStage,
  targetStage?: OrderStage
): OrderStage {
  if (currentStage === 'DELIVERED') {
    throw new DomainValidationError('Delivered orders cannot be modified.', 400);
  }
  if (currentStage === 'ON_HOLD') {
    throw new DomainValidationError(
      'Orders on hold cannot advance stages. Remove the hold first.',
      400
    );
  }

  const nextStage = getNextStage(currentStage);
  if (!nextStage) {
    throw new DomainValidationError('Order cannot advance beyond DELIVERED.', 400);
  }

  if (targetStage !== undefined && targetStage !== nextStage) {
    if (targetStage === 'ON_HOLD') {
      throw new DomainValidationError(
        'Use the hold endpoint with a mandatory reason to place an order on hold.',
        400
      );
    }
    if (targetStage === currentStage) {
      throw new DomainValidationError('Order is already in this stage.', 400);
    }
    const currentIdx = PROCESSING_STAGES.indexOf(currentStage);
    const targetIdx = PROCESSING_STAGES.indexOf(targetStage);
    if (targetIdx !== -1 && targetIdx < currentIdx) {
      throw new DomainValidationError('Orders cannot move backwards.', 400);
    }
    throw new DomainValidationError(
      `Orders can only move one stage forward at a time (expected ${STAGE_LABELS[nextStage]}).`,
      400
    );
  }

  return nextStage;
}

export function validateHoldOrder(
  currentStage: OrderStage,
  reason: unknown
): string {
  if (currentStage === 'DELIVERED') {
    throw new DomainValidationError(
      'Delivered orders cannot be placed on hold.',
      400
    );
  }
  if (currentStage === 'ON_HOLD') {
    throw new DomainValidationError('Order is already on hold.', 400);
  }
  if (typeof reason !== 'string' || reason.trim().length === 0) {
    throw new DomainValidationError('A hold reason is required.', 400);
  }
  return reason.trim();
}

export function validateResumeOrder(
  currentStage: OrderStage,
  heldFrom: OrderStage | null
): OrderStage {
  if (currentStage !== 'ON_HOLD') {
    throw new DomainValidationError(
      'Only orders currently on hold can be removed from hold.',
      400
    );
  }
  if (!heldFrom || heldFrom === 'ON_HOLD' || heldFrom === 'DELIVERED') {
    throw new DomainValidationError(
      'Cannot restore previous stage because heldFrom is missing or invalid.',
      400
    );
  }
  return heldFrom;
}

export interface EnrichedOrder {
  id: string;
  reference: string;
  customerName: string;
  email: string;
  service: ServiceType;
  serviceLabel: string;
  receivedOn: string;
  stage: OrderStage;
  stageLabel: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: OrderStage | null;
  holdReason: string | null;
  dueDate: string;
  workingDaysRemaining: number;
  daysInCurrentStage: number;
  status: OrderRiskStatus;
  isDelayed: boolean;
  isOnHold: boolean;
  nextStage: OrderStage | null;
  nextStageLabel: string | null;
  dataQualityWarning: string | null;
  createdAt: string;
  updatedAt: string;
}

export function enrichOrder(
  order: Order,
  referenceDate: Date = getReferenceDate()
): EnrichedOrder {
  const computed = calculateOrderStatus(order, referenceDate);
  const nextStage = getNextStage(order.stage);
  const daysInCurrentStage = Math.max(
    0,
    countCalendarDaysBetween(order.stageSince, referenceDate)
  );

  return {
    id: order.id,
    reference: order.reference,
    customerName: order.customerName,
    email: order.email,
    service: order.service,
    serviceLabel: SERVICE_LABELS[order.service],
    receivedOn: toIsoDateString(order.receivedOn),
    stage: order.stage,
    stageLabel: STAGE_LABELS[order.stage],
    stageSince: toIsoDateString(order.stageSince),
    neededBy: order.neededBy ? toIsoDateString(order.neededBy) : null,
    heldFrom: order.heldFrom,
    holdReason: order.holdReason,
    dueDate: computed.dueDateIso,
    workingDaysRemaining: computed.workingDaysRemaining,
    daysInCurrentStage,
    status: computed.status,
    isDelayed: computed.isDelayed,
    isOnHold: computed.isOnHold,
    nextStage,
    nextStageLabel: nextStage ? STAGE_LABELS[nextStage] : null,
    dataQualityWarning: computed.dataQualityWarning,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}
