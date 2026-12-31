/**
 * Central reference date configuration for SLA status and priority calculations.
 * Defaults to 2027-01-11 per assignment specification, and can be overridden
 * via REFERENCE_DATE environment variable (YYYY-MM-DD).
 */
export const REFERENCE_DATE_ISO =
  process.env.REFERENCE_DATE ?? process.env.NEXT_PUBLIC_REFERENCE_DATE ?? '2027-01-11';

export function getReferenceDate(): Date {
  const [year, month, day] = REFERENCE_DATE_ISO.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== REFERENCE_DATE_ISO) {
    throw new Error('REFERENCE_DATE must be a valid YYYY-MM-DD date.');
  }
  return date;
}
