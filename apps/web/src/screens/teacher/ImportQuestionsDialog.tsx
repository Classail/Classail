'use client';

import { useId, useState } from 'react';
import { BookOpen, Download, ExternalLink } from 'lucide-react';
import {
  QUESTION_IMPORT_FORMATS,
  QUESTION_IMPORT_LIMITS,
  QUIZ_MAX_QUESTIONS,
  type QuestionImportPreview,
  type QuizDetail,
} from '@classail/contracts';
import {
  Button,
  btnClass,
  Dialog,
  Ic,
  Notice,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { downloadFile, errorMessage } from '@classail/web-core/api';
import { importPreview, importAsNewQuiz, importTemplatePath } from './quizApi';
import { QUESTION_LABELS } from './validate';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dImportQuestions } from '../../lib/i18n/messages/d-import-questions';

export function ImportQuestionsDialog({
  quizId,
  currentCount = 0,
  onImportInto,
  onImported,
  onClose,
}: {
  quizId?: string;
  /** Số câu quiz đang có khi nhập nối (không tính câu trống mặc định sẽ bị thay). */
  currentCount?: number;
  onImportInto?: (file: File) => Promise<QuizDetail>;
  onImported: (quiz: QuizDetail) => void;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<QuestionImportPreview | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = useT(dImportQuestions);
  const tc = useT(common);
  const fileNameId = useId();
  // File đã qua xem trước (tối đa QUIZ_MAX_QUESTIONS câu) nhưng cộng với câu đang có thì vượt; API cũng chặn lúc nhập.
  const overTotal =
    !!quizId &&
    !!preview &&
    currentCount + preview.questions.length > QUIZ_MAX_QUESTIONS;
  const select = async (next?: File) => {
    if (!next) return;
    setFile(next);
    setPreview(null);
    setError('');
    if (!next.size || next.size > QUESTION_IMPORT_LIMITS.maxBytes) {
      setError(
        tr(dImportQuestions, 'tooLarge', {
          mb: QUESTION_IMPORT_LIMITS.maxBytes / (1024 * 1024),
        }),
      );
      return;
    }
    setBusy(true);
    try {
      setPreview(await importPreview(next));
      setTitle(next.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      setError(errorMessage(e, tr(dImportQuestions, 'readFailed')));
    } finally {
      setBusy(false);
    }
  };
  const confirm = async () => {
    if (!file || !preview || preview.issues.length || overTotal || busy) return;
    setBusy(true);
    setError('');
    try {
      const quiz =
        quizId && onImportInto
          ? await onImportInto(file)
          : await importAsNewQuiz(file, title);
      toast(
        tr(dImportQuestions, 'imported', { count: preview.questions.length }),
      );
      onImported(quiz);
    } catch (e) {
      setError(errorMessage(e, tr(dImportQuestions, 'importFailed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={quizId ? t('titleInto') : t('titleNew')}
      onClose={() => {
        if (!busy) onClose();
      }}
      actions={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button
            disabled={
              busy ||
              !preview?.questions.length ||
              !!preview.issues.length ||
              overTotal
            }
            onClick={() => void confirm()}
          >
            {busy ? t('processing') : t('submit')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          className="sm"
          style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <p>
            {t('intro', {
              mb: QUESTION_IMPORT_LIMITS.maxBytes / (1024 * 1024),
              count: QUESTION_IMPORT_LIMITS.maxQuestions,
            })}
          </p>
          {quizId && (
            <p>
              {t('introInto', {
                current: currentCount,
                count: QUIZ_MAX_QUESTIONS,
              })}
            </p>
          )}
          <p className="muted">{t('reject')}</p>
        </div>
        {/* Mở ở thẻ mới để hộp nhập và tệp đang chọn vẫn giữ nguyên. */}
        <a
          href={P.quizImportFormat}
          target="_blank"
          rel="noopener noreferrer"
          className={btnClass({ variant: 'soft' })}
          style={{ alignSelf: 'flex-start' }}
        >
          <Ic i={BookOpen} size={18} />
          {t('formatGuide')}
          <Ic i={ExternalLink} size={16} />
          <span className="sr-only">{t('newTab')}</span>
        </a>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {QUESTION_IMPORT_FORMATS.map((format) => (
            <Button
              key={format}
              size="sm"
              variant="secondary"
              icon={Download}
              disabled={busy}
              onClick={() => {
                void downloadFile(
                  importTemplatePath(format),
                  t('templateFile', { format }),
                ).catch((e) =>
                  setError(
                    errorMessage(e, tr(dImportQuestions, 'templateFailed')),
                  ),
                );
              }}
            >
              {t('downloadTemplate', { format })}
            </Button>
          ))}
        </div>
        {/* Ô tệp gốc ẩn trong nhãn dạng nút (vẫn nhận Tab và Enter/Space); chữ gốc "Choose File / No file chosen"
            của trình duyệt không dịch được và lệch khi đặt trong khung .input. */}
        <div className="field">
          <span className="label">{t('chooseFile')}</span>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <label
              className={btnClass({
                variant: 'secondary',
                className: busy ? 'file-pick btn-disabled' : 'file-pick',
              })}
            >
              <input
                type="file"
                accept=".json,.csv,.xlsx"
                disabled={busy}
                aria-describedby={fileNameId}
                onChange={(e) => void select(e.target.files?.[0])}
              />
              {t('browse')}
            </label>
            <span
              id={fileNameId}
              className="sm muted"
              style={{ minWidth: 0, overflowWrap: 'anywhere' }}
            >
              {file?.name ?? t('noFile')}
            </span>
          </div>
        </div>
        {error && (
          <Notice tone="danger" title={t('errorTitle')}>
            {error}
          </Notice>
        )}
        {preview && (
          <>
            <p role="status">
              {t('summary', {
                valid: preview.questions.length,
                issues: preview.issues.length,
              })}
            </p>
            {!!preview.issues.length && (
              <Notice tone="danger" title={t('fixFirst')}>
                <ul>
                  {preview.issues.map((issue, i) => (
                    <li key={i}>
                      {t('row', { row: issue.row })}
                      {issue.field ? ` (${issue.field})` : ''}: {issue.message}
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            {overTotal && (
              <Notice tone="danger" title={t('fixFirst')}>
                {t('overTotal', {
                  current: currentCount,
                  incoming: preview.questions.length,
                  max: QUIZ_MAX_QUESTIONS,
                })}
              </Notice>
            )}
            {!quizId && (
              <TextField
                label={t('quizName')}
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
              />
            )}
            <ol style={{ maxHeight: 220, overflowY: 'auto' }}>
              {preview.questions.map((q, i) => (
                <li key={i} style={{ padding: '8px 0' }}>
                  <strong>
                    {i + 1}. {QUESTION_LABELS[q.type ?? 'SINGLE_CHOICE']}
                  </strong>
                  <p>{q.text}</p>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </Dialog>
  );
}
