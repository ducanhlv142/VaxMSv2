import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { addDays, vnInstant, vnToday } from '../../common/utils/vn-time.js';
import { EXPIRY_WARNING_DAYS } from '../catalog/inventory.service.js';

/** Doses available below this, per vaccine and center, count as low stock. */
export const LOW_STOCK = 10;

export interface DashboardQuery {
  from?: string;
  to?: string;
  centerId?: string;
}

/** Numbers for the admin and staff home page. Dates are Vietnam calendar days. */
@Injectable()
export class DashboardService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  async get(q: DashboardQuery) {
    const to = q.to ?? vnToday();
    const from = q.from ?? addDays(to, -29);
    const start = vnInstant(from);
    const end = vnInstant(addDays(to, 1));
    const c = q.centerId ?? null;
    const today = vnToday();

    const [
      revenueByDay,
      injectionsByDay,
      statusRows,
      topVaccines,
      lowStock,
      expiring,
      [refunds],
      [chats],
      [todayRow],
    ] = await Promise.all([
      this.db.query(
        `SELECT DATE(CONVERT_TZ(a.paid_at, '+00:00', '+07:00')) AS day, SUM(a.price) AS revenue, COUNT(*) AS count
         FROM appointments a JOIN slots s ON s.id = a.slot_id
         WHERE a.paid_at >= ? AND a.paid_at < ? AND a.payment_status = 'paid' AND (? IS NULL OR s.center_id = ?)
         GROUP BY day ORDER BY day`,
        [start, end, c, c],
      ),
      this.db.query(
        `SELECT DATE(CONVERT_TZ(r.administered_at, '+00:00', '+07:00')) AS day, COUNT(*) AS count
         FROM vaccination_records r
         WHERE r.source = 'center' AND r.administered_at >= ? AND r.administered_at < ? AND (? IS NULL OR r.center_id = ?)
         GROUP BY day ORDER BY day`,
        [start, end, c, c],
      ),
      this.db.query(
        `SELECT a.status, COUNT(*) AS count FROM appointments a JOIN slots s ON s.id = a.slot_id
         WHERE s.date BETWEEN ? AND ? AND (? IS NULL OR s.center_id = ?) GROUP BY a.status`,
        [from, to, c, c],
      ),
      this.db.query(
        `SELECT v.id, v.name, COUNT(*) AS injections FROM vaccination_records r JOIN vaccines v ON v.id = r.vaccine_id
         WHERE r.source = 'center' AND r.administered_at >= ? AND r.administered_at < ? AND (? IS NULL OR r.center_id = ?)
         GROUP BY v.id, v.name ORDER BY injections DESC LIMIT 5`,
        [start, end, c, c],
      ),
      this.db.query(
        `SELECT v.id AS vaccineId, v.name AS vaccineName, ce.id AS centerId, ce.name AS centerName,
                COALESCE(SUM(CASE WHEN l.expiry_date >= ? THEN l.quantity END), 0) AS available
         FROM inventory_lots l JOIN vaccines v ON v.id = l.vaccine_id AND v.status = 'active' JOIN centers ce ON ce.id = l.center_id AND ce.active = 1
         WHERE (? IS NULL OR l.center_id = ?)
         GROUP BY v.id, v.name, ce.id, ce.name HAVING available < ? ORDER BY available`,
        [today, c, c, LOW_STOCK],
      ),
      this.db.query(
        `SELECT l.id, l.lot_number AS lotNumber, l.expiry_date AS expiryDate, l.quantity, v.name AS vaccineName, ce.name AS centerName
         FROM inventory_lots l JOIN vaccines v ON v.id = l.vaccine_id JOIN centers ce ON ce.id = l.center_id
         WHERE l.quantity > 0 AND l.expiry_date BETWEEN ? AND ? AND (? IS NULL OR l.center_id = ?) ORDER BY l.expiry_date`,
        [today, addDays(today, EXPIRY_WARNING_DAYS), c, c],
      ),
      this.db.query(
        `SELECT COUNT(*) AS n FROM appointments WHERE payment_status = 'refund_pending'`,
      ),
      this.db.query(
        `SELECT COUNT(*) AS n FROM conversations WHERE last_message_at IS NOT NULL AND (staff_read_at IS NULL OR staff_read_at < last_message_at)`,
      ),
      this.db.query(
        `SELECT COUNT(*) AS booked, SUM(a.status IN ('checked_in', 'completed')) AS arrived FROM appointments a JOIN slots s ON s.id = a.slot_id
         WHERE s.date = ? AND a.status IN ('confirmed', 'pending_payment', 'checked_in', 'completed') AND (? IS NULL OR s.center_id = ?)`,
        [today, c, c],
      ),
    ]);

    const byStatus = Object.fromEntries(
      (statusRows as { status: string; count: string }[]).map((r) => [
        r.status,
        Number(r.count),
      ]),
    );
    const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
    const ended = (byStatus.completed ?? 0) + (byStatus.no_show ?? 0);
    const day = (d: Date | string) =>
      typeof d === 'string'
        ? d.slice(0, 10)
        : new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
    const rev = (
      revenueByDay as { day: Date | string; revenue: string; count: string }[]
    ).map((r) => ({
      day: day(r.day),
      revenue: Number(r.revenue),
      count: Number(r.count),
    }));
    return {
      range: { from, to, centerId: c },
      revenue: { total: rev.reduce((a, r) => a + r.revenue, 0), byDay: rev },
      injections: {
        total: (injectionsByDay as { count: string }[]).reduce(
          (a, r) => a + Number(r.count),
          0,
        ),
        byDay: (injectionsByDay as { day: Date | string; count: string }[]).map(
          (r) => ({ day: day(r.day), count: Number(r.count) }),
        ),
      },
      appointments: {
        total,
        byStatus,
        cancellationRate: total ? (byStatus.cancelled ?? 0) / total : 0,
        noShowRate: ended ? (byStatus.no_show ?? 0) / ended : 0,
      },
      today: {
        booked: Number(todayRow.booked),
        arrived: Number(todayRow.arrived ?? 0),
      },
      topVaccines: (
        topVaccines as { id: string; name: string; injections: string }[]
      ).map((v) => ({ ...v, injections: Number(v.injections) })),
      lowStock: (lowStock as { available: string }[]).map((r) => ({
        ...r,
        available: Number(r.available),
      })),
      expiringLots: expiring,
      pendingRefunds: Number(refunds.n),
      unreadChats: Number(chats.n),
    };
  }
}
