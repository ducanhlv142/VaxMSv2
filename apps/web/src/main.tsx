import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import './index.css';
import { ApiError } from './lib/api';
import { router } from './router';

const qc: QueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2, refetchOnWindowFocus: false },
  },
  mutationCache: new MutationCache({
    // A session that expired mid-use: drop the cached user so guards send them to sign in.
    onError: (e) => { if (e instanceof ApiError && e.status === 401) qc.setQueryData(['me'], null); },
  }),
});

// A page loaded fine: allow ErrorPage to reload again after the next release.
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('vaxms-reloaded'), 10_000));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
      <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'inherit', borderRadius: 16 } }} />
    </QueryClientProvider>
  </StrictMode>,
);
