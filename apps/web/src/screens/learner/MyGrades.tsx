'use client';

import type { MyGradesView } from '@aquora/contracts';
import { GraduationCap } from 'lucide-react';
import { LearnerShell } from '../../shells';
import { api } from '@aquora/web-core/api';
import { useApiQuery } from '@aquora/web-core/query';
import { useMe } from '@aquora/web-core/session';
import {
  Card,
  EmptyState,
  ErrorState,
  IllCalculator,
  SkelCards,
} from '@aquora/ui';
import { activityLabel } from '../../lib/gradebook';
import { useLocaleTag, useT } from '@aquora/web-core/i18n';
import { cLearner } from '../../lib/i18n/messages/c-learner';

/** S-12 Điểm đã công bố của chính người học, nhóm theo lớp (RB-60). */
export default function MyGrades() {
  const me = useMe();
  const t = useT(cLearner);
  const localeTag = useLocaleTag();
  const q = useApiQuery(
    ['my-grades', me?.id],
    () => api<MyGradesView>('/me/grades'),
    { enabled: !!me, isEmpty: (d) => d.classes.length === 0 },
  );
  return (
    <LearnerShell title={t('grades.title')} active="grades">
      {q.state === 'loading' ? (
        <SkelCards n={3} />
      ) : q.state === 'error' ? (
        <ErrorState title={t('grades.errorTitle')} onRetry={q.retry} />
      ) : q.state === 'empty' ? (
        <EmptyState
          illustration={<IllCalculator size={104} />}
          icon={GraduationCap}
          title={t('grades.emptyTitle')}
          text={t('grades.emptyText')}
        />
      ) : (
        q.data?.classes.map((c) => (
          <Card key={c.classId} style={{ padding: 20 }}>
            <h2 className="h3">{c.className}</h2>
            {c.subjectCode && (
              <p className="sm muted">
                {t('grades.courseCode', { code: c.subjectCode })}
              </p>
            )}
            <p style={{ margin: '12px 0' }}>
              {t('grades.average')}{' '}
              <strong>{c.average10 ?? t('grades.noGrade')}</strong>
            </p>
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
                          <h3 className="sm">{col.title}</h3>
                          <p className="cap muted">
                            {activityLabel[col.type]}
                            <br />
                            {new Date(col.publishedAt).toLocaleDateString(
                              localeTag,
                            )}
                          </p>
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
                          <strong className="h2">{cell?.grade10 ?? '—'}</strong>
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
    </LearnerShell>
  );
}
