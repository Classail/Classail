'use client';

import { useEffect, useState } from 'react';
import { ClipboardCheck, Download, Lock, Plus, Trash2 } from 'lucide-react';
import {
  ESSAY_LIMITS,
  type EssayExamDetail,
  type EssayQuestionInput,
} from '@classail/contracts';
import { useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  Dialog,
  ErrorState,
  Notice,
  SkelCards,
  Switch,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage, fieldErrors } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import {
  blankQuestion,
  downloadEssaySheets,
  formatPoints,
  getEssayExam,
  lockEssayExam,
  rubricTotal,
  updateEssayExam,
} from './essayApi';
import { ESSAY_STATUS } from './EssayExams';
import { common, tr, useT } from '@classail/web-core/i18n';
import { fEssay } from '@/lib/i18n/messages/f-essay';

/**
 * Soạn bài tự luận và rubric (F28, BRD v0.9 BR-TEA-15, RB-75, RB-76). Điểm tối đa của câu là tổng điểm các tiêu chí.
 * Khi NHÁP sửa được mọi thứ; sau khi chốt đề chỉ sửa tên, rubric và đáp án mẫu (điểm tối đa giữ nguyên vì phiếu đã in).
 */
export default function EssayExamEditor() {
  const { examId = '' } = useParams<{ examId: string }>();
  const t = useT(fEssay);
  const tc = useT(common);
  const q = useApiQuery(['essay-exam', examId], () => getEssayExam(examId));
  const [title, setTitle] = useState('');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [questions, setQuestions] = useState<EssayQuestionInput[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = (exam: EssayExamDetail) => {
    setTitle(exam.title);
    setAiEnabled(exam.aiEnabled);
    setQuestions(
      exam.questions.map((x) => ({
        text: x.text,
        maxPoints: x.maxPoints,
        sampleAnswer: x.sampleAnswer,
        rubric: x.rubric.map((c) => ({ ...c })),
        answerLines: x.answerLines,
      })),
    );
    setDirty(false);
    setErrors({});
  };
  useEffect(() => {
    if (q.data) load(q.data);
  }, [q.data]);

  if (q.state === 'loading')
    return (
      <TeacherShell active="classes" title={t('editor.shellTitle')}>
        <SkelCards n={3} />
      </TeacherShell>
    );
  if (q.state === 'error' || !q.data)
    return (
      <TeacherShell active="classes" title={t('editor.shellTitle')}>
        <ErrorState title={t('loadFailed')} onRetry={q.retry} />
      </TeacherShell>
    );

  const exam = q.data;
  const draft = exam.status === 'DRAFT';
  const published = exam.status === 'PUBLISHED';

  const change = (i: number, patch: Partial<EssayQuestionInput>) => {
    setQuestions((prev) =>
      prev.map((x, j) => {
        if (j !== i) return x;
        const next = { ...x, ...patch };
        // Khi nháp, điểm tối đa đi theo tổng điểm tiêu chí; sau khi chốt thì giữ nguyên (RB-75).
        return draft ? { ...next, maxPoints: rubricTotal(next) } : next;
      }),
    );
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      const updated = await updateEssayExam(exam.id, {
        title,
        aiEnabled,
        questions,
      });
      q.setData(updated);
      toast(tr(fEssay, 'editor.saved'));
    } catch (e) {
      setErrors(fieldErrors(e));
      toast(errorMessage(e, tr(fEssay, 'editor.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const lock = async () => {
    setBusy(true);
    try {
      q.setData(await lockEssayExam(exam.id));
      setConfirmLock(false);
      toast(tr(fEssay, 'editor.locked'));
    } catch (e) {
      toast(errorMessage(e, tr(fEssay, 'editor.lockFailed')));
    } finally {
      setBusy(false);
    }
  };

  const download = async (kind: 'sheet' | 'roster-sheets') => {
    try {
      await downloadEssaySheets(exam.id, kind);
    } catch (e) {
      toast(errorMessage(e, tr(fEssay, 'editor.downloadFailed')));
    }
  };

  const total = questions.reduce((s, x) => s + x.maxPoints, 0);

  return (
    <TeacherShell
      active="classes"
      title={exam.title}
      sub={`${exam.className} · ${t('summary', {
        questions: questions.length,
        points: formatPoints(total),
        pages: exam.pageCount,
      })}`}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="ghost" to={P.essayExams(exam.classId)}>
            {t('editor.backToList')}
          </Button>
          <Button
            variant="secondary"
            icon={Download}
            onClick={() => void download('sheet')}
          >
            {t('editor.blankSheet')}
          </Button>
          <Button
            variant="secondary"
            icon={Download}
            onClick={() => void download('roster-sheets')}
          >
            {t('editor.rosterSheet')}
          </Button>
          {!draft && (
            <Button
              variant="secondary"
              icon={ClipboardCheck}
              to={P.essayReview(exam.id)}
            >
              {t('editor.scripts')}
            </Button>
          )}
          {draft && (
            <Button
              variant="secondary"
              icon={Lock}
              onClick={() => setConfirmLock(true)}
              disabled={dirty || busy}
            >
              {t('editor.lock')}
            </Button>
          )}
          {!published && (
            <Button onClick={() => void save()} disabled={!dirty || busy}>
              {tc('action.save')}
            </Button>
          )}
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Badge bg={ESSAY_STATUS[exam.status].bg}>
            {t(`status.${exam.status}`)}
          </Badge>
          {dirty && <span className="sm muted">{t('editor.unsaved')}</span>}
        </div>
        {!draft && !published && (
          <Notice tone="info" title={t('editor.lockedTitle')}>
            {t('editor.lockedText')}
          </Notice>
        )}
        <Card style={{ padding: 20, display: 'grid', gap: 12 }}>
          <TextField
            label={t('editor.name')}
            value={title}
            maxLength={ESSAY_LIMITS.titleMaxLength}
            disabled={published}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
          />
          <Switch
            checked={aiEnabled}
            onChange={(v) => {
              setAiEnabled(v);
              setDirty(true);
            }}
            label={t('editor.aiEnabled')}
          />
        </Card>

        {questions.map((x, i) => {
          const sum = rubricTotal(x);
          const mismatch = Math.abs(sum - x.maxPoints) > 1e-9;
          return (
            <Card key={i} style={{ padding: 20, display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 className="h3" style={{ flex: 1 }}>
                  {t('editor.questionHeading', {
                    n: i + 1,
                    points: formatPoints(x.maxPoints),
                  })}
                </h2>
                {draft && questions.length > ESSAY_LIMITS.questions.min && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() => {
                      setQuestions((prev) => prev.filter((_, j) => j !== i));
                      setDirty(true);
                    }}
                  >
                    {t('editor.removeQuestion')}
                  </Button>
                )}
              </div>
              <TextArea
                label={t('editor.questionText')}
                value={x.text}
                rows={3}
                disabled={!draft}
                maxLength={ESSAY_LIMITS.questionTextMaxLength}
                error={errors[`questions[${i}].text`]}
                onChange={(e) => change(i, { text: e.target.value })}
              />
              <TextArea
                label={t('editor.sampleAnswer')}
                value={x.sampleAnswer}
                rows={3}
                disabled={published}
                maxLength={ESSAY_LIMITS.sampleAnswerMaxLength}
                onChange={(e) => change(i, { sampleAnswer: e.target.value })}
              />
              <TextField
                label={t('editor.answerLines')}
                type="number"
                min={ESSAY_LIMITS.answerLines.min}
                max={ESSAY_LIMITS.answerLines.max}
                value={x.answerLines}
                disabled={!draft}
                hint={t('editor.answerLinesHint', {
                  min: ESSAY_LIMITS.answerLines.min,
                  max: ESSAY_LIMITS.answerLines.max,
                })}
                onChange={(e) =>
                  change(i, { answerLines: Number(e.target.value) })
                }
              />
              <div style={{ display: 'grid', gap: 8 }}>
                <span className="label">{t('editor.rubric')}</span>
                {x.rubric.map((c, k) => (
                  <div
                    key={k}
                    style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}
                  >
                    <TextField
                      label={t('editor.criterion', { n: k + 1 })}
                      value={c.description}
                      className="flex-1"
                      disabled={published}
                      maxLength={ESSAY_LIMITS.criterionMaxLength}
                      error={errors[`questions[${i}].rubric[${k}].description`]}
                      onChange={(e) =>
                        change(i, {
                          rubric: x.rubric.map((r, m) =>
                            m === k ? { ...r, description: e.target.value } : r,
                          ),
                        })
                      }
                    />
                    <TextField
                      label={t('editor.points')}
                      type="number"
                      step={ESSAY_LIMITS.pointsStep}
                      min={0}
                      value={c.points}
                      disabled={published}
                      style={{ width: 96 }}
                      error={errors[`questions[${i}].rubric[${k}].points`]}
                      onChange={(e) =>
                        change(i, {
                          rubric: x.rubric.map((r, m) =>
                            m === k
                              ? { ...r, points: Number(e.target.value) }
                              : r,
                          ),
                        })
                      }
                    />
                    {!published &&
                      x.rubric.length > ESSAY_LIMITS.criteria.min && (
                        <Button
                          variant="ghost"
                          iconOnly
                          icon={Trash2}
                          aria-label={t('editor.removeCriterion', { n: k + 1 })}
                          onClick={() =>
                            change(i, {
                              rubric: x.rubric.filter((_, m) => m !== k),
                            })
                          }
                        />
                      )}
                  </div>
                ))}
                {!published && x.rubric.length < ESSAY_LIMITS.criteria.max && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Plus}
                    onClick={() =>
                      change(i, {
                        rubric: [
                          ...x.rubric,
                          { description: '', points: 0.25 },
                        ],
                      })
                    }
                  >
                    {t('editor.addCriterion')}
                  </Button>
                )}
                {(mismatch || errors[`questions[${i}].rubric`]) && (
                  <Notice tone="warning" title={t('editor.mismatchTitle')}>
                    {errors[`questions[${i}].rubric`] ??
                      t('editor.mismatch', {
                        sum: formatPoints(sum),
                        max: formatPoints(x.maxPoints),
                      })}
                  </Notice>
                )}
              </div>
            </Card>
          );
        })}

        {draft && questions.length < ESSAY_LIMITS.questions.max && (
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => {
              setQuestions((prev) => [...prev, blankQuestion()]);
              setDirty(true);
            }}
          >
            {t('editor.addQuestion')}
          </Button>
        )}
      </div>

      {confirmLock && (
        <Dialog
          title={t('editor.lockTitle')}
          onClose={() => setConfirmLock(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirmLock(false)}>
                {tc('action.cancel')}
              </Button>
              <Button onClick={() => void lock()} disabled={busy}>
                {t('editor.lock')}
              </Button>
            </>
          }
        >
          <p>{t('editor.lockText')}</p>
        </Dialog>
      )}
    </TeacherShell>
  );
}
