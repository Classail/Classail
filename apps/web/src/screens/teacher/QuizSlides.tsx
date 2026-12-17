'use client';

import { useState } from 'react';
import {
  ChartColumn,
  CircleDot,
  FileUp,
  Link2,
  ListOrdered,
  MessageSquareText,
  Plus,
  Settings,
  SquareCheckBig,
  TextCursorInput,
  ToggleRight,
  type LucideIcon,
} from 'lucide-react';
import { QUESTION_TYPES, type QuestionType } from '@classail/contracts';
import { Button, Ic } from '@classail/ui';
import { QUESTION_LABELS } from './validate';
import { tr, useLocale, useT } from '@classail/web-core/i18n';
import { dQuizEditor } from '../../lib/i18n/messages/d-quiz-editor';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

/** Biểu tượng và màu của từng dạng câu (token Đất sét, không gradient). */
const TYPE_META: Record<
  QuestionType,
  { icon: LucideIcon; bg: string; fg: string }
> = {
  SINGLE_CHOICE: {
    icon: CircleDot,
    bg: 'var(--choice-a)',
    fg: 'var(--on-choice)',
  },
  MULTIPLE_CHOICE: {
    icon: SquareCheckBig,
    bg: 'var(--choice-b)',
    fg: 'var(--on-choice)',
  },
  TRUE_FALSE: {
    icon: ToggleRight,
    bg: 'var(--choice-d)',
    fg: 'var(--on-choice)',
  },
  FILL_IN: {
    icon: TextCursorInput,
    bg: 'var(--choice-c)',
    fg: 'var(--on-choice)',
  },
  ORDERING: { icon: ListOrdered, bg: 'var(--live-bg)', fg: 'var(--live)' },
  MATCHING: { icon: Link2, bg: 'var(--success-bg)', fg: 'var(--success)' },
  POLL: { icon: ChartColumn, bg: 'var(--warning-bg)', fg: 'var(--warning)' },
  OPEN_ENDED: {
    icon: MessageSquareText,
    bg: 'var(--danger-bg)',
    fg: 'var(--danger)',
  },
};

function Tile({
  icon,
  bg,
  fg,
  size,
}: {
  icon: LucideIcon;
  bg: string;
  fg: string;
  size: number;
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: Math.round(size * 0.3),
        background: bg,
        color: fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: 'var(--face-light), var(--face-dark)',
      }}
    >
      <Ic i={icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** Ô biểu tượng của một dạng câu, dùng ở màn thêm slide, dải slide và đầu slide. */
export function QuestionTypeIcon({
  type,
  size = 56,
}: {
  type: QuestionType;
  size?: number;
}) {
  const m = TYPE_META[type];
  return <Tile icon={m.icon} bg={m.bg} fg={m.fg} size={size} />;
}

/**
 * Màn "Thêm slide": lưới thẻ chọn dạng câu kèm biểu tượng và mô tả ngắn, cộng thẻ nhập từ file.
 * `mode="change"` dùng để đổi dạng của câu đang trống (không có thẻ nhập file).
 */
export function AddSlidePicker({
  mode,
  disabled,
  onPick,
  onImport,
  onCancel,
}: {
  mode: 'add' | 'change';
  disabled?: boolean;
  onPick: (type: QuestionType) => void;
  onImport?: () => void;
  onCancel?: () => void;
}) {
  const t = useT(dQuizEditor);
  // Nhãn dạng câu dịch lúc gọi: đăng ký theo ngôn ngữ để vẽ lại khi đổi.
  useLocale((s) => s.locale);
  const card = (
    key: string,
    tile: React.ReactNode,
    name: string,
    desc: string,
    onClick: () => void,
  ) => (
    <li key={key} style={{ display: 'flex' }}>
      <button
        type="button"
        className="card slide-type"
        disabled={disabled}
        onClick={onClick}
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: 16,
          textAlign: 'left',
          cursor: disabled ? 'not-allowed' : 'pointer',
          border: 0,
          color: 'var(--ink)',
        }}
      >
        {tile}
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="md" style={{ fontSize: 17 }}>
            {name}
          </span>
          <span className="sm muted">{desc}</span>
        </span>
      </button>
    </li>
  );
  return (
    <section
      aria-labelledby="add-slide-title"
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          position: 'relative',
        }}
      >
        <h2 id="add-slide-title" className="h2" style={{ textAlign: 'center' }}>
          {mode === 'add' ? t('slides.addTitle') : t('slides.changeTitle')}
        </h2>
        {onCancel && (
          <span style={{ position: 'absolute', right: 0 }}>
            <Button variant="ghost" size="sm" onClick={onCancel}>
              {t('slides.back')}
            </Button>
          </span>
        )}
      </div>
      <ul
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 14,
        }}
      >
        {QUESTION_TYPES.map((type) =>
          card(
            type,
            <QuestionTypeIcon type={type} />,
            QUESTION_LABELS[type],
            t(`slides.typeDesc.${type}`),
            () => onPick(type),
          ),
        )}
        {mode === 'add' &&
          onImport &&
          card(
            'import',
            <Tile
              icon={FileUp}
              bg="var(--neutral-bg)"
              fg="var(--neutral)"
              size={56}
            />,
            t('importFromFile'),
            t('slides.importDesc'),
            onImport,
          )}
      </ul>
    </section>
  );
}

export type StripSlide = {
  key: string;
  type: QuestionType;
  text: string;
  hasIssue: boolean;
};

/**
 * Dải slide ở chân trình soạn: ô Cài đặt, các slide (kéo để sắp xếp, chấm đỏ khi câu cần bổ sung) và nút thêm.
 * `current` là chỉ số slide đang mở, `null` khi đang ở Cài đặt hoặc màn thêm slide.
 */
export function SlideStrip({
  slides,
  current,
  settingsActive,
  readOnly,
  canAdd,
  onSettings,
  onSelect,
  onMove,
  onAdd,
}: {
  slides: StripSlide[];
  current: number | null;
  settingsActive: boolean;
  readOnly: boolean;
  canAdd: boolean;
  onSettings: () => void;
  onSelect: (i: number) => void;
  onMove: (from: number, to: number) => void;
  onAdd: () => void;
}) {
  const t = useT(dQuizEditor);
  useLocale((s) => s.locale);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const tileStyle = (active: boolean): React.CSSProperties => ({
    position: 'relative',
    width: 120,
    height: 76,
    flex: 'none',
    borderRadius: 'var(--radius-md)',
    background: active ? 'var(--role-bg)' : 'var(--muted)',
    boxShadow: active
      ? 'inset 0 0 0 2.5px var(--c-primary)'
      : 'inset 0 0 0 1px var(--border)',
    border: 0,
    cursor: 'pointer',
    color: 'var(--ink)',
    padding: '8px 10px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    textAlign: 'left',
  });
  return (
    <nav
      aria-label={t('slides.stripLabel')}
      style={{
        flex: 'none',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '10px 16px',
        background: 'var(--surface)',
        boxShadow: '0 -1px 0 var(--border), 0 -12px 24px -20px rgba(0,0,0,0.3)',
        zIndex: 5,
      }}
    >
      <button
        type="button"
        onClick={onSettings}
        aria-current={settingsActive ? 'true' : undefined}
        style={{
          ...tileStyle(settingsActive),
          width: 92,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
        }}
      >
        <Ic i={Settings} size={20} />
        <span className="cap md">{t('slides.settings')}</span>
      </button>
      <ol
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          gap: 10,
          overflowX: 'auto',
          padding: '4px 2px 6px',
        }}
      >
        {slides.map((s, i) => (
          <li
            key={s.key}
            draggable={!readOnly}
            onDragStart={() => setDragFrom(i)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(i);
            }}
            onDragEnd={() => {
              setDragFrom(null);
              setDragOver(null);
            }}
            onDrop={() => {
              if (dragFrom !== null) onMove(dragFrom, i);
              setDragFrom(null);
              setDragOver(null);
            }}
            style={{
              flex: 'none',
              opacity: dragFrom === i ? 0.5 : 1,
              borderRadius: 'var(--radius-md)',
              outline:
                dragOver === i && dragFrom !== null && dragFrom !== i
                  ? '2px dashed var(--primary)'
                  : undefined,
              outlineOffset: 2,
            }}
          >
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-current={current === i ? 'true' : undefined}
              aria-label={t('slides.slideAria', {
                n: i + 1,
                type: QUESTION_LABELS[s.type],
                text: s.text.trim() || tr(dTeacherShared, 'noContent'),
              })}
              title={s.text.trim() || undefined}
              style={tileStyle(current === i)}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="cap md num">{i + 1}</span>
                <QuestionTypeIcon type={s.type} size={22} />
              </span>
              <span
                className="cap"
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: s.text.trim() ? 'var(--ink)' : 'var(--text-muted)',
                }}
              >
                {s.text.trim() || tr(dTeacherShared, 'noContent')}
              </span>
              {s.hasIssue && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    background: 'var(--c-danger)',
                    color: 'var(--on-danger)',
                    fontSize: 12,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  !
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
      {!readOnly && (
        <Button
          variant="secondary"
          icon={Plus}
          iconOnly
          size="lg"
          aria-label={t('slides.addSlide')}
          disabled={!canAdd}
          onClick={onAdd}
        />
      )}
    </nav>
  );
}
