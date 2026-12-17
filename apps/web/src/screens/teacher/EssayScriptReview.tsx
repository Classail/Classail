'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Save, TriangleAlert } from 'lucide-react';
import {
  ESSAY_LIMITS,
  incompleteScoreRows,
  type EssayExamDetail,
  type EssayManualReason,
  type EssayScoreEventView,
  type EssayScriptDetail,
} from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Notice,
  SkelCards,
  TextArea,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import {
  SCRIPT_STATUS,
  formatPoints,
  getEssayExam,
  getEssayScript,
  listEssayScripts,
  reviewEssayScript,
} from './essayApi';
import { common, tr, useLocaleTag, useT } from '@classail/web-core/i18n';
import { fEssay } from '@/lib/i18n/messages/f-essay';

/** Điểm đang nhập của một câu: chuỗi để giữ ô trống khi chưa chấm. */
interface Draft {
  scores: string[];
  comment: string;
  dirty: boolean;
}

const draftsOf = (script: EssayScriptDetail, exam: EssayExamDetail): Draft[] =>
  exam.questions.map((q) => {
    const a = script.answers.find((x) => x.questionIndex === q.index);
    const base =
      a?.finalScores ?? (a && !a.needsManual ? a.aiScores : null) ?? [];
    return {
      scores: q.rubric.map((_, i) => {
        const s = base.find((x) => x.criterion === i);
        return s ? String(s.points) : '';
      }),
      comment: a?.finalComment ?? a?.aiComment ?? '',
      dirty: false,
    };
  });

/**
 * Duyệt một bài làm tự luận (F30, BRD v0.9 RB-78, RB-79, RB-82): ảnh vùng trả lời từng câu cạnh chữ AI chép, điểm AI
 * gợi ý và độ tin cậy; giảng viên sửa điểm từng tiêu chí, nhận xét, rồi duyệt. Duyệt xong mở bài chờ duyệt tiếp theo.
 */
export default function EssayScriptReview() {
  const { scriptId = '' } = useParams<{ scriptId: string }>();
  const navigate = useNavigate();
  const t = useT(fEssay);
  const tc = useT(common);
  const localeTag = useLocaleTag();
  const script = useApiQuery(['essay-script', scriptId], () =>
    getEssayScript(scriptId),
  );
  const examId = script.data?.examId ?? '';
  const exam = useApiQuery(['essay-exam', examId], () => getEssayExam(examId), {
    enabled: !!examId,
  });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (script.data && exam.data) setDrafts(draftsOf(script.data, exam.data));
  }, [script.data, exam.data]);

  if (script.state === 'error' || exam.state === 'error')
    return (
      <TeacherShell active="classes" title={t('review.shellTitle')}>
        <ErrorState
          title={t('scriptsLoadFailed')}
          onRetry={() => {
            script.retry();
            exam.retry();
          }}
        />
      </TeacherShell>
    );
  if (!script.data || !exam.data || drafts.length === 0)
    return (
      <TeacherShell active="classes" title={t('review.shellTitle')}>
        <SkelCards n={2} />
      </TeacherShell>
    );

  const s = script.data;
  const e = exam.data;
  const locked = e.status === 'PUBLISHED' || s.status === 'AI_PENDING';
  const total = e.questions.reduce((sum, q) => sum + q.maxPoints, 0);
  const points = drafts.reduce(
    (sum, d) => sum + d.scores.reduce((x, v) => x + (Number(v) || 0), 0),
    0,
  );

  /** Nhãn cờ chấm tay kèm lý do (như manualLabel ở @classail/contracts, theo ngôn ngữ giao diện). */
  const manualLabel = (reason: EssayManualReason | null) =>
    reason
      ? `${t('script.manual')} · ${t(`manualReason.${reason}`)}`
      : t('script.manual');

  /** Một dòng lịch sử điểm (như scoreEventSummary ở @classail/contracts, theo ngôn ngữ giao diện). */
  const eventSummary = (ev: EssayScoreEventView) => {
    const parts = [t(`scoreEvent.${ev.kind}`)];
    if (ev.actorName) parts.push(ev.actorName);
    if (ev.scores) {
      const sum = ev.scores.reduce((acc, c) => acc + c.points, 0);
      parts.push(t('script.historyPoints', { points: formatPoints(sum) }));
    }
    if (ev.kind === 'AI_SUGGESTED' && ev.confidence !== null)
      parts.push(
        t('script.historyConfidence', {
          percent: Math.round(ev.confidence * 100),
        }),
      );
    if (ev.reason) parts.push(t(`manualReason.${ev.reason}`));
    return parts.join(' · ');
  };

  const change = (i: number, patch: Partial<Draft>) =>
    setDrafts((prev) =>
      prev.map((d, j) => (j === i ? { ...d, ...patch, dirty: true } : d)),
    );

  const submit = async (approve: boolean) => {
    const blank = incompleteScoreRows(drafts);
    if (blank.length) {
      toast(
        tr(fEssay, 'script.incomplete', {
          list: blank.map((i) => e.questions[i].index + 1).join(', '),
        }),
      );
      return;
    }
    const answers = drafts.flatMap((d, i) => {
      if (!d.dirty) return [];
      return [
        {
          questionIndex: e.questions[i].index,
          scores: d.scores.map((v, c) => ({ criterion: c, points: Number(v) })),
          comment: d.comment.trim(),
        },
      ];
    });
    setBusy(true);
    try {
      const updated = await reviewEssayScript(s.id, { answers, approve });
      script.setData(updated);
      if (!approve) {
        toast(tr(fEssay, 'script.savedPoints'));
        return;
      }
      toast(tr(fEssay, 'script.approved'));
      const next = (await listEssayScripts(e.id)).find(
        (x) => x.status === 'NEEDS_REVIEW' && x.id !== s.id,
      );
      navigate(next ? P.essayScript(next.id) : P.essayReview(e.id));
    } catch (err) {
      toast(errorMessage(err, tr(fEssay, 'script.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="classes"
      title={`${s.studentName ?? t('outsideRoster')} · ${s.studentId ?? t('script.noStudentId')}`}
      sub={t('script.sub', {
        title: e.title,
        points: formatPoints(points),
        total: formatPoints(total),
      })}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="ghost" to={P.essayReview(e.id)}>
            {t('script.backToList')}
          </Button>
          {!locked && (
            <>
              <Button
                variant="secondary"
                icon={Save}
                onClick={() => void submit(false)}
                disabled={busy || !drafts.some((d) => d.dirty)}
              >
                {tc('action.save')}
              </Button>
              <Button
                icon={CheckCircle2}
                onClick={() => void submit(true)}
                disabled={busy}
              >
                {t('script.approve')}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Badge bg={SCRIPT_STATUS[s.status].bg}>
            {t(`scriptStatus.${s.status}`)}
          </Badge>
          <span className="sm muted">
            {t('script.pages', {
              received: s.pagesReceived,
              total: e.pageCount,
            })}
            {s.grade10 !== null &&
              ` · ${t('script.approvedGrade', { grade: formatPoints(s.grade10) })}`}
          </span>
        </div>
        {s.status === 'AI_PENDING' && (
          <Notice tone="info" title={t('script.aiPendingTitle')}>
            {t('script.aiPendingText')}
          </Notice>
        )}
        {s.status === 'INCOMPLETE' && (
          <Notice tone="warning" title={t('script.incompleteTitle')}>
            {t('script.incompleteText', { count: e.pageCount })}
          </Notice>
        )}

        {e.questions.map((q, i) => {
          const a = s.answers.find((x) => x.questionIndex === q.index);
          const d = drafts[i];
          const image = s.answerImageUrls[i];
          const qPoints = d.scores.reduce((x, v) => x + (Number(v) || 0), 0);
          return (
            <Card
              key={q.index}
              style={{ padding: 20, display: 'grid', gap: 12 }}
            >
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <h2 className="h3" style={{ flex: 1 }}>
                  {t('script.questionHeading', {
                    n: q.index + 1,
                    points: formatPoints(qPoints),
                    max: formatPoints(q.maxPoints),
                  })}
                </h2>
                {a?.needsManual !== false ? (
                  <Badge bg="var(--warning-bg)">
                    <TriangleAlert size={12} />{' '}
                    {manualLabel(a?.manualReason ?? null)}
                  </Badge>
                ) : (
                  a.aiConfidence !== null && (
                    <Badge bg="var(--info-bg)">
                      {t('script.aiConfidence', {
                        percent: Math.round(a.aiConfidence * 100),
                      })}
                    </Badge>
                  )
                )}
              </div>
              <p className="sm muted">{q.text}</p>
              <div
                style={{
                  display: 'grid',
                  gap: 16,
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                }}
              >
                <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
                  {image ? (
                    <img
                      src={image}
                      alt={t('script.answerImageAlt', { n: q.index + 1 })}
                      style={{
                        width: '100%',
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                      }}
                    />
                  ) : (
                    <span className="sm muted">{t('script.noImage')}</span>
                  )}
                  {a?.transcript && (
                    <div>
                      <span className="sm" style={{ fontWeight: 600 }}>
                        {t('script.transcript')}
                      </span>
                      <p className="sm" style={{ whiteSpace: 'pre-wrap' }}>
                        {a.transcript}
                      </p>
                    </div>
                  )}
                </div>
                <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
                  {q.rubric.map((c, ci) => {
                    const ai = a?.aiScores?.find((x) => x.criterion === ci);
                    return (
                      <label
                        key={ci}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 96px',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <span className="sm">
                          {c.description}{' '}
                          <span className="muted">
                            {ai
                              ? t('script.criterionMaxAi', {
                                  max: formatPoints(c.points),
                                  ai: formatPoints(ai.points),
                                })
                              : t('script.criterionMax', {
                                  max: formatPoints(c.points),
                                })}
                          </span>
                        </span>
                        <input
                          className="input"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={c.points}
                          step={ESSAY_LIMITS.pointsStep}
                          value={d.scores[ci]}
                          disabled={locked}
                          aria-label={t('script.criterionAria', {
                            criterion: ci + 1,
                            n: q.index + 1,
                          })}
                          onChange={(ev) =>
                            change(i, {
                              scores: d.scores.map((v, k) =>
                                k === ci ? ev.target.value : v,
                              ),
                            })
                          }
                        />
                      </label>
                    );
                  })}
                  <TextArea
                    label={t('script.comment')}
                    value={d.comment}
                    maxLength={ESSAY_LIMITS.commentMaxLength}
                    disabled={locked}
                    rows={3}
                    onChange={(ev) => change(i, { comment: ev.target.value })}
                  />
                </div>
              </div>
              {a && a.history.length > 0 && (
                <details>
                  <summary className="sm" style={{ cursor: 'pointer' }}>
                    {t('script.history', { count: a.history.length })}
                  </summary>
                  <ol
                    className="sm muted"
                    style={{ margin: '8px 0 0', paddingLeft: 20 }}
                  >
                    {a.history.map((e, k) => (
                      <li key={k}>
                        {new Date(e.at).toLocaleString(localeTag, {
                          timeZone: 'Asia/Ho_Chi_Minh',
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}{' '}
                        · {eventSummary(e)}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </Card>
          );
        })}
      </div>
    </TeacherShell>
  );
}
