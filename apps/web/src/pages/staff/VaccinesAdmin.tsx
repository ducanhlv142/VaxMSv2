import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ageRange } from '../../components/VaccineCard';
import { Badge, Button, Card, Field, Input, Modal, Select, Skeleton, Textarea } from '../../components/ui';
import { api, ApiError, patch, post, qs } from '../../lib/api';
import { money } from '../../lib/format';
import type { Category, Paginated, Vaccine } from '../../lib/types';
import { PageHead } from './common';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

export default function VaccinesAdmin() {
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState<Vaccine | 'new' | null>(null);
  const q = useQuery({ queryKey: ['staff-vaccines', search], queryFn: () => api<Paginated<Vaccine>>(`/staff/vaccines${qs({ search, pageSize: 100 })}`) });
  return (
    <div>
      <PageHead title="Vaccine & phác đồ" sub="Giá, độ tuổi và khoảng cách giữa các mũi quyết định lịch khách được đặt.">
        <Input aria-label="Tìm vaccine" placeholder="Tìm vaccine" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
        <Button onClick={() => setEdit('new')}><Plus className="size-4" />Thêm vaccine</Button>
      </PageHead>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-bg text-left text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">Vaccine</th><th className="px-4 py-3">Nhóm</th><th className="px-4 py-3">Độ tuổi</th><th className="px-4 py-3">Mũi</th><th className="px-4 py-3 text-right">Giá</th><th className="px-4 py-3">Trạng thái</th><th /></tr></thead>
          <tbody>
            {q.isLoading && <tr><td colSpan={7} className="p-4"><Skeleton className="h-40" /></td></tr>}
            {q.data?.items.map((v) => (
              <tr key={v.id} className="border-t border-line">
                <td className="px-4 py-3"><b>{v.name}</b><div className="text-xs text-muted">{v.manufacturer}</div></td>
                <td className="px-4 py-3">{v.category?.name}</td>
                <td className="px-4 py-3">{ageRange(v)}</td>
                <td className="px-4 py-3">{v.doseCount ?? v.doses?.length}</td>
                <td className="px-4 py-3 text-right font-semibold">{money(v.price)}</td>
                <td className="px-4 py-3"><Badge tone={v.status === 'active' ? 'ok' : 'neutral'}>{v.status === 'active' ? 'Đang bán' : 'Ngừng'}</Badge></td>
                <td className="px-4 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => setEdit(v)}><Pencil className="size-4" />Sửa</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {edit && <Modal open onClose={() => setEdit(null)} title={edit === 'new' ? 'Thêm vaccine' : `Sửa ${edit.name}`} wide><VaccineForm id={edit === 'new' ? null : edit.id} onDone={() => setEdit(null)} /></Modal>}
    </div>
  );
}

type DoseRow = { minDaysAfterPrevious: string; recommendedDaysAfterPrevious: string; label: string };

function VaccineForm({ id, onDone }: { id: string | null; onDone: () => void }) {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/vaccine-categories') });
  const existing = useQuery({ queryKey: ['staff-vaccine', id], queryFn: () => api<Vaccine>(`/staff/vaccines/${id}`), enabled: !!id });
  if (id && !existing.data) return <Skeleton className="h-96" />;
  return <Inner v={existing.data ?? null} cats={cats.data ?? []} onDone={() => { void qc.invalidateQueries({ queryKey: ['staff-vaccines'] }); void qc.invalidateQueries({ queryKey: ['vaccines'] }); onDone(); }} />;
}

function Inner({ v, cats, onDone }: { v: Vaccine | null; cats: Category[]; onDone: () => void }) {
  const [f, setF] = useState({
    name: v?.name ?? '', categoryId: v?.categoryId ? String(v.categoryId) : '', manufacturer: v?.manufacturer ?? '', origin: v?.origin ?? '', prevents: v?.prevents ?? '', description: v?.description ?? '',
    price: v ? String(v.price) : '', minAgeMonths: v?.minAgeMonths != null ? String(v.minAgeMonths) : '', maxAgeMonths: v?.maxAgeMonths != null ? String(v.maxAgeMonths) : '', status: v?.status ?? 'active',
  });
  const [doses, setDoses] = useState<DoseRow[]>(v?.doses?.map((d) => ({ minDaysAfterPrevious: String(d.minDaysAfterPrevious), recommendedDaysAfterPrevious: d.recommendedDaysAfterPrevious != null ? String(d.recommendedDaysAfterPrevious) : '', label: d.label ?? '' })) ?? [{ minDaysAfterPrevious: '0', recommendedDaysAfterPrevious: '', label: 'Mũi 1' }]);
  const num = (s: string) => (s.trim() === '' ? null : Number(s));
  const m = useMutation({
    mutationFn: () => {
      const body = {
        name: f.name, categoryId: num(f.categoryId), manufacturer: f.manufacturer || null, origin: f.origin || null, prevents: f.prevents || null, description: f.description || null,
        price: Number(f.price), minAgeMonths: num(f.minAgeMonths), maxAgeMonths: num(f.maxAgeMonths), status: f.status,
        doses: doses.map((d, i) => ({ doseNumber: i + 1, label: d.label || null, minDaysAfterPrevious: i === 0 ? 0 : Number(d.minDaysAfterPrevious || 0), recommendedDaysAfterPrevious: i === 0 ? null : num(d.recommendedDaysAfterPrevious) })),
      };
      return v ? patch(`/staff/vaccines/${v.id}`, body) : post('/staff/vaccines', body);
    },
    onSuccess: () => { toast.success('Đã lưu vaccine'); onDone(); },
  });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const setDose = (i: number, k: keyof DoseRow, val: string) => setDoses(doses.map((d, j) => (j === i ? { ...d, [k]: val } : d)));
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tên vaccine">{(id) => <Input id={id} required value={f.name} onChange={on('name')} />}</Field>
        <Field label="Nhóm">{(id) => <Select id={id} value={f.categoryId} onChange={on('categoryId')}><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
        <Field label="Nhà sản xuất">{(id) => <Input id={id} value={f.manufacturer} onChange={on('manufacturer')} />}</Field>
        <Field label="Xuất xứ">{(id) => <Input id={id} value={f.origin} onChange={on('origin')} />}</Field>
        <Field label="Phòng bệnh" className="sm:col-span-2">{(id) => <Input id={id} value={f.prevents} onChange={on('prevents')} />}</Field>
        <Field label="Mô tả" className="sm:col-span-2">{(id) => <Textarea id={id} rows={3} value={f.description} onChange={on('description')} />}</Field>
        <Field label="Giá mỗi mũi (đ)">{(id) => <Input id={id} type="number" min={0} required value={f.price} onChange={on('price')} />}</Field>
        <Field label="Trạng thái">{(id) => <Select id={id} value={f.status} onChange={on('status')}><option value="active">Đang bán</option><option value="inactive">Ngừng</option></Select>}</Field>
        <Field label="Tuổi tối thiểu (tháng)">{(id) => <Input id={id} type="number" min={0} value={f.minAgeMonths} onChange={on('minAgeMonths')} />}</Field>
        <Field label="Tuổi tối đa (tháng)">{(id) => <Input id={id} type="number" min={0} value={f.maxAgeMonths} onChange={on('maxAgeMonths')} />}</Field>
      </div>
      <fieldset className="rounded-2xl border border-line p-4">
        <legend className="px-1 text-sm font-bold">Phác đồ</legend>
        <div className="flex flex-col gap-2">
          {doses.map((d, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr_1fr_1fr_auto] items-center gap-2">
              <span className="grid size-8 place-items-center rounded-full bg-tint text-sm font-bold text-primary">{i + 1}</span>
              <Input aria-label={`Tên mũi ${i + 1}`} placeholder="Tên mũi" value={d.label} onChange={(e) => setDose(i, 'label', e.target.value)} className="h-10" />
              <Input aria-label={`Khoảng cách tối thiểu mũi ${i + 1} (ngày)`} type="number" min={0} disabled={i === 0} placeholder="Tối thiểu (ngày)" value={i === 0 ? '' : d.minDaysAfterPrevious} onChange={(e) => setDose(i, 'minDaysAfterPrevious', e.target.value)} className="h-10" />
              <Input aria-label={`Khoảng cách khuyến nghị mũi ${i + 1} (ngày)`} type="number" min={0} disabled={i === 0} placeholder="Khuyến nghị (ngày)" value={i === 0 ? '' : d.recommendedDaysAfterPrevious} onChange={(e) => setDose(i, 'recommendedDaysAfterPrevious', e.target.value)} className="h-10" />
              <button type="button" aria-label={`Xoá mũi ${i + 1}`} disabled={doses.length === 1} onClick={() => setDoses(doses.filter((_, j) => j !== i))} className="grid size-9 place-items-center rounded-lg text-bad hover:bg-bad-bg disabled:opacity-30"><Trash2 className="size-4" /></button>
            </div>
          ))}
        </div>
        <Button size="sm" variant="ghost" className="mt-2" disabled={doses.length >= 10} onClick={() => setDoses([...doses, { minDaysAfterPrevious: '28', recommendedDaysAfterPrevious: '', label: `Mũi ${doses.length + 1}` }])}><Plus className="size-4" />Thêm mũi</Button>
      </fieldset>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending}>Lưu</Button>
    </form>
  );
}
