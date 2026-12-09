import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, Banknote, CalendarCheck2, MessageCircle, RotateCcw, Syringe, TrendingDown, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Card, Empty, Input, Skeleton } from '../../components/ui';
import { api, qs } from '../../lib/api';
import { addDays, APPT_STATUS, dmy, money, todayVN } from '../../lib/format';
import type { AppointmentStatus, Dashboard as D } from '../../lib/types';
import { CenterSelect, PageHead } from './common';

const STATUS_COLOR: Record<AppointmentStatus, string> = {
  completed: '#10B981', confirmed: '#1A56E8', checked_in: '#8FB2FF', pending_payment: '#F59E0B', cancelled: '#94A3B8', expired: '#CBD5E1', no_show: '#DC2626',
};
const short = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} tỷ` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} tr` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

export default function Dashboard() {
  const [centerId, setCenterId] = useState('');
  const [to, setTo] = useState(todayVN());
  const [from, setFrom] = useState(addDays(todayVN(), -29));
  const q = useQuery({ queryKey: ['dashboard', from, to, centerId], queryFn: () => api<D>(`/staff/dashboard${qs({ from, to, centerId })}`) });
  const d = q.data;
  const days = (() => { const out: string[] = []; for (let x = from; x <= to && out.length < 92; x = addDays(x, 1)) out.push(x); return out; })();
  const rev = new Map(d?.revenue.byDay.map((r) => [r.day, r.revenue]));
  const max = Math.max(1, ...days.map((x) => rev.get(x) ?? 0));
  const statusTotal = Object.values(d?.appointments.byStatus ?? {}).reduce((s, n) => s + (n ?? 0), 0);

  return (
    <div>
      <PageHead title="Dashboard" sub="Doanh thu tính theo ngày thanh toán, mũi tiêm theo ngày tiêm (giờ Việt Nam).">
        <CenterSelect value={centerId} onChange={setCenterId} all />
        <Input type="date" aria-label="Từ ngày" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-auto" />
        <Input type="date" aria-label="Đến ngày" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="w-auto" />
      </PageHead>
      {q.isLoading || !d ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-32" />)}</div> : (
        <div className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { icon: Banknote, l: 'Doanh thu', v: money(d.revenue.total), s: `${d.revenue.byDay.reduce((n, r) => n + r.count, 0)} giao dịch`, c: 'bg-tint text-primary', hero: true },
              { icon: Syringe, l: 'Mũi đã tiêm', v: d.injections.total.toLocaleString('vi-VN'), s: 'trong kỳ', c: 'bg-ok-bg text-ok' },
              { icon: CalendarCheck2, l: 'Lịch hẹn', v: d.appointments.total.toLocaleString('vi-VN'), s: `Hôm nay ${d.today.arrived}/${d.today.booked} đã đến`, c: 'bg-tint text-primary-dark' },
              { icon: TrendingDown, l: 'Huỷ / vắng', v: `${Math.round(d.appointments.cancellationRate * 100)}% / ${Math.round(d.appointments.noShowRate * 100)}%`, s: 'tỉ lệ trên tổng lịch', c: 'bg-warn-bg text-warn' },
            ].map((k, i) => (
              <motion.div key={k.l} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card className={clsx('relative h-full overflow-hidden p-5', k.hero && 'border-0 bg-navy text-white')}>
                  {k.hero && <div aria-hidden className="absolute -right-10 -bottom-16 size-40 rounded-full bg-primary/40" />}
                  <span className={clsx('relative grid size-10 place-items-center rounded-xl', k.hero ? 'bg-white/10 text-primary-soft' : k.c)}><k.icon className="size-5" /></span>
                  <div className={clsx('relative mt-3 text-sm', k.hero ? 'text-[#9FB3DC]' : 'text-muted')}>{k.l}</div>
                  <div className="relative text-2xl font-extrabold tracking-tight">{k.v}</div>
                  <div className={clsx('relative text-xs', k.hero ? 'text-[#9FB3DC]' : 'text-muted')}>{k.s}</div>
                </Card>
              </motion.div>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <Card className="p-5">
              <div className="flex items-center justify-between"><h2 className="font-bold">Doanh thu theo ngày</h2><span className="text-sm text-muted">{dmy(from)} – {dmy(to)}</span></div>
              <div className="mt-6 flex h-52 items-end gap-[3px]" role="img" aria-label={`Biểu đồ doanh thu, tổng ${money(d.revenue.total)}`}>
                {days.map((x, i) => {
                  const v = rev.get(x) ?? 0;
                  return (
                    <div key={x} className="group relative flex h-full flex-1 items-end">
                      <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(v ? 4 : 1.5, (v / max) * 100)}%` }} transition={{ delay: i * 0.01, duration: 0.5 }} className={clsx('w-full rounded-t-md', v ? 'bg-primary group-hover:bg-primary-dark' : 'bg-line')} />
                      {v > 0 && <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 rounded-lg bg-navy px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block">{dmy(x)}: {money(v)}</div>}
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted"><span>{dmy(from)}</span><span>Cao nhất {short(max)}</span><span>{dmy(to)}</span></div>
            </Card>
            <Card className="p-5">
              <h2 className="font-bold">Trạng thái lịch hẹn</h2>
              <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-line">
                {(Object.keys(STATUS_COLOR) as AppointmentStatus[]).map((s) => { const n = d.appointments.byStatus[s] ?? 0; return n ? <motion.span key={s} initial={{ width: 0 }} animate={{ width: `${(n / statusTotal) * 100}%` }} style={{ background: STATUS_COLOR[s] }} title={`${APPT_STATUS[s].label}: ${n}`} /> : null; })}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-2 text-sm">
                {(Object.keys(STATUS_COLOR) as AppointmentStatus[]).map((s) => (
                  <li key={s} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} /><span className="text-muted">{APPT_STATUS[s].label}</span><b className="ml-auto">{d.appointments.byStatus[s] ?? 0}</b></li>
                ))}
              </ul>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Link to="/staff/chat" className="flex items-center gap-2 rounded-xl bg-bg p-3 text-sm font-semibold hover:bg-tint"><MessageCircle className="size-4 text-primary" />{d.unreadChats} chat chưa đọc</Link>
                <Link to="/staff" className="flex items-center gap-2 rounded-xl bg-bg p-3 text-sm font-semibold hover:bg-tint"><RotateCcw className="size-4 text-warn" />{d.pendingRefunds} chờ hoàn tiền</Link>
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="p-5">
              <h2 className="mb-4 flex items-center gap-2 font-bold"><Users className="size-5 text-primary" />Vaccine tiêm nhiều</h2>
              {d.topVaccines.length ? d.topVaccines.map((v) => (
                <div key={v.id} className="mb-3">
                  <div className="flex justify-between text-sm"><span className="font-semibold">{v.name}</span><b>{v.injections}</b></div>
                  <div className="mt-1 h-2 rounded-full bg-bg"><motion.div initial={{ width: 0 }} animate={{ width: `${(v.injections / d.topVaccines[0].injections) * 100}%` }} className="h-full rounded-full bg-primary" /></div>
                </div>
              )) : <p className="text-sm text-muted">Chưa có mũi tiêm trong kỳ.</p>}
            </Card>
            <Card className="p-5">
              <h2 className="mb-4 flex items-center gap-2 font-bold"><AlertTriangle className="size-5 text-warn" />Sắp hết hàng</h2>
              {d.lowStock.length ? <ul className="flex flex-col gap-2">{d.lowStock.map((l) => <li key={l.vaccineId + l.centerId} className="flex items-center justify-between rounded-xl bg-bg px-3 py-2 text-sm"><span><b>{l.vaccineName}</b><br /><span className="text-muted">{l.centerName}</span></span><span className={clsx('rounded-full px-2.5 py-1 text-xs font-bold', l.available === 0 ? 'bg-bad-bg text-bad' : 'bg-warn-bg text-warn')}>còn {l.available}</span></li>)}</ul> : <p className="text-sm text-muted">Tồn kho ổn.</p>}
            </Card>
            <Card className="p-5">
              <h2 className="mb-4 flex items-center gap-2 font-bold"><AlertTriangle className="size-5 text-bad" />Lô sắp hết hạn</h2>
              {d.expiringLots.length ? <ul className="flex flex-col gap-2">{d.expiringLots.map((l) => <li key={l.id} className="flex items-center justify-between rounded-xl bg-bg px-3 py-2 text-sm"><span><b>{l.vaccineName}</b> · {l.lotNumber}<br /><span className="text-muted">{l.centerName} · còn {l.quantity}</span></span><span className="text-xs font-bold text-bad">{dmy(l.expiryDate)}</span></li>)}</ul> : <Empty title="Không có lô sắp hết hạn" />}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
