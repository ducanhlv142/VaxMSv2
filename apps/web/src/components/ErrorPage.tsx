import { RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

// After a new release, a tab opened earlier asks for page files that no longer exist.
const isStaleBuild = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(e.message);

export function ErrorPage() {
  const error = useRouteError();
  const stale = isStaleBuild(error);
  useEffect(() => {
    // Reload once to pick up the new release; the flag stops a reload loop if it keeps failing.
    if (stale && !sessionStorage.getItem('vaxms-reloaded')) {
      sessionStorage.setItem('vaxms-reloaded', '1');
      window.location.reload();
    }
  }, [stale]);
  useEffect(() => {
    if (!stale) console.error(error);
  }, [error, stale]);
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-4">
      <div className="flex max-w-md flex-col items-center gap-4 rounded-3xl bg-white p-8 text-center shadow-card">
        <div className="text-5xl font-extrabold text-primary">{notFound ? '404' : 'Ối'}</div>
        <h1 className="text-xl font-bold">{notFound ? 'Không tìm thấy trang' : stale ? 'Đã có phiên bản mới' : 'Có lỗi khi hiển thị trang'}</h1>
        <p className="text-muted">{stale ? 'Tải lại trang để dùng phiên bản mới nhất.' : 'Bạn thử tải lại trang. Nếu vẫn lỗi, hãy báo cho chúng tôi qua chat hoặc hotline.'}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.location.reload()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-white"><RefreshCw className="size-4" />Tải lại</button>
          <Link to="/" reloadDocument className="inline-flex h-11 items-center rounded-xl border border-line-strong px-4 font-semibold">Trang chủ</Link>
        </div>
      </div>
    </div>
  );
}
