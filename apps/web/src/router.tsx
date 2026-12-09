import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Link } from 'react-router';
import { ErrorPage } from './components/ErrorPage';
import { Spinner } from './components/ui';
import { PublicLayout } from './layouts/PublicLayout';
import { RequireAuth, STAFF_ROLES } from './lib/auth';
import Home from './pages/public/Home';
import { ForgotPassword, Login, Register, ResetPassword, VerifyEmail } from './pages/public/Auth';

const Vaccines = lazy(() => import('./pages/public/Vaccines'));
const VaccineDetail = lazy(() => import('./pages/public/VaccineDetail'));
const Booking = lazy(() => import('./pages/customer/Booking'));
const AppointmentList = lazy(() => import('./pages/customer/Appointments').then((m) => ({ default: m.AppointmentList })));
const AppointmentDetail = lazy(() => import('./pages/customer/Appointments').then((m) => ({ default: m.AppointmentDetail })));
const FamilyBook = lazy(() => import('./pages/customer/FamilyBook'));
const Account = lazy(() => import('./pages/customer/Account'));
const StaffLayout = lazy(() => import('./layouts/StaffLayout').then((m) => ({ default: m.StaffLayout })));
const Desk = lazy(() => import('./pages/staff/Desk'));
const Dashboard = lazy(() => import('./pages/staff/Dashboard'));
const StaffChat = lazy(() => import('./pages/staff/Chat'));
const Slots = lazy(() => import('./pages/staff/Slots'));
const Inventory = lazy(() => import('./pages/staff/Inventory'));
const VaccinesAdmin = lazy(() => import('./pages/staff/VaccinesAdmin'));
const Users = lazy(() => import('./pages/staff/Users'));
const Setup = lazy(() => import('./pages/staff/Setup'));

const S = ({ children }: { children: ReactNode }) => <Suspense fallback={<div className="grid min-h-[40vh] place-items-center"><Spinner className="size-7" /></div>}>{children}</Suspense>;
const Auth = ({ children }: { children: ReactNode }) => <RequireAuth><S>{children}</S></RequireAuth>;

function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center">
      <div className="text-7xl font-extrabold text-primary">404</div>
      <h1 className="text-2xl font-bold">Không tìm thấy trang</h1>
      <Link to="/" className="font-semibold text-primary">Về trang chủ</Link>
    </div>
  );
}

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <ErrorPage />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/vaccine', element: <S><Vaccines /></S> },
      { path: '/vaccine/:slug', element: <S><VaccineDetail /></S> },
      { path: '/dang-nhap', element: <Login /> },
      { path: '/dang-ky', element: <Register /> },
      { path: '/xac-thuc-email', element: <VerifyEmail /> },
      { path: '/quen-mat-khau', element: <ForgotPassword /> },
      { path: '/dat-lai-mat-khau', element: <ResetPassword /> },
      { path: '/dat-lich', element: <Auth><Booking /></Auth> },
      { path: '/lich-hen', element: <Auth><AppointmentList /></Auth> },
      { path: '/lich-hen/:id', element: <Auth><AppointmentDetail /></Auth> },
      { path: '/so-tiem', element: <Auth><FamilyBook /></Auth> },
      { path: '/tai-khoan', element: <Auth><Account /></Auth> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/staff',
    element: <RequireAuth roles={STAFF_ROLES}><S><StaffLayout /></S></RequireAuth>,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <S><Desk /></S> },
      { path: 'dashboard', element: <RequireAuth roles={['admin', 'staff']}><S><Dashboard /></S></RequireAuth> },
      { path: 'chat', element: <S><StaffChat /></S> },
      { path: 'ca-tiem', element: <RequireAuth roles={['admin', 'staff']}><S><Slots /></S></RequireAuth> },
      { path: 'kho', element: <S><Inventory /></S> },
      { path: 'vaccine', element: <RequireAuth roles={['admin', 'staff']}><S><VaccinesAdmin /></S></RequireAuth> },
      { path: 'co-so', element: <RequireAuth roles={['admin', 'staff']}><S><Setup /></S></RequireAuth> },
      { path: 'tai-khoan', element: <RequireAuth roles={['admin']}><S><Users /></S></RequireAuth> },
    ],
  },
]);
