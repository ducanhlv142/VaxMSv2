import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Search, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { VaccineCard } from '../../components/VaccineCard';
import { Button, Empty, Reveal, Select, Skeleton } from '../../components/ui';
import { api, qs } from '../../lib/api';
import type { Category, Paginated, Vaccine } from '../../lib/types';

const AGES = [
  { v: '', l: 'Mọi độ tuổi' },
  { v: '2', l: '2 tháng' },
  { v: '6', l: '6 tháng' },
  { v: '12', l: '1 tuổi' },
  { v: '60', l: '5 tuổi' },
  { v: '132', l: '11 tuổi' },
  { v: '216', l: '18 tuổi' },
  { v: '600', l: '50 tuổi' },
  { v: '780', l: '65 tuổi' },
];

export default function Vaccines() {
  const [sp, setSp] = useSearchParams();
  const search = sp.get('search') ?? '';
  const categoryId = sp.get('categoryId') ?? '';
  const ageMonths = sp.get('ageMonths') ?? '';
  const page = Number(sp.get('page') ?? 1);
  const [q, setQ] = useState(search);
  useEffect(() => { setQ(search); }, [search]);

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    if (k !== 'page') n.delete('page');
    setSp(n, { replace: true });
  };
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/vaccine-categories') });
  const list = useQuery({
    queryKey: ['vaccines', search, categoryId, ageMonths, page],
    queryFn: () => api<Paginated<Vaccine>>(`/vaccines${qs({ search, categoryId, ageMonths, page, pageSize: 12 })}`),
    placeholderData: keepPreviousData,
  });
  const pages = list.data ? Math.ceil(list.data.total / list.data.pageSize) : 1;
  const chip = (active: boolean) => clsx('rounded-full border px-4 py-2 text-sm font-semibold transition', active ? 'border-primary bg-primary text-white shadow-btn' : 'border-line-strong bg-white hover:border-primary/40');

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-tint to-white px-6 py-10 sm:px-10">
        <div aria-hidden className="absolute -top-24 -right-24 size-72 rounded-full bg-primary/10" />
        <h1 className="relative text-4xl font-extrabold tracking-tight">Danh mục vaccine</h1>
        <p className="relative mt-2 max-w-xl text-muted">Giá niêm yết mỗi mũi, số mũi trong phác đồ và độ tuổi phù hợp. Khám sàng lọc miễn phí trước khi tiêm.</p>
        <form role="search" className="relative mt-6 flex max-w-2xl gap-2" onSubmit={(e) => { e.preventDefault(); set('search', q.trim()); }}>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <label htmlFor="vq" className="sr-only">Tìm vaccine</label>
            <input id="vq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên vaccine hoặc bệnh cần phòng" className="h-12 w-full rounded-xl border border-line-strong bg-white pr-4 pl-12 focus:border-primary focus:ring-4 focus:ring-tint focus:outline-none" />
          </div>
          <Button type="submit" size="md" className="h-12">Tìm</Button>
        </form>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button type="button" className={chip(!categoryId)} onClick={() => set('categoryId', '')}>Tất cả</button>
        {cats.data?.map((c) => <button type="button" key={c.id} className={chip(categoryId === String(c.id))} onClick={() => set('categoryId', String(c.id))}>{c.name}</button>)}
        <div className="ml-auto w-44">
          <label htmlFor="age" className="sr-only">Độ tuổi</label>
          <Select id="age" value={ageMonths} onChange={(e) => set('ageMonths', e.target.value)}>
            {AGES.map((a) => <option key={a.v} value={a.v}>{a.l}</option>)}
          </Select>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {list.isLoading && Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-72" />)}
        {list.data?.items.map((v, i) => <Reveal key={v.id} delay={(i % 4) * 0.05}><VaccineCard v={v} /></Reveal>)}
      </div>
      {list.data && list.data.items.length === 0 && (
        <Empty icon={<SearchX className="size-6" />} title="Không tìm thấy vaccine phù hợp" text="Thử từ khoá khác hoặc bỏ bớt bộ lọc." action={<Button variant="secondary" onClick={() => setSp({})}>Xoá bộ lọc</Button>} />
      )}
      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-8 flex justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button key={p} type="button" aria-current={p === page ? 'page' : undefined} onClick={() => set('page', String(p))} className={clsx('size-10 rounded-xl font-semibold', p === page ? 'bg-primary text-white' : 'bg-white border border-line hover:border-primary/40')}>{p}</button>
          ))}
        </nav>
      )}
    </div>
  );
}
