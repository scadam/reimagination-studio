'use client';

import clsx from 'clsx';
import { Loader2, X } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { useT } from './i18n';

/** Joins class names, leaving out the empty and false ones (clsx). */
export const cx = clsx;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'quiet' | 'danger'; size?: 'sm' | 'md'; busy?: boolean; icon?: ReactNode };
/** The Studio's button: primary, quiet, ghost or danger, in two sizes; while busy it shows a spinner and cannot be pressed. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'quiet', size = 'md', busy, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || busy}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3.5 text-sm',
        variant === 'primary' && 'bg-brand text-white hover:bg-eyebrow active:bg-brand-dark',
        variant === 'quiet' && 'border border-edge bg-white text-ink hover:border-brand hover:bg-wash',
        variant === 'ghost' && 'text-ink hover:bg-brand-soft hover:text-brand-dark',
        variant === 'danger' && 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
        className,
      )}
      {...rest}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

/** A one-line text field in the Studio's style. */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx('h-9 w-full rounded-lg border border-edge bg-white px-3 text-sm transition focus:border-brand', className)} {...rest} />;
});

/** A text box of several lines in the Studio's style. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx('w-full rounded-lg border border-edge bg-white px-3 py-2 text-sm transition focus:border-brand', className)} {...rest} />;
});

/** A drop-down list of options in the Studio's style. */
export function Select({ value, onChange, options, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string }) {
  return (
    // The chosen option's whole label is its tooltip, for when the box is narrower than the label.
    <select value={value} onChange={(e) => onChange(e.target.value)} title={options.find((o) => o.value === value)?.label}
      className={cx('h-9 rounded-lg border border-edge bg-white px-2 text-sm focus:border-brand', className)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** A small rounded label in one of the Studio's tones, for a status, a kind or a count. */
export function Badge({ children, tone = 'gray', className, title }: { children: ReactNode; tone?: 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'pink' | 'peach'; className?: string; title?: string }) {
  const tones = {
    gray: 'bg-slate-100 text-muted', blue: 'bg-brand-soft text-eyebrow', green: 'bg-[#E9F6ED] text-[#107044]',
    amber: 'bg-[#FFF2D9] text-[#8A4700]', red: 'bg-[#FFF0EC] text-[#8F261E]', purple: 'bg-brand-soft text-brand-dark',
    pink: 'bg-wash text-brand-dark', peach: 'bg-slate-100 text-body',
  };
  return <span title={title} className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium', tones[tone], className)}>{children}</span>;
}

/** A rounded panel that holds one part of a page. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('surface rounded-2xl', className)}>{children}</div>;
}

/** What a page or tab shows when it has nothing to show yet: a message, with an icon and an action when given. */
export function Empty({ icon, title, action }: { icon?: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted">
      {icon}
      <p className="text-sm">{title}</p>
      {action}
    </div>
  );
}

/** A dialog over the page with a title and a close button; Escape or a click outside it closes it too. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const { t } = useT();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-brand-dark/25 p-6 pt-[6vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cx('w-full rounded-2xl bg-white shadow-xl', wide ? 'max-w-6xl' : 'max-w-lg')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-muted hover:bg-gray-100" aria-label={t('common.close')}><X className="size-4" /></button>
        </div>
        <div className="max-h-[82vh] overflow-auto p-5 scroll-thin">{children}</div>
      </div>
    </div>
  );
}

/** Click-to-edit text. */
export function InlineEdit({ value, onSave, className, placeholder }: { value: string; onSave: (v: string) => void; className?: string; placeholder?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => { if (editing) ref.current?.select(); }, [editing]);
  if (!editing) {
    return <button className={cx('truncate text-start hover:underline decoration-dotted', !value && 'text-muted', className)} title={value || placeholder} onClick={() => setEditing(true)}>{value || placeholder}</button>;
  }
  const commit = () => { setEditing(false); if (draft.trim() !== value) onSave(draft.trim()); };
  return <input ref={ref} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setDraft(value); setEditing(false); } }} className={cx('rounded border border-brand px-1 outline-none', className)} />;
}

/** A short message at the foot of the page that closes itself: an error after nine seconds, anything else after four to twelve. */
export function Toast({ message, tone = 'info', onClose }: { message: string; tone?: 'info' | 'error'; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, tone === 'error' ? 9000 : Math.min(12000, Math.max(4000, message.length * 60))); return () => clearTimeout(t); }, [onClose, tone, message]);
  return (
    <div className={cx('fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm shadow-lg', tone === 'error' ? 'bg-[#B42318] text-white' : 'bg-brand-dark text-white')}>
      {message}
    </div>
  );
}
