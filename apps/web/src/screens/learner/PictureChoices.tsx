'use client';

import { Check, Lock } from 'lucide-react';
import type { QuestionImage } from '@classail/contracts';
import { Ic, Key, LETTERS, type ChoiceState } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { OptionPicture, ZoomButton } from '@/components/QuestionImage';
import { eQuestionImage } from '../../lib/i18n/messages/e-question-image';
import styles from './pictureChoices.module.css';

/**
 * Lựa chọn có ảnh ở bài tự làm (HA-13): thẻ 2×2, chạm thẻ là chọn, phóng to bằng nút riêng ở góc trên phải. Lựa chọn
 * không có ảnh trong cùng câu vẫn là thẻ, chỉ có chữ.
 */
export function PictureChoices({
  options,
  images,
  questionNumber,
  stateOf,
  onPick,
}: {
  options: readonly string[];
  images: readonly (QuestionImage | null)[];
  questionNumber: number;
  stateOf: (index: number) => ChoiceState;
  onPick: (index: number) => void;
}) {
  const t = useT(eQuestionImage);
  return (
    <div className={styles.grid}>
      {options.map((text, index) => {
        const letter = String.fromCharCode(65 + index);
        const image = images[index];
        const state = stateOf(index);
        const selected = state === 'selected' || state === 'locked-selected';
        const locked = state === 'locked' || state === 'locked-selected';
        return (
          <div
            key={index}
            className={[
              'choice',
              styles.card,
              selected && 'choice-selected',
              locked && !selected && styles.dim,
            ]
              .filter(Boolean)
              .join(' ')}
            style={
              {
                '--choice': `var(--choice-${LETTERS[index % LETTERS.length]})`,
              } as React.CSSProperties
            }
          >
            {/* Nút phóng to không lồng được trong nút chọn: nút chọn phủ kín thẻ, nằm dưới. */}
            <button
              type="button"
              className={styles.hit}
              aria-pressed={selected}
              aria-label={[
                letter,
                text,
                image?.alt || (text ? '' : t('zoomTitle')),
              ]
                .filter(Boolean)
                .join('. ')}
              disabled={locked}
              onClick={() => onPick(index)}
            />
            <span className={styles.head}>
              <Key
                letter={LETTERS[index % LETTERS.length]}
                label={letter}
                size={32}
              />
              <span style={{ flex: 1 }} />
              {selected && (
                <span className={styles.mark}>
                  <Ic i={locked ? Lock : Check} size={20} />
                </span>
              )}
              {image && (
                <ZoomButton
                  image={image}
                  title={t('optionTitle', { letter, n: questionNumber })}
                  label={t('zoomOption', { letter })}
                  className={styles.zoom}
                />
              )}
            </span>
            {image && (
              <span className={styles.paper}>
                <OptionPicture image={image} alt="" />
              </span>
            )}
            {text && (
              <span className={styles.text} aria-hidden="true">
                {text}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
