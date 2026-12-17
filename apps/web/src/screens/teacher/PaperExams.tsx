'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type {
  PaperExamStatus,
  PaperSheetLayout,
  QuizSummary,
} from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  SelectField,
  SkelTable,
  Switch,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import { quizApi } from './quizApi';
import { createPaperExam, LAYOUT_CAPACITY, listPaperExams } from './paperApi';
import { common, tr, useT } from '@classail/web-core/i18n';
import { fPaper } from '@/lib/i18n/messages/f-paper';

/** Màu nhãn trạng thái; chữ lấy từ fPaper `status.<trạng thái>`. */
export const PAPER_EXAM_STATUS: Record<PaperExamStatus, { bg: string }> = {
  DRAFT: { bg: 'var(--neutral-bg)' },
  SCANNING: { bg: 'var(--info-bg)' },
  PUBLISHED: { bg: 'var(--success-bg)' },
};

export const VERSION_OPTIONS = [
  { value: '1', label: 'versionOption.v1' },
  { value: '2', label: 'versionOption.v2' },
  { value: '3', label: 'versionOption.v3' },
  { value: '4', label: 'versionOption.v4' },
] as const;

/**
 * Danh sách bài kiểm tra giấy của một lớp (F21, BR-TEA-10, RB-47, RB-48).
 * Giảng viên tạo bài từ quiz, chọn bố cục phiếu (20, 40 hoặc 60 câu), 1 đến 4 mã đề.
 */
export default function PaperExams() {
  const { classId = '' } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const t = useT(fPaper);
  const tc = useT(common);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Form state
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [title, setTitle] = useState('');
  const [layout, setLayout] = useState<PaperSheetLayout>('Q20');
  const [versionCount, setVersionCount] = useState(1);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);

  const q = useApiQuery(
    ['paper-exams', classId],
    () => listPaperExams(classId),
    {
      isEmpty: (d) => d.data.length === 0,
    },
  );

  const openCreateDialog = async () => {
    setDialogOpen(true);
    setQuizzesLoading(true);
    try {
      const list = await quizApi.list();
      const published = list.filter((x) => x.status === 'PUBLISHED');
      setQuizzes(published);
      if (published.length > 0) {
        setSelectedQuizId(published[0].id);
        setTitle(published[0].title);
      }
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'create.quizzesLoadFailed')), 'danger');
    } finally {
      setQuizzesLoading(false);
    }
  };

  const onSelectQuiz = (quizId: string) => {
    setSelectedQuizId(quizId);
    const found = quizzes.find((x) => x.id === quizId);
    if (found) {
      setTitle(found.title);
    }
  };

  const handleCreate = async () => {
    if (!selectedQuizId || busy) return;
    setBusy(true);
    try {
      const exam = await createPaperExam({
        classId,
        quizId: selectedQuizId,
        title: title.trim() || undefined,
        layout,
        versionCount,
        shuffleQuestions,
        shuffleOptions,
      });
      toast(tr(fPaper, 'create.created'), 'success');
      setDialogOpen(false);
      navigate(P.paperExam(exam.id));
    } catch (e) {
      toast(errorMessage(e, tr(fPaper, 'create.failed')), 'danger');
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
        <Button
          icon={Plus}
          onClick={() => void openCreateDialog()}
          disabled={busy}
        >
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
              t('list.headVersions'),
              t('list.headSheets'),
            ]}
            rows={3}
          />
        }
        error={{ title: t('list.loadFailed') }}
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
                    {t('list.summary', {
                      layout: e.layout,
                      capacity: LAYOUT_CAPACITY[e.layout],
                      questions: e.questionCount,
                      versions: e.versionCount,
                    })}
                    {e.sheetCount > 0
                      ? ` · ${t('list.submitted', { count: e.sheetCount })}`
                      : ''}
                    {e.needsReviewCount > 0
                      ? ` · ${t('list.needsReview', { count: e.needsReviewCount })}`
                      : ''}
                  </p>
                </div>
                <Badge bg={PAPER_EXAM_STATUS[e.status].bg}>
                  {t(`status.${e.status}`)}
                </Badge>
                <Button variant="secondary" to={P.paperExam(e.id)}>
                  {tc('action.open')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </Gate>

      {dialogOpen && (
        <Dialog
          title={t('create.title')}
          width={560}
          onClose={() => setDialogOpen(false)}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => setDialogOpen(false)}
                disabled={busy}
              >
                {tc('action.cancel')}
              </Button>
              <Button
                onClick={() => void handleCreate()}
                disabled={busy || quizzesLoading || quizzes.length === 0}
              >
                {t('create.submit')}
              </Button>
            </>
          }
        >
          {quizzesLoading ? (
            <p className="muted">{t('create.loadingQuizzes')}</p>
          ) : quizzes.length === 0 ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <p>{t('create.noQuizzes')}</p>
              <Button to={P.quizzes} variant="secondary">
                {t('create.toLibrary')}
              </Button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              <SelectField
                label={t('create.quiz')}
                value={selectedQuizId}
                onChange={(e) => onSelectQuiz(e.target.value)}
                options={quizzes.map((qz) => ({
                  value: qz.id,
                  label: t('create.quizOption', {
                    title: qz.title,
                    count: qz.questionCount,
                  }),
                }))}
              />

              <TextField
                label={t('create.name')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('create.namePlaceholder')}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 12,
                }}
              >
                <SelectField
                  label={t('create.layout')}
                  value={layout}
                  onChange={(e) =>
                    setLayout(e.target.value as PaperSheetLayout)
                  }
                  options={(['Q20', 'Q40', 'Q60'] as const).map((v) => ({
                    value: v,
                    label: t('create.layoutOption', {
                      layout: v,
                      count: LAYOUT_CAPACITY[v],
                    }),
                  }))}
                />

                <SelectField
                  label={t('create.versions')}
                  value={String(versionCount)}
                  onChange={(e) => setVersionCount(Number(e.target.value))}
                  options={VERSION_OPTIONS.map((o) => ({
                    value: o.value,
                    label: t(o.label),
                  }))}
                />
              </div>

              <div style={{ display: 'grid', gap: 8 }}>
                <Switch
                  checked={shuffleQuestions}
                  onChange={setShuffleQuestions}
                  label={t('create.shuffleQuestions')}
                />
                <Switch
                  checked={shuffleOptions}
                  onChange={setShuffleOptions}
                  label={t('create.shuffleOptions')}
                />
              </div>

              <p className="sm muted">{t('create.note')}</p>
            </div>
          )}
        </Dialog>
      )}
    </TeacherShell>
  );
}
