import { addDays } from '../../common/utils/vn-time.js';
import type {
  Appointment,
  VaccinationRecord,
  Vaccine,
  VaccineDose,
} from '../../entities/index.js';

/** How long after the recommended date a dose counts as overdue. */
export const OVERDUE_AFTER_DAYS = 14;

export type DoseState =
  'done' | 'booked' | 'upcoming' | 'due' | 'overdue' | 'later';

export interface DoseLine {
  doseNumber: number;
  label: string | null;
  state: DoseState;
  /** Given on (done), booked for (booked), or the window for the next dose. */
  date: string | null;
  earliestDate?: string;
  recommendedDate?: string;
  source?: 'center' | 'external';
  appointmentId?: string;
}

export interface VaccineSchedule {
  vaccine: Pick<Vaccine, 'id' | 'name' | 'slug'>;
  doses: DoseLine[];
  complete: boolean;
}

/** The VN calendar date of an instant. */
export function vnDateOf(d: Date): string {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Where a patient stands on one vaccine: the doses given, the one booked,
 * and when the next is due (previous dose + recommended interval, or the
 * minimum one when none is recommended).
 */
export function scheduleFor(
  vaccine: Vaccine,
  doses: VaccineDose[],
  records: VaccinationRecord[],
  active: (Appointment & { slot?: { date: string } })[],
  today: string,
): VaccineSchedule {
  const byDose = new Map(records.map((r) => [r.doseNumber, r]));
  const lines: DoseLine[] = [];
  let nextFound = false;
  for (const d of [...doses].sort((a, b) => a.doseNumber - b.doseNumber)) {
    const rec = byDose.get(d.doseNumber);
    if (rec) {
      lines.push({
        doseNumber: d.doseNumber,
        label: d.label,
        state: 'done',
        date: vnDateOf(rec.administeredAt),
        source: rec.source,
      });
      continue;
    }
    const booked = active.find((a) => a.doseNumber === d.doseNumber);
    if (booked) {
      lines.push({
        doseNumber: d.doseNumber,
        label: d.label,
        state: 'booked',
        date: booked.slot?.date ?? null,
        appointmentId: booked.id,
      });
      nextFound = true;
      continue;
    }
    if (nextFound) {
      lines.push({
        doseNumber: d.doseNumber,
        label: d.label,
        state: 'later',
        date: null,
      });
      continue;
    }
    nextFound = true;
    const prev = byDose.get(d.doseNumber - 1);
    if (d.doseNumber > 1 && !prev) {
      lines.push({
        doseNumber: d.doseNumber,
        label: d.label,
        state: 'later',
        date: null,
      });
      continue;
    }
    if (!prev) {
      lines.push({
        doseNumber: d.doseNumber,
        label: d.label,
        state: 'due',
        date: null,
      });
      continue;
    }
    const last = vnDateOf(prev.administeredAt);
    const earliestDate = addDays(last, d.minDaysAfterPrevious);
    const recommendedDate = addDays(
      last,
      d.recommendedDaysAfterPrevious ?? d.minDaysAfterPrevious,
    );
    const state: DoseState =
      today < earliestDate
        ? 'upcoming'
        : today > addDays(recommendedDate, OVERDUE_AFTER_DAYS)
          ? 'overdue'
          : 'due';
    lines.push({
      doseNumber: d.doseNumber,
      label: d.label,
      state,
      date: recommendedDate,
      earliestDate,
      recommendedDate,
    });
  }
  return {
    vaccine: { id: vaccine.id, name: vaccine.name, slug: vaccine.slug },
    doses: lines,
    complete: lines.length > 0 && lines.every((l) => l.state === 'done'),
  };
}
