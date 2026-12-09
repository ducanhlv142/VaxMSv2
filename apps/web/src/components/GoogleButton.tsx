import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, post } from '../lib/api';
import type { Me } from '../lib/types';

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup' }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

let loading: Promise<void> | null = null;
function loadScript() {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('gsi')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** "Sign in with Google", shown only when the server has a Google client ID configured. */
export function GoogleButton({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const qc = useQueryClient();
  const cfg = useQuery({ queryKey: ['auth-config'], queryFn: () => api<{ googleClientId: string | null }>('/auth/config'), staleTime: Infinity });
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(onSignedIn);
  done.current = onSignedIn;
  const id = cfg.data?.googleClientId;

  useEffect(() => {
    if (!id) return;
    let live = true;
    loadScript()
      .then(() => {
        if (!live || !box.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: id,
          ux_mode: 'popup',
          callback: async ({ credential }) => {
            try {
              const me = await post<Me>('/auth/google', { credential });
              qc.setQueryData(['me'], me);
              done.current(me);
            } catch (e) {
              setError(e instanceof ApiError ? e.message : 'Đăng nhập Google không thành công');
            }
          },
        });
        window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'vi', width: box.current.clientWidth || 320 });
      })
      .catch(() => live && setError('Không tải được nút đăng nhập Google'));
    return () => { live = false; };
  }, [id, qc]);

  if (!id) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line" />hoặc<span className="h-px flex-1 bg-line" /></div>
      <div ref={box} className="flex min-h-11 w-full justify-center" />
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </div>
  );
}
