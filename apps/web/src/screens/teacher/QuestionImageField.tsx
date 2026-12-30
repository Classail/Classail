'use client';

import { useCallback, useRef, useState } from 'react';
import { CircleAlert, ImagePlus, Trash2 } from 'lucide-react';
import {
  QUESTION_IMAGE_ALT_MAX_LENGTH,
  QUESTION_IMAGE_MAX_BYTES,
  type AnyQuestionInput,
  type QuestionImageOwnerView,
  type QuestionMediaOwnerView,
} from '@classail/contracts';
import { Button, Dialog, Ic, TextArea, toast } from '@classail/ui';
import { errorMessage, isApiError } from '@classail/web-core/api';
import { common, tr, useT } from '@classail/web-core/i18n';
import {
  PHOTO_ACCEPT,
  PHOTO_MAX_BYTES,
  photoErrorText,
  photoProblem,
  photoToUpload,
} from '../../lib/photo';
import { eQuestionImage } from '../../lib/i18n/messages/e-question-image';
import { QuestionPicture, QuestionThumb } from '@/components/QuestionImage';
import { quizApi } from './quizApi';
import styles from './questionEditor.module.css';

/** Câu đang soạn kèm ảnh (đủ URL để hiện). */
export type EditableQuestion = AnyQuestionInput & QuestionMediaOwnerView;

/** Chỗ gắn ảnh trong một câu: ảnh của câu, hoặc ảnh của lựa chọn thứ 0 đến 3. */
export type ImageSlot = 'question' | number;

/** API thu ảnh về cạnh dài 1600 điểm nên gửi to hơn chỉ tốn mạng. */
const QUESTION_IMAGE_EDGE = 1600;

export const imageAt = (
  q: QuestionMediaOwnerView,
  slot: ImageSlot,
): QuestionImageOwnerView | null =>
  (slot === 'question' ? q.image : q.optionImages?.[slot]) ?? null;

/** Đặt hay gỡ (null) một ảnh. Câu đã đổi sang dạng không có ảnh lựa chọn thì giữ nguyên. */
export function withImage<Q extends EditableQuestion>(
  q: Q,
  slot: ImageSlot,
  image: QuestionImageOwnerView | null,
): Q {
  if (slot === 'question') return { ...q, image };
  if (
    q.type !== undefined &&
    q.type !== 'SINGLE_CHOICE' &&
    q.type !== 'MULTIPLE_CHOICE'
  )
    return q;
  const optionImages = q.options.map((_, i) =>
    i === slot ? image : (q.optionImages?.[i] ?? null),
  );
  return {
    ...q,
    optionImages: optionImages.some(Boolean) ? optionImages : null,
  };
}

type SlotState = { busy: boolean; error: string };
const IDLE: SlotState = { busy: false, error: '' };

export type QuestionImages = {
  stateOf: (questionKey: string, slot: ImageSlot) => SlotState;
  /** Có ảnh đang tải lên ở bất kỳ câu nào: chưa xuất bản được, vì bản lưu chưa có ảnh đó. */
  uploading: boolean;
  upload: (questionKey: string, slot: ImageSlot, file: File) => Promise<void>;
  remove: (questionKey: string, slot: ImageSlot) => void;
};

/**
 * Tải ảnh lên cho các câu của quiz đang soạn. Kết quả gắn theo khoá của câu chứ không theo vị trí: người soạn có thể
 * chuyển câu, đổi thứ tự hay xoá câu trong lúc ảnh đang lên.
 */
export function useQuestionImages(
  quizId: string,
  setImage: (
    questionKey: string,
    slot: ImageSlot,
    image: QuestionImageOwnerView | null,
  ) => void,
): QuestionImages {
  const [slots, setSlots] = useState<Record<string, SlotState>>({});
  const apply = useRef(setImage);
  apply.current = setImage;
  const id = (key: string, slot: ImageSlot) => `${key}:${slot}`;

  const upload = useCallback(
    async (key: string, slot: ImageSlot, file: File) => {
      const put = (state: SlotState) =>
        setSlots((all) => ({ ...all, [id(key, slot)]: state }));
      const problem = photoProblem(file);
      if (problem) return put({ busy: false, error: problem });
      put({ busy: true, error: '' });
      let ready: File;
      try {
        ready = await photoToUpload(file, {
          maxBytes: QUESTION_IMAGE_MAX_BYTES,
          maxEdge: QUESTION_IMAGE_EDGE,
        });
      } catch (e) {
        return put({ busy: false, error: photoErrorText(e) });
      }
      try {
        apply.current(key, slot, await quizApi.uploadImage(quizId, ready));
        put(IDLE);
      } catch (e) {
        // API bản cũ (đang deploy hay vừa quay lại bản trước) chưa có đường tải ảnh câu hỏi: câu đang soạn giữ nguyên, không coi là lỗi của tệp.
        if (
          isApiError(e) &&
          e.status === 404 &&
          !isApiError(e, 'QUIZ_NOT_FOUND')
        ) {
          put(IDLE);
          toast(tr(common, 'inDevelopment'), 'info');
          return;
        }
        put({
          busy: false,
          error: errorMessage(e, tr(eQuestionImage, 'editor.uploadFailed')),
        });
      }
    },
    [quizId],
  );

  return {
    stateOf: (key, slot) => slots[id(key, slot)] ?? IDLE,
    uploading: Object.values(slots).some((slot) => slot.busy),
    upload,
    remove: (key, slot) => {
      setSlots((all) => ({ ...all, [id(key, slot)]: IDLE }));
      apply.current(key, slot, null);
    },
  };
}

/** Ô chọn tệp ẩn, mở bằng nút của giao diện. */
function useFilePicker(onPick: (file: File) => void) {
  const input = useRef<HTMLInputElement>(null);
  return {
    open: () => input.current?.click(),
    element: (
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Chọn lại đúng tệp vừa lỗi vẫn phải chạy.
          event.target.value = '';
          if (file) onPick(file);
        }}
      />
    ),
  };
}

export function ImageError({ children }: { children: string }) {
  return (
    <p role="alert" className={styles.error}>
      <Ic i={CircleAlert} size={16} />
      <span>{children}</span>
    </p>
  );
}

type SlotProps = {
  image: QuestionImageOwnerView | null;
  state: SlotState;
  /** Lỗi của lần lưu gần nhất ở ảnh này. */
  serverError?: string;
  readOnly: boolean;
  onPick: (file: File) => void;
  onAlt: (alt: string) => void;
  onRemove: () => void;
};

/** Ảnh của câu hỏi, dưới ô nội dung câu (HA-01 đến HA-04). */
export function QuestionImageField({
  n,
  image,
  state,
  serverError,
  readOnly,
  onPick,
  onAlt,
  onRemove,
}: SlotProps & { n: number }) {
  const t = useT(eQuestionImage);
  const picker = useFilePicker(onPick);
  const error = state.error || serverError;
  if (!image && readOnly) return null;
  if (!image)
    return (
      <div className={styles.field}>
        {picker.element}
        <div className={styles.addRow}>
          <Button
            variant="secondary"
            icon={ImagePlus}
            disabled={state.busy}
            aria-busy={state.busy}
            onClick={picker.open}
          >
            {state.busy
              ? t('editor.uploading')
              : error
                ? t('editor.pickOther')
                : t('editor.add')}
          </Button>
          <span className="sm muted">
            {t('editor.hint', { max: PHOTO_MAX_BYTES / (1024 * 1024) })}
          </span>
        </div>
        {error && <ImageError>{error}</ImageError>}
      </div>
    );
  return (
    <div className={styles.field}>
      {picker.element}
      <div className={styles.imageRow}>
        <QuestionPicture
          key={image.imageId}
          image={image}
          title={t('questionTitle', { n })}
          className={styles.picture}
        />
        <div className={styles.imageSide}>
          <TextArea
            label={t('editor.alt')}
            hint={t('editor.altHint')}
            value={image.alt}
            readOnly={readOnly}
            maxLength={QUESTION_IMAGE_ALT_MAX_LENGTH}
            className={styles.alt}
            onChange={(event) => onAlt(event.target.value)}
          />
          {!readOnly && (
            <div className={styles.actions}>
              <Button
                variant="secondary"
                icon={ImagePlus}
                disabled={state.busy}
                aria-busy={state.busy}
                onClick={picker.open}
              >
                {state.busy ? t('editor.uploading') : t('editor.change')}
              </Button>
              <Button
                variant="ghost"
                icon={Trash2}
                disabled={state.busy}
                onClick={onRemove}
              >
                {t('editor.remove')}
              </Button>
            </div>
          )}
        </div>
      </div>
      {error && <ImageError>{error}</ImageError>}
    </div>
  );
}

/** Ảnh của một lựa chọn: nút thêm, hoặc ảnh nhỏ bấm để mở hộp sửa (HA-02, HA-05). Lỗi do hàng lựa chọn hiện. */
export function OptionImageButton({
  n,
  letter,
  image,
  state,
  serverError,
  readOnly,
  onPick,
  onAlt,
  onRemove,
}: SlotProps & { n: number; letter: string }) {
  const t = useT(eQuestionImage);
  const [editing, setEditing] = useState(false);
  const picker = useFilePicker(onPick);
  const error = state.error || serverError;
  if (state.busy && !editing)
    return (
      <span
        role="status"
        aria-label={t('editor.uploading')}
        className={styles.optionBusy}
      >
        {t('editor.uploadingShort')}
      </span>
    );
  if (!image)
    return readOnly ? null : (
      <>
        {picker.element}
        <Button
          variant="secondary"
          iconOnly
          icon={ImagePlus}
          aria-label={t('editor.optionAdd', { letter })}
          title={t('editor.optionAdd', { letter })}
          className={styles.optionAdd}
          onClick={picker.open}
        />
      </>
    );
  return (
    <>
      <span className={styles.optionThumb}>
        <QuestionThumb
          key={image.imageId}
          image={image}
          title={t('optionTitle', { letter, n })}
          label={
            readOnly
              ? t('zoomOption', { letter })
              : t('editor.optionEdit', { letter })
          }
          width="100%"
          height="100%"
          onOpen={readOnly ? undefined : () => setEditing(true)}
        />
      </span>
      {editing && (
        <Dialog
          title={t('editor.optionTitle', { letter })}
          width={560}
          onClose={() => setEditing(false)}
          actions={
            <>
              <Button
                variant="ghost"
                icon={Trash2}
                disabled={state.busy}
                style={{ marginRight: 'auto' }}
                onClick={() => {
                  setEditing(false);
                  onRemove();
                }}
              >
                {t('editor.remove')}
              </Button>
              <Button
                variant="secondary"
                icon={ImagePlus}
                disabled={state.busy}
                aria-busy={state.busy}
                onClick={picker.open}
              >
                {state.busy ? t('editor.uploading') : t('editor.change')}
              </Button>
              <Button onClick={() => setEditing(false)}>
                {t('editor.done')}
              </Button>
            </>
          }
        >
          {picker.element}
          <QuestionPicture
            key={image.imageId}
            image={image}
            title={t('optionTitle', { letter, n })}
            style={{ height: 220, marginBottom: 14 }}
          />
          <TextArea
            label={t('editor.alt')}
            hint={t('editor.optionAltHint')}
            value={image.alt}
            maxLength={QUESTION_IMAGE_ALT_MAX_LENGTH}
            onChange={(event) => onAlt(event.target.value)}
          />
          {error && <ImageError>{error}</ImageError>}
        </Dialog>
      )}
    </>
  );
}
