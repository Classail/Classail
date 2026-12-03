'use client';

import { useState } from 'react';
import { useParams } from '@/lib/router';
import { ArrowLeft } from 'lucide-react';
import type { AnyQuestionInput, PlatformQuizView } from '@aquora/contracts';
import { PLATFORM_DECISION_REASON_MAX_LENGTH } from '@aquora/contracts';
import {
  Button,
  Card,
  Dialog,
  ErrorState,
  IllForbidden,
  Notice,
  Skel,
  TextArea,
  toast,
} from '../../ui';
import { errorMessage, isApiError } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { tr, useLocaleTag, useT } from '../../lib/i18n';
import { platform } from '../../lib/i18n/messages/platform';
import { P } from '../../routes';
import { TeacherShell } from '../../shells';
import { platformApi } from './api';

/** Chữ của câu hỏi ngoài nội dung chính: lựa chọn, cặp ghép, mục sắp xếp, đáp án mẫu… (không phân biệt dạng). */
function extraTexts(q: AnyQuestionInput): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') {
      if (v.trim()) out.push(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v))
        if (k !== 'type' && k !== 'id') walk(x);
  };
  const { text: _text, ...rest } = q as AnyQuestionInput & { text?: string };
  walk(rest);
  return out;
}

type DialogKind = 'reject' | 'hide' | null;

/** Xem nội dung quiz rồi duyệt, từ chối, ẩn, bỏ ẩn hay bỏ qua báo cáo (F52, RB-98, AC-38). */
export default function PlatformQuiz() {
  const { quizId = '' } = useParams<{ quizId: string }>();
  const t = useT(platform);
  const q = useApiQuery(['platform-quiz', quizId], () =>
    platformApi.quiz(quizId),
  );

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <Card style={{ padding: 24, display: 'grid', gap: 12 }}>
        <Skel w="60%" />
        <Skel />
        <Skel w="80%" />
      </Card>
    );
  else if (q.state === 'error')
    body = isApiError(q.error, 'PLATFORM_ADMIN_ONLY') ? (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={t('forbidden.title')}
        text={t('forbidden.text')}
      />
    ) : (
      <ErrorState title={t('quiz.loadFailed')} onRetry={q.retry} />
    );
  else if (q.data)
    body = <QuizReview quiz={q.data} onChange={(next) => q.setData(next)} />;

  return (
    <TeacherShell
      active="platform"
      title={q.data?.title ?? t('title')}
      sub={q.data ? t('quiz.owner', { name: q.data.ownerName }) : undefined}
      actions={
        <Button variant="ghost" icon={ArrowLeft} to={P.platform}>
          {t('quiz.back')}
        </Button>
      }
    >
      <div style={{ maxWidth: 900 }}>{body}</div>
    </TeacherShell>
  );
}

function QuizReview({
  quiz,
  onChange,
}: {
  quiz: PlatformQuizView;
  onChange: (next: PlatformQuizView) => void;
}) {
  const t = useT(platform);
  const tag = useLocaleTag();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const pending = quiz.moderations.find((m) => m.status === 'PENDING');
  const openReports = quiz.reports.filter((r) => !r.resolved).length;
  const fmt = (iso: string) => new Date(iso).toLocaleString(tag);

  const run = async (
    action: () => Promise<PlatformQuizView>,
    done: Parameters<typeof tr<typeof platform.vi>>[1],
  ) => {
    setBusy(true);
    try {
      onChange(await action());
      toast(tr(platform, done));
      setDialog(null);
      setReason('');
    } catch (e) {
      toast(errorMessage(e, tr(platform, 'toast.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const submitReason = () => {
    const text = reason.trim();
    if (!text) {
      setReasonError(t('dialog.reasonRequired'));
      return;
    }
    if (dialog === 'reject' && pending)
      void run(() => platformApi.reject(pending.id, text), 'toast.rejected');
    if (dialog === 'hide')
      void run(() => platformApi.hide(quiz.id, text), 'toast.hidden');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {pending && (
        <Notice
          tone={pending.verdict === 'ERROR' ? 'info' : 'warning'}
          title={
            pending.verdict === 'ERROR'
              ? t('quiz.pendingErrorTitle')
              : t('quiz.pendingTitle')
          }
        >
          <span
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              marginBottom: 6,
            }}
          >
            <span className="badge tone-neutral">
              {t(`trigger.${pending.trigger}`)}
            </span>
            {pending.categories.map((c) => (
              <span key={c} className="badge tone-danger">
                {t(`category.${c}`)}
              </span>
            ))}
          </span>
          {pending.aiReason && t('quiz.aiReason', { reason: pending.aiReason })}
        </Notice>
      )}
      {quiz.hiddenAt && (
        <Notice
          tone="warning"
          title={t('quiz.hiddenSince', { at: fmt(quiz.hiddenAt) })}
        />
      )}

      <Card
        style={{
          padding: 16,
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <span className="badge tone-info">
          {t(`visibility.${quiz.visibility}`)}
        </span>
        <span style={{ flex: 1 }} />
        {pending && (
          <>
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  () => platformApi.approve(pending.id),
                  'toast.approved',
                )
              }
            >
              {pending.trigger === 'REVISION'
                ? t('action.approveRevision')
                : t('action.approve')}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => setDialog('reject')}
            >
              {t('action.reject')}
            </Button>
          </>
        )}
        {quiz.hiddenAt ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void run(() => platformApi.unhide(quiz.id), 'toast.unhidden')
            }
          >
            {t('action.unhide')}
          </Button>
        ) : (
          quiz.visibility === 'PUBLIC' && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setDialog('hide')}
            >
              {t('action.hide')}
            </Button>
          )
        )}
        {openReports > 0 && !quiz.hiddenAt && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              void run(
                () => platformApi.dismissReports(quiz.id),
                'toast.dismissed',
              )
            }
          >
            {t('action.dismiss')}
          </Button>
        )}
      </Card>

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <p className={quiz.description ? '' : 'muted'}>
          {quiz.description || t('quiz.noDescription')}
        </p>
        <h2 className="h3">
          {t('quiz.questions', { count: quiz.questions.length })}
        </h2>
        <ol
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            paddingLeft: 0,
            listStyle: 'none',
          }}
        >
          {quiz.questions.map((qn, i) => (
            <li
              key={qn.id}
              style={{
                borderBottom: '1px solid var(--border)',
                paddingBottom: 12,
              }}
            >
              <span className="cap muted">
                {t('quiz.question', { n: i + 1 })}
              </span>
              <p className="md">{(qn as { text?: string }).text}</p>
              <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                {extraTexts(qn).map((x, k) => (
                  <li key={k} className="sm">
                    {x}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </Card>

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <h2 className="h3">{t('quiz.reports')}</h2>
        {quiz.reports.length === 0 ? (
          <p className="muted">{t('quiz.reportsEmpty')}</p>
        ) : (
          quiz.reports.map((r, k) => (
            <div
              key={k}
              style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'baseline',
              }}
            >
              <span className="badge tone-warning">
                {t(`reportReason.${r.reason}`)}
              </span>
              <span style={{ flex: 1 }}>{r.note}</span>
              <span className="cap muted">
                {fmt(r.createdAt)}
                {r.resolved && ` · ${t('quiz.reportResolved')}`}
              </span>
            </div>
          ))
        )}
      </Card>

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <h2 className="h3">{t('quiz.history')}</h2>
        {quiz.moderations.length === 0 ? (
          <p className="muted">{t('quiz.historyEmpty')}</p>
        ) : (
          quiz.moderations.map((m) => (
            <div
              key={m.id}
              data-testid="history-row"
              style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
            >
              <span
                style={{
                  display: 'flex',
                  gap: 6,
                  flexWrap: 'wrap',
                  alignItems: 'center',
                }}
              >
                <span
                  className={`badge ${m.status === 'HIDDEN' ? 'tone-warning' : 'tone-neutral'}`}
                >
                  {t(`status.${m.status}`)}
                </span>
                <span className="sm">{t(`trigger.${m.trigger}`)}</span>
                <span className="cap muted">{fmt(m.checkedAt)}</span>
              </span>
              {m.decidedByName && m.decidedAt && (
                <span className="cap muted">
                  {t('quiz.decidedBy', {
                    name: m.decidedByName,
                    at: fmt(m.decidedAt),
                  })}
                </span>
              )}
              {m.decisionReason && (
                <span className="sm">
                  {t('quiz.decisionReason', { reason: m.decisionReason })}
                </span>
              )}
            </div>
          ))
        )}
      </Card>

      {dialog && (
        <Dialog
          title={
            dialog === 'reject'
              ? t('dialog.rejectTitle')
              : t('dialog.hideTitle')
          }
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {t('action.cancel')}
              </Button>
              <Button variant="danger" disabled={busy} onClick={submitReason}>
                {dialog === 'reject' ? t('action.reject') : t('action.hide')}
              </Button>
            </>
          }
        >
          <p className="sm muted" style={{ marginBottom: 12 }}>
            {dialog === 'reject'
              ? t('dialog.rejectText')
              : t('dialog.hideText')}
          </p>
          <TextArea
            label={t('dialog.reasonLabel')}
            hint={
              dialog === 'reject'
                ? t('dialog.rejectHint')
                : t('dialog.hideHint')
            }
            value={reason}
            maxLength={PLATFORM_DECISION_REASON_MAX_LENGTH}
            error={reasonError}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError('');
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
