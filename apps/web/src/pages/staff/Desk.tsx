import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, LogIn, ScanLine, Search, Syringe, UserX, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Card, Empty, Field, Input, Modal, Select, Skeleton, Textarea } from '../../components/ui';
import { api, ApiError, post, qs } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { age, APPT_STATUS, dmy, DOSE_STATE, hhmm, money, PAY_METHOD, PAY_STATUS, todayVN } from '../../lib/format';
import type { Appointment, AppointmentStatus, Lot, Paginated, Patient, VaccinationRecord, VaccineSchedule } from '../../lib/types';
import { CenterSelect, PageHead, useCenters } from './common';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');
const FILTERS: { v: '' | AppointmentStatus; l: string }[] = [
  { v: '', l: 'Tất cả' }, { v: 'confirmed', l: 'Chờ đến' }, { v: 'checked_in', l: 'Đã check-in' }, { v: 'completed', l: 'Đã tiêm' }, { v: 'pending_payment', l: 'Chờ thanh toán' }, { v: 'no_show', l: 'Vắng' },
];

export default function Desk() {
  const centers = useCenters();
  const [centerId, setCenterId] = useState('');
  const [date, setDate] = useState(todayVN());
  const [status, setStatus] = useState<'' | AppointmentStatus>('');
  const [search, setSearch] = useState('');
  const [code, setCode] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => { if (!centerId && centers.data?.[0]) setCenterId(centers.data[0].id); }, [centers.data, centerId]);
  const list = useQuery({
    queryKey: ['desk', centerId, date, status, search],
    queryFn: () => api<Paginated<Appointment>>(`/staff/appointments${qs({ centerId, date, status, search, pageSize: 100 })}`),
    enabled: !!centerId,
    placeholderData: keepPreviousData,
    refetchInterval: 20_000,
  });
  const all = useQuery({ queryKey: ['desk', centerId, date, 'stats'], queryFn: () => api<Paginated<Appointment>>(`/staff/appointments${qs({ centerId, date, pageSize: 100 })}`), enabled: !!centerId, refetchInterval: 20_000 });
  const count = (s: AppointmentStatus[]) => all.data?.items.filter((a) => s.includes(a.status)).length ?? 0;
  const lookup = useMutation({ mutationFn: (c: string) => api<Appointment>(`/staff/appointments/by-code/${encodeURIComponent(c.trim().toUpperCase())}`), onSuccess: (a) => { setSelected(a.id); setCode(''); }, onError: (e) => toast.error(err(e)) });

  if (centers.data && centers.data.length === 0)
    return <Empty icon={<ScanLine className="size-6" />} title="Chưa có cơ sở tiêm nào" text="Hệ thống mới cài đặt: tạo cơ sở, nhóm vaccine, vaccine, rồi mở ca và nhập kho." action={<Link to="/staff/co-so" className="font-semibold text-primary">Tới trang cài đặt →</Link>} />;
  return (
    <div>
      <PageHead title="Quầy hôm nay" sub="Quét mã QR hoặc nhập mã lịch hẹn để mở đúng khách.">
        <CenterSelect value={centerId} onChange={setCenterId} />
        <Input type="date" aria-label="Ngày" value={date} onChange={(e) => setDate(e.target.value)} className="w-auto" />
      </PageHead>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { l: 'Lịch hôm nay', v: all.data?.items.filter((a) => a.status !== 'cancelled' && a.status !== 'expired').length ?? 0, c: 'bg-tint text-primary' },
          { l: 'Chờ đến', v: count(['confirmed']), c: 'bg-warn-bg text-warn' },
          { l: 'Đang ở quầy', v: count(['checked_in']), c: 'bg-tint text-primary-dark' },
          { l: 'Đã tiêm', v: count(['completed']), c: 'bg-ok-bg text-ok' },
        ].map((k, i) => (
          <motion.div key={k.l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="flex items-center gap-4 p-4"><span className={`grid size-12 place-items-center rounded-2xl text-xl font-extrabold ${k.c}`}>{k.v}</span><span className="font-semibold text-muted">{k.l}</span></Card>
          </motion.div>
        ))}
      </div>

      <form className="mt-5 flex flex-wrap gap-2 rounded-2xl bg-navy p-3" onSubmit={(e) => { e.preventDefault(); if (code.trim()) lookup.mutate(code); }}>
        <div className="relative min-w-56 flex-1">
          <ScanLine className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-primary-soft" aria-hidden />
          <label htmlFor="code" className="sr-only">Mã lịch hẹn</label>
          <input id="code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="Quét QR / nhập mã lịch hẹn (VD: VXAB12CD34)" className="h-12 w-full rounded-xl bg-white/10 pr-4 pl-12 font-semibold tracking-wider text-white uppercase placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9FB3DC] placeholder:normal-case focus:bg-white/15 focus:outline-none" />
        </div>
        <Button type="submit" className="h-12" loading={lookup.isPending}>Mở lịch hẹn</Button>
      </form>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            {FILTERS.map((f) => <button key={f.v} type="button" onClick={() => setStatus(f.v)} className={clsx('rounded-full px-3 py-1.5 text-sm font-semibold', status === f.v ? 'bg-primary text-white' : 'text-muted hover:bg-bg')}>{f.l}</button>)}
            <div className="relative ml-auto w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input aria-label="Tìm tên, SĐT, mã" placeholder="Tên, SĐT, mã" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 pl-9" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-bg text-left text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">Giờ</th><th className="px-4 py-3">Khách</th><th className="px-4 py-3">Vaccine</th><th className="px-4 py-3">Thanh toán</th><th className="px-4 py-3">Trạng thái</th></tr></thead>
              <tbody>
                {list.isLoading && <tr><td colSpan={5} className="p-4"><Skeleton className="h-40" /></td></tr>}
                {list.data?.items.map((a) => (
                  <tr key={a.id} onClick={() => setSelected(a.id)} className={clsx('cursor-pointer border-t border-line transition', selected === a.id ? 'bg-tint/60' : 'hover:bg-bg')}>
                    <td className="px-4 py-3 font-bold">{a.slot && hhmm(a.slot.startTime)}</td>
                    <td className="px-4 py-3"><button type="button" className="text-left font-semibold hover:text-primary" onClick={() => setSelected(a.id)}>{a.patient?.fullName}</button><div className="text-xs tracking-wider text-muted">{a.code}</div></td>
                    <td className="px-4 py-3">{a.vaccine?.name}<div className="text-xs text-muted">Mũi {a.doseNumber}</div></td>
                    <td className="px-4 py-3"><Badge tone={PAY_STATUS[a.paymentStatus].tone}>{PAY_STATUS[a.paymentStatus].label}</Badge><div className="mt-1 text-xs text-muted">{PAY_METHOD[a.paymentMethod]}</div></td>
                    <td className="px-4 py-3"><Badge tone={APPT_STATUS[a.status].tone} dot>{APPT_STATUS[a.status].label}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.data?.items.length === 0 && <div className="p-6"><Empty title="Không có lịch hẹn" text="Đổi ngày, cơ sở hoặc bộ lọc." /></div>}
          </div>
        </Card>
        <AnimatePresence mode="wait">
          {selected ? <Panel key={selected} id={selected} onClose={() => setSelected(null)} /> : (
            <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="hidden xl:block"><Empty icon={<ScanLine className="size-6" />} title="Chọn một lịch hẹn" text="Bấm vào dòng trong bảng hoặc quét mã QR của khách." /></motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Panel({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const q = useQuery({ queryKey: ['staff-appt', id], queryFn: () => api<Appointment>(`/staff/appointments/${id}`) });
  const a = q.data;
  const pat = useQuery({ queryKey: ['staff-patient', a?.patientId], queryFn: () => api<{ patient: Patient; records: VaccinationRecord[]; schedule: VaccineSchedule[] }>(`/staff/patients/${a!.patientId}`), enabled: !!a });
  const lots = useQuery({ queryKey: ['lots', a?.slot?.centerId, a?.vaccineId], queryFn: () => api<Lot[]>(`/staff/inventory${qs({ centerId: a!.slot!.centerId, vaccineId: a!.vaccineId })}`), enabled: !!a?.slot && a.status === 'checked_in' });
  const [collect, setCollect] = useState(true);
  const [lotId, setLotId] = useState('');
  const [notes, setNotes] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const usable = lots.data?.filter((l) => !l.expired && l.quantity > 0) ?? [];
  useEffect(() => { if (!lotId && usable[0]) setLotId(usable[0].id); }, [usable, lotId]);
  const done = (msg: string) => () => { toast.success(msg); void qc.invalidateQueries({ queryKey: ['desk'] }); void qc.invalidateQueries({ queryKey: ['staff-appt', id] }); void qc.invalidateQueries({ queryKey: ['staff-patient'] }); };
  const checkIn = useMutation({ mutationFn: () => post(`/staff/appointments/${id}/check-in`, { collectPayment: a?.paymentStatus === 'unpaid' && collect }), onSuccess: done('Đã check-in'), onError: (e) => toast.error(err(e)) });
  const complete = useMutation({ mutationFn: () => post(`/staff/appointments/${id}/complete`, { lotId: lotId || undefined, notes: notes.trim() || undefined }), onSuccess: done('Đã ghi nhận mũi tiêm vào sổ'), onError: (e) => toast.error(err(e)) });
  const noShow = useMutation({ mutationFn: () => post(`/staff/appointments/${id}/no-show`), onSuccess: done('Đã đánh dấu vắng mặt'), onError: (e) => toast.error(err(e)) });
  const refunded = useMutation({ mutationFn: () => post(`/staff/appointments/${id}/refunded`), onSuccess: done('Đã xác nhận hoàn tiền'), onError: (e) => toast.error(err(e)) });

  return (
    <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} className="fixed inset-0 z-40 overflow-y-auto bg-white p-5 xl:sticky xl:top-6 xl:inset-auto xl:z-auto xl:max-h-[calc(100vh-48px)] xl:rounded-3xl xl:shadow-card xl:ring-1 xl:ring-line">
      {!a ? <Skeleton className="h-96" /> : (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <Avatar name={a.patient?.fullName ?? '?'} />
            <div className="min-w-0 flex-1">
              <div className="text-lg font-bold">{a.patient?.fullName}</div>
              <div className="text-sm text-muted">{a.patient?.dateOfBirth ? `${dmy(a.patient.dateOfBirth)} · ${age(a.patient.dateOfBirth)}` : 'Chưa có ngày sinh'}{a.patient?.phone ? ` · ${a.patient.phone}` : ''}</div>
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-bg"><X className="size-5" /></button>
          </div>
          {a.patient?.medicalNotes && <div className="flex gap-2 rounded-2xl bg-warn-bg p-3 text-sm text-warn"><AlertTriangle className="size-4 flex-none" /><span><b>Lưu ý y tế:</b> {a.patient.medicalNotes}</span></div>}
          <div className="rounded-2xl bg-bg p-4">
            <div className="flex items-center justify-between"><span className="text-xs tracking-widest text-muted">{a.code}</span><Badge tone={APPT_STATUS[a.status].tone} dot>{APPT_STATUS[a.status].label}</Badge></div>
            <div className="mt-2 text-lg font-bold">{a.vaccine?.name} · mũi {a.doseNumber}</div>
            <div className="text-sm text-muted">{a.slot && `${hhmm(a.slot.startTime)} · ${dmy(a.slot.date)} · ${a.slot.center?.name ?? ''}`}</div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm"><span>{PAY_METHOD[a.paymentMethod]} · <Badge tone={PAY_STATUS[a.paymentStatus].tone}>{PAY_STATUS[a.paymentStatus].label}</Badge></span><b>{money(a.price)}</b></div>
          </div>

          {a.status === 'confirmed' && (
            <div className="flex flex-col gap-3">
              {a.paymentStatus === 'unpaid' && (
                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-primary/30 bg-tint/40 p-3">
                  <input type="checkbox" checked={collect} onChange={(e) => setCollect(e.target.checked)} className="size-5 accent-primary" />
                  <span className="text-sm"><b>Đã thu {money(a.price)}</b> tại quầy</span>
                </label>
              )}
              <Button size="lg" loading={checkIn.isPending} disabled={a.paymentStatus === 'unpaid' && !collect} onClick={() => checkIn.mutate()}><LogIn className="size-5" />Check-in</Button>
              <Button variant="ghost" loading={noShow.isPending} onClick={() => noShow.mutate()}><UserX className="size-4" />Khách không đến</Button>
            </div>
          )}
          {a.status === 'checked_in' && (
            <div className="flex flex-col gap-3">
              <Field label="Lô vaccine" hint="Ưu tiên lô hết hạn sớm nhất">{(fid, d) => (
                <Select id={fid} aria-describedby={d} value={lotId} onChange={(e) => setLotId(e.target.value)}>
                  {usable.map((l) => <option key={l.id} value={l.id}>{l.lotNumber} · HSD {dmy(l.expiryDate)} · còn {l.quantity}</option>)}
                  {usable.length === 0 && <option value="">Hết vaccine trong kho</option>}
                </Select>
              )}</Field>
              <Field label="Ghi chú sau tiêm">{(fid) => <Textarea id={fid} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Phản ứng sau tiêm, nếu có" />}</Field>
              <Button size="lg" variant="success" loading={complete.isPending} disabled={!usable.length} onClick={() => complete.mutate()}><Syringe className="size-5" />Xác nhận đã tiêm</Button>
            </div>
          )}
          {a.status === 'completed' && <div className="flex items-center gap-2 rounded-2xl bg-ok-bg p-3 font-semibold text-ok"><CheckCircle2 className="size-5" />Đã tiêm, đã vào sổ tiêm</div>}
          {a.paymentStatus === 'refund_pending' && me?.role === 'admin' && <Button variant="secondary" loading={refunded.isPending} onClick={() => refunded.mutate()}>Xác nhận đã hoàn tiền</Button>}
          {(a.status === 'confirmed' || a.status === 'checked_in' || a.status === 'pending_payment') && me?.role !== 'doctor' && <Button variant="danger" onClick={() => setCancelOpen(true)}>Huỷ lịch hẹn</Button>}

          <div>
            <h3 className="mb-2 text-sm font-bold">Lịch sử tiêm</h3>
            {pat.data?.schedule.length ? (
              <ul className="flex flex-col gap-2">
                {pat.data.schedule.map((s) => (
                  <li key={s.vaccine.id} className="rounded-xl border border-line p-3 text-sm">
                    <div className="flex justify-between font-semibold"><span>{s.vaccine.name}</span><span className="text-muted">{s.doses.filter((d) => d.state === 'done').length}/{s.doses.length}</span></div>
                    <div className="mt-2 flex gap-1">{s.doses.map((d) => <span key={d.doseNumber} title={`Mũi ${d.doseNumber}: ${DOSE_STATE[d.state].label}`} className={clsx('h-1.5 flex-1 rounded-full', DOSE_STATE[d.state].bar)} />)}</div>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">{pat.isLoading ? 'Đang tải…' : 'Chưa có mũi nào.'}</p>}
          </div>
        </div>
      )}
      {a && <StaffCancel open={cancelOpen} onClose={() => setCancelOpen(false)} id={a.id} onDone={done('Đã huỷ lịch hẹn')} />}
    </motion.aside>
  );
}

function StaffCancel({ open, onClose, id, onDone }: { open: boolean; onClose: () => void; id: string; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const m = useMutation({ mutationFn: () => post(`/staff/appointments/${id}/cancel`, { reason }), onSuccess: () => { onClose(); onDone(); } });
  return (
    <Modal open={open} onClose={onClose} title="Huỷ lịch hẹn">
      <Field label="Lý do (khách sẽ thấy)">{(fid) => <Input id={fid} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      {m.error && <p role="alert" className="mt-3 text-sm text-bad">{err(m.error)}</p>}
      <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Đóng</Button><Button variant="danger" disabled={reason.trim().length < 3} loading={m.isPending} onClick={() => m.mutate()}>Huỷ lịch</Button></div>
    </Modal>
  );
}
