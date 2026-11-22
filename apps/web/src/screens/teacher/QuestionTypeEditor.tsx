'use client';

import type { AnyQuestionInput } from '@aquora/contracts';
import { Button, TextField } from '../../ui';

/** Form riêng từng dạng. Cảnh báo xuất bản nằm ở validate.ts, quyết định chính thức thuộc API. */
export function QuestionTypeEditor({
  value: q,
  onChange,
  readOnly,
}: {
  value: AnyQuestionInput;
  onChange: (q: AnyQuestionInput) => void;
  readOnly: boolean;
}) {
  const list = (
    values: string[],
    change: (v: string[]) => void,
    min: number,
    max: number,
    label: string,
    maxLength = 200,
    ordering = false,
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {values.map((value, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <TextField
              label={`${label} ${i + 1}`}
              value={value}
              readOnly={readOnly}
              maxLength={maxLength}
              onChange={(e) =>
                change(values.map((v, k) => (k === i ? e.target.value : v)))
              }
            />
          </div>
          {!readOnly && (
            <>
              {ordering && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={i === 0}
                    aria-label={`Chuyển mục ${i + 1} lên`}
                    onClick={() => {
                      const next = [...values];
                      [next[i - 1], next[i]] = [next[i], next[i - 1]];
                      change(next);
                    }}
                  >
                    Lên
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={i === values.length - 1}
                    aria-label={`Chuyển mục ${i + 1} xuống`}
                    onClick={() => {
                      const next = [...values];
                      [next[i + 1], next[i]] = [next[i], next[i + 1]];
                      change(next);
                    }}
                  >
                    Xuống
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={values.length <= min}
                aria-label={`Xoá ${label.toLowerCase()} ${i + 1}`}
                onClick={() => change(values.filter((_, k) => k !== i))}
              >
                Xoá
              </Button>
            </>
          )}
        </div>
      ))}
      {!readOnly && (
        <Button
          variant="secondary"
          size="sm"
          disabled={values.length >= max}
          onClick={() => change([...values, ''])}
        >
          Thêm {label.toLowerCase()}
        </Button>
      )}
    </div>
  );
  switch (q.type) {
    case undefined:
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
      return (
        <fieldset disabled={readOnly}>
          <legend className="label">
            {q.type === 'MULTIPLE_CHOICE'
              ? 'Chọn các đáp án đúng'
              : 'Chọn một đáp án đúng'}
          </legend>
          {q.options.map((value, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'end',
                gap: 12,
                marginTop: 12,
              }}
            >
              <div style={{ flex: 1 }}>
                <TextField
                  label={`Lựa chọn ${'ABCD'[i]}`}
                  value={value}
                  readOnly={readOnly}
                  maxLength={200}
                  onChange={(e) =>
                    onChange({
                      ...q,
                      options: q.options.map((v, k) =>
                        k === i ? e.target.value : v,
                      ) as [string, string, string, string],
                    })
                  }
                />
              </div>
              <label
                className="sm"
                style={{ padding: '10px 0', display: 'flex', gap: 8 }}
              >
                <input
                  type={q.type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                  name="correct-answer"
                  checked={
                    q.type === 'MULTIPLE_CHOICE'
                      ? q.correctIndexes.includes(i)
                      : q.correctIndex === i
                  }
                  onChange={() =>
                    onChange(
                      q.type === 'MULTIPLE_CHOICE'
                        ? {
                            ...q,
                            correctIndexes: q.correctIndexes.includes(i)
                              ? q.correctIndexes.filter((k) => k !== i)
                              : [...q.correctIndexes, i].sort(),
                          }
                        : { ...q, correctIndex: i },
                    )
                  }
                />
                Đáp án đúng
              </label>
            </div>
          ))}
        </fieldset>
      );
    case 'TRUE_FALSE':
      return (
        <fieldset disabled={readOnly}>
          <legend className="label">Đáp án đúng</legend>
          <div style={{ display: 'flex', gap: 16 }}>
            {[true, false].map((value) => (
              <label
                key={String(value)}
                className="chip"
                style={{ padding: 16 }}
              >
                <input
                  type="radio"
                  name="true-false"
                  checked={q.correct === value}
                  onChange={() => onChange({ ...q, correct: value })}
                />{' '}
                {value ? 'Đúng' : 'Sai'}
              </label>
            ))}
          </div>
        </fieldset>
      );
    case 'FILL_IN':
      return (
        <>
          {list(
            q.acceptedAnswers,
            (acceptedAnswers) => onChange({ ...q, acceptedAnswers }),
            1,
            10,
            'Đáp án',
            100,
          )}
          <fieldset
            disabled={readOnly}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <legend className="label">Cách so đáp án</legend>
            {(
              [
                ['caseSensitive', 'Phân biệt hoa/thường'],
                ['ignoreDiacritics', 'Bỏ dấu tiếng Việt'],
                ['ignoreWhitespace', 'Bỏ khoảng trắng'],
                ['numeric', 'Đáp án số'],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={q[key]}
                  onChange={(e) => onChange({ ...q, [key]: e.target.checked })}
                />{' '}
                {label}
              </label>
            ))}
          </fieldset>
        </>
      );
    case 'ORDERING':
      return (
        <>
          <p className="sm muted">
            Nhập theo thứ tự đúng. Người làm sẽ thấy các mục đã trộn.
          </p>
          {list(
            q.items,
            (items) => onChange({ ...q, items }),
            3,
            6,
            'Mục',
            200,
            true,
          )}
        </>
      );
    case 'MATCHING':
      return (
        <>
          <p className="sm muted">
            Mỗi dòng là một cặp đúng. Vế phải sẽ được trộn khi làm bài.
          </p>
          {q.pairs.map((pair, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'end',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              {(['left', 'right'] as const).map((side) => (
                <div key={side} style={{ flex: '1 1 180px' }}>
                  <TextField
                    label={`${side === 'left' ? 'Vế trái' : 'Vế phải'} ${i + 1}`}
                    value={pair[side]}
                    readOnly={readOnly}
                    maxLength={200}
                    onChange={(e) =>
                      onChange({
                        ...q,
                        pairs: q.pairs.map((p, k) =>
                          k === i ? { ...p, [side]: e.target.value } : p,
                        ),
                      })
                    }
                  />
                </div>
              ))}
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={q.pairs.length <= 3}
                  aria-label={`Xoá cặp ${i + 1}`}
                  onClick={() =>
                    onChange({ ...q, pairs: q.pairs.filter((_, k) => k !== i) })
                  }
                >
                  Xoá
                </Button>
              )}
            </div>
          ))}
          {!readOnly && (
            <Button
              variant="secondary"
              disabled={q.pairs.length >= 6}
              onClick={() =>
                onChange({ ...q, pairs: [...q.pairs, { left: '', right: '' }] })
              }
            >
              Thêm cặp
            </Button>
          )}
        </>
      );
    case 'POLL':
      return (
        <>
          <p className="sm muted">Khảo sát — Không chấm điểm</p>
          {list(
            q.options,
            (options) => onChange({ ...q, options }),
            2,
            6,
            'Lựa chọn',
          )}
        </>
      );
    case 'OPEN_ENDED':
      return (
        <>
          <p className="sm muted">Trả lời mở — Không chấm điểm</p>
          <TextField
            label="Giới hạn ký tự"
            type="number"
            min={1}
            max={2000}
            value={q.maxLength}
            readOnly={readOnly}
            onChange={(e) =>
              onChange({ ...q, maxLength: Number(e.target.value) })
            }
          />
        </>
      );
  }
}
