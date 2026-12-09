import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, FolderTree, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Card, Empty, Field, Input, Modal, Skeleton, Textarea } from '../../components/ui';
import { api, ApiError, patch, post } from '../../lib/api';
import { useMe } from '../../lib/auth';
import type { Category, Center } from '../../lib/types';
import { PageHead } from './common';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

/** Centers (admin) and vaccine groups (staff): what a fresh installation needs before anything else. */
export default function Setup() {
  const { data: me } = useMe();
  const isAdmin = me?.role === 'admin';
  const centers = useQuery({ queryKey: ['staff-centers'], queryFn: () => api<Center[]>('/staff/centers') });
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/vaccine-categories') });
  const [center, setCenter] = useState<Center | 'new' | null>(null);
  const [cat, setCat] = useState<Category | 'new' | null>(null);
  return (
    <div>
      <PageHead title="Cơ sở & nhóm vaccine" sub="Cài đặt ban đầu: tạo cơ sở tiêm trước, rồi mới mở ca và nhập kho được." />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 font-bold"><Building2 className="size-5 text-primary" />Cơ sở tiêm</h2>{isAdmin && <Button size="sm" onClick={() => setCenter('new')}><Plus className="size-4" />Thêm cơ sở</Button>}</div>
          {centers.isLoading ? <Skeleton className="h-32" /> : centers.data?.length ? (
            <ul className="flex flex-col gap-2">
              {centers.data.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                  <div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-semibold">{c.name}{!c.active && <Badge>Tạm đóng</Badge>}</div><div className="text-sm text-muted">{c.address}{c.phone ? ` · ${c.phone}` : ''}</div></div>
                  {isAdmin && <Button size="sm" variant="ghost" onClick={() => setCenter(c)}><Pencil className="size-4" />Sửa</Button>}
                </li>
              ))}
            </ul>
          ) : <Empty title="Chưa có cơ sở nào" text={isAdmin ? 'Thêm cơ sở đầu tiên để bắt đầu.' : 'Nhờ quản trị viên thêm cơ sở.'} />}
        </Card>
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="flex items-center gap-2 font-bold"><FolderTree className="size-5 text-primary" />Nhóm vaccine</h2><Button size="sm" onClick={() => setCat('new')}><Plus className="size-4" />Thêm nhóm</Button></div>
          {cats.isLoading ? <Skeleton className="h-32" /> : cats.data?.length ? (
            <ul className="flex flex-col gap-2">
              {cats.data.map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                  <div className="min-w-0 flex-1"><div className="font-semibold">{c.name}</div><div className="truncate text-sm text-muted">{c.description ?? `/${c.slug}`}</div></div>
                  <Button size="sm" variant="ghost" onClick={() => setCat(c)}><Pencil className="size-4" />Sửa</Button>
                </li>
              ))}
            </ul>
          ) : <Empty title="Chưa có nhóm" text="Ví dụ: Trẻ em, Người lớn, Phụ nữ, Người cao tuổi." />}
        </Card>
      </div>
      {center && <Modal open onClose={() => setCenter(null)} title={center === 'new' ? 'Thêm cơ sở' : `Sửa ${center.name}`}><CenterForm center={center === 'new' ? null : center} onDone={() => setCenter(null)} /></Modal>}
      {cat && <Modal open onClose={() => setCat(null)} title={cat === 'new' ? 'Thêm nhóm vaccine' : `Sửa ${cat.name}`}><CategoryForm cat={cat === 'new' ? null : cat} onDone={() => setCat(null)} /></Modal>}
    </div>
  );
}

function CenterForm({ center, onDone }: { center: Center | null; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: center?.name ?? '', address: center?.address ?? '', phone: center?.phone ?? '', active: center?.active ?? true });
  const m = useMutation({
    mutationFn: () => {
      const body = { name: f.name, address: f.address, phone: f.phone.trim() || null, active: f.active };
      return center ? patch(`/staff/centers/${center.id}`, body) : post('/staff/centers', body);
    },
    onSuccess: () => { toast.success('Đã lưu cơ sở'); void qc.invalidateQueries({ queryKey: ['staff-centers'] }); void qc.invalidateQueries({ queryKey: ['centers'] }); onDone(); },
  });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Tên cơ sở">{(id) => <Input id={id} required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <Field label="Địa chỉ">{(id) => <Input id={id} required minLength={5} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />}</Field>
      <Field label="Số điện thoại">{(id) => <Input id={id} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}</Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-primary" />Đang hoạt động (khách đặt lịch được)</label>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending}>Lưu</Button>
    </form>
  );
}

function CategoryForm({ cat, onDone }: { cat: Category | null; onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(cat?.name ?? '');
  const [description, setDescription] = useState(cat?.description ?? '');
  const m = useMutation({
    mutationFn: () => {
      const body = { name, description: description.trim() || null };
      return cat ? patch(`/staff/vaccine-categories/${cat.id}`, body) : post('/staff/vaccine-categories', body);
    },
    onSuccess: () => { toast.success('Đã lưu nhóm'); void qc.invalidateQueries({ queryKey: ['categories'] }); onDone(); },
  });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Tên nhóm">{(id) => <Input id={id} required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="Mô tả">{(id) => <Textarea id={id} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending}>Lưu</Button>
    </form>
  );
}
