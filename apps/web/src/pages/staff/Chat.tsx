import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowLeft, CheckCheck, MessageCircle, RotateCcw, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { MessageList, useChatPush } from '../../components/ChatWidget';
import { Avatar, Button, Empty, Input, Skeleton } from '../../components/ui';
import { api, post, qs } from '../../lib/api';
import { dateTime } from '../../lib/format';
import type { ChatMessage, Conversation, Paginated } from '../../lib/types';
import { PageHead } from './common';

export default function StaffChat() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const [search, setSearch] = useState('');
  const [id, setId] = useState<string | null>(null);
  const inbox = useQuery({ queryKey: ['staff-chat', status, search], queryFn: () => api<Paginated<Conversation>>(`/staff/chat${qs({ status, search, pageSize: 50 })}`) });
  const push = useCallback(() => { void qc.invalidateQueries({ queryKey: ['staff-chat'] }); void qc.invalidateQueries({ queryKey: ['staff-thread'] }); }, [qc]);
  useChatPush(push);
  return (
    <div>
      <PageHead title="Chat với khách" sub="Tin nhắn mới hiện ngay, không cần tải lại trang." />
      <div className="grid h-[calc(100vh-190px)] min-h-[480px] overflow-hidden rounded-3xl bg-white ring-1 ring-line lg:grid-cols-[340px_1fr]">
        <div className={clsx('flex min-h-0 flex-col border-r border-line', id && 'hidden lg:flex')}>
          <div className="flex flex-col gap-2 border-b border-line p-3">
            <div className="flex rounded-xl bg-bg p-1">
              {(['open', 'closed'] as const).map((s) => <button key={s} type="button" onClick={() => setStatus(s)} className={clsx('flex-1 rounded-lg py-1.5 text-sm font-semibold', status === s ? 'bg-white shadow-sm' : 'text-muted')}>{s === 'open' ? 'Đang mở' : 'Đã đóng'}</button>)}
            </div>
            <Input aria-label="Tìm khách" placeholder="Tìm tên hoặc email" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10" />
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {inbox.isLoading && <li className="p-3"><Skeleton className="h-16" /></li>}
            {inbox.data?.items.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setId(c.id)} className={clsx('flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left', id === c.id ? 'bg-tint/60' : 'hover:bg-bg')}>
                  <Avatar name={c.customer?.fullName ?? '?'} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2"><b className="truncate">{c.customer?.fullName}</b><span className="text-[11px] text-muted">{c.lastMessageAt && dateTime(c.lastMessageAt)}</span></span>
                    <span className={clsx('block truncate text-sm', c.unread ? 'font-semibold text-ink' : 'text-muted')}>{c.lastMessage ?? '—'}</span>
                  </span>
                  {c.unread && <span className="size-2.5 flex-none rounded-full bg-primary" aria-label="Chưa đọc" />}
                </button>
              </li>
            ))}
            {inbox.data?.items.length === 0 && <li className="p-6 text-center text-sm text-muted">Không có cuộc trò chuyện</li>}
          </ul>
        </div>
        <div className={clsx('min-h-0', !id && 'hidden lg:block')}>
          {id ? <Thread key={id} id={id} onBack={() => setId(null)} /> : <div className="grid h-full place-items-center p-6"><Empty icon={<MessageCircle className="size-6" />} title="Chọn một cuộc trò chuyện" /></div>}
        </div>
      </div>
    </div>
  );
}

function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const t = useQuery({ queryKey: ['staff-thread', id], queryFn: () => api<{ conversation: Conversation; messages: ChatMessage[] }>(`/staff/chat/${id}`) });
  useEffect(() => { void post(`/staff/chat/${id}/read`).then(() => qc.invalidateQueries({ queryKey: ['staff-chat'] })).catch(() => undefined); }, [id, t.data?.messages.length, qc]);
  const send = useMutation({ mutationFn: () => post(`/staff/chat/${id}/messages`, { body: text.trim() }), onSuccess: () => { setText(''); void qc.invalidateQueries({ queryKey: ['staff-thread', id] }); void qc.invalidateQueries({ queryKey: ['staff-chat'] }); } });
  const setStatus = useMutation({ mutationFn: (status: 'open' | 'closed') => post(`/staff/chat/${id}/status`, { status }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['staff-thread', id] }); void qc.invalidateQueries({ queryKey: ['staff-chat'] }); } });
  const c = t.data?.conversation;
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button type="button" aria-label="Quay lại" onClick={onBack} className="grid size-9 place-items-center rounded-xl hover:bg-bg lg:hidden"><ArrowLeft className="size-5" /></button>
        <Avatar name={c?.customer?.fullName ?? '?'} size="sm" />
        <div className="min-w-0 flex-1"><b className="block truncate">{c?.customer?.fullName}</b><span className="text-xs text-muted">{c?.customer?.email}{c?.customer?.phone ? ` · ${c.customer.phone}` : ''}</span></div>
        {c && (c.status === 'open'
          ? <Button size="sm" variant="secondary" loading={setStatus.isPending} onClick={() => setStatus.mutate('closed')}><CheckCheck className="size-4" />Đóng</Button>
          : <Button size="sm" variant="secondary" loading={setStatus.isPending} onClick={() => setStatus.mutate('open')}><RotateCcw className="size-4" />Mở lại</Button>)}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto bg-bg/40 p-4">{t.data ? <MessageList messages={t.data.messages} mine="staff" /> : <Skeleton className="h-40" />}</div>
      <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(); }}>
        <label htmlFor="reply" className="sr-only">Trả lời</label>
        <textarea id="reply" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) send.mutate(); } }} placeholder="Trả lời khách… (Enter để gửi)" className="flex-1 resize-none rounded-xl border border-line-strong px-3 py-2.5 focus:border-primary focus:ring-4 focus:ring-tint focus:outline-none" />
        <Button type="submit" aria-label="Gửi" className="size-12 p-0" disabled={!text.trim()} loading={send.isPending}><Send className="size-5" /></Button>
      </form>
    </div>
  );
}
