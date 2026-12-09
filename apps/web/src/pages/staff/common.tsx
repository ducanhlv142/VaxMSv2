import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Select } from '../../components/ui';
import { api } from '../../lib/api';
import type { Center } from '../../lib/types';

export function useCenters() {
  return useQuery({ queryKey: ['centers'], queryFn: () => api<Center[]>('/centers') });
}

export function CenterSelect({ value, onChange, all }: { value: string; onChange: (v: string) => void; all?: boolean }) {
  const c = useCenters();
  return (
    <Select aria-label="Cơ sở" value={value} onChange={(e) => onChange(e.target.value)} className="w-auto min-w-48">
      {all && <option value="">Tất cả cơ sở</option>}
      {c.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </Select>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>{sub && <p className="mt-1 text-muted">{sub}</p>}</div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
