'use client';

import { useParams } from '@classail/web-core/router';
import { Card, ErrorState, SkelCards } from '@classail/ui';
import { PageShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { formatPoints, getMyEssayResult } from '../teacher/essayApi';
import { useT } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import { P } from '../../routes';
import { useIsMobile } from '../../lib/useIsMobile';

/**
 * Điểm và nhận xét bài tự luận của tôi (F30, BRD v0.9 RB-78, AC-27): chỉ điểm giảng viên đã duyệt, không có độ tin
 * cậy hay điểm AI gợi ý. Mở từ trang điểm của tôi (cột bài tự luận). Điện thoại (dưới 768px): điểm thang 10 cỡ lớn ở
 * đầu, từng câu xếp dọc, điểm từng tiêu chí in đậm, nhận xét nằm trong ô nền nhạt.
 */
export function MyEssayResult() {
  const { examId = '' } = useParams<{ examId: string }>();
  const t = useT(cLearner);
  const mobile = useIsMobile(768);
  const q = useApiQuery(['my-essay-result', examId], () =>
    getMyEssayResult(examId),
  );

  const crumb = { label: t('grades.title'), to: P.myGrades };

  if (q.state === 'loading')
    return (
      <PageShell title={t('essay.title')} crumb={crumb} width={760}>
        <SkelCards n={2} />
      </PageShell>
    );
  if (q.state === 'error' || !q.data)
    return (
      <PageShell title={t('essay.title')} crumb={crumb} width={760}>
        <ErrorState
          title={t('essay.errorTitle')}
          text={q.error?.message}
          onRetry={q.retry}
        />
      </PageShell>
    );

  const r = q.data;
  return (
    <PageShell
      title={t('essay.title')}
      name={r.title}
      crumb={crumb}
      width={760}
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <Card style={{ padding: 20, display: 'grid', gap: 4 }}>
          <span className="sm muted">{r.className}</span>
          <strong className={mobile ? 'display' : 'h1'}>
            {formatPoints(r.grade10)}
          </strong>
          <span className={mobile ? 'sm muted' : 'sm'}>
            {t('essay.total', {
              points: formatPoints(r.points),
              max: formatPoints(r.totalPoints),
            })}
          </span>
        </Card>
        {r.questions.map((x) => (
          <Card key={x.index} style={{ padding: 20, display: 'grid', gap: 8 }}>
            <h2 className="h3">
              {t('essay.question', {
                n: x.index + 1,
                points: formatPoints(x.points),
                max: formatPoints(x.maxPoints),
              })}
            </h2>
            <p className="sm muted">{x.text}</p>
            <ul
              style={{
                display: 'grid',
                gap: mobile ? 6 : 4,
                paddingLeft: mobile ? 20 : 18,
                listStyle: mobile ? 'disc' : undefined,
              }}
            >
              {x.rubric.map((c, i) =>
                mobile ? (
                  <li key={i}>
                    {c.description}:{' '}
                    <strong className="num">
                      {formatPoints(c.awarded)}/{formatPoints(c.points)}
                    </strong>
                  </li>
                ) : (
                  <li key={i} className="sm">
                    {c.description}: {formatPoints(c.awarded)}/
                    {formatPoints(c.points)}
                  </li>
                ),
              )}
            </ul>
            {x.comment && (
              <p
                className="sm"
                style={
                  mobile
                    ? {
                        whiteSpace: 'pre-wrap',
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'var(--muted)',
                      }
                    : { whiteSpace: 'pre-wrap' }
                }
              >
                <strong>{t('essay.comment')}</strong> {x.comment}
              </p>
            )}
          </Card>
        ))}
      </div>
    </PageShell>
  );
}
