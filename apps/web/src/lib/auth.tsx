import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Spinner } from '../components/ui';
import { api, ApiError, post } from './api';
import type { Me, Role } from './types';

export const STAFF_ROLES: Role[] = ['admin', 'staff', 'doctor'];

/** The signed-in user, or null. 401 is "nobody", not an error. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api<Me>('/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return async () => {
    await post('/auth/logout');
    qc.clear();
    qc.setQueryData(['me'], null);
  };
}

function FullPageSpinner() {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <Spinner className="size-7" />
    </div>
  );
}

/** Renders children for a signed-in user (with one of `roles`, if given); else sends them to sign in. */
export function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { data: me, isLoading } = useMe();
  const loc = useLocation();
  if (isLoading) return <FullPageSpinner />;
  if (!me) return <Navigate to={`/dang-nhap?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (roles && !roles.includes(me.role)) return <Navigate to={STAFF_ROLES.includes(me.role) ? '/staff' : '/'} replace />;
  return <>{children}</>;
}
