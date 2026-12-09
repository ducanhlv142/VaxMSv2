import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MailCheck, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { GoogleButton } from '../../components/GoogleButton';
import { Photo } from '../../components/Illustration';
import { Button, ButtonLink, Field, Input, Logo, Spinner } from '../../components/ui';
import { ApiError, post } from '../../lib/api';
import { STAFF_ROLES } from '../../lib/auth';
import type { Me } from '../../lib/types';

function Shell({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:py-16">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col justify-center">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          {sub && <p className="mt-2 text-muted">{sub}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </motion.div>
      <div className="relative hidden overflow-hidden rounded-[2rem] bg-navy p-10 text-white lg:flex lg:flex-col">
        <div aria-hidden className="absolute -top-24 -right-24 size-96 rounded-full border border-white/10" />
        <div aria-hidden className="absolute -right-16 -bottom-40 size-96 animate-drift rounded-full bg-primary/40" />
        <div className="relative"><Logo light /></div>
        <Photo src="/images/auth.jpg" alt="Gia đình đi tiêm chủng" kind="care" className="relative mt-8 h-56 w-full rounded-3xl" />
        <div className="relative mt-auto pt-8">
          <p className="text-2xl leading-snug font-bold">Một tài khoản cho sổ tiêm của cả gia đình.</p>
          <p className="mt-2 text-[#C3D1F0]">Đặt lịch cho con, cho bố mẹ, theo dõi mũi tiếp theo và nhận nhắc lịch qua email.</p>
        </div>
      </div>
    </div>
  );
}

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');

export function Login() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const go = (me: Me) => {
    const next = sp.get('next');
    nav(next?.startsWith('/') && !next.startsWith('//') ? next : STAFF_ROLES.includes(me.role) ? '/staff' : '/', { replace: true });
  };
  const m = useMutation({
    mutationFn: () => post<Me>('/auth/login', { email, password }),
    onSuccess: (me) => { qc.setQueryData(['me'], me); go(me); },
  });
  const unverified = m.error instanceof ApiError && m.error.code === 'EMAIL_NOT_VERIFIED';
  return (
    <Shell title="Đăng nhập" sub={<>Chưa có tài khoản? <Link to="/dang-ky" className="font-semibold text-primary">Đăng ký</Link></>}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Mật khẩu">{(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <div className="-mt-1 text-right"><Link to="/quen-mat-khau" className="text-sm font-semibold text-primary">Quên mật khẩu?</Link></div>
        {m.error && (
          <div role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad">
            {errMsg(m.error)}
            {unverified && <ResendLink email={email} />}
          </div>
        )}
        <Button type="submit" size="lg" loading={m.isPending}>Đăng nhập</Button>
        <GoogleButton onSignedIn={go} />
      </form>
    </Shell>
  );
}

function ResendLink({ email }: { email: string }) {
  const m = useMutation({ mutationFn: () => post('/auth/resend-verification', { email }), onSuccess: () => toast.success('Đã gửi lại email xác thực') });
  return <button type="button" className="ml-1 font-semibold underline" disabled={m.isPending} onClick={() => m.mutate()}>Gửi lại email xác thực</button>;
}

export function Register() {
  const nav = useNavigate();
  const [f, setF] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [done, setDone] = useState(false);
  const m = useMutation({ mutationFn: () => post('/auth/register', { ...f, phone: f.phone.trim() || undefined }), onSuccess: () => setDone(true) });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (done) return <Shell title="Kiểm tra email của bạn"><Notice icon={<MailCheck className="size-7" />} tone="ok">Nếu email <b>{f.email}</b> hợp lệ, chúng tôi đã gửi liên kết xác thực. Mở liên kết trong email để kích hoạt tài khoản.</Notice></Shell>;
  return (
    <Shell title="Tạo tài khoản" sub={<>Đã có tài khoản? <Link to="/dang-nhap" className="font-semibold text-primary">Đăng nhập</Link></>}>
      <form className="flex flex-col gap-4" onSubmit={(e: FormEvent) => { e.preventDefault(); m.mutate(); }}>
        <Field label="Họ và tên">{(id) => <Input id={id} autoComplete="name" required minLength={2} value={f.fullName} onChange={on('fullName')} />}</Field>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" required value={f.email} onChange={on('email')} />}</Field>
        <Field label="Số điện thoại" hint="Không bắt buộc">{(id, d) => <Input id={id} aria-describedby={d} type="tel" autoComplete="tel" value={f.phone} onChange={on('phone')} />}</Field>
        <Field label="Mật khẩu" hint="Tối thiểu 8 ký tự">{(id, d) => <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" required minLength={8} value={f.password} onChange={on('password')} />}</Field>
        {m.error && <div role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad">{errMsg(m.error)}</div>}
        <Button type="submit" size="lg" loading={m.isPending}>Đăng ký</Button>
        <GoogleButton onSignedIn={() => nav('/', { replace: true })} />
      </form>
    </Shell>
  );
}

function Notice({ icon, tone, children }: { icon: ReactNode; tone: 'ok' | 'bad'; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <span className={`grid size-14 place-items-center rounded-2xl ${tone === 'ok' ? 'bg-ok-bg text-ok' : 'bg-bad-bg text-bad'}`}>{icon}</span>
      <p className="leading-relaxed text-muted">{children}</p>
    </div>
  );
}

export function VerifyEmail() {
  const [sp] = useSearchParams();
  const token = sp.get('token') ?? '';
  const m = useMutation({ mutationFn: () => post<{ message: string }>('/auth/verify-email', { token }) });
  const started = useRef(false);
  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      m.mutate();
    }
  }, [token, m]);
  return (
    <Shell title="Xác thực email">
      {m.isPending || (!m.isSuccess && !m.isError && token) ? <Spinner className="size-8" /> : m.isSuccess ? (
        <div className="flex flex-col gap-6"><Notice icon={<CheckCircle2 className="size-7" />} tone="ok">{m.data.message}</Notice><ButtonLink to="/dang-nhap" size="lg">Đăng nhập</ButtonLink></div>
      ) : (
        <div className="flex flex-col gap-6"><Notice icon={<XCircle className="size-7" />} tone="bad">{token ? errMsg(m.error) : 'Liên kết không hợp lệ.'} Liên kết có thể đã hết hạn, hãy đăng nhập để gửi lại email xác thực.</Notice><ButtonLink to="/dang-nhap" variant="secondary">Về đăng nhập</ButtonLink></div>
      )}
    </Shell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const m = useMutation({ mutationFn: () => post('/auth/forgot-password', { email }) });
  return (
    <Shell title="Quên mật khẩu" sub="Nhập email đã đăng ký, chúng tôi gửi liên kết đặt lại mật khẩu.">
      {m.isSuccess ? (
        <Notice icon={<MailCheck className="size-7" />} tone="ok">Nếu <b>{email}</b> có tài khoản, liên kết đặt lại mật khẩu đã được gửi. Liên kết có hiệu lực trong thời gian ngắn.</Notice>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          {m.error && <div role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad">{errMsg(m.error)}</div>}
          <Button type="submit" size="lg" loading={m.isPending}>Gửi liên kết</Button>
          <Link to="/dang-nhap" className="text-center text-sm font-semibold text-primary">Quay lại đăng nhập</Link>
        </form>
      )}
    </Shell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const m = useMutation({
    mutationFn: () => post<{ message: string }>('/auth/reset-password', { token: sp.get('token') ?? '', password }),
    onSuccess: (r) => { toast.success(r.message); nav('/dang-nhap'); },
  });
  const mismatch = confirm.length > 0 && confirm !== password;
  return (
    <Shell title="Đặt mật khẩu mới">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!mismatch) m.mutate(); }}>
        <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự">{(id, d) => <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Field label="Nhập lại mật khẩu" error={mismatch ? 'Mật khẩu nhập lại không khớp' : null}>{(id, d) => <Input id={id} aria-describedby={d} invalid={mismatch} type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />}</Field>
        {m.error && <div role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad">{errMsg(m.error)}</div>}
        <Button type="submit" size="lg" loading={m.isPending} disabled={mismatch}>Lưu mật khẩu</Button>
      </form>
    </Shell>
  );
}
