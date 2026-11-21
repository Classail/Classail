'use client';

import { useParams } from '@/lib/router';
import { Card, ErrorState, SkelCards } from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { formatPoints, getMyEssayResult } from '../teacher/essayApi';

/**
 * Điểm và nhận xét bài tự luận của tôi (F30, BRD v0.9 RB-78, AC-27): chỉ điểm giảng viên đã duyệt, không có độ tin
 * cậy hay điểm AI gợi ý. Mở từ trang điểm của tôi (cột bài tự luận).
 */
export function MyEssayResult() {
  const { examId = '' } = useParams<{ examId: string }>();
  const q = useApiQuery(['my-essay-result', examId], () =>
    getMyEssayResult(examId),
  );

  if (q.state === 'loading')
    return (
      <LearnerShell title="Bài tự luận" active="Lịch sử">
        <SkelCards n={2} />
      </LearnerShell>
    );
  if (q.state === 'error' || !q.data)
    return (
      <LearnerShell title="Bài tự luận" active="Lịch sử">
        <ErrorState
          title="Chưa xem được điểm bài này"
          text={q.error?.message}
          onRetry={q.retry}
        />
      </LearnerShell>
    );

  const r = q.data;
  return (
    <LearnerShell title={r.title} active="Lịch sử">
      <div style={{ display: 'grid', gap: 16 }}>
        <Card style={{ padding: 20, display: 'grid', gap: 4 }}>
          <span className="sm muted">{r.className}</span>
          <strong className="h1">{formatPoints(r.grade10)}</strong>
          <span className="sm">
            thang 10 · {formatPoints(r.points)}/{formatPoints(r.totalPoints)}{' '}
            điểm
          </span>
        </Card>
        {r.questions.map((x) => (
          <Card key={x.index} style={{ padding: 20, display: 'grid', gap: 8 }}>
            <h2 className="h3">
              Câu {x.index + 1} · {formatPoints(x.points)}/
              {formatPoints(x.maxPoints)} điểm
            </h2>
            <p className="sm muted">{x.text}</p>
            <ul style={{ display: 'grid', gap: 4, paddingLeft: 18 }}>
              {x.rubric.map((c, i) => (
                <li key={i} className="sm">
                  {c.description}: {formatPoints(c.awarded)}/
                  {formatPoints(c.points)}
                </li>
              ))}
            </ul>
            {x.comment && (
              <p className="sm" style={{ whiteSpace: 'pre-wrap' }}>
                <strong>Nhận xét:</strong> {x.comment}
              </p>
            )}
          </Card>
        ))}
      </div>
    </LearnerShell>
  );
}
