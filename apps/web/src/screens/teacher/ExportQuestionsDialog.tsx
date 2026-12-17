'use client';

import { useMemo, useState } from 'react';
import { BookOpen, Download, ExternalLink } from 'lucide-react';
import { QUESTION_LIMITS, type AnyQuestionInput } from '@classail/contracts';
import {
  Button,
  btnClass,
  Dialog,
  Ic,
  Notice,
  Radio,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { useApiQuery } from '@classail/web-core/query';
import { quizApi } from './quizApi';
import {
  EXPORT_MIME,
  QUESTION_EXPORT_FORMATS,
  exportCsv,
  exportFileName,
  exportWarnings,
  exportXlsx,
  saveFile,
  type QuestionExportFormat,
} from './quizExport';
import { common, tr, useT } from '@classail/web-core/i18n';
import { dQuizExport } from '../../lib/i18n/messages/d-quiz-export';
import { dImportQuestions } from '../../lib/i18n/messages/d-import-questions';

/** Nội dung cần để xuất: tên quiz (đặt tên tệp) và câu hỏi theo thứ tự. */
export interface ExportSource {
  title: string;
  questions: AnyQuestionInput[];
}

/**
 * Hộp xuất câu hỏi ra CSV hoặc Excel đúng mẫu nhập. Trình soạn quiz truyền `quiz` là bản đang soạn; thư viện quiz
 * truyền `quizId` và hộp tự đọc GET /quizzes/{id}. Điều mẫu không giữ được hiện trước khi tải (exportWarnings).
 */
export function ExportQuestionsDialog({
  quiz,
  quizId,
  onClose,
}: {
  quiz?: ExportSource;
  quizId?: string;
  onClose: () => void;
}) {
  const t = useT(dQuizExport);
  const tc = useT(common);
  const ti = useT(dImportQuestions);
  const [format, setFormat] = useState<QuestionExportFormat>('xlsx');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const loaded = useApiQuery(
    ['quiz', quizId],
    () => quizApi.get(quizId ?? ''),
    {
      enabled: !quiz && !!quizId,
    },
  );
  const source: ExportSource | undefined = quiz ?? loaded.data;
  const questions = useMemo(() => source?.questions ?? [], [source]);
  const warnings = useMemo(() => exportWarnings(questions), [questions]);

  const download = async () => {
    if (!source || !questions.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const data =
        format === 'csv'
          ? exportCsv(questions)
          : await exportXlsx(questions, tr(dQuizExport, 'sheetName'));
      saveFile(
        data as BlobPart,
        exportFileName(source.title, format, tr(dQuizExport, 'fileFallback')),
        EXPORT_MIME[format],
      );
      toast(tr(dQuizExport, 'exported', { count: questions.length }));
      onClose();
    } catch {
      setError(tr(dQuizExport, 'exportFailed'));
      setBusy(false);
    }
  };

  const loading = !quiz && loaded.state === 'loading';
  const failed = !quiz && loaded.state === 'error';

  return (
    <Dialog
      title={t('title')}
      onClose={() => {
        if (!busy) onClose();
      }}
      actions={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {tc('action.cancel')}
          </Button>
          <Button
            icon={Download}
            disabled={busy || !questions.length}
            onClick={() => void download()}
          >
            {busy ? t('preparing') : t('download')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="sm">{t('intro')}</p>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 4 }}>
            {t('formatLabel')}
          </legend>
          {QUESTION_EXPORT_FORMATS.map((f) => (
            <Radio
              key={f}
              name="quiz-export-format"
              label={t(`format.${f}`)}
              sub={t(`formatSub.${f}`)}
              checked={format === f}
              onChange={() => setFormat(f)}
            />
          ))}
        </fieldset>
        <p className="sm muted">{t('scope')}</p>
        {/* Mở ở thẻ mới để hộp xuất vẫn giữ nguyên. */}
        <a
          href={P.quizImportFormat}
          target="_blank"
          rel="noopener noreferrer"
          className={btnClass({ variant: 'soft', size: 'sm' })}
          style={{ alignSelf: 'flex-start' }}
        >
          <Ic i={BookOpen} size={16} />
          {ti('formatGuide')}
          <Ic i={ExternalLink} size={14} />
          <span className="sr-only">{ti('newTab')}</span>
        </a>
        {loading && (
          <p className="sm muted" role="status">
            {t('loading')}
          </p>
        )}
        {failed && (
          <Notice tone="danger" title={t('loadFailed')}>
            <Button size="sm" variant="secondary" onClick={loaded.retry}>
              {tc('action.retry')}
            </Button>
          </Notice>
        )}
        {source && !questions.length && (
          <Notice tone="info" title={t('empty')} />
        )}
        {!!warnings.length && (
          <Notice tone="warning" title={t('warningTitle')}>
            <ul
              style={{
                paddingLeft: 18,
                margin: 0,
                listStyle: 'disc',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {warnings.map((w) => (
                <li key={`${w.kind}-${w.question}`}>
                  {t(`warning.${w.kind}`, {
                    question: w.question,
                    row: w.row,
                    max: QUESTION_LIMITS.openEndedMaxLength.default,
                  })}
                </li>
              ))}
            </ul>
          </Notice>
        )}
        {error && <Notice tone="danger" title={error} />}
      </div>
    </Dialog>
  );
}
