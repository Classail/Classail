'use client';

import { useEffect, useRef } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Ic } from './Ic';

export function Card({
  children,
  className = '',
  style,
  as: Tag = 'div',
  ...rest
}: {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  as?: 'div' | 'section' | 'article' | 'li';
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`card ${className}`} style={style} {...rest}>
      {children}
    </Tag>
  );
}

export function Stat({
  label,
  value,
  sub,
  color = 'var(--foreground)',
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  color?: string;
}) {
  return (
    <div
      className="card"
      style={{
        padding: '18px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        flex: 1,
        minWidth: 160,
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <span className="sm muted" style={{ fontWeight: 800 }}>
        {label}
      </span>
      <span
        className="num"
        style={{ fontSize: 30, lineHeight: '36px', fontWeight: 700, color }}
      >
        {value}
      </span>
      {sub && (
        <span className="sm muted" style={{ fontWeight: 700 }}>
          {sub}
        </span>
      )}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          className={`tab ${value === t.id ? 'tab-active' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({
  active,
  children,
  onClick,
}: {
  active?: boolean;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`chip ${active ? 'chip-active' : ''}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function ProgressBar({
  value,
  label,
}: {
  value: number;
  label?: string;
}) {
  return (
    <div
      className="bar"
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/** Hộp thoại: thẻ bo 24 trên lớp phủ; blur=true khi chiếu cho cả phòng (QR, PIN). */
export function Dialog({
  title,
  children,
  actions,
  onClose,
  blur,
  width = 512,
}: {
  title: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  onClose?: () => void;
  blur?: boolean;
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current
      ?.querySelector<HTMLElement>('textarea, input, button, a')
      ?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);
  return (
    <div className={`scrim-fixed ${blur ? 'scrim-blur' : ''}`}>
      <div
        ref={ref}
        className="card aq"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          width: '100%',
          maxWidth: width,
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          maxHeight: '92vh',
          overflow: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'flex-start',
          }}
        >
          <h2 className="h2">{title}</h2>
          {onClose && (
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              className="btn btn-ghost btn-icon btn-sm"
            >
              <Ic i={X} size={18} />
            </button>
          )}
        </div>
        {children && <div className="sm">{children}</div>}
        {actions && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              flexWrap: 'wrap',
              paddingTop: 4,
            }}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

export type Letter = 'a' | 'b' | 'c' | 'd';
export const LETTERS: Letter[] = ['a', 'b', 'c', 'd'];

/** Nhãn A–D: chữ cái trong viên tròn nền màu lựa chọn, cùng một hình cho cả bốn. */
export function Key({ letter, size = 32 }: { letter: Letter; size?: number }) {
  return (
    <span
      className="key"
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        border: '2.5px solid var(--ink)',
        background: `var(--choice-${letter})`,
        boxShadow: '0 2px 0 0 var(--ink)',
        fontSize: size <= 32 ? 15 : 18,
      }}
    >
      <span>{letter.toUpperCase()}</span>
    </span>
  );
}

export type ChoiceState =
  'default' | 'selected' | 'locked' | 'locked-selected' | 'correct' | 'wrong';

/** Lựa chọn A–D (QuizOptionButton). Bốn nút xếp dọc cách nhau 20px (đặt gap-5 ở nơi dùng). */
export function Choice({
  letter,
  children,
  state = 'default',
  onClick,
  disabled,
}: {
  letter: Letter;
  children: React.ReactNode;
  state?: ChoiceState;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const ring = {
    '--shade': `var(--choice-${letter}-shade)`,
    background: `var(--choice-${letter}-bg)`,
  } as React.CSSProperties;
  let style: React.CSSProperties = {};
  let tail: React.ReactNode = null;
  let dis = disabled;
  if (state === 'selected') style = ring;
  if (state === 'locked') dis = true;
  if (state === 'locked-selected') {
    style = ring;
    dis = true;
    tail = (
      <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
        <Ic i={Lock} size={18} />
      </span>
    );
  }
  if (state === 'correct') {
    style = {
      '--shade': 'var(--c-success-shade)',
      background: 'var(--success-bg)',
    } as React.CSSProperties;
    tail = (
      <span
        style={{
          marginLeft: 'auto',
          color: 'var(--success)',
          display: 'inline-flex',
        }}
      >
        <Ic i={Check} size={24} />
      </span>
    );
  }
  if (state === 'wrong') {
    style = {
      '--shade': 'var(--c-danger-shade)',
      background: 'var(--danger-bg)',
    } as React.CSSProperties;
    tail = (
      <span
        style={{
          marginLeft: 'auto',
          color: 'var(--danger)',
          display: 'inline-flex',
        }}
      >
        <Ic i={X} size={22} />
      </span>
    );
  }
  return (
    <button
      type="button"
      className="choice"
      style={style}
      disabled={dis}
      aria-pressed={state === 'selected' || state === 'locked-selected'}
      onClick={onClick}
    >
      <Key letter={letter} />
      <span style={{ minWidth: 0, flex: 1 }}>{children}</span>
      {tail}
    </button>
  );
}

/** Lựa chọn trên màn host (nền tối, không có đáp án đúng cho người chiếu cho tới khi công bố). */
export function HostChoice({
  letter,
  children,
  correct,
}: {
  letter: Letter;
  children: React.ReactNode;
  correct?: boolean;
}) {
  return (
    <div className={`choice-host ${correct ? 'choice-host-correct' : ''}`}>
      <Key letter={letter} size={40} />
      <span
        style={{
          fontSize: 22,
          lineHeight: '30px',
          fontWeight: 800,
          minWidth: 0,
        }}
      >
        {children}
      </span>
      {correct && (
        <span
          className="sm md"
          style={{
            marginLeft: 'auto',
            flex: 'none',
            whiteSpace: 'nowrap',
            color: 'var(--c-success)',
            display: 'inline-flex',
            gap: 6,
            alignItems: 'center',
          }}
        >
          <Ic i={Check} size={18} />
          Đáp án đúng
        </span>
      )}
    </div>
  );
}

/** Mã QR sinh phía client; link chỉ chứa mã, không chứa dữ liệu cá nhân. */
export function QrCard({
  value,
  size = 172,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label ?? 'Mã QR'}
      style={{
        display: 'inline-flex',
        padding: 12,
        background: '#fff',
        border: '3px solid var(--ink)',
        borderRadius: 20,
        boxShadow: '0 4px 0 0 #CFCBE0,0 4px 0 3px var(--ink)',
      }}
    >
      <QRCodeSVG value={value} size={size} fgColor="#2B2340" level="M" />
    </div>
  );
}
