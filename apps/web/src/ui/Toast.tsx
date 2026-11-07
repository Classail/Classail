'use client';

import { create } from 'zustand';
import { CircleCheck, CircleX, Info, TriangleAlert } from 'lucide-react';
import { Ic } from './Ic';

type Tone = 'success' | 'danger' | 'warning' | 'info';
type Item = { id: number; text: string; tone: Tone };
const useToasts = create<{ items: Item[] }>(() => ({ items: [] }));
let seq = 0;

/** Toast ngắn: "Đã xuất bản", "Đã nộp bài"… Tự tắt sau 3 giây. */
export function toast(text: string, tone: Tone = 'success') {
  const id = ++seq;
  useToasts.setState((s) => ({ items: [...s.items, { id, text, tone }] }));
  setTimeout(
    () =>
      useToasts.setState((s) => ({
        items: s.items.filter((i) => i.id !== id),
      })),
    3200,
  );
}

const ICON = {
  success: CircleCheck,
  danger: CircleX,
  warning: TriangleAlert,
  info: Info,
} as const;
const BG = {
  success: 'var(--success-bg)',
  danger: 'var(--danger-bg)',
  warning: 'var(--warning-bg)',
  info: 'var(--info-bg)',
} as const;

export function Toaster() {
  const items = useToasts((s) => s.items);
  return (
    <div
      aria-live="polite"
      className="aq"
      style={{
        position: 'fixed',
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 80,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        alignItems: 'center',
        pointerEvents: 'none',
        width: 'calc(100% - 32px)',
        maxWidth: 420,
      }}
    >
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className="banner-up"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 16px',
            border: '3px solid var(--ink)',
            borderRadius: 16,
            background: BG[t.tone],
            boxShadow: '0 4px 0 0 var(--ink)',
            fontWeight: 800,
            width: '100%',
          }}
        >
          <Ic i={ICON[t.tone]} size={20} />
          <span className="sm md">{t.text}</span>
        </div>
      ))}
    </div>
  );
}
