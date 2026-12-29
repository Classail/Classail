'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import {
  QUIZ_REPORT_NOTE_MAX_LENGTH,
  QUIZ_REPORT_REASONS,
  type QuizReportReason,
  type QuizReportReceipt,
  type ReportQuizRequest,
} from '@classail/contracts';
import { Button, Dialog, Radio, TextArea, toast } from '@classail/ui';
import {
  api,
  errorMessage,
  fieldErrors,
  isApiError,
} from '@classail/web-core/api';
import { tr, useT } from '@classail/web-core/i18n';
import { report } from '../../lib/i18n/messages/report';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';

/**
 * Nút "Báo cáo vi phạm" ở màn tự chơi quiz công khai (BR-15, RB-67). Cần đăng nhập: khách bấm thì sang đăng nhập rồi
 * quay lại. Gửi POST /public-quizzes/{id}/reports; máy chủ chặn tự báo cáo và báo cáo lặp.
 */
export function ReportQuizButton({
  quizId,
  slug,
}: {
  quizId: string;
  slug: string | null;
}) {
  const me = useMe();
  const t = useT(report);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  if (!me)
    return (
      <Button
        variant="ghost"
        icon={Flag}
        full
        to={P.login(P.practice(slug ?? quizId))}
      >
        {t('signIn')}
      </Button>
    );
  return (
    <>
      <Button
        variant="ghost"
        icon={Flag}
        full
        disabled={done}
        onClick={() => setOpen(true)}
      >
        {done ? t('reported') : t('button')}
      </Button>
      {open && (
        <ReportQuizDialog
          quizId={quizId}
          onClose={() => setOpen(false)}
          onDone={() => {
            setDone(true);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function ReportQuizDialog({
  quizId,
  onClose,
  onDone,
}: {
  quizId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT(report);
  const [reason, setReason] = useState<QuizReportReason | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({});
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (!reason) {
      setErrors({ reason: t('reasonRequired') });
      return;
    }
    setSending(true);
    const body: ReportQuizRequest = {
      reason,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    try {
      await api<QuizReportReceipt>(`/public-quizzes/${quizId}/reports`, {
        method: 'POST',
        body,
      });
      toast(tr(report, 'sent'));
      onDone();
    } catch (e) {
      if (isApiError(e, 'QUIZ_ALREADY_REPORTED')) {
        toast(tr(report, 'already'), 'info');
        onDone();
        return;
      }
      if (isApiError(e, 'QUIZ_REPORT_OWN')) {
        toast(tr(report, 'own'), 'warning');
        onClose();
        return;
      }
      const fields = fieldErrors(e);
      if (fields.note || fields.reason) {
        setErrors({ reason: fields.reason, note: fields.note });
      } else {
        toast(errorMessage(e, tr(report, 'failed')), 'danger');
      }
      setSending(false);
    }
  };

  return (
    <Dialog
      title={t('title')}
      onClose={onClose}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button disabled={sending} onClick={() => void submit()}>
            {t('submit')}
          </Button>
        </>
      }
    >
      <p className="sm muted" style={{ marginBottom: 12 }}>
        {t('intro')}
      </p>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 4 }}>
          {t('reasonLabel')}
        </legend>
        {QUIZ_REPORT_REASONS.map((r) => (
          <Radio
            key={r}
            name="report-reason"
            label={t(`reason.${r}`)}
            checked={reason === r}
            onChange={() => {
              setReason(r);
              setErrors((x) => ({ ...x, reason: undefined }));
            }}
          />
        ))}
        {errors.reason && (
          <p className="sm" role="alert" style={{ color: 'var(--danger)' }}>
            {errors.reason}
          </p>
        )}
      </fieldset>
      <div style={{ marginTop: 12 }}>
        <TextArea
          label={t('noteLabel')}
          hint={t('noteHint', { max: QUIZ_REPORT_NOTE_MAX_LENGTH })}
          value={note}
          maxLength={QUIZ_REPORT_NOTE_MAX_LENGTH}
          error={errors.note}
          onChange={(e) => {
            setNote(e.target.value);
            setErrors((x) => ({ ...x, note: undefined }));
          }}
        />
      </div>
    </Dialog>
  );
}
