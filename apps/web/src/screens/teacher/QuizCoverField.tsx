'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import {
  QUIZ_COVER_MAX_BYTES,
  QUIZ_COVER_MIME_TYPES,
  type QuizDetail,
} from '@classail/contracts';
import { Button, toast } from '@classail/ui';
import { errorMessage } from '@classail/web-core/api';
import { tr, useT } from '@classail/web-core/i18n';
import { dQuizEditor } from '../../lib/i18n/messages/d-quiz-editor';
import { QuizCover } from '../common/QuizCover';
import { quizApi } from './quizApi';

/**
 * Ô ảnh bìa trong Cài đặt của editor (BR-22, RB-101): tải, đổi, gỡ. Chỉ chủ quiz mở được editor; đổi ảnh được ở mọi
 * trạng thái kể cả đã xuất bản (không cần bản sửa). Bản sửa không có ảnh riêng: hiện ảnh của quiz gốc, không có nút.
 * Kiểm loại và cỡ tệp ở máy khách để báo ngay; API kiểm lại (QUIZ_COVER_INVALID).
 */
export function QuizCoverField({
  quiz,
  onChange,
}: {
  quiz: QuizDetail;
  onChange: (detail: QuizDetail) => void;
}) {
  const t = useT(dQuizEditor);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState('');
  const isRevision = !!quiz.revisionOfId;
  const hasCover = !!quiz.coverImageUrl;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (
      !(QUIZ_COVER_MIME_TYPES as readonly string[]).includes(file.type) ||
      file.size > QUIZ_COVER_MAX_BYTES
    ) {
      setError(tr(dQuizEditor, 'cover.invalid'));
      if (input.current) input.current.value = '';
      return;
    }
    setBusy('upload');
    try {
      onChange(await quizApi.putCover(quiz.id, file));
      toast(tr(dQuizEditor, 'cover.uploaded'));
    } catch (e) {
      setError(errorMessage(e, tr(dQuizEditor, 'cover.uploadFailed')));
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async () => {
    setError('');
    setBusy('remove');
    try {
      onChange(await quizApi.removeCover(quiz.id));
      toast(tr(dQuizEditor, 'cover.removed'));
    } catch (e) {
      setError(errorMessage(e, tr(dQuizEditor, 'cover.removeFailed')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="group"
      aria-labelledby="quiz-cover-label"
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      <span id="quiz-cover-label" className="label">
        {t('cover.label')}
      </span>
      <QuizCover
        id={isRevision && quiz.revisionOfId ? quiz.revisionOfId : quiz.id}
        title={quiz.title}
        url={quiz.coverImageUrl}
        style={{ maxWidth: 360, borderRadius: 12 }}
      />
      {isRevision ? (
        <p className="sm muted">{t('cover.revisionNote')}</p>
      ) : (
        <>
          <p className="sm muted" id="quiz-cover-hint">
            {t('cover.hint')}
          </p>
          <input
            ref={input}
            type="file"
            accept={QUIZ_COVER_MIME_TYPES.join(',')}
            hidden
            aria-describedby="quiz-cover-hint"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              icon={ImagePlus}
              onClick={() => input.current?.click()}
              disabled={busy !== null}
              aria-busy={busy === 'upload'}
            >
              {busy === 'upload'
                ? t('cover.uploading')
                : hasCover
                  ? t('cover.change')
                  : t('cover.upload')}
            </Button>
            {hasCover && (
              <Button
                variant="ghost"
                icon={Trash2}
                onClick={() => void remove()}
                disabled={busy !== null}
                aria-busy={busy === 'remove'}
              >
                {t('cover.remove')}
              </Button>
            )}
          </div>
        </>
      )}
      {error && (
        <p className="sm" role="alert" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}
    </div>
  );
}
