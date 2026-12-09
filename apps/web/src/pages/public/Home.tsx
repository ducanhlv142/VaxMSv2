import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BellRing, CalendarCheck2, Check, ClipboardCheck, HeartPulse, QrCode, Search, ShieldCheck, Timer } from 'lucide-react';
import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Photo } from '../../components/Illustration';
import { VaccineCard } from '../../components/VaccineCard';
import { ButtonLink, Reveal, SectionTitle, Skeleton } from '../../components/ui';
import { api } from '../../lib/api';
import type { Category, Paginated, Vaccine } from '../../lib/types';

const GROUP_LOOK: Record<string, { bg: string; fg: string; sub: string; icon: ReactNode }> = {
  'tre-em': { bg: 'bg-tint', fg: 'text-primary', sub: 'Lịch tiêm theo tháng tuổi', icon: <Baby /> },
  'nguoi-lon': { bg: 'bg-ok-bg', fg: 'text-ok', sub: 'Cúm, viêm gan, uốn ván', icon: <Adult /> },
  'phu-nu': { bg: 'bg-[#FDEBF3]', fg: 'text-[#A3195B]', sub: 'HPV, tiêm trước mang thai', icon: <HeartPulse className="size-8" strokeWidth={1.8} /> },
  'nguoi-cao-tuoi': { bg: 'bg-warn-bg', fg: 'text-warn', sub: 'Phế cầu, cúm, zona', icon: <Elder /> },
};

const order = (slug: string) => { const i = Object.keys(GROUP_LOOK).indexOf(slug); return i < 0 ? 99 : i; };

export default function Home() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/vaccine-categories') });
  const popular = useQuery({ queryKey: ['vaccines', 'home'], queryFn: () => api<Paginated<Vaccine>>('/vaccines?pageSize=4') });

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <div className="relative overflow-hidden rounded-[2rem] bg-navy px-6 py-12 sm:px-12 sm:py-16">
          <div aria-hidden className="absolute -top-40 -right-36 size-[560px] rounded-full border border-[#93B4FF]/20" />
          <div aria-hidden className="absolute -top-20 -right-16 size-[400px] rounded-full border border-[#93B4FF]/25" />
          <div aria-hidden className="absolute right-10 -bottom-56 size-[420px] animate-drift rounded-full bg-primary/35" />
          <div className="relative grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
            <div className="flex animate-fade-up flex-col gap-6">
              <span className="flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-sm text-[#D6E2FF]">
                <span className="size-2 animate-pulse-ring rounded-full bg-[#4ADE80]" />Nhận đặt lịch online mỗi ngày
              </span>
              <h1 className="text-4xl leading-[1.08] font-extrabold tracking-tight text-white sm:text-5xl lg:text-[56px]">
                Tiêm chủng cho cả nhà, <span className="text-primary-soft">gọn trong một tài khoản</span>
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-[#C3D1F0]">Chọn vaccine, chọn ca, thanh toán VNPay, MoMo hoặc tại quầy. VaxMS giữ sổ tiêm của từng thành viên và nhắc bạn trước mỗi mũi.</p>
              <form role="search" className="flex max-w-xl flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.5)]" onSubmit={(e) => { e.preventDefault(); nav(`/vaccine${q.trim() ? `?search=${encodeURIComponent(q.trim())}` : ''}`); }}>
                <label htmlFor="hero-q" className="sr-only">Tìm vaccine</label>
                <Search className="ml-3 size-5 self-center text-muted" aria-hidden />
                <input id="hero-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm vaccine: cúm, viêm gan B, HPV…" className="min-w-0 flex-1 basis-52 bg-transparent px-1 py-3 text-base outline-none" />
                <button type="submit" className="rounded-xl bg-primary px-6 py-3 font-semibold text-white transition hover:brightness-110">Tìm vaccine</button>
              </form>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#C3D1F0]">
                {['Giữ chỗ 30 phút khi thanh toán', 'Nhắc mũi tiếp theo qua email', 'Sổ tiêm điện tử, tải PDF'].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check className="size-4 text-primary-soft" />{t}</li>
                ))}
              </ul>
            </div>
            <div className="relative flex animate-fade-up flex-col gap-4 [animation-delay:200ms]">
              <Photo src="/images/hero.jpg" alt="Bác sĩ tiêm vaccine cho bé" kind="hero" className="h-64 w-full rounded-3xl" />
              <div className="relative -mt-24 ml-6 animate-float rounded-3xl bg-white p-5 shadow-float">
                <div className="mb-3 flex items-center justify-between">
                  <div className="font-bold">Sổ tiêm của cả nhà</div>
                  <Link to="/so-tiem" className="text-sm font-semibold text-primary">Mở sổ →</Link>
                </div>
                {[
                  { who: 'Bé', t: '6 trong 1 · mũi 2', s: 'Đến hạn', tone: 'bg-warn-bg text-warn', av: 'bg-tint text-primary' },
                  { who: 'Mẹ', t: 'Cúm mùa · đã đặt lịch', s: 'Đã đặt', tone: 'bg-tint text-primary-dark', av: 'bg-ok-bg text-ok' },
                  { who: 'Ba', t: 'Viêm gan B · mũi 3', s: 'Quá hạn', tone: 'bg-bad-bg text-bad', av: 'bg-bad-bg text-bad' },
                ].map((r) => (
                  <div key={r.who} className="mt-2 flex items-center gap-3 rounded-2xl bg-bg p-3">
                    <span className={`grid size-10 place-items-center rounded-xl text-sm font-bold ${r.av}`}>{r.who}</span>
                    <span className="flex-1 text-sm font-semibold">{r.t}</span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${r.tone}`}>{r.s}</span>
                  </div>
                ))}
              </div>
              <div className="flex animate-float items-center gap-3 self-end rounded-2xl bg-white py-3 pr-4 pl-3 shadow-float [animation-delay:1.2s] sm:mr-4">
                <span className="grid size-10 place-items-center rounded-xl bg-ok-bg text-ok"><Check className="size-5" strokeWidth={2.6} /></span>
                <div><div className="text-sm font-bold">Thanh toán thành công</div><div className="text-xs text-muted">Lịch hẹn đã được xác nhận</div></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
        <SectionTitle eyebrow="Theo nhu cầu" title="Bạn đang tìm vaccine cho ai?" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cats.isLoading && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-44" />)}
          {cats.data && [...cats.data].sort((a, b) => order(a.slug) - order(b.slug)).map((c, i) => {
            const look = GROUP_LOOK[c.slug] ?? GROUP_LOOK['nguoi-lon'];
            return (
              <Reveal key={c.id} delay={i * 0.06}>
                <Link to={`/vaccine?categoryId=${c.id}`} className="group flex h-full flex-col gap-4 rounded-2xl border border-line bg-white p-5 transition duration-300 hover:-translate-y-1 hover:border-[#BFD0F5] hover:shadow-card">
                  <span className={`grid size-14 place-items-center rounded-2xl ${look.bg} ${look.fg}`}>{look.icon}</span>
                  <div><div className="text-lg font-bold">{c.name}</div><div className="mt-1 text-sm text-muted">{look.sub}</div></div>
                  <span className="mt-auto flex items-center gap-1 text-sm font-semibold text-primary">Xem vaccine <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6">
        <SectionTitle eyebrow="Phổ biến" title="Vaccine được quan tâm" action={<ButtonLink to="/vaccine" variant="secondary">Xem tất cả</ButtonLink>} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {popular.isLoading && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-72" />)}
          {popular.data?.items.map((v, i) => <Reveal key={v.id} delay={i * 0.06}><VaccineCard v={v} /></Reveal>)}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <Reveal className="grid grid-cols-2 gap-3.5">
            <div className="row-span-2 overflow-hidden rounded-3xl"><Photo src="/images/space-1.jpg" alt="Khu vực tiêm chủng" className="h-full min-h-96 w-full transition duration-700 hover:scale-105" /></div>
            <div className="overflow-hidden rounded-3xl"><Photo src="/images/space-2.jpg" alt="Quầy đón tiếp" kind="desk" className="aspect-[4/3] w-full transition duration-700 hover:scale-105" /></div>
            <div className="overflow-hidden rounded-3xl"><Photo src="/images/space-3.jpg" alt="Phòng theo dõi sau tiêm" kind="care" className="aspect-[4/3] w-full transition duration-700 hover:scale-105" /></div>
          </Reveal>
          <div>
            <SectionTitle eyebrow="Không gian tiêm chủng" title="Đến tiêm nhẹ nhàng, không phải chờ lâu" />
            <ul className="flex flex-col gap-3">
              {[
                { icon: QrCode, c: 'bg-tint text-primary', t: 'Check-in bằng mã QR', d: 'Đưa mã ở quầy, nhân viên mở đúng lịch hẹn ngay.' },
                { icon: ShieldCheck, c: 'bg-ok-bg text-ok', t: 'Khám sàng lọc trước khi tiêm', d: 'Lưu ý y tế trong hồ sơ được nhắc lại cho người tiêm.' },
                { icon: Timer, c: 'bg-warn-bg text-warn', t: 'Theo dõi sau tiêm', d: 'Ghi chú phản ứng sau tiêm vào sổ tiêm điện tử.' },
              ].map((f, i) => (
                <Reveal key={f.t} delay={i * 0.08}>
                  <li className="flex gap-4 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-card">
                    <span className={`grid size-11 flex-none place-items-center rounded-xl ${f.c}`}><f.icon className="size-5" /></span>
                    <span><strong>{f.t}</strong><br /><span className="text-sm text-muted">{f.d}</span></span>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
        <div className="rounded-[1.75rem] border border-line bg-white px-6 py-12 sm:px-10">
          <div className="mb-10 text-center"><div className="text-sm font-bold tracking-wider text-primary uppercase">Đơn giản</div><h2 className="mt-1.5 text-3xl font-extrabold tracking-tight">Đặt lịch trong 4 bước</h2></div>
          <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: ClipboardCheck, t: 'Chọn người tiêm', d: 'Bạn, con, bố mẹ: mỗi người một hồ sơ trong cùng tài khoản.' },
              { icon: BellRing, t: 'Chọn vaccine', d: 'Hệ thống tự biết mũi tiếp theo và khoảng cách giữa các mũi.' },
              { icon: CalendarCheck2, t: 'Chọn cơ sở và ca', d: 'Chỉ hiện ca còn chỗ, ở cơ sở còn vaccine.' },
              { icon: QrCode, t: 'Thanh toán, nhận QR', d: 'VNPay, MoMo hoặc tại quầy. Đưa mã QR khi đến tiêm.' },
            ].map((s, i) => (
              <motion.li key={s.t} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-12 place-items-center rounded-2xl bg-tint text-primary"><s.icon className="size-6" /></span>
                  <span className="text-sm font-bold text-muted">Bước {i + 1}</span>
                  <span className="h-0.5 flex-1 bg-line" />
                </div>
                <strong className="text-lg">{s.t}</strong>
                <span className="text-[15px] leading-relaxed text-muted">{s.d}</span>
              </motion.li>
            ))}
          </ol>
          <div className="mt-10 flex justify-center"><ButtonLink to="/dat-lich" size="lg">Đặt lịch ngay <ArrowRight className="size-5" /></ButtonLink></div>
        </div>
      </section>
    </>
  );
}

const svgProps = { className: 'size-8', viewBox: '0 0 32 32', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
function Baby() {
  return <svg {...svgProps}><circle cx="16" cy="12" r="7" /><path d="M13.5 12h.01M18.5 12h.01M14 15c1.2 1 2.8 1 4 0" /><path d="M9 28c0-4 3-7 7-7s7 3 7 7" /></svg>;
}
function Adult() {
  return <svg {...svgProps}><circle cx="16" cy="9" r="4.5" /><path d="M7 28v-3a9 9 0 0 1 18 0v3" /><path d="M16 18v5M13.5 20.5h5" /></svg>;
}
function Elder() {
  return <svg {...svgProps}><circle cx="14" cy="7" r="3.5" /><path d="M14 11c-3 0-5 2.5-5 6v3h3v8" /><path d="M14 11c2 0 3.5 1.5 4 4l1 4" /><path d="M16 28v-8" /><path d="M23 18v10" /><path d="M21 18a2 2 0 0 1 4 0" /></svg>;
}
