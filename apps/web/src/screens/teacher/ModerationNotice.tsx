'use client';

import type { QuizDetail, QuizSummary } from '@classail/contracts';
import { Notice } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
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
        {t('rejected.text', {
          // Câu mẫu tự thêm dấu chấm sau lý do; bỏ dấu chấm cuối của lý do để không thành "..".
          reason: (m.rejectedReason ?? '').replace(/[.\s]+$/, ''),
        })}
      </Notice>
    );
  return null;
}

/** Nhãn "Bị từ chối công khai" ở thư viện quiz (T-01, RB-99); quiz không bị từ chối thì không vẽ. */
export function RejectedBadge({
  quiz,
}: {
  quiz: Pick<QuizSummary, 'rejectedReason'>;
}) {
  const t = useT(moderation);
  if (quiz.rejectedReason === null) return null;
  return <span className="badge tone-danger">{t('rejectedBadge')}</span>;
}

/** Lý do từ chối công khai, rút gọn hai dòng ở thẻ quiz; rê chuột xem đủ. */
export function RejectedReason({
  quiz,
}: {
  quiz: Pick<QuizSummary, 'rejectedReason'>;
}) {
  const t = useT(moderation);
  if (quiz.rejectedReason === null) return null;
  const text = t('rejectedReason', { reason: quiz.rejectedReason });
  return (
    <span
      className="sm"
      title={text}
      style={{
        color: 'var(--danger)',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        overflowWrap: 'anywhere',
      }}
    >
      {text}
    </span>
  );
}
