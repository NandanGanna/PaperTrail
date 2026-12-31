import { PrismaClient, type OrderStage, type ServiceType } from '@prisma/client';

import orders from './orders.json';

const prisma = new PrismaClient();

function parseUtcDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

async function main() {
  console.log('Seeding PaperTrail database...');

  let inserted = 0;

  const warnings: string[] = [];

  for (const item of orders) {
    if (item.stage === 'ON_HOLD' && (!item.holdReason || !item.holdReason.trim())) {
      warnings.push(
        `Data-quality warning: Legacy order ${item.reference} (${item.customerName}) is ON_HOLD without a holdReason.`
      );
    }

    const receivedOnDate = parseUtcDate(item.receivedOn);
    const stageSinceDate = parseUtcDate(item.stageSince);

    const existing = await prisma.order.findUnique({ where: { reference: item.reference } });
    if (existing) continue;
    await prisma.order.create({
      data: {
        reference: item.reference,
        customerName: item.customerName,
        email: item.email,
        service: item.service as ServiceType,
        receivedOn: receivedOnDate,
        stage: item.stage as OrderStage,
        stageSince: stageSinceDate,
        neededBy: item.neededBy ? parseUtcDate(item.neededBy) : null,
        heldFrom: item.heldFrom as OrderStage | null,
        holdReason: item.holdReason,
        history: {
          create: {
            action: 'SEEDED',
            previousStage: null,
            newStage: item.stage as OrderStage,
            reason:
              item.stage === 'ON_HOLD'
                ? item.holdReason ?? 'Legacy import: missing hold reason'
                : 'Initial order import',
            changedBy: 'System Seed',
            createdAt: stageSinceDate,
          },
        },
      },
    });
    inserted++;
  }

  console.log(`Added ${inserted} orders and kept ${orders.length - inserted} existing orders.`);
  for (const warning of warnings) {
    console.warn(warning);
  }
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
