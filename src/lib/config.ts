/**
 * Central reference date configuration for SLA status and priority calculations.
 * Defaults to 2027-01-11 per assignment specification, and can be overridden
 * via REFERENCE_DATE environment variable (YYYY-MM-DD).
 */
export const REFERENCE_DATE_ISO =
  process.env.REFERENCE_DATE ?? process.env.NEXT_PUBLIC_REFERENCE_DATE ?? '2027-01-11';

export function getReferenceDate(): Date {
  const [year, month, day] = REFERENCE_DATE_ISO.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}
