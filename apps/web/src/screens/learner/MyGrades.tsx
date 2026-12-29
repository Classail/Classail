'use client';

import type { MyGradesView } from '@classail/contracts';
import { Award } from 'lucide-react';
import { PageShell } from '../../shells';
import { api } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useMe } from '@classail/web-core/session';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IllCalculator,
  SkelCards,
} from '@classail/ui';
import { activityLabel } from '../../lib/gradebook';
import { useIsMobile } from '../../lib/useIsMobile';
import { P } from '../../routes';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';

/**
 * S-12 Điểm đã công bố của chính người học, nhóm theo lớp (RB-60). Điện thoại (dưới 768px): mỗi hoạt động một dòng,
 * loại và ngày công bố chung một dòng, điểm bên phải; chưa vào lớp nào thì có nút Vào lớp bằng mã.
 */
export default function MyGrades() {
  const me = useMe();
  const t = useT(cLearner);
  const localeTag = useLocaleTag();
  const mobile = useIsMobile(768);
  const q = useApiQuery(
    ['my-grades', me?.id],
    () => api<MyGradesView>('/me/grades'),
    { enabled: !!me, isEmpty: (d) => d.classes.length === 0 },
  );
  const empty = (
    <EmptyState
      illustration={<IllCalculator size={104} />}
      icon={Award}
      title={t('grades.emptyTitle')}
      text={t('grades.emptyText')}
      action={
        mobile ? (
          <Button variant="secondary" to={P.joinClass()}>
            {t('common.joinByCode')}
          </Button>
        ) : undefined
      }
    />
  );
  return (
    <PageShell title={t('grades.title')} parent="home" width={760}>
      {q.state === 'loading' ? (
        <SkelCards n={3} />
      ) : q.state === 'error' ? (
        <ErrorState title={t('grades.errorTitle')} onRetry={q.retry} />
      ) : q.state === 'empty' ? (
        mobile ? (
          <Card>{empty}</Card>
        ) : (
          empty
        )
      ) : (
        q.data?.classes.map((c) => (
          <Card key={c.classId} style={{ padding: 20 }}>
            <h2 className="h3" style={mobile ? { fontSize: 17 } : undefined}>
              {c.className}
            </h2>
            {c.subjectCode && (
              <p className="sm muted">
                {t('grades.courseCode', { code: c.subjectCode })}
              </p>
            )}
            {mobile ? (
              <p
                style={{
                  margin: '12px 0',
                  display: 'flex',
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <span className="sm muted">{t('grades.average')}</span>
                {c.average10 !== null ? (
                  <strong
                    className="num"
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 28,
                      lineHeight: '34px',
                    }}
                  >
                    {c.average10}
                  </strong>
                ) : (
                  <strong>{t('grades.noGrade')}</strong>
                )}
              </p>
            ) : (
              <p style={{ margin: '12px 0' }}>
                {t('grades.average')}{' '}
                <strong>{c.average10 ?? t('grades.noGrade')}</strong>
              </p>
            )}
            {c.columns.length === 0 ? (
              <p className="muted">{t('grades.noPublished')}</p>
            ) : (
              <div
                style={{ minWidth: 0 }}
                role="region"
                aria-label={t('grades.regionLabel', { name: c.className })}
                tabIndex={0}
              >
                <ul
                  style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
                >
                  {c.columns.map((col, i) => {
                    const cell = c.cells[i];
                    return (
                      <li
                        key={col.activityId}
                        style={{
                          display: 'flex',
                          gap: 12,
                          justifyContent: 'space-between',
                          borderTop: '1px solid var(--border)',
                          paddingTop: 12,
                        }}
                      >
                        <div
                          style={{
                            minWidth: 0,
                            flex: '1 1 0',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          <h3
                            className="sm"
                            style={
                              mobile
                                ? {
                                    fontSize: 16,
                                    lineHeight: '24px',
                                    fontWeight: 600,
                                  }
                                : undefined
                            }
                          >
                            {col.title}
                          </h3>
                          {mobile ? (
                            <p className="sm muted">
                              {activityLabel[col.type]} ·{' '}
                              {t('grades.publishedOn', {
                                date: new Date(
                                  col.publishedAt,
                                ).toLocaleDateString(localeTag),
                              })}
                            </p>
                          ) : (
                            <p className="cap muted">
                              {activityLabel[col.type]}
                              <br />
                              {new Date(col.publishedAt).toLocaleDateString(
                                localeTag,
                              )}
                            </p>
                          )}
                          <p className="sm muted">
                            {cell
                              ? t('grades.correctOf', {
                                  correct: cell.correctCount,
                                  total: col.questionCount,
                                })
                              : t('grades.notJoined')}
                          </p>
                        </div>
                        <div style={{ flexShrink: 0, textAlign: 'right' }}>
                          <strong
                            className="h2"
                            style={
                              mobile
                                ? { fontSize: 24, lineHeight: '30px' }
                                : undefined
                            }
                          >
                            {cell?.grade10 ?? '—'}
                          </strong>
                          <div className="cap muted">{t('grades.scale10')}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>
        ))
      )}
    </PageShell>
  );
}
