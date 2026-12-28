'use client';

import { useState } from 'react';
import { Navigate, useNavigate, useParams } from '@classail/web-core/router';
import { CircleAlert, CircleCheck } from 'lucide-react';
import type { QuizDetail, QuizValidation } from '@classail/contracts';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  ErrorState,
  Ic,
  Notice,
  SkelCards,
  Switch,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { QUIZ_FORBIDDEN, isQuizForbidden, quizApi } from './quizApi';
import { questionTitle, QUESTION_LABELS, splitIssues } from './validate';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dQuizPublish } from '../../lib/i18n/messages/d-quiz-publish';
import { moderation } from '../../lib/i18n/messages/moderation';
import { ModerationNotice } from './ModerationNotice';
import { usePageName } from '@/lib/pageTitle';

type PublishData = {
  quiz: QuizDetail;
  validation: QuizValidation;
  /** Quiz gốc khi đang xuất bản lại một bản sửa (lấy trạng thái công khai hiện tại). */
  original: QuizDetail | null;
};

async function loadPublish(quizId: string): Promise<PublishData> {
  const [quiz, validation] = await Promise.all([
    quizApi.get(quizId),
    quizApi.validation(quizId),
  ]);
  const original = quiz.revisionOfId
    ? await quizApi.get(quiz.revisionOfId)
    : null;
  return { quiz, validation, original };
}

/** T-03 Kiểm tra và xuất bản. Lỗi lấy từ GET /quizzes/{id}/validation; chặn xuất bản khi còn lỗi. */
export default function QuizPublish() {
  const { quizId = '' } = useParams();
  const q = useApiQuery(['quiz-publish', quizId], () => loadPublish(quizId), {
    enabled: !!quizId,
  });
  usePageName(q.data?.quiz.title);
  const t = useT(dQuizPublish);

  if (isQuizForbidden(q.error)) return <Navigate to={QUIZ_FORBIDDEN} replace />;
  const sub = q.data
    ? t('sub', {
        title: q.data.quiz.title,
        count: q.data.quiz.questions.length,
      })
    : undefined;

  if (q.state === 'loading' || !q.data)
    return (
      <TeacherShell active="quiz" title={t('title')} sub={sub}>
        {q.state === 'error' ? (
          <ErrorState onRetry={q.retry} />
        ) : (
          <SkelCards n={2} />
        )}
      </TeacherShell>
    );

  return (
    <PublishBody
      key={q.data.quiz.id}
      data={q.data}
      sub={sub ?? ''}
      reload={q.reload}
    />
  );
}

function PublishBody({
  data,
  sub,
  reload,
}: {
  data: PublishData;
  sub: string;
  reload: () => Promise<void>;
}) {
  const nav = useNavigate();
  const { quiz, validation, original } = data;
  // Đang chờ duyệt cũng tính là đã bật Công khai (RB-99); tắt thì về riêng tư.
  const serverPublic = (original ?? quiz).visibility !== 'PRIVATE';
  const [isPublic, setIsPublic] = useState(serverPublic);
  const [busy, setBusy] = useState(false);
  // Hộp thoại cảnh báo khi bật Công khai quiz đang dùng cho hoạt động đang mở (RB-45, AC-45).
  const [warnOpenActivities, setWarnOpenActivities] = useState(false);
  const t = useT(dQuizPublish);
  const tc = useT(common);

  const { global, perQuestion } = splitIssues(validation.issues);
  const total = validation.issues.length;
  const valid = validation.valid && total === 0;
  const isRevision = !!quiz.revisionOfId;
  // API đã đếm theo quiz gốc khi đây là bản sửa (hoạt động gắn với quiz gốc).
  const openActivityCount = quiz.openActivityCount;

  // Chỉ cảnh báo, không chặn (RB-45): quiz đang riêng tư mà có hoạt động đang mở thì hỏi lại trước khi bật.
  // Quiz đã công khai sẵn thì bật lại công tắc không đổi gì ở trang tự chơi nên không hỏi.
  const changePublic = (next: boolean) => {
    if (next && !serverPublic && openActivityCount > 0) {
      setWarnOpenActivities(true);
      return;
    }
    setIsPublic(next);
  };

  const publish = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const visibility = isPublic ? 'PUBLIC' : 'PRIVATE';
    const target = quiz.revisionOfId ?? quiz.id;
    try {
      let result;
      if (quiz.revisionOfId) {
        // Bản sửa xuất bản qua quiz gốc; công khai là thuộc tính của quiz gốc nên đổi riêng nếu khác.
        result = await quizApi.publishRevision(quiz.revisionOfId);
        const wasPublic = result.visibility !== 'PRIVATE';
        if (wasPublic !== isPublic)
          result = await quizApi.setVisibility(target, visibility);
      } else {
        result = await quizApi.publish(quiz.id, visibility);
      }
      // Bật Công khai đi qua AI kiểm duyệt: nghi ngờ thì quiz chờ duyệt, chưa hiện ở trang chủ (RB-99).
      if (result.visibility === 'PENDING_REVIEW')
        toast(tr(moderation, 'toastPending'), 'info');
      else toast(tr(dQuizPublish, isPublic ? 'publishedPublic' : 'published'));
      nav(P.quizHost(target));
    } catch (e) {
      toast(errorMessage(e, tr(dQuizPublish, 'publishFailed')), 'danger');
      // Quiz đổi ở nơi khác hoặc còn lỗi: tải lại kết quả kiểm tra để hiện đúng.
      if (
        isApiError(e, 'QUIZ_INVALID', 'VERSION_CONFLICT', 'QUIZ_NOT_PUBLISHED')
      )
        await reload();
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="quiz"
      title={isRevision ? t('titleRevision') : t('title')}
      sub={sub}
    >
      <Card
        style={{
          maxWidth: 760,
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <ModerationNotice quiz={original ?? quiz} />
        {valid ? (
          <Notice tone="success" title={t('valid.title')}>
            {t('valid.text', { count: quiz.questions.length })}
          </Notice>
        ) : (
          <Notice tone="danger" title={t('invalid.title', { count: total })}>
            {t('invalid.text')}
          </Notice>
        )}
        <ul aria-label={t('results')}>
          {global.map((it) => (
            <li key={`${it.field}-${it.message}`} style={rowStyle}>
              <span style={{ color: 'var(--danger)' }}>
                <Ic i={CircleAlert} size={20} />
              </span>
              <span style={{ flex: 1 }}>{it.message}</span>
              <Button size="sm" variant="ghost" to={P.quizEdit(quiz.id)}>
                {tc('action.edit')}
              </Button>
            </li>
          ))}
          {valid
            ? quiz.questions.map((qn, i) => (
                <li key={qn.id} style={rowStyle}>
                  <span className="num muted" style={{ width: 56 }}>
                    {t('question', { n: i + 1 })}
                  </span>
                  <span style={{ flex: 1 }}>
                    {questionTitle(qn, i).split(' · ').slice(1).join(' · ')}
                    <span className="cap muted" style={{ display: 'block' }}>
                      {QUESTION_LABELS[qn.type ?? 'SINGLE_CHOICE']}
                    </span>
                  </span>
                  <span
                    className="sm"
                    style={{
                      color: 'var(--success)',
                      display: 'inline-flex',
                      gap: 4,
                      alignItems: 'center',
                    }}
                  >
                    <Ic i={CircleCheck} size={16} />
                    {t('ok')}
                  </span>
                </li>
              ))
            : perQuestion.map((it, k) => (
                <li key={`${it.questionIndex}-${k}`} style={rowStyle}>
                  <span style={{ color: 'var(--danger)' }}>
                    <Ic i={CircleAlert} size={20} />
                  </span>
                  <span className="md" style={{ width: 72 }}>
                    {t('question', { n: it.questionIndex + 1 })}
                  </span>
                  <span style={{ flex: 1 }}>{it.message}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    to={`${P.quizEdit(quiz.id)}?q=${it.questionIndex + 1}`}
                  >
                    {tc('action.edit')}
                  </Button>
                </li>
              ))}
        </ul>
        <div
          style={{
            display: 'flex',
            gap: 14,
            alignItems: 'center',
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--muted)',
          }}
        >
          <Switch
            checked={isPublic}
            onChange={changePublic}
            label={t('publicLabel')}
          />
          <span style={{ flex: 1 }}>
            <span className="md" style={{ display: 'block' }}>
              {t('publicLabel')}
            </span>
            <span className="sm muted">{t('publicHint')}</span>
          </span>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 12,
            paddingTop: 8,
            flexWrap: 'wrap',
          }}
        >
          <Button variant="ghost" to={P.quizEdit(quiz.id)}>
            {t('backToEdit')}
          </Button>
          <Button disabled={!valid || busy} onClick={publish}>
            {isRevision ? t('republish') : t('publish')}
          </Button>
        </div>
      </Card>
      {warnOpenActivities && (
        <Dialog
          title={t('openActivityWarning.title')}
          onClose={() => setWarnOpenActivities(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setWarnOpenActivities(false)}
              >
                {t('openActivityWarning.later')}
              </Button>
              <Button
                onClick={() => {
                  setWarnOpenActivities(false);
                  setIsPublic(true);
                }}
              >
                {t('openActivityWarning.confirm')}
              </Button>
            </>
          }
        >
          <span style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span>
              {t('openActivityWarning.text', { count: openActivityCount })}
            </span>
            <span className="muted">{t('openActivityWarning.hint')}</span>
          </span>
        </Dialog>
      )}
    </TeacherShell>
  );
}

const rowStyle: React.CSSProperties = {
  display: 'flex',
  gap: 12,
  alignItems: 'center',
  padding: '10px 0',
  borderBottom: '1px solid var(--border)',
};
