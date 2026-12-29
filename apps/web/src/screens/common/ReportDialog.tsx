'use client';

import { useState } from 'react';
import {
  QUIZ_REPORT_NOTE_MAX_LENGTH,
  QUIZ_REPORT_REASONS,
  type ClassReportReceipt,
  type QuizReportReason,
  type QuizReportReceipt,
  type ReportClassRequest,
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

const TARGETS = {
  quiz: {
    path: 'public-quizzes',
    already: 'QUIZ_ALREADY_REPORTED',
    own: 'QUIZ_REPORT_OWN',
  },
  group: {
    path: 'public-classes',
    already: 'CLASS_ALREADY_REPORTED',
    own: 'CLASS_REPORT_OWN',
  },
} as const;

/**
 * Hộp báo cáo quiz công khai (RB-67) và nhóm (NH-27, RB-148): cùng lý do, ghi chú. Mỗi người một lần; máy chủ chặn tự
 * báo cáo và báo cáo lặp. `onDone` nhận thời điểm báo cáo.
 */
export function ReportDialog({
  target,
  id,
  onClose,
  onDone,
}: {
  target: keyof typeof TARGETS;
  id: string;
  onClose: () => void;
  onDone: (reportedAt: string) => void;
}) {
  const t = useT(report);
  const { path, already, own } = TARGETS[target];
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
    try {
      const receipt = await api<QuizReportReceipt | ClassReportReceipt>(
        `/${path}/${id}/reports`,
        {
          method: 'POST',
          body: {
            reason,
            ...(note.trim() ? { note: note.trim() } : {}),
          } satisfies ReportQuizRequest & ReportClassRequest,
        },
      );
      toast(tr(report, 'sent'));
      onDone(receipt.reportedAt);
    } catch (e) {
      if (isApiError(e, already)) {
        toast(tr(report, `${target}.already`), 'info');
        onDone(new Date().toISOString());
        return;
      }
      if (isApiError(e, own)) {
        toast(tr(report, `${target}.own`), 'warning');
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
      title={t(`${target}.title`)}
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
        {t(`${target}.intro`)}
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
          hint={t(`${target}.noteHint`)}
          value={note}
          maxLength={QUIZ_REPORT_NOTE_MAX_LENGTH}
          counter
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
