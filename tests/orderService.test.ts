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
    const updated = await advanceOrderStage(TEST_REF, {
      changedBy: 'Test Runner',
    });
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
    await advanceOrderStage(TEST_REF);
    const held = await placeOrderOnHold(
      TEST_REF,
      'Signature verification pending',
      'Test Runner'
    );
    expect(held.stage).toBe('ON_HOLD');
    expect(held.heldFrom).toBe('DOCS_CHECKED');
    expect(held.holdReason).toBe('Signature verification pending');

    const resumed = await removeOrderFromHold(TEST_REF, 'Test Runner');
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
    expect(result.heldFrom).toBeNull();
    expect(result).not.toHaveProperty('holdReason');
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
      advanceOrderStage(TEST_REF, { targetStage: 'SUBMITTED' })
    ).rejects.toThrow(DomainValidationError);

    await expect(placeOrderOnHold(TEST_REF, '   ')).rejects.toThrow(
      'A hold reason is required.'
    );

    await prisma.order.update({
      where: { reference: TEST_REF },
      data: { stage: 'DELIVERED' },
    });

    await expect(advanceOrderStage(TEST_REF)).rejects.toThrow(
      'Delivered orders cannot be modified.'
    );
    await expect(
      placeOrderOnHold(TEST_REF, 'Late check')
    ).rejects.toThrow('Delivered orders cannot be placed on hold.');
  });
});
