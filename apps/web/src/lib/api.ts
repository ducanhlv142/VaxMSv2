/** An error answer from the API: HTTP status, a stable `code` when the API gives one, and a message to show. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

function messageOf(body: unknown, status: number): { code?: string; message: string } {
  if (body && typeof body === 'object') {
    const b = body as { code?: string; message?: string | string[] };
    const m = Array.isArray(b.message) ? b.message.map((x) => x.replace(/^[\w.]+: /, '')).join(' · ') : b.message;
    if (m) return { code: b.code, message: m };
  }
  if (status === 429) return { message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút' };
  if (status >= 500) return { message: 'Hệ thống đang bận, vui lòng thử lại' };
  return { message: 'Có lỗi xảy ra' };
}

/** Calls the API on the same origin with the session cookie. Throws ApiError on non-2xx. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const body = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) {
    const { code, message } = messageOf(body, res.status);
    throw new ApiError(res.status, code, message);
  }
  return body as T;
}

export const post = <T>(path: string, json: unknown = {}) => api<T>(path, { method: 'POST', json });
export const patch = <T>(path: string, json: unknown) => api<T>(path, { method: 'PATCH', json });
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' });

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}
