'use client';

import type { MyGradesView } from '@aquora/contracts';
import { GraduationCap } from 'lucide-react';
import { LearnerShell } from '../../shells';
import { api } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import { useMe } from '../../lib/session';
import { Card, EmptyState, ErrorState, SkelCards } from '../../ui';
import { activityLabel } from '../../lib/gradebook';

/** S-12 Điểm đã công bố của chính người học, nhóm theo lớp (RB-60). */
export default function MyGrades() {
  const me = useMe();
  const q = useApiQuery(
    ['my-grades', me?.id],
    () => api<MyGradesView>('/me/grades'),
    { enabled: !!me, isEmpty: (d) => d.classes.length === 0 },
  );
  return (
    <LearnerShell title="Điểm của tôi" active="Điểm của tôi">
      {q.state === 'loading' ? (
        <SkelCards n={3} />
      ) : q.state === 'error' ? (
        <ErrorState title="Không tải được điểm" onRetry={q.retry} />
      ) : q.state === 'empty' ? (
        <EmptyState
          icon={GraduationCap}
          title="Chưa có lớp đang học"
          text="Vào lớp để theo dõi điểm đã công bố của bạn."
        />
      ) : (
        q.data?.classes.map((c) => (
          <Card key={c.classId} style={{ padding: 20 }}>
            <h2 className="h3">{c.className}</h2>
            {c.subjectCode && (
              <p className="sm muted">Mã môn: {c.subjectCode}</p>
            )}
            <p style={{ margin: '12px 0' }}>
              Trung bình (thang 10):{' '}
              <strong>{c.average10 ?? 'Chưa có điểm'}</strong>
            </p>
            {c.columns.length === 0 ? (
              <p className="muted">Lớp chưa có điểm đã công bố.</p>
            ) : (
              <div
                style={{ minWidth: 0 }}
                role="region"
                aria-label={`Điểm của tôi tại ${c.className}`}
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
                              'vi-VN',
                            )}
                          </p>
                          <p className="sm muted">
                            {cell
                              ? `${cell.correctCount}/${col.questionCount} câu đúng`
                              : 'Chưa tham gia'}
                          </p>
                        </div>
                        <div style={{ flexShrink: 0, textAlign: 'right' }}>
                          <strong className="h2">{cell?.grade10 ?? '—'}</strong>
                          <div className="cap muted">thang 10</div>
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
