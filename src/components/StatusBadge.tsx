import { OrderStage, ServiceType } from '@prisma/client';
import {
  ORDER_STATUS_LABELS,
  OrderRiskStatus,
  SERVICE_LABELS,
  STAGE_LABELS,
} from '@/lib/domain/constants';

export function RiskStatusBadge({ status }: { status: OrderRiskStatus }) {
  const styles: Record<OrderRiskStatus, string> = {
    LATE: 'bg-rose-50 text-rose-700 border-rose-200',
    AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200',
    ON_TRACK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    DELIVERED: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const dotColors: Record<OrderRiskStatus, string> = {
    LATE: 'bg-rose-500',
    AT_RISK: 'bg-amber-500',
    ON_TRACK: 'bg-emerald-500',
    DELIVERED: 'bg-slate-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[status]}`} />
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

export function StageBadge({ stage }: { stage: OrderStage }) {
  const styles: Record<OrderStage, string> = {
    RECEIVED: 'bg-slate-100 text-slate-700 border-slate-200',
    DOCS_CHECKED: 'bg-sky-50 text-sky-700 border-sky-200',
    SUBMITTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    ISSUED: 'bg-violet-50 text-violet-700 border-violet-200',
    DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    ON_HOLD: 'bg-orange-50 text-orange-700 border-orange-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${styles[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}

export function ServiceBadge({ service }: { service: ServiceType }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {SERVICE_LABELS[service]}
    </span>
  );
}
