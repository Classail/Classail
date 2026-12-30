'use client';

import { useId } from 'react';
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
  const failed = showError && 'error' in parsed ? parsed.error : null;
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
    <fieldset className="due-field">
      <legend className="label">{t('label')}</legend>
      <TextField
        {...input}
        className="due-date"
        type="date"
        label={t('date')}
        value={value.date}
        onChange={(e) =>
          onChange({
            date: e.target.value,
            time: value.time || (e.target.value ? '23:59' : ''),
          })
        }
        onBlur={(e) => {
          const incomplete = e.target.validity?.badInput ?? false;
          if (incomplete !== (value.incomplete ?? false))
            onChange({ ...value, incomplete });
        }}
      />
      <TextField
        {...input}
        className="due-time"
        type="time"
        label={t('time')}
        value={value.time}
        onChange={(e) => onChange({ ...value, time: e.target.value })}
      />
      <p
        id={`${id}-msg`}
        className={`hint due-hint ${failed ? 'hint-error' : ''}`}
        role={failed ? 'alert' : undefined}
      >
        {failed && <Ic i={TriangleAlert} size={16} />}
        <span>
          {failed
            ? t(`error.${failed}`, { min: ASSIGNMENT_DUE_MIN_LEAD_MINUTES })
            : hint()}
        </span>
      </p>
      {(value.date || value.time || value.incomplete) && (
        <Button
          type="button"
          variant="ghost"
          className="due-clear"
          onClick={() => onChange(NO_DUE)}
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
