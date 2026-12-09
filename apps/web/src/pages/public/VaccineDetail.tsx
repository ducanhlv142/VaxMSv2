import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus, Factory, Globe2, ShieldCheck, Syringe, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { Link, useParams } from 'react-router';
import { ageRange } from '../../components/VaccineCard';
import { Badge, ButtonLink, Card, Empty, Skeleton } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { money } from '../../lib/format';
import type { Vaccine } from '../../lib/types';

function gap(days: number) {
  if (days % 365 === 0) return `${days / 365} năm`;
  if (days % 30 === 0) return `${days / 30} tháng`;
  if (days % 7 === 0) return `${days / 7} tuần`;
  return `${days} ngày`;
}

export default function VaccineDetail() {
  const { slug = '' } = useParams();
  const q = useQuery({ queryKey: ['vaccine', slug], queryFn: () => api<Vaccine>(`/vaccines/${encodeURIComponent(slug)}`), retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2 });
  if (q.isLoading) return <div className="mx-auto max-w-6xl px-4 py-10"><Skeleton className="h-80" /></div>;
  if (!q.data) return <div className="mx-auto max-w-3xl px-4 py-16"><Empty title="Không tìm thấy vaccine" action={<ButtonLink to="/vaccine" variant="secondary">Về danh mục</ButtonLink>} /></div>;
  const v = q.data;
  const doses = v.doses ?? [];
  const facts = [
    { icon: Users, l: 'Độ tuổi', v: ageRange(v) },
    { icon: Syringe, l: 'Phác đồ', v: `${doses.length || v.doseCount || 1} mũi` },
    { icon: Factory, l: 'Nhà sản xuất', v: v.manufacturer ?? '—' },
    { icon: Globe2, l: 'Xuất xứ', v: v.origin ?? '—' },
  ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link to="/vaccine" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary"><ArrowLeft className="size-4" />Danh mục vaccine</Link>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[1.75rem] bg-navy p-8 text-white">
            <div aria-hidden className="absolute -top-20 -right-20 size-72 rounded-full border border-white/10" />
            <div aria-hidden className="absolute -right-10 -bottom-32 size-72 animate-drift rounded-full bg-primary/40" />
            <div className="relative">
              <div className="flex flex-wrap gap-2">
                {v.category && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-primary-soft">{v.category.name}</span>}
                {v.inStock === false ? <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">Tạm hết</span> : <span className="rounded-full bg-ok-bright/20 px-3 py-1 text-xs font-bold text-[#6EE7B7]">Còn vaccine</span>}
              </div>
              <h1 className="mt-4 text-4xl font-extrabold tracking-tight">{v.name}</h1>
              {v.prevents && <p className="mt-2 text-lg text-[#C3D1F0]">Phòng: {v.prevents}</p>}
            </div>
          </motion.div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {facts.map((f) => (
              <Card key={f.l} className="p-4">
                <f.icon className="size-5 text-primary" />
                <div className="mt-2 text-xs text-muted">{f.l}</div>
                <div className="font-bold">{f.v}</div>
              </Card>
            ))}
          </div>
          {v.description && <Card className="p-6"><h2 className="mb-2 text-lg font-bold">Thông tin</h2><p className="leading-relaxed whitespace-pre-line text-muted">{v.description}</p></Card>}
          {doses.length > 0 && (
            <Card className="p-6">
              <h2 className="mb-5 text-lg font-bold">Lịch các mũi</h2>
              <ol className="relative flex flex-col gap-5 border-l-2 border-dashed border-line-strong pl-6">
                {doses.map((d, i) => (
                  <motion.li key={d.id} initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="relative">
                    <span className="absolute top-0.5 -left-[35px] grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-white ring-4 ring-white">{d.doseNumber}</span>
                    <div className="font-bold">{d.label ?? `Mũi ${d.doseNumber}`}</div>
                    <div className="text-sm text-muted">
                      {i === 0 ? 'Mũi đầu tiên' : `Sau mũi trước ít nhất ${gap(d.minDaysAfterPrevious)}`}
                      {d.recommendedDaysAfterPrevious && i > 0 ? ` · khuyến nghị ${gap(d.recommendedDaysAfterPrevious)}` : ''}
                    </div>
                  </motion.li>
                ))}
              </ol>
            </Card>
          )}
        </div>
        <aside>
          <Card className="sticky top-24 flex flex-col gap-4 p-6 shadow-card">
            <div className="text-sm text-muted">Giá mỗi mũi</div>
            <div className="-mt-3 text-3xl font-extrabold">{money(v.price)}</div>
            <ul className="flex flex-col gap-2 text-sm">
              {['Khám sàng lọc trước tiêm', 'Theo dõi 30 phút sau tiêm', 'Tự ghi vào sổ tiêm điện tử'].map((t) => (
                <li key={t} className="flex items-center gap-2"><ShieldCheck className="size-4 text-ok" />{t}</li>
              ))}
            </ul>
            <ButtonLink to={`/dat-lich?vaccine=${v.id}`} size="lg" className="w-full"><CalendarPlus className="size-5" />Đặt lịch tiêm</ButtonLink>
            <Badge tone="primary" className="justify-center">Thanh toán VNPay, MoMo hoặc tại quầy</Badge>
          </Card>
        </aside>
      </div>
    </div>
  );
}
