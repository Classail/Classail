'use client';

import { useState } from 'react';
import {
  QUESTION_IMPORT_COLUMNS,
  QUESTION_IMPORT_FORMATS,
  QUESTION_IMPORT_LIMITS,
  type QuestionImportPreview,
  type QuizDetail,
} from '@aquora/contracts';
import { Button, Dialog, Notice, TextField, toast } from '../../ui';
import { downloadFile, errorMessage } from '../../lib/api';
import { importPreview, importAsNewQuiz, importTemplatePath } from './quizApi';
import { QUESTION_LABELS } from './validate';

export function ImportQuestionsDialog({
  quizId,
  onImportInto,
  onImported,
  onClose,
}: {
  quizId?: string;
  onImportInto?: (file: File) => Promise<QuizDetail>;
  onImported: (quiz: QuizDetail) => void;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<QuestionImportPreview | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [guide, setGuide] = useState(false);
  const select = async (next?: File) => {
    if (!next) return;
    setFile(next);
    setPreview(null);
    setError('');
    if (!next.size || next.size > QUESTION_IMPORT_LIMITS.maxBytes) {
      setError('Chọn file có dữ liệu, tối đa 2 MB.');
      return;
    }
    setBusy(true);
    try {
      setPreview(await importPreview(next));
      setTitle(next.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      setError(errorMessage(e, 'Không đọc được file. Thử lại.'));
    } finally {
      setBusy(false);
    }
  };
  const confirm = async () => {
    if (!file || !preview || preview.issues.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const quiz =
        quizId && onImportInto
          ? await onImportInto(file)
          : await importAsNewQuiz(file, title);
      toast(`Đã nhập ${preview.questions.length} câu hỏi`);
      onImported(quiz);
    } catch (e) {
      setError(errorMessage(e, 'Không nhập được file. Thử lại.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={quizId ? 'Nhập thêm câu hỏi từ file' : 'Tạo quiz từ file'}
      onClose={() => {
        if (!busy) onClose();
      }}
      actions={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Huỷ
          </Button>
          <Button
            disabled={
              busy || !preview?.questions.length || !!preview.issues.length
            }
            onClick={() => void confirm()}
          >
            {busy ? 'Đang xử lý…' : 'Nhập câu hỏi'}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="sm muted">
          JSON, CSV UTF-8 hoặc Excel (.xlsx). Tối đa 2 MB, 200 câu mỗi file; một
          quiz tối đa 100 câu. Có lỗi ở bất kỳ dòng nào sẽ không nhập câu nào.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {QUESTION_IMPORT_FORMATS.map((format) => (
            <Button
              key={format}
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                void downloadFile(
                  importTemplatePath(format),
                  `mau-cau-hoi.${format}`,
                ).catch((e) =>
                  setError(errorMessage(e, 'Không tải được mẫu.')),
                );
              }}
            >
              Tải mẫu .{format}
            </Button>
          ))}
        </div>
        <Button variant="ghost" onClick={() => setGuide((v) => !v)}>
          {guide ? 'Ẩn hướng dẫn' : 'Hướng dẫn định dạng'}
        </Button>
        {guide && (
          <div
            className="sm"
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <p>
              CSV/Excel có dòng tiêu đề:{' '}
              <code>{QUESTION_IMPORT_COLUMNS.join(', ')}</code>. JSON là mảng
              câu hỏi.
            </p>
            <ul>
              <li>type: mã dạng câu; bỏ trống là SINGLE_CHOICE.</li>
              <li>
                option1..6: lựa chọn; ORDERING là thứ tự đúng, MATCHING là “vế
                trái | vế phải” (3–6 cặp).
              </li>
              <li>
                answer: A..D hoặc 1..4 cho một đáp án; A,C cho nhiều đáp án;
                Đúng/Sai cho TRUE_FALSE; đáp án điền cách nhau bằng |.
              </li>
              <li>
                ORDERING, MATCHING, POLL, OPEN_ENDED để trống answer. Các quy
                tắc so đáp án điền và giới hạn ký tự nâng cao đặt trong JSON
                hoặc sửa sau khi nhập.
              </li>
            </ul>
            <p>{Object.values(QUESTION_LABELS).join(', ')}.</p>
          </div>
        )}
        <label className="label">
          Chọn file
          <input
            className="input"
            type="file"
            accept=".json,.csv,.xlsx"
            disabled={busy}
            onChange={(e) => void select(e.target.files?.[0])}
          />
        </label>
        {error && (
          <Notice tone="danger" title="Chưa nhập được file">
            {error}
          </Notice>
        )}
        {preview && (
          <>
            <p role="status">
              {preview.questions.length} câu hợp lệ, {preview.issues.length}{' '}
              lỗi.
            </p>
            {!!preview.issues.length && (
              <Notice tone="danger" title="Sửa hết lỗi trước khi nhập">
                <ul>
                  {preview.issues.map((issue, i) => (
                    <li key={i}>
                      Dòng {issue.row}
                      {issue.field ? ` (${issue.field})` : ''}: {issue.message}
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            {!quizId && (
              <TextField
                label="Tên quiz"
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
