import clsx from 'clsx';
import { CalendarDays, ChevronDown, LogOut, Menu, NotebookTabs, ShieldCheck, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { ChatWidget } from '../components/ChatWidget';
import { Avatar, ButtonLink, Logo } from '../components/ui';
import { STAFF_ROLES, useLogout, useMe } from '../lib/auth';

/** Set at build time (docker compose: HOTLINE in .env). */
const HOTLINE: string = import.meta.env.VITE_HOTLINE ?? '';

const NAV = [
  { to: '/vaccine', label: 'Vaccine' },
  { to: '/so-tiem', label: 'Sổ tiêm' },
  { to: '/lich-hen', label: 'Lịch hẹn' },
];

function AccountMenu() {
  const { data: me } = useMe();
  const logout = useLogout();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!me) return null;
  const item = 'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-bg';
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-2 rounded-2xl p-1 pr-2 hover:bg-tint/60">
        <Avatar name={me.fullName} size="sm" />
        <span className="hidden max-w-36 truncate text-sm font-semibold sm:block">{me.fullName}</span>
        <ChevronDown className="size-4 text-muted" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 z-40 mt-2 w-60 rounded-2xl border border-line bg-white p-2 shadow-card"
          >
            <div className="px-3 py-2 text-xs text-muted">{me.email}</div>
            <Link to="/tai-khoan" className={item} onClick={() => setOpen(false)}><User className="size-4" />Tài khoản</Link>
            <Link to="/lich-hen" className={item} onClick={() => setOpen(false)}><CalendarDays className="size-4" />Lịch hẹn của tôi</Link>
            <Link to="/so-tiem" className={item} onClick={() => setOpen(false)}><NotebookTabs className="size-4" />Sổ tiêm gia đình</Link>
            {STAFF_ROLES.includes(me.role) && (
              <Link to="/staff" className={item} onClick={() => setOpen(false)}><ShieldCheck className="size-4" />Khu vực nhân viên</Link>
            )}
            <button type="button" className={clsx(item, 'w-full text-bad')} onClick={async () => { setOpen(false); await logout(); nav('/'); }}>
              <LogOut className="size-4" />Đăng xuất
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PublicLayout() {
  const { data: me } = useMe();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => { setMenu(false); }, [loc.pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const link = ({ isActive }: { isActive: boolean }) =>
    clsx('rounded-full px-4 py-2 text-[15px] font-medium transition', isActive ? 'bg-tint text-ink' : 'text-muted hover:text-ink');

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2">Bỏ qua tới nội dung</a>
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="VaxMS, trang chủ"><Logo /></Link>
          <nav aria-label="Chính" className="hidden flex-1 justify-center gap-1 md:flex">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} className={link}>{n.label}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {me ? <AccountMenu /> : <Link to="/dang-nhap" className="hidden rounded-xl px-4 py-2.5 text-[15px] font-semibold hover:bg-tint/60 sm:block">Đăng nhập</Link>}
            <ButtonLink to="/dat-lich" className="hidden sm:inline-flex">Đặt lịch tiêm</ButtonLink>
            <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-tint/60 md:hidden" aria-label="Mở menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              {menu ? <X className="size-6" /> : <Menu className="size-6" />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {menu && (
            <motion.nav aria-label="Menu" className="overflow-hidden border-t border-line md:hidden" initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}>
              <div className="flex flex-col gap-1 p-4">
                {NAV.map((n) => <NavLink key={n.to} to={n.to} className={({ isActive }) => clsx('rounded-xl px-4 py-3 font-medium', isActive ? 'bg-tint' : '')}>{n.label}</NavLink>)}
                {!me && <NavLink to="/dang-nhap" className="rounded-xl px-4 py-3 font-medium">Đăng nhập</NavLink>}
                <ButtonLink to="/dat-lich" className="mt-2">Đặt lịch tiêm</ButtonLink>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 bg-navy text-[#C3D1F0]">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-8 px-6 py-12 text-sm">
          <div className="flex max-w-sm flex-col gap-2">
            <Logo light />
            <p className="mt-2 leading-relaxed">Đặt lịch tiêm chủng online, sổ tiêm điện tử cho cả gia đình và nhắc lịch mũi tiếp theo.</p>
          </div>
          <div className="flex flex-col gap-2">
            <strong className="text-white">Dịch vụ</strong>
            <Link to="/vaccine" className="hover:text-white">Danh mục vaccine</Link>
            <Link to="/dat-lich" className="hover:text-white">Đặt lịch tiêm</Link>
            <Link to="/so-tiem" className="hover:text-white">Sổ tiêm điện tử</Link>
          </div>
          <div className="flex flex-col gap-2">
            <strong className="text-white">Hỗ trợ</strong>
            <span>Chat với nhân viên ở góc phải màn hình</span>
            {HOTLINE && <a href={`tel:${HOTLINE.replace(/[^\d+]/g, '')}`} className="hover:text-white">Hotline: {HOTLINE}</a>}
          </div>
        </div>
      </footer>
      {me?.role === 'customer' && <ChatWidget />}
    </div>
  );
}
