import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { MessageCircle, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { api, post } from '../lib/api';
import { dateTime } from '../lib/format';
import { getSocket } from '../lib/socket';
import type { ChatMessage, Conversation } from '../lib/types';

export function MessageList({ messages, mine }: { messages: ChatMessage[]; mine: 'customer' | 'staff' }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      {messages.map((m) => {
        const own = m.senderSide === mine;
        return (
          <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={clsx('flex max-w-[85%] flex-col gap-0.5', own ? 'self-end items-end' : 'self-start')}>
            {!own && <span className="px-1 text-xs font-semibold text-muted">{m.senderName}</span>}
            <div className={clsx('whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[15px]', own ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-bg')}>{m.body}</div>
            <span className="px-1 text-[11px] text-muted">{dateTime(m.createdAt)}</span>
          </motion.div>
        );
      })}
      <div ref={end} />
    </div>
  );
}

export function useChatPush(onEvent: () => void) {
  useEffect(() => {
    const s = getSocket();
    s.on('chat:message', onEvent);
    s.on('chat:status', onEvent);
    return () => {
      s.off('chat:message', onEvent);
      s.off('chat:status', onEvent);
    };
  }, [onEvent]);
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const qc = useQueryClient();
  const thread = useQuery({
    queryKey: ['chat'],
    queryFn: () => api<{ conversation: Conversation; messages: ChatMessage[] }>('/chat'),
    enabled: open,
  });
  const [unseen, setUnseen] = useState(0);
  useChatPush(() => {
    void qc.invalidateQueries({ queryKey: ['chat'] });
    if (!open) setUnseen((n) => n + 1);
  });
  useEffect(() => {
    if (open) {
      setUnseen(0);
      void post('/chat/read').catch(() => undefined);
    }
  }, [open, thread.data?.messages.length]);
  const send = useMutation({
    mutationFn: (body: string) => post<ChatMessage>('/chat/messages', { body }),
    onSuccess: () => {
      setText('');
      void qc.invalidateQueries({ queryKey: ['chat'] });
    },
  });

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="Chat với nhân viên"
            className="flex h-[min(560px,calc(100vh-120px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-float"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            style={{ transformOrigin: 'bottom right' }}
          >
            <header className="flex items-center gap-3 bg-navy px-5 py-4 text-white">
              <span className="relative grid size-10 place-items-center rounded-xl bg-white/10"><MessageCircle className="size-5" /><span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-navy bg-[#4ADE80]" /></span>
              <div className="flex-1">
                <div className="font-bold">Hỗ trợ VaxMS</div>
                <div className="text-xs text-[#C3D1F0]">Nhân viên trả lời trong giờ làm việc</div>
              </div>
              <button type="button" aria-label="Đóng chat" className="grid size-9 place-items-center rounded-xl hover:bg-white/10" onClick={() => setOpen(false)}><X className="size-5" /></button>
            </header>
            <div className="flex-1 overflow-y-auto p-4">
              {thread.data?.messages.length ? (
                <MessageList messages={thread.data.messages} mine="customer" />
              ) : (
                <p className="mt-8 text-center text-sm text-muted">Bạn cần tư vấn vaccine, lịch tiêm hay thanh toán? Gửi tin nhắn, nhân viên sẽ trả lời ngay tại đây.</p>
              )}
            </div>
            <form
              className="flex items-end gap-2 border-t border-line p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) send.mutate(text.trim());
              }}
            >
              <label htmlFor="chat-input" className="sr-only">Tin nhắn</label>
              <textarea
                id="chat-input"
                rows={1}
                value={text}
                maxLength={2000}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (text.trim()) send.mutate(text.trim());
                  }
                }}
                placeholder="Nhập tin nhắn…"
                className="max-h-28 flex-1 resize-none rounded-xl border border-line-strong px-3 py-2.5 text-[15px] focus:border-primary focus:ring-4 focus:ring-tint focus:outline-none"
              />
              <button type="submit" aria-label="Gửi" disabled={!text.trim() || send.isPending} className="grid size-11 place-items-center rounded-xl bg-primary text-white disabled:opacity-50">
                <Send className="size-5" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
      <motion.button
        type="button"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.95 }}
        aria-label={open ? 'Đóng chat' : 'Chat với nhân viên'}
        onClick={() => setOpen((v) => !v)}
        className="relative grid size-14 place-items-center rounded-2xl bg-primary text-white shadow-btn"
      >
        {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
        {!open && unseen > 0 && <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-bad-bright text-[11px] font-bold">{unseen}</span>}
      </motion.button>
    </div>
  );
}
