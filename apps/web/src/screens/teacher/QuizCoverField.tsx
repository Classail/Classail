'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Images, Trash2 } from 'lucide-react';
import { QUIZ_COVER_MAX_BYTES, type QuizDetail } from '@classail/contracts';
import { Button, Dialog, toast } from '@classail/ui';
import { errorMessage } from '@classail/web-core/api';
import { tr, useT } from '@classail/web-core/i18n';
import { dQuizEditor } from '../../lib/i18n/messages/d-quiz-editor';
import {
  PHOTO_ACCEPT,
  PHOTO_MAX_BYTES,
  photoErrorText,
  photoProblem,
  photoToUpload,
} from '../../lib/photo';
import { QuizCover } from '../common/QuizCover';
import {
  COVER_PRESETS,
  coverPresetFile,
  coverPresetUrl,
  type CoverPreset,
} from './coverPresets';
import styles from './coverPresets.module.css';
import { quizApi } from './quizApi';

/** API lưu ảnh bìa cạnh dài 1600 px nên gửi to hơn chỉ tốn mạng. */
const COVER_EDGE = 1600;

/**
 * Ô ảnh bìa trong Cài đặt của editor (BR-22, RB-101): tải, đổi, gỡ. Chỉ chủ quiz mở được editor; đổi ảnh được ở mọi
 * trạng thái kể cả đã xuất bản (không cần bản sửa). Bản sửa không có ảnh riêng: hiện ảnh của quiz gốc, không có nút.
 * Ảnh HEIC hay nặng hơn mức API nhận thì web đổi, thu nhỏ trước khi gửi; API kiểm lại (QUIZ_COVER_INVALID). Chưa có
 * ảnh riêng thì chọn một nền mẫu: bấm là lưu ngay, đi cùng đường với ảnh tự tải.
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
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<CoverPreset | null>(null);
  const isRevision = !!quiz.revisionOfId;
  const hasCover = !!quiz.coverImageUrl;

  /** Gửi ảnh lên làm ảnh bìa; trả true khi đã lưu. */
  const save = async (file: () => File | Promise<File>) => {
    setError('');
    setBusy('upload');
    try {
      onChange(await quizApi.putCover(quiz.id, await file()));
      toast(tr(dQuizEditor, 'cover.uploaded'));
      return true;
    } catch (e) {
      setError(errorMessage(e, tr(dQuizEditor, 'cover.uploadFailed')));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const upload = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    const problem = photoProblem(file);
    if (problem) return setError(problem);
    setError('');
    setBusy('upload');
    let ready: File;
    try {
      ready = await photoToUpload(file, {
        maxBytes: QUIZ_COVER_MAX_BYTES,
        maxEdge: COVER_EDGE,
      });
    } catch (e) {
      setError(photoErrorText(e));
      setBusy(null);
      return;
    }
    await save(() => ready);
  };

  const choose = async (preset: CoverPreset) => {
    if (busy) return;
    setPicked(preset);
    if (await save(() => coverPresetFile(preset))) setChoosing(false);
    setPicked(null);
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

  const errorText = error && (
    <p className="sm" role="alert" style={{ color: 'var(--danger)' }}>
      {error}
    </p>
  );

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
            {t('cover.hint', { max: PHOTO_MAX_BYTES / (1024 * 1024) })}
          </p>
          <input
            ref={input}
            type="file"
            accept={PHOTO_ACCEPT}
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
            <Button
              variant="secondary"
              icon={Images}
              aria-haspopup="dialog"
              onClick={() => {
                setError('');
                setChoosing(true);
              }}
              disabled={busy !== null}
            >
              {t('cover.presets.open')}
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
      {choosing ? (
        <Dialog
          title={t('cover.presets.title')}
          width={1080}
          onClose={() => setChoosing(false)}
        >
          <ul className={styles.grid}>
            {COVER_PRESETS.map((preset) => (
              <li key={preset}>
                <button
                  type="button"
                  className={styles.option}
                  aria-disabled={busy !== null}
                  aria-busy={picked === preset}
                  onClick={() => void choose(preset)}
                >
                  <img src={coverPresetUrl(preset)} alt="" />
                  {picked === preset
                    ? t('cover.presets.saving')
                    : t(`cover.presets.names.${preset}`)}
                </button>
              </li>
            ))}
          </ul>
          {hasCover && (
            <p className="sm muted">{t('cover.presets.replaces')}</p>
          )}
          {errorText}
        </Dialog>
      ) : (
        errorText
      )}
    </div>
  );
}
