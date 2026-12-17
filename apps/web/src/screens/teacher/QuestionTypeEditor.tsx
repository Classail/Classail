'use client';

import type { AnyQuestionInput } from '@classail/contracts';
import { Button, TextField } from '@classail/ui';
import { common, useT } from '@classail/web-core/i18n';
import { dQuestionEditor } from '../../lib/i18n/messages/d-question-editor';

type ListKind = 'answer' | 'item' | 'option';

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
  const t = useT(dQuestionEditor);
  const tc = useT(common);
  const list = (
    values: string[],
    change: (v: string[]) => void,
    min: number,
    max: number,
    kind: ListKind,
    maxLength = 200,
    ordering = false,
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {values.map((value, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <TextField
              label={t(`list.${kind}.label`, { n: i + 1 })}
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
                    aria-label={t('moveItemUp', { n: i + 1 })}
                    onClick={() => {
                      const next = [...values];
                      [next[i - 1], next[i]] = [next[i], next[i - 1]];
                      change(next);
                    }}
                  >
                    {t('up')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={i === values.length - 1}
                    aria-label={t('moveItemDown', { n: i + 1 })}
                    onClick={() => {
                      const next = [...values];
                      [next[i + 1], next[i]] = [next[i], next[i + 1]];
                      change(next);
                    }}
                  >
                    {t('down')}
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={values.length <= min}
                aria-label={t(`list.${kind}.remove`, { n: i + 1 })}
                onClick={() => change(values.filter((_, k) => k !== i))}
              >
                {tc('action.delete')}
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
          {t(`list.${kind}.add`)}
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
              ? t('pickCorrectMany')
              : t('pickCorrectOne')}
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
                  label={t('optionLetter', { letter: 'ABCD'[i] })}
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
                  aria-label={t('correctFor', { letter: 'ABCD'[i] })}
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
                {t('correctAnswer')}
              </label>
            </div>
          ))}
        </fieldset>
      );
    case 'TRUE_FALSE':
      return (
        <fieldset disabled={readOnly}>
          <legend className="label">{t('correctAnswer')}</legend>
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
                {value ? t('true') : t('false')}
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
            'answer',
            100,
          )}
          <fieldset
            disabled={readOnly}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <legend className="label">{t('matchMode')}</legend>
            {(
              [
                'caseSensitive',
                'ignoreDiacritics',
                'ignoreWhitespace',
                'numeric',
              ] as const
            ).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={q[key]}
                  onChange={(e) => onChange({ ...q, [key]: e.target.checked })}
                />{' '}
                {t(key)}
              </label>
            ))}
          </fieldset>
        </>
      );
    case 'ORDERING':
      return (
        <>
          <p className="sm muted">{t('orderingHint')}</p>
          {list(
            q.items,
            (items) => onChange({ ...q, items }),
            3,
            6,
            'item',
            200,
            true,
          )}
        </>
      );
    case 'MATCHING':
      return (
        <>
          <p className="sm muted">{t('matchingHint')}</p>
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
                    label={t(side, { n: i + 1 })}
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
                  aria-label={t('removePair', { n: i + 1 })}
                  onClick={() =>
                    onChange({ ...q, pairs: q.pairs.filter((_, k) => k !== i) })
                  }
                >
                  {tc('action.delete')}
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
              {t('addPair')}
            </Button>
          )}
        </>
      );
    case 'POLL':
      return (
        <>
          <p className="sm muted">{t('pollHint')}</p>
          {list(
            q.options,
            (options) => onChange({ ...q, options }),
            2,
            6,
            'option',
          )}
        </>
      );
    case 'OPEN_ENDED':
      return (
        <>
          <p className="sm muted">{t('openHint')}</p>
          <TextField
            label={t('maxLength')}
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
