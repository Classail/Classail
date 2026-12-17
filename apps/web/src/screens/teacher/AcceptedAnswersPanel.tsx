'use client';

import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import {
  QUESTION_LIMITS,
  type AcceptedAnswerRegradeResult,
  type ActivityType,
  type AddAcceptedAnswerRequest,
  type QuestionStat,
} from '@classail/contracts';
import { Button, TextField, toast } from '@classail/ui';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import { eReport } from '../../lib/i18n/messages/e-report';
import {
  acceptedAnswersPath,
  canAddMore,
  checkNewAnswer,
  distinctAnswers,
  unacceptedAnswers,
} from './acceptedAnswers';

const MAX = QUESTION_LIMITS.fillInAnswers.max;

/** Thông báo lỗi khi thêm đáp án: API còn trả 501 thì báo tính năng đang phát triển thay vì chi tiết kỹ thuật. */
function addErrorText(e: unknown) {
  if (isApiError(e, 'NOT_IMPLEMENTED')) return tr(common, 'inDevelopment');
  return errorMessage(e, tr(eReport, 'accepted.failed'));
}

/**
 * Khung thêm đáp án chấp nhận cho một câu điền ở báo cáo T-09 (BR-25, RB-104, AC-43). Báo cáo chỉ dành cho chủ hoạt
 * động (GET report trả NOT_OWNER cho người khác), nên ai thấy khung này cũng là chủ hoạt động; máy chủ vẫn kiểm quyền.
 * Chỉ thêm, không có thao tác xoá (điểm chỉ tăng). Thêm xong gọi `onRegraded` để tải lại thống kê.
 */
export function AcceptedAnswersPanel({
  type,
  activityId,
  stat,
  onRegraded,
}: {
  type: ActivityType;
  activityId: string;
  stat: QuestionStat;
  onRegraded: () => Promise<void> | void;
}) {
  const t = useT(eReport);
  // Báo cáo chưa trả đáp án đang chấp nhận: chỉ biết sau lần thêm thành công đầu tiên (AcceptedAnswerRegradeResult).
  const [accepted, setAccepted] = useState<string[] | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [fieldError, setFieldError] = useState('');
  // Đáp án đang gửi; null là rảnh. Mỗi lần chỉ gửi một đáp án để thứ tự chấm lại rõ ràng.
  const [pending, setPending] = useState<string | null>(null);

  const answers = distinctAnswers(stat);
  const open = unacceptedAnswers(answers, accepted);
  const openKeys = new Set(open.map((a) => a.label));
  const full = !canAddMore(accepted);

  const add = async (answer: string, fromField: boolean) => {
    const problem = checkNewAnswer(answer, accepted);
    if (problem) {
      const text = t(`accepted.problem.${problem}`, {
        max: MAX,
        maxLength: QUESTION_LIMITS.fillInAnswers.maxLength,
      });
      if (fromField) setFieldError(text);
      else toast(text, 'warning');
      return;
    }
    const body: AddAcceptedAnswerRequest = { answer: answer.trim() };
    setPending(body.answer);
    try {
      const result = await api<AcceptedAnswerRegradeResult>(
        acceptedAnswersPath(type, activityId, stat.index),
        { method: 'POST', body },
      );
      setAccepted(result.acceptedAnswers);
      if (fromField) setDraft('');
      toast(
        result.changedCount > 0
          ? t('accepted.done', {
              answer: body.answer,
              count: result.changedCount,
            })
          : t('accepted.doneNoChange', { answer: body.answer }),
      );
      await onRegraded();
    } catch (e) {
      const text = addErrorText(e);
      if (fromField && !isApiError(e, 'NOT_IMPLEMENTED')) setFieldError(text);
      toast(
        text,
        isApiError(e, 'NOT_IMPLEMENTED', 'ACCEPTED_ANSWER_EXISTS')
          ? 'warning'
          : 'danger',
      );
    } finally {
      setPending(null);
    }
  };

  return (
    <div
      className="cap"
      style={{
        gridColumn: '2 / -1',
        display: 'grid',
        gap: 10,
        paddingTop: 4,
      }}
    >
      <span className="md">{t('accepted.title')}</span>
      {accepted && (
        <span className="muted">
          {t('accepted.current', {
            answers: accepted.join(' · '),
            count: accepted.length,
            max: MAX,
          })}
        </span>
      )}
      {answers.length > 0 && (
        <ul
          aria-label={t('accepted.distinctLabel')}
          style={{ display: 'grid', gap: 6 }}
        >
          {answers.map((a) => (
            <li
              key={a.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <span className="md" style={{ overflowWrap: 'anywhere' }}>
                {a.label}
              </span>
              <span className="muted num">
                {t('accepted.responses', { count: a.count })}
              </span>
              {openKeys.has(a.label) ? (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Check}
                  disabled={full || pending !== null}
                  aria-label={t('accepted.acceptAria', { answer: a.label })}
                  onClick={() => void add(a.label, false)}
                >
                  {pending === a.label.trim()
                    ? t('accepted.adding')
                    : t('accepted.accept')}
                </Button>
              ) : (
                <span className="muted">{t('accepted.isAccepted')}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'flex-end',
          flexWrap: 'wrap',
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void add(draft, true);
        }}
      >
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <TextField
            label={t('accepted.newLabel')}
            placeholder={t('accepted.newPlaceholder')}
            hint={full ? t('accepted.problem.limit', { max: MAX }) : undefined}
            maxLength={QUESTION_LIMITS.fillInAnswers.maxLength}
            value={draft}
            error={fieldError || undefined}
            disabled={full || pending !== null}
            onChange={(e) => {
              setDraft(e.target.value);
              if (fieldError) setFieldError('');
            }}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          icon={Plus}
          disabled={full || pending !== null || !draft.trim()}
        >
          {pending !== null && pending === draft.trim()
            ? t('accepted.adding')
            : t('accepted.add')}
        </Button>
      </form>
    </div>
  );
}
