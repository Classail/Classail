'use client';

import { useState } from 'react';
import type { AnyQuestionInput } from '@aquora/contracts';
import { Button, TextArea, TextField } from '../../ui';
import { useT } from '../../lib/i18n';
import { dQuestionEditor } from '../../lib/i18n/messages/d-question-editor';

/** Xem thử tương tác, không hiện đáp án hay tín hiệu đúng/sai. Key ở editor đặt lại trạng thái khi đổi câu. */
export function QuestionPreview({
  question: q,
}: {
  question: AnyQuestionInput;
}) {
  const t = useT(dQuestionEditor);
  const [choices, setChoices] = useState<number[]>([]);
  const [answer, setAnswer] = useState('');
  const [order, setOrder] = useState<number[]>(() =>
    q.type === 'ORDERING' ? q.items.map((_, i) => i).reverse() : [],
  );
  const [matches, setMatches] = useState<Record<number, string>>({});
  const choose = (options: string[], multiple = false) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {options.map((text, i) => (
        <label
          key={i}
          className="input"
          style={{ height: 'auto', padding: 16, gap: 12, cursor: 'pointer' }}
        >
          <input
            type={multiple ? 'checkbox' : 'radio'}
            style={{
              width: 18,
              height: 18,
              margin: 0,
              flexShrink: 0,
              accentColor: 'var(--primary)',
            }}
            name="preview-choice"
            checked={choices.includes(i)}
            onChange={() =>
              setChoices(
                multiple
                  ? choices.includes(i)
                    ? choices.filter((k) => k !== i)
                    : [...choices, i]
                  : [i],
              )
            }
          />
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            {text || t('list.option.label', { n: i + 1 })}
          </span>
        </label>
      ))}
    </div>
  );
  return (
    <section
      aria-label={t('preview.label')}
      className="card"
      style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      <h3 className="h3">{q.text || t('preview.questionText')}</h3>
      {(q.type === 'POLL' || q.type === 'OPEN_ENDED') && (
        <p className="sm">{t('preview.notGraded')}</p>
      )}
      {(() => {
        switch (q.type) {
          case undefined:
          case 'SINGLE_CHOICE':
            return choose(q.options);
          case 'MULTIPLE_CHOICE':
            return choose(q.options, true);
          case 'TRUE_FALSE':
            return choose([t('true'), t('false')]);
          case 'POLL':
            return choose(q.options);
          case 'FILL_IN':
            return (
              <TextField
                label={t('preview.answer')}
                value={answer}
                inputMode={q.numeric ? 'decimal' : 'text'}
                onChange={(e) => setAnswer(e.target.value)}
              />
            );
          case 'OPEN_ENDED':
            return (
              <>
                <TextArea
                  label={t('preview.answer')}
                  value={answer}
                  maxLength={q.maxLength}
                  onChange={(e) => setAnswer(e.target.value)}
                />
                <p className="cap muted">
                  {t('preview.chars', {
                    count: answer.length,
                    max: q.maxLength,
                  })}
                </p>
              </>
            );
          case 'ORDERING':
            return (
              <ol style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {order.map((item, i) => (
                  <li
                    key={item}
                    style={{ display: 'flex', gap: 12, alignItems: 'center' }}
                  >
                    <span style={{ flex: 1 }}>
                      {q.items[item] || t('list.item.label', { n: item + 1 })}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={i === 0}
                      aria-label={t('moveItemUp', { n: i + 1 })}
                      onClick={() => {
                        const next = [...order];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        setOrder(next);
                      }}
                    >
                      {t('up')}
                    </Button>
                  </li>
                ))}
              </ol>
            );
          case 'MATCHING':
            return (
              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                {q.pairs.map((pair, i) => (
                  <label
                    key={i}
                    style={{ display: 'flex', gap: 12, alignItems: 'center' }}
                  >
                    <span style={{ flex: 1 }}>
                      {pair.left || t('left', { n: i + 1 })}
                    </span>
                    <select
                      className="input"
                      style={{ width: '55%' }}
                      aria-label={t('preview.matchLeft', { n: i + 1 })}
                      value={matches[i] ?? ''}
                      onChange={(e) =>
                        setMatches({ ...matches, [i]: e.target.value })
                      }
                    >
                      <option value="">{t('preview.pickRight')}</option>
                      {[...q.pairs].reverse().map((p, k) => (
                        <option key={k} value={String(k)}>
                          {p.right || t('right', { n: k + 1 })}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            );
        }
      })()}
      <p className="cap muted">{t('preview.footer')}</p>
    </section>
  );
}
