/** Vietnam has one time zone and no daylight saving: UTC+7 all year. */
const OFFSET_MS = 7 * 3600_000;

/** The instant a local date and time (in Vietnam) happens. */
export function vnInstant(date: string, time = '00:00:00'): Date {
  return new Date(`${date}T${time.length === 5 ? `${time}:00` : time}+07:00`);
}

/** Today's local date in Vietnam, YYYY-MM-DD. */
export function vnToday(now = new Date()): string {
  return new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** `yyyyMMddHHmmss` in Vietnam time, as VNPay wants dates. */
export function vnCompact(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS)
    .toISOString()
    .replace(/[-:T]/g, '')
    .slice(0, 14);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole months from `dob` to `on` (both YYYY-MM-DD). */
export function ageInMonths(dob: string, on: string): number {
  const [y1, m1, d1] = dob.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}

/** ISO weekday of a date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}
