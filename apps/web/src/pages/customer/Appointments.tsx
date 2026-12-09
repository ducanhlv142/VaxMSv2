import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowLeft, CalendarClock, CalendarX2, CheckCircle2, Clock3, CreditCard, MapPin, Syringe, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Badge, Button, ButtonLink, Empty, Field, Input, Modal, Skeleton } from '../../components/ui';
import { api, ApiError, post, qs } from '../../lib/api';
import { addDays, APPT_STATUS, dmy, dow, dowLong, hhmm, money, PAY_METHOD, PAY_STATUS, todayVN } from '../../lib/format';
import type { Appointment, AppointmentStatus, Paginated, Slot } from '../../lib/types';

const ACTIVE: AppointmentStatus[] = ['pending_payment', 'confirmed', 'checked_in'];
const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

export function AppointmentList() {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const q = useQuery({ queryKey: ['appointments'], queryFn: () => api<Paginated<Appointment>>(`/appointments${qs({ pageSize: 100 })}`) });
  const list = useMemo(() => (q.data?.items ?? []).filter((a) => (tab === 'upcoming' ? ACTIVE.includes(a.status) : !ACTIVE.includes(a.status))), [q.data, tab]);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-extrabold tracking-tight">Lịch hẹn</h1><p className="mt-1 text-muted">Lịch tiêm của bạn và người thân.</p></div>
        <ButtonLink to="/dat-lich">Đặt lịch mới</ButtonLink>
      </div>
      <div role="tablist" className="mt-6 inline-flex rounded-2xl bg-white p-1 ring-1 ring-line">
        {(['upcoming', 'past'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)} className={clsx('relative rounded-xl px-5 py-2 text-sm font-semibold', tab === t ? 'text-white' : 'text-muted')}>
            {tab === t && <motion.span layoutId="tab" className="absolute inset-0 rounded-xl bg-primary" />}
            <span className="relative">{t === 'upcoming' ? 'Sắp tới' : 'Đã qua'}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 flex flex-col gap-3">
        {q.isLoading && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28" />)}
        {list.map((a, i) => (
          <motion.div key={a.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Link to={`/lich-hen/${a.id}`} className="group flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#BFD0F5] hover:shadow-card sm:flex-nowrap sm:p-5">
              {a.slot && (
                <div className="flex w-20 flex-none flex-col items-center rounded-2xl bg-tint py-2.5 text-primary-dark">
                  <span className="text-xs font-bold">{dow(a.slot.date)}</span>
                  <span className="text-2xl font-extrabold">{a.slot.date.slice(8)}</span>
                  <span className="text-xs font-semibold">th {Number(a.slot.date.slice(5, 7))}</span>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-bold">{a.vaccine?.name} · mũi {a.doseNumber}</div>
                <div className="mt-0.5 text-sm text-muted">{a.patient?.fullName} · {a.slot && hhmm(a.slot.startTime)} · {a.slot?.center?.name}</div>
                <div className="mt-2 flex flex-wrap gap-2"><Badge tone={APPT_STATUS[a.status].tone} dot>{APPT_STATUS[a.status].label}</Badge><Badge tone={PAY_STATUS[a.paymentStatus].tone}>{PAY_STATUS[a.paymentStatus].label}</Badge></div>
              </div>
              <div className="text-right"><div className="font-bold">{money(a.price)}</div><div className="text-xs text-muted">{a.code}</div></div>
            </Link>
          </motion.div>
        ))}
        {q.data && list.length === 0 && <Empty icon={<CalendarClock className="size-6" />} title={tab === 'upcoming' ? 'Chưa có lịch hẹn sắp tới' : 'Chưa có lịch hẹn nào đã qua'} action={tab === 'upcoming' ? <ButtonLink to="/dat-lich">Đặt lịch tiêm</ButtonLink> : undefined} />}
      </div>
    </div>
  );
}

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  return <span className="tabular-nums">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

export function AppointmentDetail() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const payResult = sp.get('thanh-toan');
  const q = useQuery({
    queryKey: ['appointment', id],
    queryFn: () => api<Appointment>(`/appointments/${id}`),
    refetchInterval: (query) => (payResult && query.state.data?.status === 'pending_payment' ? 3000 : false),
  });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['appointment', id] }); void qc.invalidateQueries({ queryKey: ['appointments'] }); };
  const pay = useMutation({ mutationFn: (provider?: 'vnpay' | 'momo') => post<{ payUrl: string }>(`/appointments/${id}/pay`, { provider }), onSuccess: (r) => window.location.assign(r.payUrl), onError: (e) => toast.error(err(e)) });
  const a = q.data;

  useEffect(() => {
    if (!a || !payResult) return;
    if (a.paymentStatus === 'paid') { toast.success('Thanh toán thành công, lịch hẹn đã được xác nhận'); setSp({}, { replace: true }); }
    else if (payResult === 'failed' && a.status === 'pending_payment') { toast.error('Thanh toán chưa thành công. Bạn có thể thử lại.'); setSp({}, { replace: true }); }
  }, [a, payResult, setSp]);

  if (q.isLoading) return <div className="mx-auto max-w-4xl px-4 py-10"><Skeleton className="h-96" /></div>;
  if (!a) return <div className="mx-auto max-w-3xl px-4 py-16"><Empty title="Không tìm thấy lịch hẹn" action={<ButtonLink to="/lich-hen" variant="secondary">Về lịch hẹn</ButtonLink>} /></div>;
  const st = APPT_STATUS[a.status];
  const showQr = a.status === 'confirmed' || a.status === 'checked_in' || a.status === 'pending_payment';
  const canChange = a.status === 'confirmed' || a.status === 'pending_payment';
  const headTone = a.status === 'completed' ? 'from-ok to-[#0B5E45]' : a.status === 'cancelled' || a.status === 'expired' || a.status === 'no_show' ? 'from-[#5D6B85] to-[#3B475E]' : 'from-primary to-navy';

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link to="/lich-hen" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary"><ArrowLeft className="size-4" />Lịch hẹn</Link>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-4 grid overflow-hidden rounded-[1.75rem] bg-white shadow-card ring-1 ring-line md:grid-cols-[1fr_300px]">
        <div className="flex flex-col">
          <div className={`relative overflow-hidden bg-gradient-to-br ${headTone} p-6 text-white`}>
            <div aria-hidden className="absolute -top-16 -right-16 size-56 rounded-full border border-white/15" />
            <div className="relative flex items-center gap-2 text-sm text-white/80">Mã lịch hẹn <b className="tracking-widest text-white">{a.code}</b></div>
            <h1 className="relative mt-2 text-3xl font-extrabold tracking-tight">{a.vaccine?.name}</h1>
            <div className="relative mt-1 text-white/85">Mũi {a.doseNumber} · {a.patient?.fullName}</div>
            <div className="relative mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{st.label}</span><span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{PAY_STATUS[a.paymentStatus].label}</span></div>
          </div>
          <dl className="grid gap-4 p-6 sm:grid-cols-2">
            {[
              { icon: Clock3, k: 'Thời gian', v: a.slot ? `${hhmm(a.slot.startTime)}–${hhmm(a.slot.endTime)}, ${dowLong(a.slot.date)} ${dmy(a.slot.date)}` : '' },
              { icon: MapPin, k: 'Cơ sở', v: a.slot?.center ? `${a.slot.center.name} · ${a.slot.center.address}` : '' },
              { icon: CreditCard, k: 'Thanh toán', v: `${PAY_METHOD[a.paymentMethod]} · ${money(a.price)}` },
              { icon: Syringe, k: 'Người tiêm', v: a.patient?.fullName ?? '' },
            ].map((r) => (
              <div key={r.k} className="flex gap-3"><span className="grid size-10 flex-none place-items-center rounded-xl bg-tint text-primary"><r.icon className="size-5" /></span><div><dt className="text-xs text-muted">{r.k}</dt><dd className="font-semibold">{r.v}</dd></div></div>
            ))}
          </dl>
          {a.status === 'pending_payment' && a.paymentDeadline && (
            <div className="mx-6 mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-warn-bg p-4 text-warn">
              <Clock3 className="size-5" />
              <span className="flex-1 text-sm font-semibold">Chờ thanh toán, giữ chỗ còn <Countdown until={a.paymentDeadline} /></span>
              <Button size="sm" loading={pay.isPending} onClick={() => pay.mutate(a.paymentMethod === 'at_center' ? undefined : a.paymentMethod)}>Thanh toán ngay</Button>
            </div>
          )}
          {a.status === 'cancelled' && a.cancelReason && <p className="mx-6 mb-4 rounded-2xl bg-bg p-4 text-sm text-muted">Lý do huỷ: {a.cancelReason}</p>}
          {a.paymentStatus === 'refund_pending' && <p className="mx-6 mb-4 rounded-2xl bg-tint p-4 text-sm text-primary-dark">Tiền sẽ được hoàn về phương thức thanh toán ban đầu. Nhân viên sẽ xác nhận khi hoàn xong.</p>}
          {canChange && (
            <div className="mt-auto flex flex-wrap gap-2 border-t border-line p-6">
              <Button variant="secondary" onClick={() => setMoveOpen(true)} disabled={a.rescheduleCount >= 3}><CalendarClock className="size-4" />Đổi giờ {a.rescheduleCount > 0 && `(${a.rescheduleCount}/3)`}</Button>
              <Button variant="danger" onClick={() => setCancelOpen(true)}><CalendarX2 className="size-4" />Huỷ lịch</Button>
            </div>
          )}
        </div>
        <div className="relative flex flex-col items-center justify-center gap-3 border-t-2 border-dashed border-line-strong bg-bg/60 p-6 md:border-t-0 md:border-l-2">
          <span aria-hidden className="absolute -top-3 -left-3 hidden size-6 rounded-full bg-bg md:block" />
          <span aria-hidden className="absolute -bottom-3 -left-3 hidden size-6 rounded-full bg-bg md:block" />
          {showQr ? (
            <>
              <div className="rounded-3xl bg-white p-4 shadow-card"><img src={`/api/appointments/${a.id}/qr.svg`} alt={`Mã QR lịch hẹn ${a.code}`} className="size-48" /></div>
              <div className="text-xl font-extrabold tracking-[0.2em]">{a.code}</div>
              <p className="text-center text-sm text-muted">Đưa mã này ở quầy khi đến tiêm</p>
            </>
          ) : a.status === 'completed' ? (
            <><CheckCircle2 className="size-16 text-ok" /><p className="text-center font-semibold">Đã tiêm. Mũi này đã vào sổ tiêm.</p><ButtonLink to="/so-tiem" variant="secondary" size="sm">Mở sổ tiêm</ButtonLink></>
          ) : (
            <><XCircle className="size-16 text-muted" /><p className="text-center font-semibold text-muted">{st.label}</p><ButtonLink to={`/dat-lich?patient=${a.patientId}&vaccine=${a.vaccineId}`} size="sm">Đặt lại</ButtonLink></>
          )}
        </div>
      </motion.div>
      <CancelModal open={cancelOpen} onClose={() => setCancelOpen(false)} a={a} onDone={refresh} />
      <RescheduleModal open={moveOpen} onClose={() => setMoveOpen(false)} a={a} onDone={refresh} />
    </div>
  );
}

function CancelModal({ open, onClose, a, onDone }: { open: boolean; onClose: () => void; a: Appointment; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const m = useMutation({ mutationFn: () => post(`/appointments/${a.id}/cancel`, { reason: reason.trim() || undefined }), onSuccess: () => { toast.success('Đã huỷ lịch hẹn'); onClose(); onDone(); } });
  return (
    <Modal open={open} onClose={onClose} title="Huỷ lịch hẹn?">
      <p className="text-sm text-muted">{a.paymentStatus === 'paid' ? 'Lịch đã thanh toán: tiền sẽ được hoàn về phương thức ban đầu sau khi nhân viên xử lý.' : 'Chỗ của bạn sẽ được trả lại cho người khác.'}</p>
      <Field label="Lý do (không bắt buộc)" className="mt-4">{(id) => <Input id={id} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      {m.error && <p role="alert" className="mt-3 text-sm text-bad">{err(m.error)}</p>}
      <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Giữ lịch</Button><Button variant="danger" loading={m.isPending} onClick={() => m.mutate()}>Huỷ lịch hẹn</Button></div>
    </Modal>
  );
}

function RescheduleModal({ open, onClose, a, onDone }: { open: boolean; onClose: () => void; a: Appointment; onDone: () => void }) {
  const from = todayVN();
  const slots = useQuery({ queryKey: ['slots', a.slot?.centerId, from], queryFn: () => api<Slot[]>(`/slots${qs({ centerId: a.slot?.centerId, from, to: addDays(from, 20) })}`), enabled: open && !!a.slot });
  const [date, setDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const dates = useMemo(() => [...new Set((slots.data ?? []).filter((s) => s.available > 0).map((s) => s.date))].slice(0, 14), [slots.data]);
  useEffect(() => { if (!date && dates.length) setDate(dates[0]); }, [dates, date]);
  const m = useMutation({ mutationFn: () => post(`/appointments/${a.id}/reschedule`, { slotId }), onSuccess: () => { toast.success('Đã đổi giờ tiêm'); onClose(); onDone(); } });
  return (
    <Modal open={open} onClose={onClose} title="Đổi giờ tiêm" wide>
      <p className="text-sm text-muted">Cùng cơ sở {a.slot?.center?.name}. Mỗi lịch đổi tối đa 3 lần.</p>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
        {dates.map((d) => (
          <button key={d} type="button" aria-pressed={d === date} onClick={() => { setDate(d); setSlotId(''); }} className={clsx('flex w-16 flex-none flex-col items-center rounded-2xl border-2 py-2', d === date ? 'border-primary bg-primary text-white' : 'border-line')}>
            <span className="text-xs">{dow(d)}</span><span className="text-lg font-extrabold">{d.slice(8)}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {slots.data?.filter((s) => s.date === date).map((s) => (
          <button key={s.id} type="button" disabled={s.available === 0 || s.id === a.slotId} aria-pressed={s.id === slotId} onClick={() => setSlotId(s.id)} className={clsx('rounded-xl border-2 py-2 text-sm font-bold', s.id === slotId ? 'border-primary bg-tint text-primary-dark' : 'border-line', (s.available === 0 || s.id === a.slotId) && 'opacity-40')}>{hhmm(s.startTime)}</button>
        ))}
      </div>
      {m.error && <p role="alert" className="mt-3 text-sm text-bad">{err(m.error)}</p>}
      <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Đóng</Button><Button disabled={!slotId} loading={m.isPending} onClick={() => m.mutate()}>Xác nhận đổi giờ</Button></div>
    </Modal>
  );
}
