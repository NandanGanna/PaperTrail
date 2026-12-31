import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import {
  advanceOrderStage,
  placeOrderOnHold,
  removeOrderFromHold,
  verifyCustomerOrder,
} from '@/lib/services/orderService';
import { DomainValidationError } from '@/lib/domain/orders';

const TEST_REF = 'PT-TEST-999';

const actor = { changedBy: 'Test Runner', expectedStage: 'RECEIVED' } as const;
const advance = { ...actor, targetStage: 'DOCS_CHECKED' } as const;

describe('Order Service & Prisma integration', () => {
  beforeEach(async () => {
    await prisma.order.deleteMany({ where: { reference: TEST_REF } });
    await prisma.order.create({
      data: {
        reference: TEST_REF,
        customerName: 'Integration Test User',
        email: '  Test.User@Example.COM ',
        service: 'APOSTILLE',
        receivedOn: new Date(Date.UTC(2027, 0, 4)),
        stage: 'RECEIVED',
        stageSince: new Date(Date.UTC(2027, 0, 4)),
        neededBy: null,
        heldFrom: null,
        holdReason: null,
      },
    });
  });

  afterEach(async () => {
    await prisma.order.deleteMany({ where: { reference: TEST_REF } });
  });

  it('advances stage by one step and creates OrderHistory', async () => {
    const updated = await advanceOrderStage(TEST_REF, advance);
    expect(updated.stage).toBe('DOCS_CHECKED');

    const history = await prisma.orderHistory.findMany({
      where: { order: { reference: TEST_REF } },
    });
    expect(history).toHaveLength(1);
    expect(history[0].action).toBe('STAGE_ADVANCED');
    expect(history[0].previousStage).toBe('RECEIVED');
    expect(history[0].newStage).toBe('DOCS_CHECKED');
  });

  it('places order on hold with mandatory reason and restores original stage on unhold', async () => {
    await advanceOrderStage(TEST_REF, advance);
    const held = await placeOrderOnHold(
      TEST_REF,
      { ...actor, expectedStage: 'DOCS_CHECKED', reason: 'Signature verification pending' }
    );
    expect(held.stage).toBe('ON_HOLD');
    expect(held.heldFrom).toBe('DOCS_CHECKED');
    expect(held.holdReason).toBe('Signature verification pending');

    const resumed = await removeOrderFromHold(TEST_REF, { ...actor, expectedStage: 'ON_HOLD' });
    expect(resumed.stage).toBe('DOCS_CHECKED');
    expect(resumed.heldFrom).toBeNull();
    expect(resumed.holdReason).toBeNull();

    const history = await prisma.orderHistory.findMany({
      where: { order: { reference: TEST_REF } },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.map((h) => h.action)).toEqual([
      'STAGE_ADVANCED',
      'PLACED_ON_HOLD',
      'REMOVED_FROM_HOLD',
    ]);
  });

  it('verifies customer email case-insensitively and whitespace-tolerantly', async () => {
    const result = await verifyCustomerOrder(
      ' pt-test-999 ',
      'test.user@example.com'
    );
    expect(result.reference).toBe(TEST_REF);
    expect(result).not.toHaveProperty('heldFrom');
    expect(result).not.toHaveProperty('holdReason');
  });

  it('rejects a repeated advance and keeps one correctly dated, attributed event', async () => {
    await advanceOrderStage(TEST_REF, advance);
    await expect(advanceOrderStage(TEST_REF, advance)).rejects.toMatchObject({ statusCode: 409 });
    const events = await prisma.orderHistory.findMany({ where: { order: { reference: TEST_REF } } });
    expect(events).toHaveLength(1);
    expect(events[0].changedBy).toBe(actor.changedBy);
    expect(events[0].createdAt.toISOString().slice(0, 10)).toBe('2027-01-11');
  });

  it('rejects invalid customer credentials with a generic error', async () => {
    await expect(
      verifyCustomerOrder(TEST_REF, 'wrong@example.com')
    ).rejects.toThrow(DomainValidationError);
    await expect(
      verifyCustomerOrder('PT-DOES-NOT-EXIST', 'test.user@example.com')
    ).rejects.toThrow(
      'We could not find an order matching that reference and email address.'
    );
  });

  it('enforces stage skipping, empty hold reason, and delivered-order immutability', async () => {
    await expect(
      advanceOrderStage(TEST_REF, { ...actor, targetStage: 'SUBMITTED' })
    ).rejects.toThrow(DomainValidationError);

    await expect(placeOrderOnHold(TEST_REF, { ...actor, reason: '   ' })).rejects.toThrow(
      'A hold reason is required.'
    );

    await prisma.order.update({
      where: { reference: TEST_REF },
      data: { stage: 'DELIVERED' },
    });

    await expect(advanceOrderStage(TEST_REF, { ...advance, expectedStage: 'DELIVERED' })).rejects.toThrow(
      'Delivered orders cannot be modified.'
    );
    await expect(
      placeOrderOnHold(TEST_REF, { ...actor, expectedStage: 'DELIVERED', reason: 'Late check' })
    ).rejects.toThrow('Delivered orders cannot be placed on hold.');
  });
});
