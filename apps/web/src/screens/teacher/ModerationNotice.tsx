'use client';

import type { QuizDetail } from '@aquora/contracts';
import { Notice } from '../../ui';
import { useT } from '../../lib/i18n';
import { moderation } from '../../lib/i18n/messages/moderation';

/**
 * Trạng thái kiểm duyệt cho chủ quiz (F53, RB-99): đang chờ duyệt, bản sửa đang chờ, hoặc bị từ chối kèm lý do.
 * Không có gì để báo thì không vẽ.
 */
export function ModerationNotice({ quiz }: { quiz: QuizDetail }) {
  const t = useT(moderation);
  const m = quiz.moderation;
  if (quiz.visibility === 'PENDING_REVIEW')
    return (
      <Notice tone="info" title={t('pending.title')}>
        {t('pending.text')}
      </Notice>
    );
  if (quiz.visibility === 'PUBLIC' && m?.status === 'PENDING')
    return (
      <Notice tone="info" title={t('revisionPending.title')}>
        {t('revisionPending.text')}
      </Notice>
    );
  if (quiz.visibility === 'PRIVATE' && m?.status === 'REJECTED')
    return (
      <Notice tone="warning" title={t('rejected.title')}>
        {t('rejected.text', { reason: m.rejectedReason ?? '' })}
      </Notice>
    );
  return null;
}
