import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, UserRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Card, Field, Input } from '../../components/ui';
import { ApiError, patch, post } from '../../lib/api';
import { useMe } from '../../lib/auth';
import type { Me } from '../../lib/types';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

export default function Account() {
  const { data: me } = useMe();
  if (!me) return null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex items-center gap-4">
        <Avatar name={me.fullName} size="lg" />
        <div><h1 className="text-2xl font-extrabold">{me.fullName}</h1><div className="flex items-center gap-2 text-muted">{me.email}{me.emailVerified && <Badge tone="ok">Đã xác thực</Badge>}</div></div>
      </div>
      <Profile me={me} />
      <Password hasPassword={me.hasPassword !== false} />
    </div>
  );
}

function Profile({ me }: { me: Me }) {
  const qc = useQueryClient();
  const [fullName, setFullName] = useState(me.fullName);
  const [phone, setPhone] = useState(me.phone ?? '');
  const m = useMutation({ mutationFn: () => patch<Me>('/auth/me', { fullName, phone: phone.trim() || null }), onSuccess: (u) => { qc.setQueryData(['me'], u); void qc.invalidateQueries({ queryKey: ['patients'] }); toast.success('Đã lưu thông tin'); } });
  return (
    <Card as="section" className="mt-6 p-6">
      <h2 className="flex items-center gap-2 font-bold"><UserRound className="size-5 text-primary" />Thông tin cá nhân</h2>
      <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label="Họ và tên">{(id) => <Input id={id} required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} />}</Field>
        <Field label="Số điện thoại">{(id) => <Input id={id} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
        {m.error && <p role="alert" className="text-sm text-bad sm:col-span-2">{err(m.error)}</p>}
        <div className="sm:col-span-2"><Button type="submit" loading={m.isPending}>Lưu</Button></div>
      </form>
    </Card>
  );
}

function Password({ hasPassword }: { hasPassword: boolean }) {
  const [currentPassword, setCur] = useState('');
  const [newPassword, setNew] = useState('');
  const m = useMutation({ mutationFn: () => post('/auth/change-password', { currentPassword: hasPassword ? currentPassword : undefined, newPassword }), onSuccess: () => { setCur(''); setNew(''); toast.success('Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất.'); } });
  return (
    <Card as="section" className="mt-4 p-6">
      <h2 className="flex items-center gap-2 font-bold"><KeyRound className="size-5 text-primary" />{hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}</h2>
      <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        {hasPassword && <Field label="Mật khẩu hiện tại">{(id) => <Input id={id} type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCur(e.target.value)} />}</Field>}
        <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự">{(id, d) => <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(e) => setNew(e.target.value)} />}</Field>
        {m.error && <p role="alert" className="text-sm text-bad sm:col-span-2">{err(m.error)}</p>}
        <div className="sm:col-span-2"><Button type="submit" loading={m.isPending}>Lưu mật khẩu</Button></div>
      </form>
    </Card>
  );
}
