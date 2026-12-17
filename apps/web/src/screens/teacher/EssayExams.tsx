'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { EssayExamStatus } from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SkelTable,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import {
  blankQuestion,
  createEssayExam,
  formatPoints,
  listEssayExams,
} from './essayApi';
import { common, tr, useT } from '@classail/web-core/i18n';
import { fEssay } from '@/lib/i18n/messages/f-essay';

/** Màu nhãn trạng thái; chữ lấy từ fEssay `status.<trạng thái>`. */
export const ESSAY_STATUS: Record<EssayExamStatus, { bg: string }> = {
  DRAFT: { bg: 'var(--neutral-bg)' },
  COLLECTING: { bg: 'var(--info-bg)' },
  PUBLISHED: { bg: 'var(--success-bg)' },
};

/** Bài tự luận trên giấy của một lớp (F28, BR-TEA-15): danh sách và tạo bài mới. */
export default function EssayExams() {
  const { classId = '' } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const t = useT(fEssay);
  const tc = useT(common);
  const [busy, setBusy] = useState(false);
  const q = useApiQuery(
    ['essay-exams', classId],
    () => listEssayExams(classId),
    {
      isEmpty: (d) => d.data.length === 0,
    },
  );

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const exam = await createEssayExam({
        classId,
        title: tr(fEssay, 'list.newTitle'),
        questions: [
          {
            ...blankQuestion(),
            text: tr(fEssay, 'list.newQuestion'),
            rubric: [
              { description: tr(fEssay, 'list.newCriterion'), points: 1 },
            ],
          },
        ],
      });
      navigate(P.essayExam(exam.id));
    } catch (e) {
      toast(errorMessage(e, tr(fEssay, 'list.createFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="classes"
      title={t('list.title')}
      sub={t('list.sub')}
      actions={
        <Button icon={Plus} onClick={() => void create()} disabled={busy}>
          {t('list.create')}
        </Button>
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        apiError={q.error}
        loading={
          <SkelTable
            heads={[
              t('list.headName'),
              t('list.headStatus'),
              t('list.headQuestions'),
              t('list.headPages'),
            ]}
            rows={3}
          />
        }
        error={{ title: t('loadFailed') }}
        empty={
          <EmptyState title={t('list.emptyTitle')} text={t('list.emptyText')} />
        }
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {q.data?.data.map((e) => (
            <Card key={e.id} style={{ padding: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 className="h3">{e.title}</h2>
                  <p className="sm muted">
                    {t('summary', {
                      questions: e.questionCount,
                      points: formatPoints(e.totalPoints),
                      pages: e.pageCount,
                    })}
                    {e.scriptCount
                      ? ` · ${t('list.scriptCount', { count: e.scriptCount })}`
                      : ''}
                  </p>
                </div>
                <Badge bg={ESSAY_STATUS[e.status].bg}>
                  {t(`status.${e.status}`)}
                </Badge>
                <Button variant="secondary" to={P.essayExam(e.id)}>
                  {tc('action.open')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </Gate>
    </TeacherShell>
  );
}
