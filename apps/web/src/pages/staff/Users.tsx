import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Unlock, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Card, Field, Input, Modal, Select, Skeleton } from '../../components/ui';
import { api, ApiError, patch, post, qs } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { dmy } from '../../lib/format';
import type { Me, Paginated, Role } from '../../lib/types';
import { PageHead } from './common';

const ROLE: Record<Role, string> = { admin: 'Quản trị', staff: 'Nhân viên', doctor: 'Bác sĩ', customer: 'Khách hàng' };
const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

export default function Users() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const q = useQuery({ queryKey: ['users', search, role, page], queryFn: () => api<Paginated<Me>>(`/admin/users${qs({ search, role, page, pageSize: 20 })}`), placeholderData: keepPreviousData });
  const upd = useMutation({ mutationFn: ({ id, body }: { id: string; body: object }) => patch(`/admin/users/${id}`, body), onSuccess: () => { toast.success('Đã cập nhật'); void qc.invalidateQueries({ queryKey: ['users'] }); }, onError: (e) => toast.error(err(e)) });
  const pages = q.data ? Math.ceil(q.data.total / q.data.pageSize) : 1;
  return (
    <div>
      <PageHead title="Tài khoản" sub="Tạo tài khoản nhân viên, đổi vai trò, khoá tài khoản.">
        <Input aria-label="Tìm" placeholder="Tên hoặc email" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-56" />
        <Select aria-label="Vai trò" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="w-40"><option value="">Mọi vai trò</option>{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</Select>
        <Button onClick={() => setAdding(true)}><UserPlus className="size-4" />Tạo tài khoản</Button>
      </PageHead>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-bg text-left text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">Người dùng</th><th className="px-4 py-3">Vai trò</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3">Tạo ngày</th><th /></tr></thead>
          <tbody>
            {q.isLoading && <tr><td colSpan={5} className="p-4"><Skeleton className="h-40" /></td></tr>}
            {q.data?.items.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar name={u.fullName} size="sm" /><div><b>{u.fullName}</b><div className="text-xs text-muted">{u.email}</div></div></div></td>
                <td className="px-4 py-3">
                  <Select aria-label={`Vai trò của ${u.fullName}`} value={u.role} disabled={u.id === me?.id} onChange={(e) => upd.mutate({ id: u.id, body: { role: e.target.value } })} className="h-9 w-36 text-sm">{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</Select>
                </td>
                <td className="px-4 py-3"><Badge tone={u.status === 'active' ? 'ok' : 'bad'}>{u.status === 'active' ? 'Hoạt động' : 'Đã khoá'}</Badge>{!u.emailVerified && <Badge className="ml-1">Chưa xác thực</Badge>}</td>
                <td className="px-4 py-3 text-muted">{dmy(u.createdAt)}</td>
                <td className="px-4 py-3 text-right">{u.id !== me?.id && <Button size="sm" variant={u.status === 'active' ? 'danger' : 'secondary'} onClick={() => upd.mutate({ id: u.id, body: { status: u.status === 'active' ? 'locked' : 'active' } })}>{u.status === 'active' ? <><Lock className="size-4" />Khoá</> : <><Unlock className="size-4" />Mở khoá</>}</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {pages > 1 && <div className="mt-4 flex justify-center gap-2"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button><span className="self-center text-sm text-muted">{page}/{pages}</span><Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</Button></div>}
      <Modal open={adding} onClose={() => setAdding(false)} title="Tạo tài khoản"><CreateUser onDone={() => { setAdding(false); void qc.invalidateQueries({ queryKey: ['users'] }); }} /></Modal>
    </div>
  );
}

function CreateUser({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ email: '', fullName: '', phone: '', role: 'staff' });
  const m = useMutation({ mutationFn: () => post('/admin/users', { ...f, phone: f.phone.trim() || undefined }), onSuccess: () => { toast.success('Đã tạo. Email đặt mật khẩu đã được gửi.'); onDone(); } });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Họ tên">{(id) => <Input id={id} required value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />}</Field>
      <Field label="Email">{(id) => <Input id={id} type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
      <Field label="Số điện thoại">{(id) => <Input id={id} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}</Field>
      <Field label="Vai trò">{(id) => <Select id={id} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</Select>}</Field>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending}>Tạo và gửi email</Button>
    </form>
  );
}
