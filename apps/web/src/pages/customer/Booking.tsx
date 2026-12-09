import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Building2, Check, ChevronLeft, ChevronRight, CreditCard, Info, Plus, Store, Wallet } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PatientForm } from '../../components/PatientForm';
import { Avatar, Button, Card, Empty, Modal, Skeleton } from '../../components/ui';
import { api, ApiError, post, qs } from '../../lib/api';
import { addDays, age, dmy, dow, dowLong, hhmm, money, PAY_METHOD, RELATIONSHIP, todayVN } from '../../lib/format';
import type { Appointment, Center, Paginated, Patient, PaymentMethod, Slot, Vaccine, VaccineSchedule } from '../../lib/types';

const STEPS = ['Người tiêm', 'Vaccine', 'Cơ sở & giờ', 'Thanh toán'];

function monthsOld(dob: string | null) {
  if (!dob) return undefined;
  const [y, m, d] = dob.split('-').map(Number);
  const [ty, tm, td] = todayVN().split('-').map(Number);
  return (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0);
}

function Choice({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} aria-pressed={active} onClick={onClick} className={clsx('relative flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition', active ? 'border-primary bg-tint/50 shadow-[0_0_0_4px_rgba(26,86,232,0.08)]' : 'border-line bg-white hover:border-primary/35', disabled && 'cursor-not-allowed opacity-50')}>
      {children}
      {active && <span className="ml-auto grid size-6 flex-none place-items-center rounded-full bg-primary text-white"><Check className="size-4" strokeWidth={3} /></span>}
    </button>
  );
}

export default function Booking() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [patientId, setPatientId] = useState(sp.get('patient') ?? '');
  const [vaccineId, setVaccineId] = useState(sp.get('vaccine') ?? '');
  const [centerId, setCenterId] = useState('');
  const [date, setDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('vnpay');
  const [adding, setAdding] = useState(false);

  const patients = useQuery({ queryKey: ['patients'], queryFn: () => api<Patient[]>('/patients') });
  const patient = patients.data?.find((p) => p.id === patientId);
  const months = monthsOld(patient?.dateOfBirth ?? null);
  const vaccines = useQuery({ queryKey: ['vaccines', 'booking', months], queryFn: () => api<Paginated<Vaccine>>(`/vaccines${qs({ pageSize: 100, ageMonths: months })}`), enabled: !!patient });
  const allVaccine = useQuery({ queryKey: ['vaccine', vaccineId], queryFn: () => api<Vaccine>(`/vaccines/${vaccineId}`), enabled: !!vaccineId });
  const schedule = useQuery({ queryKey: ['schedule', patientId], queryFn: () => api<VaccineSchedule[]>(`/patients/${patientId}/schedule`), enabled: !!patientId });
  const centers = useQuery({ queryKey: ['centers'], queryFn: () => api<Center[]>('/centers') });
  const pay = useQuery({ queryKey: ['pay-config'], queryFn: () => api<{ mode: string; providers: ('vnpay' | 'momo')[] }>('/payments/config') });
  const from = todayVN();
  const to = addDays(from, 20);
  const slots = useQuery({ queryKey: ['slots', centerId, from], queryFn: () => api<Slot[]>(`/slots${qs({ centerId, from, to })}`), enabled: !!centerId });

  useEffect(() => {
    if (!patientId && patients.data?.length) setPatientId(patients.data.find((p) => p.relationship === 'self')?.id ?? patients.data[0].id);
  }, [patients.data, patientId]);
  useEffect(() => {
    if (!centerId && centers.data?.length) setCenterId(centers.data[0].id);
  }, [centers.data, centerId]);
  useEffect(() => {
    if (pay.data && !pay.data.providers.includes(method as 'vnpay')) setMethod(pay.data.providers[0] ?? 'at_center');
  }, [pay.data, method]);

  const days = useMemo(() => {
    const by = new Map<string, Slot[]>();
    for (const s of slots.data ?? []) by.set(s.date, [...(by.get(s.date) ?? []), s]);
    return Array.from({ length: 14 }, (_, i) => addDays(from, i)).map((d) => ({ date: d, slots: by.get(d) ?? [] }));
  }, [slots.data, from]);
  useEffect(() => {
    if (slots.data && (!date || !days.some((d) => d.date === date && d.slots.length))) {
      setDate(days.find((d) => d.slots.some((s) => s.available > 0))?.date ?? '');
      setSlotId('');
    }
  }, [slots.data, days, date]);

  const vaccine = vaccines.data?.items.find((v) => v.id === vaccineId) ?? allVaccine.data;
  const sched = schedule.data?.find((s) => s.vaccine.id === vaccineId);
  const nextDose = sched?.doses.find((d) => d.state !== 'done');
  const slot = slots.data?.find((s) => s.id === slotId);
  const center = centers.data?.find((c) => c.id === centerId);

  const create = useMutation({
    mutationFn: () => post<{ appointment: Appointment; payUrl: string | null }>('/appointments', { patientId, vaccineId, slotId, paymentMethod: method }),
    onSuccess: ({ appointment, payUrl }) => {
      if (payUrl) window.location.assign(payUrl);
      else nav(`/lich-hen/${appointment.id}?moi=1`);
    },
  });

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [step]);
  const canNext = [!!patient, !!vaccine && !sched?.complete, !!slot, true][step];
  const next = () => (step < 3 ? setStep(step + 1) : create.mutate());

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Đặt lịch tiêm</h1>
      <ol className="mt-6 flex gap-2 overflow-x-auto pb-1" aria-label="Các bước">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined} className="flex items-center gap-2.5 whitespace-nowrap">
              <span className={clsx('grid size-9 place-items-center rounded-full text-sm font-bold transition', i < step ? 'bg-ok text-white' : i === step ? 'bg-primary text-white shadow-btn' : 'bg-white text-muted ring-1 ring-line-strong')}>
                {i < step ? <Check className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className={clsx('text-sm font-semibold', i === step ? 'text-ink' : 'text-muted')}>{s}</span>
            </button>
            {i < STEPS.length - 1 && <span className={clsx('h-0.5 min-w-6 flex-1 rounded', i < step ? 'bg-ok' : 'bg-line')} />}
          </li>
        ))}
      </ol>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="overflow-hidden p-5 sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
              {step === 0 && (
                <section>
                  <h2 className="text-xl font-bold">Ai sẽ tiêm?</h2>
                  <p className="mt-1 text-sm text-muted">Chọn một thành viên trong sổ tiêm gia đình.</p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {patients.isLoading && <><Skeleton className="h-20" /><Skeleton className="h-20" /></>}
                    {patients.data?.map((p) => (
                      <Choice key={p.id} active={p.id === patientId} onClick={() => { setPatientId(p.id); }}>
                        <Avatar name={p.fullName} tone={p.relationship === 'self' ? 'primary' : p.relationship === 'child' ? 'ok' : 'warn'} />
                        <span><span className="block font-bold">{p.fullName}</span><span className="text-sm text-muted">{RELATIONSHIP[p.relationship]}{p.dateOfBirth ? ` · ${age(p.dateOfBirth)}` : ''}</span></span>
                      </Choice>
                    ))}
                    <button type="button" onClick={() => setAdding(true)} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong p-4 font-semibold text-primary transition hover:border-primary hover:bg-tint/40"><Plus className="size-5" />Thêm người</button>
                  </div>
                </section>
              )}
              {step === 1 && (
                <section>
                  <h2 className="text-xl font-bold">Chọn vaccine cho {patient?.fullName}</h2>
                  <p className="mt-1 text-sm text-muted">{months != null ? 'Chỉ hiện vaccine phù hợp độ tuổi.' : 'Thêm ngày sinh để lọc theo độ tuổi.'} Hệ thống tự tính mũi tiếp theo.</p>
                  <div className="mt-5 grid gap-3">
                    {vaccines.isLoading && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20" />)}
                    {vaccines.data?.items.map((v) => {
                      const s = schedule.data?.find((x) => x.vaccine.id === v.id);
                      const nd = s?.doses.find((d) => d.state !== 'done');
                      return (
                        <Choice key={v.id} active={v.id === vaccineId} disabled={!v.inStock || s?.complete} onClick={() => setVaccineId(v.id)}>
                          <span className="grid size-11 flex-none place-items-center rounded-xl bg-tint text-sm font-extrabold text-primary">{v.doseCount ?? 1}<span className="text-[10px]">mũi</span></span>
                          <span className="min-w-0">
                            <span className="block font-bold">{v.name}</span>
                            <span className="block truncate text-sm text-muted">{v.prevents}</span>
                            <span className="mt-1 flex flex-wrap gap-2 text-xs font-semibold">
                              {s?.complete ? <span className="text-ok">Đã đủ mũi</span> : nd ? <span className={nd.state === 'overdue' ? 'text-bad' : nd.state === 'due' ? 'text-warn' : 'text-primary'}>Mũi {nd.doseNumber}{nd.state === 'overdue' ? ' · quá hạn' : nd.state === 'due' ? ' · đến hạn' : nd.state === 'booked' ? ' · đã đặt lịch' : ''}</span> : <span className="text-primary">Mũi 1</span>}
                              {!v.inStock && <span className="text-muted">Tạm hết</span>}
                            </span>
                          </span>
                          <span className="ml-auto pl-2 text-right font-bold whitespace-nowrap">{money(v.price)}</span>
                        </Choice>
                      );
                    })}
                    {vaccines.data?.items.length === 0 && <Empty title="Chưa có vaccine phù hợp độ tuổi" />}
                  </div>
                </section>
              )}
              {step === 2 && (
                <section>
                  <h2 className="text-xl font-bold">Chọn cơ sở và giờ tiêm</h2>
                  {nextDose?.earliestDate && nextDose.earliestDate > from && <p className="mt-2 flex items-start gap-2 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn"><Info className="mt-0.5 size-4 flex-none" />Mũi {nextDose.doseNumber} chỉ tiêm được từ {dmy(nextDose.earliestDate)}.</p>}
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {centers.data?.map((c) => (
                      <Choice key={c.id} active={c.id === centerId} onClick={() => { setCenterId(c.id); setSlotId(''); setDate(''); }}>
                        <span className="grid size-11 flex-none place-items-center rounded-xl bg-tint text-primary"><Building2 className="size-5" /></span>
                        <span><span className="block font-bold">{c.name}</span><span className="text-sm text-muted">{c.address}</span></span>
                      </Choice>
                    ))}
                  </div>
                  <div className="mt-6 flex items-center justify-between"><h3 className="font-bold">Ngày</h3><span className="text-sm text-muted">14 ngày tới</span></div>
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
                    {slots.isLoading && Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-20 w-16 flex-none" />)}
                    {slots.data && days.map((d) => {
                      const free = d.slots.reduce((n, s) => n + s.available, 0);
                      const tooEarly = !!nextDose?.earliestDate && d.date < nextDose.earliestDate;
                      const off = free === 0 || tooEarly;
                      return (
                        <button key={d.date} type="button" disabled={off} aria-pressed={d.date === date} onClick={() => { setDate(d.date); setSlotId(''); }} className={clsx('flex w-16 flex-none flex-col items-center rounded-2xl border-2 py-2.5 transition', d.date === date ? 'border-primary bg-primary text-white shadow-btn' : 'border-line bg-white hover:border-primary/40', off && 'opacity-40')}>
                          <span className="text-xs font-semibold opacity-80">{dow(d.date)}</span>
                          <span className="text-xl font-extrabold">{d.date.slice(8)}</span>
                          <span className="text-[11px] opacity-80">{off ? '—' : `${free} chỗ`}</span>
                        </button>
                      );
                    })}
                  </div>
                  {date && (
                    <>
                      <h3 className="mt-5 font-bold">Giờ · {dowLong(date)} {dmy(date)}</h3>
                      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                        {days.find((d) => d.date === date)?.slots.map((s) => (
                          <button key={s.id} type="button" disabled={s.available === 0} aria-pressed={s.id === slotId} onClick={() => setSlotId(s.id)} className={clsx('rounded-xl border-2 px-2 py-2.5 text-center transition', s.id === slotId ? 'border-primary bg-tint font-bold text-primary-dark' : 'border-line bg-white hover:border-primary/40', s.available === 0 && 'line-through opacity-40')}>
                            <span className="block font-bold">{hhmm(s.startTime)}</span>
                            <span className={clsx('text-[11px]', s.available <= 2 ? 'text-warn' : 'text-muted')}>{s.available === 0 ? 'Hết chỗ' : `Còn ${s.available}`}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {slots.data && !days.some((d) => d.slots.length) && <Empty title="Cơ sở chưa mở ca trong 2 tuần tới" text="Thử cơ sở khác hoặc chat với nhân viên." />}
                </section>
              )}
              {step === 3 && (
                <section>
                  <h2 className="text-xl font-bold">Thanh toán</h2>
                  <p className="mt-1 text-sm text-muted">Thanh toán online giữ chỗ cho bạn ngay. Thanh toán tại quầy khi đến tiêm.</p>
                  {pay.data?.mode && pay.data.mode !== 'production' && <p className="mt-3 rounded-xl bg-warn-bg px-3 py-2 text-sm font-medium text-warn">Môi trường thử nghiệm ({pay.data.mode}): không trừ tiền thật.</p>}
                  <div className="mt-5 grid gap-3">
                    {pay.data?.providers.includes('vnpay') && <Choice active={method === 'vnpay'} onClick={() => setMethod('vnpay')}><span className="grid size-11 place-items-center rounded-xl bg-[#E8F1FF] text-[#005BAA]"><CreditCard className="size-5" /></span><span><b className="block">VNPay</b><span className="text-sm text-muted">Thẻ ATM, Visa/Master, QR ngân hàng</span></span></Choice>}
                    {pay.data?.providers.includes('momo') && <Choice active={method === 'momo'} onClick={() => setMethod('momo')}><span className="grid size-11 place-items-center rounded-xl bg-[#FCE8F3] text-[#A50064]"><Wallet className="size-5" /></span><span><b className="block">Ví MoMo</b><span className="text-sm text-muted">Quét mã hoặc mở app MoMo</span></span></Choice>}
                    <Choice active={method === 'at_center'} onClick={() => setMethod('at_center')}><span className="grid size-11 place-items-center rounded-xl bg-ok-bg text-ok"><Store className="size-5" /></span><span><b className="block">Tại quầy</b><span className="text-sm text-muted">Trả tiền mặt hoặc thẻ khi check-in</span></span></Choice>
                  </div>
                  {create.error && <div role="alert" className="mt-4 rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad">{create.error instanceof ApiError ? create.error.message : 'Có lỗi xảy ra'}</div>}
                </section>
              )}
            </motion.div>
          </AnimatePresence>
          <div className="mt-8 flex justify-between gap-3 border-t border-line pt-5">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}><ChevronLeft className="size-4" />Quay lại</Button>
            <Button onClick={next} disabled={!canNext} loading={create.isPending} size="md">
              {step < 3 ? <>Tiếp tục<ChevronRight className="size-4" /></> : method === 'at_center' ? 'Xác nhận đặt lịch' : `Thanh toán ${PAY_METHOD[method]}`}
            </Button>
          </div>
        </Card>

        <aside className="sticky top-24 overflow-hidden rounded-3xl bg-navy p-6 text-white shadow-float">
          <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full border border-white/10" />
          <h2 className="relative font-bold">Tóm tắt lịch hẹn</h2>
          <dl className="relative mt-4 flex flex-col gap-3 text-sm">
            {[
              ['Người tiêm', patient?.fullName],
              ['Vaccine', vaccine ? `${vaccine.name}${nextDose ? ` · mũi ${nextDose.doseNumber}` : ''}` : undefined],
              ['Cơ sở', center?.name],
              ['Thời gian', slot ? `${hhmm(slot.startTime)} · ${dowLong(slot.date)} ${dmy(slot.date)}` : undefined],
              ['Thanh toán', step === 3 ? PAY_METHOD[method] : undefined],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-white/10 pb-3">
                <dt className="text-[#9FB3DC]">{k}</dt>
                <dd className={clsx('text-right font-semibold', !v && 'text-[#5D74A6]')}>{v ?? 'Chưa chọn'}</dd>
              </div>
            ))}
          </dl>
          <div className="relative mt-4 flex items-end justify-between">
            <span className="text-[#9FB3DC]">Tổng cộng</span>
            <motion.span key={vaccine?.price ?? 0} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-3xl font-extrabold">{vaccine ? money(vaccine.price) : '—'}</motion.span>
          </div>
          {method !== 'at_center' && step === 3 && <p className="relative mt-3 text-xs text-[#9FB3DC]">Chỗ được giữ 30 phút trong lúc bạn thanh toán.</p>}
        </aside>
      </div>
      <Modal open={adding} onClose={() => setAdding(false)} title="Thêm người vào sổ tiêm" wide>
        <PatientForm onDone={(p) => { setAdding(false); setPatientId(p.id); }} />
      </Modal>
    </div>
  );
}
