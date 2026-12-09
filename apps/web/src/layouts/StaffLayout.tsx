import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { BarChart3, Boxes, Building2, CalendarClock, LogOut, Menu, MessageCircle, ScanLine, Syringe, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Avatar, Logo } from '../components/ui';
import { api } from '../lib/api';
import { useLogout, useMe } from '../lib/auth';
import type { Conversation, Paginated } from '../lib/types';

const ROLE_LABEL = { admin: 'Quản trị', staff: 'Nhân viên', doctor: 'Bác sĩ', customer: 'Khách' } as const;

export function StaffLayout() {
  const { data: me } = useMe();
  const logout = useLogout();
  const navTo = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  const unread = useQuery({
    queryKey: ['staff-chat', 'unread'],
    queryFn: () => api<Paginated<Conversation>>('/staff/chat?pageSize=50&status=open'),
    select: (d) => d.items.filter((c) => c.unread).length,
    refetchInterval: 30_000,
  });
  const isStaff = me?.role === 'admin' || me?.role === 'staff';
  const items = [
    { to: '/staff', label: 'Quầy hôm nay', icon: ScanLine, end: true, show: true },
    { to: '/staff/chat', label: 'Chat', icon: MessageCircle, show: true, badge: unread.data },
    { to: '/staff/ca-tiem', label: 'Ca tiêm', icon: CalendarClock, show: isStaff },
    { to: '/staff/kho', label: 'Kho vaccine', icon: Boxes, show: true },
    { to: '/staff/vaccine', label: 'Vaccine & phác đồ', icon: Syringe, show: isStaff },
    { to: '/staff/dashboard', label: 'Dashboard', icon: BarChart3, show: isStaff },
    { to: '/staff/co-so', label: 'Cơ sở & nhóm', icon: Building2, show: isStaff },
    { to: '/staff/tai-khoan', label: 'Tài khoản', icon: Users, show: me?.role === 'admin' },
  ];

  const sidebar = (
    <nav aria-label="Quản lý" className="flex h-full flex-col gap-1 p-4">
      <Link to="/" className="mb-5 flex items-center gap-2 px-2">
        <Logo />
        <span className="rounded-full bg-tint px-2 py-0.5 text-xs font-bold text-primary-dark">Staff</span>
      </Link>
      {items.filter((i) => i.show).map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end={i.end}
          className={({ isActive }) => clsx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition', isActive ? 'bg-tint text-primary-dark' : 'text-muted hover:bg-bg hover:text-ink')}
        >
          <i.icon className="size-5" aria-hidden />
          {i.label}
          {!!i.badge && <span className="ml-auto rounded-full bg-primary px-2 text-xs font-bold text-white">{i.badge}</span>}
        </NavLink>
      ))}
      {me && (
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-bg p-3">
          <Avatar name={me.fullName} tone="primary" size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{me.fullName}</div>
            <div className="text-xs text-muted">{ROLE_LABEL[me.role]}</div>
          </div>
          <button type="button" aria-label="Đăng xuất" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-white hover:text-bad" onClick={async () => { await logout(); navTo('/'); }}>
            <LogOut className="size-4" />
          </button>
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 flex-none border-r border-line bg-white lg:block">{sidebar}</aside>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button type="button" aria-label="Mở menu" aria-expanded={open} className="grid size-11 place-items-center rounded-xl hover:bg-bg" onClick={() => setOpen((v) => !v)}>
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      {open && <div className="fixed inset-x-0 top-[65px] bottom-0 z-20 overflow-y-auto bg-white lg:hidden">{sidebar}</div>}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
