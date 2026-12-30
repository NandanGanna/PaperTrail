import { OrderStage, ServiceType } from '@prisma/client';

export const SERVICE_TARGETS: Record<ServiceType, number> = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
};

export const SERVICE_LABELS: Record<ServiceType, string> = {
  POLICE_CERT: 'Police Certificate',
  APOSTILLE: 'Apostille',
  FINGERPRINT: 'Fingerprinting',
};

export const PROCESSING_STAGES: OrderStage[] = [
  'RECEIVED',
  'DOCS_CHECKED',
  'SUBMITTED',
  'ISSUED',
  'DELIVERED',
];

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: 'Received',
  DOCS_CHECKED: 'Docs Checked',
  SUBMITTED: 'Submitted',
  ISSUED: 'Issued',
  DELIVERED: 'Delivered',
  ON_HOLD: 'On Hold',
};

export const CUSTOMER_STAGE_DESCRIPTIONS: Record<OrderStage, string> = {
  RECEIVED: 'Your order has been received and logged.',
  DOCS_CHECKED: 'Your documents are being checked.',
  SUBMITTED: 'Your application has been submitted.',
  ISSUED: 'Your document has been issued.',
  DELIVERED: 'Your document has been delivered.',
  ON_HOLD: 'Your order is temporarily on hold while we review your submission.',
};

export type OrderRiskStatus = 'LATE' | 'AT_RISK' | 'ON_TRACK' | 'DELIVERED';

export const ORDER_STATUS_LABELS: Record<OrderRiskStatus, string> = {
  LATE: 'Late',
  AT_RISK: 'At Risk',
  ON_TRACK: 'On Track',
  DELIVERED: 'Delivered',
};
