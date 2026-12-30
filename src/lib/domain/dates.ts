/**
 * Converts a Date or YYYY-MM-DD string to UTC midnight.
 */
export function toUtcMidnight(input: Date | string): Date {
  if (typeof input === 'string') {
    const datePart = input.slice(0, 10);
    const [year, month, day] = datePart.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }
  return new Date(
    Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate())
  );
}

/**
 * Formats a Date as YYYY-MM-DD in UTC.
 */
export function toIsoDateString(date: Date): string {
  return toUtcMidnight(date).toISOString().slice(0, 10);
}

/**
 * Adds calendar days in UTC.
 */
export function addCalendarDays(date: Date, days: number): Date {
  const result = toUtcMidnight(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/**
 * Returns true if the UTC date falls on Monday (1) through Friday (5).
 */
export function isWorkingDay(date: Date): boolean {
  const day = toUtcMidnight(date).getUTCDay();
  return day >= 1 && day <= 5;
}

/**
 * Calculates a future date by adding `workingDays` (Mon-Fri) after `receivedOn`.
 * Day 1 is the first working day AFTER `receivedOn`.
 */
export function addWorkingDays(receivedOn: Date | string, workingDays: number): Date {
  if (workingDays < 0 || !Number.isInteger(workingDays)) {
    throw new Error('workingDays must be a non-negative integer');
  }

  let current = toUtcMidnight(receivedOn);
  let remaining = workingDays;

  while (remaining > 0) {
    current = addCalendarDays(current, 1);
    if (isWorkingDay(current)) {
      remaining -= 1;
    }
  }

  return current;
}

/**
 * Counts signed working days from `fromDate` to `toDate`.
 * - Returns 0 when both dates fall on the same UTC day.
 * - Returns positive count when `toDate` is after `fromDate`.
 * - Returns negative count when `toDate` is before `fromDate`.
 */
export function countWorkingDaysBetween(
  fromDate: Date | string,
  toDate: Date | string
): number {
  const start = toUtcMidnight(fromDate);
  const end = toUtcMidnight(toDate);

  if (start.getTime() === end.getTime()) {
    return 0;
  }

  const direction = end.getTime() > start.getTime() ? 1 : -1;
  let current = start;
  let count = 0;

  while (current.getTime() !== end.getTime()) {
    current = addCalendarDays(current, direction);
    if (isWorkingDay(current)) {
      count += direction;
    }
  }

  return count;
}

/**
 * Counts calendar days elapsed from `fromDate` to `toDate`.
 */
export function countCalendarDaysBetween(
  fromDate: Date | string,
  toDate: Date | string
): number {
  const start = toUtcMidnight(fromDate).getTime();
  const end = toUtcMidnight(toDate).getTime();
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}
