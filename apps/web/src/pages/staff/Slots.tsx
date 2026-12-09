import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { CalendarPlus, Lock, Unlock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, Empty, Field, Input, Modal, Skeleton } from '../../components/ui';
import { api, ApiError, patch, post, qs } from '../../lib/api';
import { addDays, dmy, dowLong, hhmm, todayVN } from '../../lib/format';
import type { Slot } from '../../lib/types';
import { CenterSelect, PageHead, useCenters } from './common';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function Slots() {
  const centers = useCenters();
  const qc = useQueryClient();
  const [centerId, setCenterId] = useState('');
  const [from, setFrom] = useState(todayVN());
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!centerId && centers.data?.[0]) setCenterId(centers.data[0].id); }, [centers.data, centerId]);
  const to = addDays(from, 6);
  const q = useQuery({ queryKey: ['staff-slots', centerId, from], queryFn: () => api<Slot[]>(`/staff/slots${qs({ centerId, from, to })}`), enabled: !!centerId });
  const byDay = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({ d, slots: q.data?.filter((s) => s.date === d) ?? [] })), [q.data, from]);
  const toggle = useMutation({ mutationFn: (s: Slot) => patch(`/staff/slots/${s.id}`, { status: s.status === 'open' ? 'closed' : 'open' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['staff-slots'] }), onError: (e) => toast.error(err(e)) });

  return (
    <div>
      <PageHead title="Ca tiêm" sub="Mở ca theo tuần, đóng ca khi cơ sở nghỉ đột xuất.">
        <CenterSelect value={centerId} onChange={setCenterId} />
        <Input type="date" aria-label="Từ ngày" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" />
        <Button onClick={() => setOpen(true)}><CalendarPlus className="size-4" />Tạo ca hàng loạt</Button>
      </PageHead>
      {q.isLoading ? <Skeleton className="h-96" /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {byDay.map(({ d, slots }) => (
            <Card key={d} className="p-4">
              <div className="mb-3 flex items-baseline justify-between"><b>{dowLong(d)}</b><span className="text-sm text-muted">{dmy(d)}</span></div>
              {slots.length ? (
                <ul className="flex flex-col gap-1.5">
                  {slots.map((s) => {
                    const pct = s.capacity ? s.bookedCount / s.capacity : 0;
                    return (
                      <li key={s.id} className={clsx('flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm', s.status === 'closed' ? 'bg-bg text-muted line-through' : 'bg-tint/40')}>
                        <span className="w-24 font-semibold">{hhmm(s.startTime)}–{hhmm(s.endTime)}</span>
                        <span className="h-1.5 flex-1 rounded-full bg-white"><span className={clsx('block h-full rounded-full', pct >= 1 ? 'bg-bad-bright' : pct > 0.7 ? 'bg-warn-bright' : 'bg-primary')} style={{ width: `${Math.min(100, pct * 100)}%` }} /></span>
                        <span className="w-10 text-right text-xs">{s.bookedCount}/{s.capacity}</span>
                        <button type="button" aria-label={s.status === 'open' ? 'Đóng ca' : 'Mở lại ca'} onClick={() => toggle.mutate(s)} className="grid size-7 place-items-center rounded-lg hover:bg-white">{s.status === 'open' ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}</button>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-sm text-muted">Chưa có ca</p>}
            </Card>
          ))}
        </div>
      )}
      {q.data?.length === 0 && <div className="mt-4"><Empty title="Tuần này chưa có ca nào" action={<Button onClick={() => setOpen(true)}>Tạo ca</Button>} /></div>}
      <Modal open={open} onClose={() => setOpen(false)} title="Tạo ca hàng loạt" wide><Generate centerId={centerId} onDone={() => { setOpen(false); void qc.invalidateQueries({ queryKey: ['staff-slots'] }); }} /></Modal>
    </div>
  );
}

function Generate({ centerId: initial, onDone }: { centerId: string; onDone: () => void }) {
  const [centerId, setCenterId] = useState(initial);
  const [from, setFrom] = useState(addDays(todayVN(), 1));
  const [to, setTo] = useState(addDays(todayVN(), 28));
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5, 6]);
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  const [minutes, setMinutes] = useState(30);
  const [capacity, setCapacity] = useState(8);
  const [lunch, setLunch] = useState(true);
  const windows = useMemo(() => {
    const out: { start: string; end: string; capacity: number }[] = [];
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    for (let m = toMin(start); m + minutes <= toMin(end) && out.length < 48; m += minutes) {
      if (lunch && m < 13 * 60 && m + minutes > 11 * 60 + 30) continue;
      out.push({ start: fmt(m), end: fmt(m + minutes), capacity });
    }
    return out;
  }, [start, end, minutes, capacity, lunch]);
  const m = useMutation({ mutationFn: () => post<{ created: number }>('/staff/slots/generate', { centerId, from, to, weekdays, windows }), onSuccess: (r) => { toast.success(`Đã tạo ${r?.created ?? ''} ca`); onDone(); } });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5"><span className="text-sm font-semibold">Cơ sở</span><CenterSelect value={centerId} onChange={setCenterId} /></div>
        <Field label="Từ ngày">{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label="Đến ngày" hint="Tối đa 92 ngày">{(id, d) => <Input id={id} aria-describedby={d} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      <fieldset><legend className="mb-1.5 text-sm font-semibold">Ngày trong tuần</legend>
        <div className="flex flex-wrap gap-2">{WD.map((w, i) => { const n = i + 1; const on = weekdays.includes(n); return <button key={w} type="button" aria-pressed={on} onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== n) : [...weekdays, n].sort())} className={clsx('size-11 rounded-xl text-sm font-bold', on ? 'bg-primary text-white' : 'bg-bg text-muted')}>{w}</button>; })}</div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Mở cửa">{(id) => <Input id={id} type="time" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
        <Field label="Đóng cửa">{(id) => <Input id={id} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
        <Field label="Phút mỗi ca">{(id) => <Input id={id} type="number" min={10} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 30)} />}</Field>
        <Field label="Số chỗ mỗi ca">{(id) => <Input id={id} type="number" min={1} max={1000} value={capacity} onChange={(e) => setCapacity(Number(e.target.value) || 1)} />}</Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lunch} onChange={(e) => setLunch(e.target.checked)} className="size-4 accent-primary" />Nghỉ trưa 11:30–13:00</label>
      <p className="rounded-xl bg-bg p-3 text-sm text-muted">{windows.length} ca/ngày: {windows.slice(0, 6).map((w) => w.start).join(', ')}{windows.length > 6 ? '…' : ''}. Ca đã tồn tại sẽ được giữ nguyên.</p>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending} disabled={!windows.length || !weekdays.length}>Tạo ca</Button>
    </form>
  );
}
