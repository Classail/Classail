'use client';

import { Check } from 'lucide-react';
import type { AnyQuestionInput } from '@aquora/contracts';
import { Ic } from '@aquora/ui';
import { useT } from '@aquora/web-core/i18n';
import { platform } from '../../lib/i18n/messages/platform';
import { dQuestionEditor } from '../../lib/i18n/messages/d-question-editor';
import { dTeacherShared } from '../../lib/i18n/messages/d-teacher-shared';

/**
 * Một câu ở màn duyệt quiz của quản trị nền tảng (F52, RB-98): nhãn dạng câu, nội dung và đáp án đúng của mọi dạng
 * (Đúng/Sai, điền đáp án, thứ tự, cặp ghép…) để người duyệt thấy cả phần chấm điểm, không chỉ chữ của câu.
 */
export function QuestionReview({
  question: q,
  n,
}: {
  question: AnyQuestionInput;
  n: number;
}) {
  const t = useT(platform);
  const te = useT(dQuestionEditor);
  const ts = useT(dTeacherShared);
  const type = q.type ?? 'SINGLE_CHOICE';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <span className="cap muted">{t('quiz.question', { n })}</span>
        <span className="badge tone-neutral">{ts(`questionType.${type}`)}</span>
      </span>
      <p className="md" style={{ overflowWrap: 'anywhere' }}>
        {q.text}
      </p>
      {answer(q)}
      {q.explanation && (
        <p className="sm muted" style={{ overflowWrap: 'anywhere' }}>
          {t('answer.explanation', { text: q.explanation })}
        </p>
      )}
    </div>
  );

  function answer(question: AnyQuestionInput) {
    switch (question.type) {
      case 'MULTIPLE_CHOICE':
        return options(question.options, question.correctIndexes);
      case 'TRUE_FALSE':
        return (
          <p className="sm">
            {question.correct === null
              ? t('answer.none')
              : t('answer.trueFalse', {
                  value: question.correct ? te('true') : te('false'),
                })}
          </p>
        );
      case 'FILL_IN': {
        const rules = (
          [
            'caseSensitive',
            'ignoreDiacritics',
            'ignoreWhitespace',
            'numeric',
          ] as const
        )
          .filter((k) => question[k])
          .map((k) => t(`answer.${k}`));
        return (
          <>
            <p className="sm" style={{ overflowWrap: 'anywhere' }}>
              {t('answer.accepted', {
                list: question.acceptedAnswers.join(' · '),
              })}
            </p>
            {rules.length > 0 && (
              <p className="cap muted">
                {t('answer.matching', { rules: rules.join(', ') })}
              </p>
            )}
          </>
        );
      }
      case 'ORDERING':
        return list(t('answer.order'), question.items, true);
      case 'MATCHING':
        return list(
          t('answer.pairs'),
          question.pairs.map((p) => `${p.left} → ${p.right}`),
        );
      case 'POLL':
        return (
          <>
            {options(question.options, [])}
            <p className="cap muted">{t('answer.ungraded')}</p>
          </>
        );
      case 'OPEN_ENDED':
        return (
          <p className="cap muted">
            {t('answer.ungraded')}{' '}
            {t('answer.maxLength', { n: question.maxLength })}
          </p>
        );
      default:
        return options(
          question.options,
          question.correctIndex === null ? [] : [question.correctIndex],
          question.correctIndex === null,
        );
    }
  }

  function options(
    items: readonly string[],
    correct: number[],
    noneSelected = false,
  ) {
    return (
      <>
        <ul
          style={{
            margin: 0,
            paddingLeft: 0,
            listStyle: 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          {items.map((text, i) => {
            const ok = correct.includes(i);
            return (
              <li
                key={i}
                className="sm"
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'baseline',
                  fontWeight: ok ? 600 : undefined,
                  overflowWrap: 'anywhere',
                }}
              >
                <span className="muted" aria-hidden>
                  {String.fromCharCode(65 + i)}.
                </span>
                <span style={{ minWidth: 0 }}>{text}</span>
                {ok && (
                  <span
                    className="badge tone-success"
                    style={{ display: 'inline-flex', gap: 4 }}
                  >
                    <Ic i={Check} size={14} />
                    {t('answer.correct')}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {noneSelected && <p className="cap muted">{t('answer.none')}</p>}
      </>
    );
  }

  function list(title: string, items: string[], ordered = false) {
    const Tag = ordered ? 'ol' : 'ul';
    return (
      <div className="sm">
        <span>{title}</span>
        <Tag
          style={{
            margin: '4px 0 0',
            paddingLeft: 24,
            listStyle: ordered ? 'decimal' : 'disc',
          }}
        >
          {items.map((x, k) => (
            <li key={k} style={{ overflowWrap: 'anywhere' }}>
              {x}
            </li>
          ))}
        </Tag>
      </div>
    );
  }
}
