'use client';

import { useState } from 'react';
import type { AnyQuestionInput } from '@aquora/contracts';
import { Button, TextArea, TextField } from '../../ui';

/** Xem thử tương tác, không hiện đáp án hay tín hiệu đúng/sai. Key ở editor đặt lại trạng thái khi đổi câu. */
export function QuestionPreview({
  question: q,
}: {
  question: AnyQuestionInput;
}) {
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
          style={{ height: 'auto', padding: 16 }}
        >
          <input
            type={multiple ? 'checkbox' : 'radio'}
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
          />{' '}
          {text || `Lựa chọn ${i + 1}`}
        </label>
      ))}
    </div>
  );
  return (
    <section
      aria-label="Xem trước như người làm thấy"
      className="card"
      style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      <h3 className="h3">{q.text || 'Nội dung câu hỏi'}</h3>
      {(q.type === 'POLL' || q.type === 'OPEN_ENDED') && (
        <p className="sm">Không chấm điểm</p>
      )}
      {(() => {
        switch (q.type) {
          case undefined:
          case 'SINGLE_CHOICE':
            return choose(q.options);
          case 'MULTIPLE_CHOICE':
            return choose(q.options, true);
          case 'TRUE_FALSE':
            return choose(['Đúng', 'Sai']);
          case 'POLL':
            return choose(q.options);
          case 'FILL_IN':
            return (
              <TextField
                label="Câu trả lời"
                value={answer}
                inputMode={q.numeric ? 'decimal' : 'text'}
                onChange={(e) => setAnswer(e.target.value)}
              />
            );
          case 'OPEN_ENDED':
            return (
              <>
                <TextArea
                  label="Câu trả lời"
                  value={answer}
                  maxLength={q.maxLength}
                  onChange={(e) => setAnswer(e.target.value)}
                />
                <p className="cap muted">
                  {answer.length}/{q.maxLength} ký tự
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
                      {q.items[item] || `Mục ${item + 1}`}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={i === 0}
                      aria-label={`Chuyển mục ${i + 1} lên`}
                      onClick={() => {
                        const next = [...order];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        setOrder(next);
                      }}
                    >
                      Lên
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
                      {pair.left || `Vế trái ${i + 1}`}
                    </span>
                    <select
                      className="input"
                      style={{ width: '55%' }}
                      aria-label={`Ghép vế trái ${i + 1}`}
                      value={matches[i] ?? ''}
                      onChange={(e) =>
                        setMatches({ ...matches, [i]: e.target.value })
                      }
                    >
                      <option value="">Chọn vế phải</option>
                      {[...q.pairs].reverse().map((p, k) => (
                        <option key={k} value={String(k)}>
                          {p.right || `Vế phải ${k + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            );
        }
      })()}
      <p className="cap muted">
        Bản xem trước. Câu trả lời thử không được lưu.
      </p>
    </section>
  );
}
