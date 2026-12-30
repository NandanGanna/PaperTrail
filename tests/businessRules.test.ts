import { describe, expect, it } from 'vitest';
import { Order } from '@prisma/client';
import {
  addWorkingDays,
  countWorkingDaysBetween,
  isWorkingDay,
  toIsoDateString,
  toUtcMidnight,
} from '@/lib/domain/dates';
import {
  calculateDueDate,
  calculateOrderStatus,
  DomainValidationError,
  validateHoldOrder,
  validateResumeOrder,
  validateStageTransition,
} from '@/lib/domain/orders';
import { buildPriorityQueue } from '@/lib/domain/priority';

const REF_DATE = toUtcMidnight('2027-01-11'); // Monday

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-1',
    reference: 'PT-9001',
    customerName: 'Test Customer',
    email: 'test@example.com',
    service: 'FINGERPRINT',
    receivedOn: toUtcMidnight('2027-01-07'),
    stage: 'RECEIVED',
    stageSince: toUtcMidnight('2027-01-07'),
    neededBy: null,
    heldFrom: null,
    holdReason: null,
    createdAt: REF_DATE,
    updatedAt: REF_DATE,
    ...overrides,
  };
}

describe('Working-day and due-date calculations', () => {
  it('excludes Saturdays and Sundays as working days', () => {
    expect(isWorkingDay(toUtcMidnight('2027-01-08'))).toBe(true); // Friday
    expect(isWorkingDay(toUtcMidnight('2027-01-09'))).toBe(false); // Saturday
    expect(isWorkingDay(toUtcMidnight('2027-01-10'))).toBe(false); // Sunday
    expect(isWorkingDay(toUtcMidnight('2027-01-11'))).toBe(true); // Monday
  });

  it('starts Day 1 on the first working day after receivedOn and skips weekends', () => {
    // Received Thu 2027-01-07 -> +3 working days: Fri 8 (1), Mon 11 (2), Tue 12 (3)
    const dueFromThu = addWorkingDays('2027-01-07', 3);
    expect(toIsoDateString(dueFromThu)).toBe('2027-01-12');

    // Received Fri 2027-01-08 -> +3 working days: Mon 11 (1), Tue 12 (2), Wed 13 (3)
    const dueFromFri = addWorkingDays('2027-01-08', 3);
    expect(toIsoDateString(dueFromFri)).toBe('2027-01-13');
  });

  it('applies the correct SLA target for each service type', () => {
    // Received Mon 2027-01-04
    expect(
      toIsoDateString(calculateDueDate('2027-01-04', 'FINGERPRINT'))
    ).toBe('2027-01-07'); // +3 working days
    expect(
      toIsoDateString(calculateDueDate('2027-01-04', 'APOSTILLE'))
    ).toBe('2027-01-13'); // +7 working days
    expect(
      toIsoDateString(calculateDueDate('2027-01-04', 'POLICE_CERT'))
    ).toBe('2027-01-18'); // +10 working days
  });

  it('counts signed working days between dates accurately', () => {
    expect(countWorkingDaysBetween('2027-01-11', '2027-01-11')).toBe(0);
    expect(countWorkingDaysBetween('2027-01-11', '2027-01-13')).toBe(2);
    expect(countWorkingDaysBetween('2027-01-11', '2027-01-08')).toBe(-1);
  });
});

describe('Order risk status classification', () => {
  it('classifies overdue active orders as LATE', () => {
    // FINGERPRINT received 2027-01-05 -> due 2027-01-08 (1 working day before 2027-01-11)
    const order = makeOrder({
      service: 'FINGERPRINT',
      receivedOn: toUtcMidnight('2027-01-05'),
      stage: 'DOCS_CHECKED',
    });
    const result = calculateOrderStatus(order, REF_DATE);
    expect(result.status).toBe('LATE');
    expect(result.workingDaysRemaining).toBe(-1);
  });

  it('classifies orders due today or within 2 working days as AT_RISK', () => {
    // Due today (2027-01-11): FINGERPRINT received 2027-01-06
    const dueToday = makeOrder({
      service: 'FINGERPRINT',
      receivedOn: toUtcMidnight('2027-01-06'),
    });
    expect(calculateOrderStatus(dueToday, REF_DATE).status).toBe('AT_RISK');

    // Due in 2 working days (2027-01-13): FINGERPRINT received 2027-01-08
    const dueInTwoDays = makeOrder({
      service: 'FINGERPRINT',
      receivedOn: toUtcMidnight('2027-01-08'),
    });
    expect(calculateOrderStatus(dueInTwoDays, REF_DATE).status).toBe('AT_RISK');
  });

  it('never classifies DELIVERED orders as LATE even if past due date', () => {
    const delivered = makeOrder({
      service: 'FINGERPRINT',
      receivedOn: toUtcMidnight('2026-12-20'),
      stage: 'DELIVERED',
    });
    const result = calculateOrderStatus(delivered, REF_DATE);
    expect(result.status).toBe('DELIVERED');
    expect(result.isDelayed).toBe(false);
  });
});

describe('Stage transitions and hold rules', () => {
  it('allows moving only one stage forward in sequence', () => {
    expect(validateStageTransition('RECEIVED')).toBe('DOCS_CHECKED');
    expect(validateStageTransition('DOCS_CHECKED', 'SUBMITTED')).toBe(
      'SUBMITTED'
    );
    expect(validateStageTransition('SUBMITTED')).toBe('ISSUED');
    expect(validateStageTransition('ISSUED')).toBe('DELIVERED');
  });

  it('rejects skipping stages and moving backwards', () => {
    expect(() => validateStageTransition('RECEIVED', 'SUBMITTED')).toThrow(
      DomainValidationError
    );
    expect(() => validateStageTransition('SUBMITTED', 'DOCS_CHECKED')).toThrow(
      DomainValidationError
    );
  });

  it('rejects modifying or holding DELIVERED orders', () => {
    expect(() => validateStageTransition('DELIVERED')).toThrow(
      DomainValidationError
    );
    expect(() => validateHoldOrder('DELIVERED', 'Customer request')).toThrow(
      DomainValidationError
    );
  });

  it('requires a non-empty hold reason', () => {
    expect(() => validateHoldOrder('RECEIVED', '')).toThrow(
      DomainValidationError
    );
    expect(() => validateHoldOrder('RECEIVED', '   ')).toThrow(
      DomainValidationError
    );
    expect(() => validateHoldOrder('RECEIVED', null)).toThrow(
      DomainValidationError
    );
    expect(validateHoldOrder('RECEIVED', '  Blurry scan  ')).toBe(
      'Blurry scan'
    );
  });

  it('validates restoring the original stage when removing a hold', () => {
    expect(validateResumeOrder('ON_HOLD', 'DOCS_CHECKED')).toBe(
      'DOCS_CHECKED'
    );
    expect(() => validateResumeOrder('RECEIVED', null)).toThrow(
      DomainValidationError
    );
  });
});

describe('Priority queue scoring and filtering', () => {
  it('excludes DELIVERED orders and separates ON_HOLD orders', () => {
    const orders: Order[] = [
      makeOrder({
        id: '1',
        reference: 'PT-DEL',
        stage: 'DELIVERED',
        receivedOn: toUtcMidnight('2026-12-20'),
      }),
      makeOrder({
        id: '2',
        reference: 'PT-HOLD',
        stage: 'ON_HOLD',
        heldFrom: 'RECEIVED',
        holdReason: 'Missing ID',
        receivedOn: toUtcMidnight('2027-01-04'),
      }),
      makeOrder({
        id: '3',
        reference: 'PT-LATE',
        service: 'FINGERPRINT',
        stage: 'DOCS_CHECKED',
        receivedOn: toUtcMidnight('2027-01-05'), // Late
      }),
      makeOrder({
        id: '4',
        reference: 'PT-TRACK',
        service: 'POLICE_CERT',
        stage: 'RECEIVED',
        receivedOn: toUtcMidnight('2027-01-08'), // On track
      }),
    ];

    const queue = buildPriorityQueue(orders, REF_DATE, 10);

    expect(queue.recommendedOrders.map((i) => i.order.reference)).toEqual([
      'PT-LATE',
      'PT-TRACK',
    ]);
    expect(queue.heldOrders).toHaveLength(1);
    expect(queue.heldOrders[0].order.reference).toBe('PT-HOLD');
    expect(queue.totalOpenOrders).toBe(3); // excludes DELIVERED
  });

  it('boosts priority for approaching neededBy dates and stage stagnation, and caps at top 10', () => {
    const orders: Order[] = Array.from({ length: 12 }, (_, idx) =>
      makeOrder({
        id: `id-${idx}`,
        reference: `PT-20${String(idx).padStart(2, '0')}`,
        service: 'POLICE_CERT',
        receivedOn: toUtcMidnight('2027-01-08'),
        stage: 'RECEIVED',
        stageSince: idx === 0 ? toUtcMidnight('2027-01-04') : toUtcMidnight('2027-01-08'), // idx 0 stagnant 7 days
        neededBy: idx === 1 ? toUtcMidnight('2027-01-12') : null, // idx 1 needed tomorrow
      })
    );

    const queue = buildPriorityQueue(orders, REF_DATE, 10);
    expect(queue.recommendedOrders).toHaveLength(10);
    // idx 1 (neededBy +30) > idx 0 (stagnant +20) > others
    expect(queue.recommendedOrders[0].order.reference).toBe('PT-2001');
    expect(queue.recommendedOrders[1].order.reference).toBe('PT-2000');
  });
});
