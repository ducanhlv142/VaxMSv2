import clsxBase, { type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { forwardRef, useEffect, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router';
import type { Tone } from '../../lib/format';

/** clsx, then later Tailwind classes override earlier conflicting ones (so callers can restyle). */
const clsx = (...v: ClassValue[]) => twMerge(clsxBase(...v));

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'navy' | 'white' | 'success';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-white shadow-btn hover:brightness-110',
  secondary: 'bg-white text-ink border border-line-strong hover:border-primary/40 hover:bg-tint/40',
  ghost: 'text-ink hover:bg-tint/60',
  danger: 'bg-white text-bad border border-bad/30 hover:bg-bad-bg',
  navy: 'bg-navy text-white hover:brightness-125',
  white: 'bg-white text-ink hover:bg-tint',
  success: 'bg-ok text-white hover:brightness-110',
};
const SIZE: Record<Size, string> = { sm: 'h-9 px-3 text-sm rounded-xl', md: 'h-11 px-4 text-[15px] rounded-xl', lg: 'h-13 px-6 text-base rounded-2xl' };

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  clsx(
    'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-[transform,filter,background,border-color,box-shadow] duration-150 active:scale-[0.98] disabled:opacity-55 disabled:active:scale-100 disabled:shadow-none',
    VARIANT[variant],
    SIZE[size],
    extra,
  );

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant, size, loading, className, children, disabled, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export function ButtonLink({ variant, size, className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

export function Card({ className, children, as: As = 'div', ...rest }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'article' | 'aside' } & Record<string, unknown>) {
  return (
    <As className={clsx('rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,32,72,0.05)]', className)} {...rest}>
      {children}
    </As>
  );
}

const TONE: Record<Tone, string> = {
  primary: 'bg-tint text-primary-dark',
  ok: 'bg-ok-bg text-ok',
  warn: 'bg-warn-bg text-warn',
  bad: 'bg-bad-bg text-bad',
  neutral: 'bg-[#F1F4F9] text-muted',
};
export function Badge({ tone = 'neutral', children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold', TONE[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const fieldBase = 'w-full rounded-xl border border-line-strong bg-white px-3.5 text-[15px] text-ink placeholder:text-muted/70 transition focus:border-primary focus:outline-none focus:ring-4 focus:ring-tint disabled:bg-bg';

export function Field({ label, error, hint, children, className }: { label: string; error?: string | null; hint?: string; children: (id: string, describedBy?: string) => ReactNode; className?: string }) {
  const id = useId();
  const msg = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {children(id, msg)}
      {error ? <p id={msg} className="text-sm text-bad">{error}</p> : hint ? <p id={msg} className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...rest }, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={clsx(fieldBase, 'h-11', invalid && 'border-bad', className)} {...rest} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={clsx(fieldBase, 'py-2.5', className)} {...rest} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...rest }, ref) {
  return <select ref={ref} className={clsx(fieldBase, 'h-11 font-medium', className)} {...rest} />;
});

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-xl bg-line/70', className)} aria-hidden />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('size-5 animate-spin text-primary', className)} aria-label="Đang tải" />;
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong bg-white/60 px-6 py-12 text-center">
      {icon && <div className="grid size-12 place-items-center rounded-2xl bg-tint text-primary">{icon}</div>}
      <div className="font-bold">{title}</div>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function Avatar({ name, tone = 'primary', size = 'md' }: { name: string; tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'sm' ? 'size-9 text-xs rounded-xl' : size === 'lg' ? 'size-16 text-xl rounded-2xl' : 'size-11 text-sm rounded-xl';
  const words = name.trim().split(/\s+/);
  const text = (words.length > 1 ? words[words.length - 1] : words[0]).slice(0, 2);
  return <span className={clsx('grid flex-none place-items-center font-bold', s, TONE[tone])} aria-hidden>{text}</span>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Đóng" className="absolute inset-0 cursor-default bg-navy/45 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={clsx('relative max-h-[90vh] w-full overflow-y-auto rounded-3xl bg-white p-6 shadow-float', wide ? 'max-w-2xl' : 'max-w-md')}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Đóng" className="-m-2 grid size-10 place-items-center rounded-xl text-muted hover:bg-bg">
                <X className="size-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="text-sm font-bold tracking-wider text-primary uppercase">{eyebrow}</div>}
        <h2 className="mt-1.5 text-3xl font-extrabold tracking-tight">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Logo({ light }: { light?: boolean }) {
  return (
    <span className={clsx('flex items-center gap-2.5 text-xl font-extrabold tracking-tight', light ? 'text-white' : 'text-ink')}>
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>
        <rect width="34" height="34" rx="10" fill="#1A56E8" />
        <path d="M17 7l8 3.2v6.1c0 5-3.4 8.9-8 10.7-4.6-1.8-8-5.7-8-10.7v-6.1z" fill="#fff" opacity="0.95" />
        <path d="M13.3 17.2l2.6 2.6 5-5.2" stroke="#1A56E8" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      VaxMS
    </span>
  );
}

/** Fades and lifts its children in, once, when they scroll into view. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay, ease: [0.2, 0.7, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}
