import type {
  Appointment,
  VaccinationRecord,
  Vaccine,
  VaccineDose,
} from '../../entities/index.js';
import { scheduleFor } from './dose-schedule.js';

const vaccine = { id: 'v', name: 'Viêm gan B', slug: 'viem-gan-b' } as Vaccine;
const doses = [
  {
    doseNumber: 1,
    label: 'Mũi 1',
    minDaysAfterPrevious: 0,
    recommendedDaysAfterPrevious: null,
  },
  {
    doseNumber: 2,
    label: 'Mũi 2',
    minDaysAfterPrevious: 28,
    recommendedDaysAfterPrevious: 30,
  },
  {
    doseNumber: 3,
    label: 'Mũi 3',
    minDaysAfterPrevious: 56,
    recommendedDaysAfterPrevious: 150,
  },
] as VaccineDose[];
// 2026-01-01 09:00 in Vietnam.
const dose1 = {
  doseNumber: 1,
  administeredAt: new Date('2026-01-01T02:00:00Z'),
  source: 'center',
} as VaccinationRecord;

describe('scheduleFor', () => {
  it('nothing given yet: dose 1 is due, the rest come later', () => {
    const s = scheduleFor(vaccine, doses, [], [], '2026-01-01');
    expect(s.doses.map((d) => d.state)).toEqual(['due', 'later', 'later']);
  });

  it('after dose 1: dose 2 has its window from the intervals', () => {
    const s = scheduleFor(vaccine, doses, [dose1], [], '2026-01-10');
    expect(s.doses[0]).toMatchObject({ state: 'done', date: '2026-01-01' });
    expect(s.doses[1]).toMatchObject({
      state: 'upcoming',
      earliestDate: '2026-01-29',
      recommendedDate: '2026-01-31',
    });
    expect(
      scheduleFor(vaccine, doses, [dose1], [], '2026-01-29').doses[1].state,
    ).toBe('due');
    expect(
      scheduleFor(vaccine, doses, [dose1], [], '2026-02-14').doses[1].state,
    ).toBe('due');
    expect(
      scheduleFor(vaccine, doses, [dose1], [], '2026-02-15').doses[1].state,
    ).toBe('overdue');
  });

  it('a booked dose shows its appointment date', () => {
    const booked = {
      id: 'a',
      doseNumber: 2,
      slot: { date: '2026-02-02' },
    } as Appointment & { slot: { date: string } };
    const s = scheduleFor(vaccine, doses, [dose1], [booked], '2026-01-10');
    expect(s.doses[1]).toMatchObject({
      state: 'booked',
      date: '2026-02-02',
      appointmentId: 'a',
    });
    expect(s.doses[2].state).toBe('later');
  });

  it('is complete when every dose is given', () => {
    const all = [1, 2, 3].map(
      (doseNumber) =>
        ({
          doseNumber,
          administeredAt: dose1.administeredAt,
          source: 'center',
        }) as VaccinationRecord,
    );
    expect(scheduleFor(vaccine, doses, all, [], '2026-12-01').complete).toBe(
      true,
    );
  });
});
