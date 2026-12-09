import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackagePlus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, Skeleton } from '../../components/ui';
import { api, ApiError, patch, post, qs } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { dmy, todayVN } from '../../lib/format';
import type { Lot, Paginated, Vaccine } from '../../lib/types';
import { CenterSelect, PageHead } from './common';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

export default function Inventory() {
  const { data: me } = useMe();
  const canEdit = me?.role === 'admin' || me?.role === 'staff';
  const [centerId, setCenterId] = useState('');
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [receive, setReceive] = useState(false);
  const [adjust, setAdjust] = useState<Lot | null>(null);
  const q = useQuery({ queryKey: ['lots', centerId, 'list', includeEmpty], queryFn: () => api<Lot[]>(`/staff/inventory${qs({ centerId, includeEmpty: includeEmpty ? 'true' : undefined })}`) });
  const totals = new Map<string, { name: string; n: number }>();
  for (const l of q.data ?? []) if (!l.expired) totals.set(l.vaccineId, { name: l.vaccine?.name ?? '', n: (totals.get(l.vaccineId)?.n ?? 0) + l.quantity });
  return (
    <div>
      <PageHead title="Kho vaccine" sub="Xuất kho tự động theo lô hết hạn sớm nhất khi xác nhận tiêm.">
        <CenterSelect value={centerId} onChange={setCenterId} all />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeEmpty} onChange={(e) => setIncludeEmpty(e.target.checked)} className="size-4 accent-primary" />Hiện lô đã hết</label>
        {canEdit && <Button onClick={() => setReceive(true)}><PackagePlus className="size-4" />Nhập lô</Button>}
      </PageHead>
      <div className="mb-5 flex flex-wrap gap-2">
        {[...totals.values()].sort((a, b) => a.n - b.n).map((t) => <span key={t.name} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${t.n < 10 ? 'bg-warn-bg text-warn' : 'bg-white ring-1 ring-line'}`}>{t.name}: {t.n}</span>)}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-bg text-left text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">Vaccine</th><th className="px-4 py-3">Lô</th><th className="px-4 py-3">Cơ sở</th><th className="px-4 py-3">Hạn dùng</th><th className="px-4 py-3 text-right">Còn / nhập</th><th /></tr></thead>
          <tbody>
            {q.isLoading && <tr><td colSpan={6} className="p-4"><Skeleton className="h-40" /></td></tr>}
            {q.data?.map((l) => (
              <tr key={l.id} className="border-t border-line">
                <td className="px-4 py-3 font-semibold">{l.vaccine?.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{l.lotNumber}</td>
                <td className="px-4 py-3">{l.center?.name}</td>
                <td className="px-4 py-3">{dmy(l.expiryDate)} {l.expired ? <Badge tone="bad">Hết hạn</Badge> : l.expiringSoon ? <Badge tone="warn">Sắp hết hạn</Badge> : null}</td>
                <td className="px-4 py-3 text-right"><b>{l.quantity}</b> <span className="text-muted">/ {l.receivedQuantity}</span></td>
                <td className="px-4 py-3 text-right">{canEdit && <Button size="sm" variant="ghost" onClick={() => setAdjust(l)}><SlidersHorizontal className="size-4" />Điều chỉnh</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {q.data?.length === 0 && <div className="p-6"><Empty title="Kho trống" /></div>}
      </Card>
      <Modal open={receive} onClose={() => setReceive(false)} title="Nhập lô vaccine"><Receive onDone={() => setReceive(false)} /></Modal>
      {adjust && <Modal open onClose={() => setAdjust(null)} title={`Điều chỉnh lô ${adjust.lotNumber}`}><Adjust lot={adjust} onDone={() => setAdjust(null)} /></Modal>}
    </div>
  );
}

function Receive({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const vaccines = useQuery({ queryKey: ['staff-vaccines', 'all'], queryFn: () => api<Paginated<Vaccine>>('/staff/vaccines?pageSize=100') });
  const [f, setF] = useState({ vaccineId: '', centerId: '', lotNumber: '', expiryDate: '', quantity: '100' });
  const m = useMutation({ mutationFn: () => post('/staff/inventory/lots', { ...f, quantity: Number(f.quantity) }), onSuccess: () => { toast.success('Đã nhập lô'); void qc.invalidateQueries({ queryKey: ['lots'] }); onDone(); } });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Vaccine">{(id) => <Select id={id} required value={f.vaccineId} onChange={(e) => setF({ ...f, vaccineId: e.target.value })}><option value="">Chọn vaccine</option>{vaccines.data?.items.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>}</Field>
      <div className="flex flex-col gap-1.5"><span className="text-sm font-semibold">Cơ sở</span><CenterSelect value={f.centerId} onChange={(v) => setF({ ...f, centerId: v })} all /></div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Số lô">{(id) => <Input id={id} required value={f.lotNumber} onChange={(e) => setF({ ...f, lotNumber: e.target.value })} />}</Field>
        <Field label="Số liều">{(id) => <Input id={id} type="number" min={1} required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />}</Field>
      </div>
      <Field label="Hạn dùng">{(id) => <Input id={id} type="date" min={todayVN()} required value={f.expiryDate} onChange={(e) => setF({ ...f, expiryDate: e.target.value })} />}</Field>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending} disabled={!f.centerId}>Nhập kho</Button>
    </form>
  );
}

function Adjust({ lot, onDone }: { lot: Lot; onDone: () => void }) {
  const qc = useQueryClient();
  const [quantity, setQuantity] = useState(String(lot.quantity));
  const [reason, setReason] = useState('');
  const m = useMutation({ mutationFn: () => patch(`/staff/inventory/lots/${lot.id}`, { quantity: Number(quantity), reason }), onSuccess: () => { toast.success('Đã điều chỉnh, có ghi nhật ký'); void qc.invalidateQueries({ queryKey: ['lots'] }); onDone(); } });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Số liều thực tế">{(id) => <Input id={id} type="number" min={0} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />}</Field>
      <Field label="Lý do" hint="Ví dụ: kiểm kê, vỡ lọ, huỷ lô hết hạn">{(id, d) => <Input id={id} aria-describedby={d} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending}>Lưu</Button>
    </form>
  );
}
