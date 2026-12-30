'use client';

import { useId, useState } from 'react';
import { Clock, TriangleAlert } from 'lucide-react';
import {
  ASSIGNMENT_DUE_MIN_LEAD_MINUTES,
  type IsoDate,
} from '@classail/contracts';
import { Button, Ic, TextField } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import {
  dueListText,
  dueWithLeft,
  isDueSoon,
  NO_DUE,
  parseDue,
  spanText,
  useNow,
  type DueDraft,
} from '../lib/dueDate';
import { eDue } from '../lib/i18n/messages/e-due';

/**
 * Ô chọn hạn nộp (RB-153): ngày, giờ và nút Bỏ hạn; chọn ngày thì giờ tự điền 23:59. Dòng dưới nói rõ bài sẽ tự đóng
 * lúc nào. `current` là hạn đang có khi sửa bài; `reopen` là hộp mở lại bài. `showError` bật sau khi bấm nút chính.
 */
export function DueDateField({
  value,
  onChange,
  showError = false,
  current = null,
  reopen = false,
}: {
  value: DueDraft;
  onChange: (next: DueDraft) => void;
  showError?: boolean;
  current?: IsoDate | null;
  reopen?: boolean;
}) {
  const t = useT(eDue);
  const id = useId();
  const now = useNow();
  const parsed = parseDue(value, current, now);
  const problem = 'error' in parsed ? parsed.error : null;
  const failed = showError && !!problem;
  /** Bỏ hạn thì dựng lại hai ô: phần đang gõ dở không nằm trong `value` nên React không tự xoá được. */
  const [round, setRound] = useState(0);
  const dueAt = 'dueAt' in parsed ? parsed.dueAt : null;

  const hint = () => {
    if (!dueAt) return t(current ? 'hint.removed' : 'hint.empty');
    const ts = Date.parse(dueAt);
    const when = dueWithLeft(ts, now);
    if (reopen) return t('hint.reopen', { when });
    const moved = current ? ts - Date.parse(current) : 0;
    if (!moved) return t('hint.set', { when });
    return t(moved > 0 ? 'hint.later' : 'hint.sooner', {
      span: spanText(Math.abs(moved)),
      when: dueListText(ts, now),
    });
  };
  const input = {
    'aria-invalid': failed ? true : undefined,
    'aria-describedby': `${id}-msg`,
  } as const;

  return (
    <fieldset
      className="due-field"
      // Rời ô mà ngày hay giờ còn gõ dở ("27/12/yyyy", "08:--"): trình duyệt trả chuỗi rỗng, không được coi là để trống.
      onBlur={(e) => {
        const incomplete = [...e.currentTarget.querySelectorAll('input')].some(
          (el) => el.validity.badInput,
        );
        if (incomplete !== (value.incomplete ?? false))
          onChange({ ...value, incomplete });
      }}
    >
      <legend className="label">{t('label')}</legend>
      <TextField
        {...input}
        key={`date-${round}`}
        className="due-date"
        type="date"
        label={t('date')}
        value={value.date}
        onChange={(e) => {
          const { value: date, validity } = e.target;
          // Xoá hẳn ngày (nút Xoá của lịch) là bỏ hạn; đang sửa dở ngày thì giữ giờ.
          if (!date && !validity.badInput) return onChange(NO_DUE);
          onChange({
            date,
            time: value.time || (date ? '23:59' : ''),
            incomplete: !date,
          });
        }}
      />
      <TextField
        {...input}
        key={`time-${round}`}
        className="due-time"
        type="time"
        label={t('time')}
        value={value.time}
        onChange={(e) =>
          onChange({
            ...value,
            time: e.target.value,
            // Giờ vừa đủ thì hết gõ dở, trừ khi ngày còn thiếu.
            incomplete: !!value.incomplete && (!value.date || !e.target.value),
          })
        }
      />
      <p
        id={`${id}-msg`}
        className={`hint due-hint ${failed ? 'hint-error' : ''}`}
        role={failed ? 'alert' : undefined}
      >
        {failed && <Ic i={TriangleAlert} size={16} />}
        <span>
          {problem
            ? t(`error.${problem}`, { min: ASSIGNMENT_DUE_MIN_LEAD_MINUTES })
            : hint()}
        </span>
      </p>
      {(value.date || value.time || value.incomplete) && (
        <Button
          type="button"
          variant="ghost"
          className="due-clear"
          onClick={() => {
            setRound((n) => n + 1);
            onChange(NO_DUE);
          }}
        >
          {t('clear')}
        </Button>
      )}
    </fieldset>
  );
}

/** Hạn của bài đang mở trong bảng, danh sách: dưới 24 giờ thì đổi màu, thêm đồng hồ và "còn 3 giờ". */
export function DueText({
  dueAt,
  prefixed = false,
}: {
  dueAt: IsoDate;
  /** Đứng ngoài cột "Hạn nộp" (dòng xếp dọc trên điện thoại): thêm chữ "Hạn". */
  prefixed?: boolean;
}) {
  const t = useT(eDue);
  const now = useNow();
  const ts = Date.parse(dueAt);
  const text = dueListText(ts, now);
  return (
    <span className={isDueSoon(ts, now) ? 'due-text due-soon' : 'due-text'}>
      {isDueSoon(ts, now) && <Ic i={Clock} size={16} />}
      <span>{prefixed ? t('prefixed', { text }) : text}</span>
    </span>
  );
}
