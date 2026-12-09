import type { AppointmentStatus, DoseState, PaymentMethod, PaymentStatus, Relationship } from './types';

const VN = 'Asia/Ho_Chi_Minh';

export const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

/** YYYY-MM-DD → 22/12/2026 */
export const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

export const hhmm = (t: string) => t.slice(0, 5);

/** An instant → its Vietnam calendar date, YYYY-MM-DD. */
export const vnDate = (iso: string | Date) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

export const todayVN = () => vnDate(new Date());

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const dow = (date: string) => DOW[new Date(`${date}T00:00:00Z`).getUTCDay()];
export const dowLong = (date: string) => ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][new Date(`${date}T00:00:00Z`).getUTCDay()];

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { timeZone: VN, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

export function age(dob: string | null): string {
  if (!dob) return '';
  const [y, m, d] = dob.split('-').map(Number);
  const [ty, tm, td] = todayVN().split('-').map(Number);
  const months = (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0);
  if (months < 1) return 'sơ sinh';
  if (months < 24) return `${months} tháng tuổi`;
  return `${Math.floor(months / 12)} tuổi`;
}

export const initials = (name: string) => {
  const w = name.trim().split(/\s+/);
  return (w.length > 1 ? w[w.length - 1].slice(0, 2) : w[0].slice(0, 2)).replace(/^./, (c) => c.toUpperCase());
};

export const RELATIONSHIP: Record<Relationship, string> = {
  self: 'Chính chủ', child: 'Con', spouse: 'Vợ/chồng', parent: 'Bố/mẹ', sibling: 'Anh chị em', grandparent: 'Ông/bà', other: 'Khác',
};

export const APPT_STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: 'Chờ thanh toán', tone: 'warn' },
  confirmed: { label: 'Đã xác nhận', tone: 'primary' },
  checked_in: { label: 'Đã check-in', tone: 'primary' },
  completed: { label: 'Đã tiêm', tone: 'ok' },
  cancelled: { label: 'Đã hủy', tone: 'neutral' },
  expired: { label: 'Hết hạn thanh toán', tone: 'neutral' },
  no_show: { label: 'Vắng mặt', tone: 'bad' },
};

export const PAY_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  unpaid: { label: 'Chưa thanh toán', tone: 'warn' },
  paid: { label: 'Đã thanh toán', tone: 'ok' },
  refund_pending: { label: 'Chờ hoàn tiền', tone: 'warn' },
  refunded: { label: 'Đã hoàn tiền', tone: 'neutral' },
};

export const PAY_METHOD: Record<PaymentMethod, string> = { at_center: 'Tại quầy', vnpay: 'VNPay', momo: 'Ví MoMo' };

export const DOSE_STATE: Record<DoseState, { label: string; bar: string; text: string }> = {
  done: { label: 'Đã tiêm', bar: 'bg-ok-bright', text: 'text-ok' },
  booked: { label: 'Đã đặt', bar: 'bg-primary', text: 'text-primary-dark' },
  upcoming: { label: 'Sắp tới', bar: 'bg-primary-soft', text: 'text-primary-dark' },
  due: { label: 'Đến hạn', bar: 'bg-warn-bright', text: 'text-warn' },
  overdue: { label: 'Quá hạn', bar: 'bg-bad-bright', text: 'text-bad' },
  later: { label: 'Chưa tới', bar: 'bg-line', text: 'text-muted' },
};

export type Tone = 'primary' | 'ok' | 'warn' | 'bad' | 'neutral';
