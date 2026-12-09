import { Link } from 'react-router';
import { money } from '../lib/format';
import type { Vaccine } from '../lib/types';
import { buttonClass } from './ui';

export function ageRange(v: Pick<Vaccine, 'minAgeMonths' | 'maxAgeMonths'>): string {
  const f = (m: number) => (m < 24 ? `${m} tháng` : `${Math.floor(m / 12)} tuổi`);
  if (v.minAgeMonths != null && v.maxAgeMonths != null) return `${f(v.minAgeMonths)} – ${f(v.maxAgeMonths)}`;
  if (v.minAgeMonths != null) return `từ ${f(v.minAgeMonths)}`;
  if (v.maxAgeMonths != null) return `đến ${f(v.maxAgeMonths)}`;
  return 'Mọi lứa tuổi';
}

export function VaccineCard({ v }: { v: Vaccine }) {
  return (
    <article className="group flex h-full flex-col gap-3 rounded-[1.4rem] border border-line bg-white p-5 shadow-card transition duration-300 hover:-translate-y-1 hover:border-[#BFD0F5] hover:shadow-[0_26px_48px_-22px_rgba(16,32,72,0.32)]">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-tint px-2.5 py-1 text-xs font-bold text-primary">{v.category?.name ?? 'Vaccine'}</span>
        {v.inStock ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-ok"><span className="size-1.5 rounded-full bg-ok-bright" />Còn vaccine</span>
        ) : (
          <span className="text-xs font-semibold text-muted">Tạm hết</span>
        )}
      </div>
      <Link to={`/vaccine/${v.slug}`} className="mt-1 text-xl font-bold tracking-tight after:absolute after:inset-0 hover:text-primary">{v.name}</Link>
      <p className="line-clamp-2 text-sm leading-relaxed text-muted">{v.prevents}</p>
      <div className="text-[13px] text-muted">{v.doseCount ?? v.doses?.length ?? 1} mũi · {ageRange(v)}</div>
      <div className="mt-auto flex items-center justify-between border-t border-dashed border-line pt-3.5">
        <div><div className="text-xs text-muted">Giá mỗi mũi</div><strong className="text-lg">{money(v.price)}</strong></div>
        <Link to={`/dat-lich?vaccine=${v.id}`} className={buttonClass('primary', 'sm', 'relative z-10')}>Đặt lịch</Link>
      </div>
    </article>
  );
}
