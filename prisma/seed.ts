import { PrismaClient, OrderStage, ServiceType } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedOrderInput {
  reference: string;
  customerName: string;
  email: string;
  service: ServiceType;
  receivedOn: string;
  stage: OrderStage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: OrderStage | null;
  holdReason: string | null;
}

const SAMPLE_ORDERS: SeedOrderInput[] = [
  {
    reference: 'PT-1001',
    customerName: 'Asha Menon',
    email: 'asha.menon@example.com',
    service: 'POLICE_CERT',
    receivedOn: '2026-12-24',
    stage: 'SUBMITTED',
    stageSince: '2026-12-30',
    neededBy: null,
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1002',
    customerName: 'Daniel Okoro',
    email: 'daniel.okoro@example.com',
    service: 'APOSTILLE',
    receivedOn: '2026-12-31',
    stage: 'DOCS_CHECKED',
    stageSince: '2027-01-04',
    neededBy: '2027-01-13',
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1003',
    customerName: 'Mei Tanaka',
    email: 'Mei.Tanaka@Example.com ',
    service: 'FINGERPRINT',
    receivedOn: '2027-01-07',
    stage: 'RECEIVED',
    stageSince: '2027-01-07',
    neededBy: null,
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1004',
    customerName: 'Lucas Pereira',
    email: 'lucas.pereira@example.com',
    service: 'POLICE_CERT',
    receivedOn: '2027-01-04',
    stage: 'ON_HOLD',
    stageSince: '2027-01-06',
    neededBy: null,
    heldFrom: 'RECEIVED',
    holdReason: 'Passport scan unreadable',
  },
  {
    reference: 'PT-1005',
    customerName: 'Sara Haddad',
    email: 'sara.haddad@example.com',
    service: 'APOSTILLE',
    receivedOn: '2026-12-21',
    stage: 'DELIVERED',
    stageSince: '2027-01-05',
    neededBy: null,
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1006',
    customerName: 'Tom Becker',
    email: 'tom.becker@example.com',
    service: 'POLICE_CERT',
    receivedOn: '2027-01-02',
    stage: 'SUBMITTED',
    stageSince: '2027-01-08',
    neededBy: '2027-01-29',
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1007',
    customerName: 'Priya Nair',
    email: 'priya.nair@example.com',
    service: 'FINGERPRINT',
    receivedOn: '2027-01-08',
    stage: 'RECEIVED',
    stageSince: '2027-01-08',
    neededBy: '2027-01-12',
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1008',
    customerName: 'Priya Nair',
    email: 'priya.nair@example.com',
    service: 'FINGERPRINT',
    receivedOn: '2027-01-08',
    stage: 'RECEIVED',
    stageSince: '2027-01-08',
    neededBy: '2027-01-12',
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1009',
    customerName: 'Owen Clarke',
    email: 'owen.clarke@example.com',
    service: 'POLICE_CERT',
    receivedOn: '2026-12-23',
    stage: 'ON_HOLD',
    stageSince: '2026-12-29',
    neededBy: '2027-01-20',
    heldFrom: 'DOCS_CHECKED',
    holdReason: null,
  },
  {
    reference: 'PT-1010',
    customerName: 'Elif Kaya',
    email: 'elif.kaya@example.com',
    service: 'APOSTILLE',
    receivedOn: '2026-12-30',
    stage: 'ISSUED',
    stageSince: '2027-01-08',
    neededBy: null,
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1011',
    customerName: 'Noah Fischer',
    email: 'noah.fischer@example.com',
    service: 'POLICE_CERT',
    receivedOn: '2027-01-08',
    stage: 'RECEIVED',
    stageSince: '2027-01-08',
    neededBy: '2027-01-14',
    heldFrom: null,
    holdReason: null,
  },
  {
    reference: 'PT-1012',
    customerName: 'Grace Mwangi',
    email: 'grace.mwangi@example.com',
    service: 'FINGERPRINT',
    receivedOn: '2027-01-05',
    stage: 'DOCS_CHECKED',
    stageSince: '2027-01-06',
    neededBy: null,
    heldFrom: null,
    holdReason: null,
  },
];

function parseUtcDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

async function main() {
  console.log('Seeding PaperTrail database...');

  await prisma.orderHistory.deleteMany();
  await prisma.order.deleteMany();

  const warnings: string[] = [];

  for (const item of SAMPLE_ORDERS) {
    if (item.stage === 'ON_HOLD' && (!item.holdReason || !item.holdReason.trim())) {
      warnings.push(
        `Data-quality warning: Legacy order ${item.reference} (${item.customerName}) is ON_HOLD without a holdReason.`
      );
    }

    const receivedOnDate = parseUtcDate(item.receivedOn);
    const stageSinceDate = parseUtcDate(item.stageSince);

    await prisma.order.create({
      data: {
        reference: item.reference,
        customerName: item.customerName,
        email: item.email,
        service: item.service,
        receivedOn: receivedOnDate,
        stage: item.stage,
        stageSince: stageSinceDate,
        neededBy: item.neededBy ? parseUtcDate(item.neededBy) : null,
        heldFrom: item.heldFrom,
        holdReason: item.holdReason,
        history: {
          create: {
            action: 'SEEDED',
            previousStage: null,
            newStage: item.stage,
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
  }

  console.log(`Seeded ${SAMPLE_ORDERS.length} orders.`);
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
