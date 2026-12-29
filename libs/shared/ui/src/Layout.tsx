'use client';

import { useEffect, useRef } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Tab,
  TabList,
  TabPanel,
  Tabs as AriaTabs,
} from 'react-aria-components/Tabs';
import {
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components/ToggleButtonGroup';
import { Ic } from './Ic';
import { useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';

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
      <span className="sm muted" style={{ fontWeight: 500 }}>
        {label}
      </span>
      <span
        className="num"
        style={{ fontSize: 30, lineHeight: '36px', fontWeight: 600, color }}
      >
        {value}
      </span>
      {sub && <span className="sm muted">{sub}</span>}
    </div>
  );
}

/**
 * Tabs (ADR-0011): ray pill `.tabs`, tab đang chọn là viên `surface`. Hành vi theo mẫu tab của WAI-ARIA do React Aria
 * lo: mũi tên trái, phải chuyển và chọn tab, Home, End về tab đầu, cuối; Tab đi vào nội dung.
 *
 * `children` là nội dung của tab đang chọn, vẽ trong `role="tabpanel"` nối với tab (`aria-controls`,
 * `aria-labelledby`); khoảng cách giữa dải tab, nội dung và các khối trong nội dung là `gap`. `aside` nằm cùng hàng
 * với dải tab, sát phải (nút tải PDF), `asideAlign="start"` thì đứng ngay sau dải tab (chip lọc). `fill`: điện thoại
 * chia đều dải tab theo chiều ngang màn. `scroll` cho dải tab cuộn ngang trên màn hẹp. Chọn một giá trị cho ô khác
 * (không có nội dung riêng) thì dùng `Segmented`. `variant="line"` là dải tab chữ có vạch đáy của trang nhóm (`gtabs`),
 * tự cuộn ngang trên màn hẹp; `label` của tab nhận cả nhãn kèm theo (ví dụ nhãn Pro).
 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  children,
  aside,
  asideAlign = 'end',
  scroll,
  fill,
  variant = 'pill',
  gap = 16,
}: {
  tabs: { id: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
  asideAlign?: 'start' | 'end';
  scroll?: boolean;
  fill?: boolean;
  variant?: 'pill' | 'line';
  gap?: number;
}) {
  const [list, tab, on] =
    variant === 'line'
      ? ['gtabs', 'gtab', 'gtab-on']
      : ['tabs', 'tab', 'tab-active'];
  let head: React.ReactNode = (
    <TabList aria-label={label} className={list} items={tabs}>
      {(t) => (
        <Tab
          id={t.id}
          className={({ isSelected }) => `${tab} ${isSelected ? on : ''}`}
        >
          {t.label}
        </Tab>
      )}
    </TabList>
  );
  // Màn hẹp: dải tab cuộn ngang thay vì tràn khỏi trang.
  if (scroll)
    head = <div style={{ overflowX: 'auto', maxWidth: '100%' }}>{head}</div>;
  if (aside)
    head = (
      <div
        style={{
          display: 'flex',
          gap: asideAlign === 'start' ? '12px 24px' : 8,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        {head}
        {asideAlign === 'end' && <span style={{ flex: 1 }} />}
        {aside}
      </div>
    );
  return (
    <AriaTabs
      selectedKey={value}
      onSelectionChange={(k) => onChange(k as T)}
      className={fill ? 'tabs-root tabs-fill' : 'tabs-root'}
      style={{ '--tabs-gap': `${gap}px` } as React.CSSProperties}
    >
      {head}
      <TabPanel id={value} className="tab-panel">
        {children}
      </TabPanel>
    </AriaTabs>
  );
}

/**
 * Chọn một trong vài giá trị cho ô hay công cụ bên cạnh (chia nhóm theo số nhóm hay số người, loại ô khi vẽ sơ đồ
 * phòng): cùng hình ray pill của `Tabs` nhưng là nhóm nút chọn một (`role="radiogroup"`), mũi tên chuyển giữa các nút.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      className="tabs"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const next = [...keys][0];
        if (next !== undefined && next !== value) onChange(next as T);
      }}
    >
      {options.map((o) => (
        <ToggleButton
          key={o.id}
          id={o.id}
          className={({ isSelected }) =>
            `tab ${isSelected ? 'tab-active' : ''}`
          }
        >
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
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

/**
 * Hộp thoại: thẻ bo 28 ở giữa lớp phủ; blur=true khi chiếu cho cả phòng (QR, PIN). Dưới 768px mở từ đáy màn (clay.css
 * `.dlg`, chốt 14/12/2026): rộng hết màn, bo trên 24, thanh kéo 36×4, nút Đóng 44, nút trong `actions` trải ngang và
 * nút cuối (nút chính) lên đầu.
 */
export function Dialog({
  title,
  children,
  actions,
  onClose,
  blur,
  width = 512,
  closeOnBackdrop = false,
  panel = false,
  pinned = false,
}: {
  title: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  onClose?: () => void;
  blur?: boolean;
  width?: number;
  /**
   * Bấm ra lớp phủ ngoài hộp cũng đóng (như Esc). Chỉ bật cho hộp thông báo, nhắc việc không có dữ liệu đang nhập;
   * hộp có form để tắt, tránh mất chữ khi lỡ tay.
   */
  closeOnBackdrop?: boolean;
  /** Hộp nhiều nội dung (AV-02): hàng nút có vạch ngăn; dưới 768px phủ cả màn, hàng nút ghim ở đáy. */
  panel?: boolean;
  /** Hộp có form dài: dưới 768px vẫn mở từ đáy màn, phần nhập cuộn còn hàng nút ghim ở đáy hộp. */
  pinned?: boolean;
}) {
  const t = useT(aUi);
  const ref = useRef<HTMLDivElement>(null);
  /** Nhấn chuột bắt đầu trên lớp phủ (không phải kéo chọn chữ trong hộp rồi thả ra ngoài). */
  const pressedOnBackdrop = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current
      ?.querySelector<HTMLElement>('textarea, input, button, a')
      ?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current?.();
      // Hộp thoại aria-modal: Tab, Shift+Tab đi vòng trong hộp, không lọt ra trang phía sau (WCAG 2.4.3).
      if (e.key !== 'Tab' || !ref.current) return;
      const items = Array.from(
        ref.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!ref.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);
  return (
    <div
      className={`scrim-fixed dlg-scrim ${blur ? 'scrim-blur' : ''}`}
      onPointerDown={(e) => {
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (
          closeOnBackdrop &&
          pressedOnBackdrop.current &&
          e.target === e.currentTarget
        )
          onClose?.();
      }}
    >
      <div
        ref={ref}
        className={`card aq dlg ${panel ? 'dlg-panel' : ''} ${pinned ? 'dlg-pinned' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ '--dlg-w': `${width}px` } as React.CSSProperties}
      >
        <span className="dlg-grab" aria-hidden="true" />
        <div className="dlg-head">
          <h2 className="h2">{title}</h2>
          {onClose && (
            <button
              type="button"
              aria-label={t('layout.close')}
              onClick={onClose}
              className="btn btn-ghost btn-icon btn-sm dlg-close"
            >
              <Ic i={X} size={18} />
            </button>
          )}
        </div>
        {children && <div className="sm dlg-body">{children}</div>}
        {actions && <div className="dlg-actions">{actions}</div>}
      </div>
    </div>
  );
}

export type Letter = 'a' | 'b' | 'c' | 'd';
export const LETTERS: Letter[] = ['a', 'b', 'c', 'd'];

/** Nhãn A–D: chữ cái trong ô bo 12 nền màu lựa chọn (Sân khấu: ô tối trên khối màu). */
export function Key({
  letter,
  size = 40,
  label,
}: {
  letter: Letter;
  size?: number;
  /** Chữ hiện trong ô khi khác `letter` (lựa chọn thứ 5 trở đi: E, F… dùng lại màu A–D). */
  label?: string;
}) {
  return (
    <span
      className="key"
      style={
        {
          '--choice': `var(--choice-${letter})`,
          width: size,
          height: size,
          fontSize: size <= 40 ? 16 : 22,
        } as React.CSSProperties
      }
    >
      {label ?? letter.toUpperCase()}
    </span>
  );
}

export type ChoiceState =
  'default' | 'selected' | 'locked' | 'locked-selected' | 'correct' | 'wrong';

/**
 * Lựa chọn A–D (QuizOptionButton). Đất sét: thẻ trắng, ô chữ cái màu; Sân khấu (`theme-stage`): cả khối màu đặc.
 * Bốn nút xếp dọc cách nhau 14–16px. Đúng/sai chỉ hiện sau công bố.
 */
export function Choice({
  letter,
  label,
  children,
  state = 'default',
  onClick,
  disabled,
}: {
  letter: Letter;
  label?: string;
  children: React.ReactNode;
  state?: ChoiceState;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const t = useT(aUi);
  const selected = state === 'selected' || state === 'locked-selected';
  const dis =
    disabled ||
    state === 'locked' ||
    state === 'locked-selected' ||
    state === 'correct' ||
    state === 'wrong';
  const cls = [
    'choice',
    selected && 'choice-selected',
    state === 'correct' && 'choice-correct',
    state === 'wrong' && 'choice-wrong',
  ]
    .filter(Boolean)
    .join(' ');
  let tail: React.ReactNode = null;
  if (state === 'selected')
    tail = (
      <span
        style={{
          marginLeft: 'auto',
          display: 'inline-flex',
          color: 'var(--role-ink)',
        }}
      >
        <Ic i={Check} size={20} />
      </span>
    );
  if (state === 'locked-selected')
    tail = (
      <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
        <Ic i={Lock} size={18} />
        <span className="sr-only">{t('layout.locked')}</span>
      </span>
    );
  if (state === 'correct')
    tail = (
      <span
        className="sm md"
        style={{
          marginLeft: 'auto',
          color: 'var(--success)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <Ic i={Check} size={20} />
        {t('layout.correct')}
      </span>
    );
  if (state === 'wrong')
    tail = (
      <span
        className="sm md"
        style={{
          marginLeft: 'auto',
          color: 'var(--danger)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <Ic i={X} size={20} />
        {t('layout.wrong')}
      </span>
    );
  return (
    <button
      type="button"
      className={cls}
      style={{ '--choice': `var(--choice-${letter})` } as React.CSSProperties}
      disabled={dis}
      aria-pressed={selected}
      onClick={onClick}
    >
      <Key letter={letter} label={label} />
      <span style={{ minWidth: 0, flex: 1 }}>{children}</span>
      {tail}
    </button>
  );
}

/** Lựa chọn trên màn host (nền tối, không có đáp án đúng cho người chiếu cho tới khi công bố). */
export function HostChoice({
  letter,
  label,
  children,
  correct,
}: {
  letter: Letter;
  label?: string;
  children: React.ReactNode;
  correct?: boolean;
}) {
  const t = useT(aUi);
  return (
    <div
      className={`choice-host ${correct ? 'choice-host-correct' : ''}`}
      style={{ '--choice': `var(--choice-${letter})` } as React.CSSProperties}
    >
      <Key letter={letter} size={56} label={label} />
      <span style={{ minWidth: 0 }}>{children}</span>
      {correct && (
        <span
          className="badge tone-success"
          style={{
            marginLeft: 'auto',
            flex: 'none',
            fontSize: 16,
            lineHeight: '22px',
            padding: '6px 14px',
            background: 'var(--surface)',
          }}
        >
          <Ic i={Check} size={18} />
          {t('layout.correctAnswer')}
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
  const t = useT(aUi);
  return (
    <div
      role="img"
      aria-label={label ?? t('layout.qr')}
      style={{
        display: 'inline-flex',
        padding: 12,
        background: '#fff',
        borderRadius: 20,
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <QRCodeSVG value={value} size={size} fgColor="#043042" level="M" />
    </div>
  );
}
