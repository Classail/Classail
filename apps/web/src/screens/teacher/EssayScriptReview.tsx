'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Save, TriangleAlert } from 'lucide-react';
import {
  ESSAY_LIMITS,
  incompleteScoreRows,
  manualLabel,
  scoreEventSummary,
  type EssayExamDetail,
  type EssayScriptDetail,
} from '@aquora/contracts';
import { useNavigate, useParams } from '@/lib/router';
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
} from '../../ui';
import { P } from '../../routes';
import { errorMessage } from '../../lib/api';
import { useApiQuery } from '../../lib/query';
import {
  SCRIPT_STATUS,
  formatPoints,
  getEssayExam,
  getEssayScript,
  listEssayScripts,
  reviewEssayScript,
} from './essayApi';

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
      <TeacherShell active="Lớp" title="Bài làm">
        <ErrorState
          title="Không tải được bài làm"
          onRetry={() => {
            script.retry();
            exam.retry();
          }}
        />
      </TeacherShell>
    );
  if (!script.data || !exam.data || drafts.length === 0)
    return (
      <TeacherShell active="Lớp" title="Bài làm">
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

  const change = (i: number, patch: Partial<Draft>) =>
    setDrafts((prev) =>
      prev.map((d, j) => (j === i ? { ...d, ...patch, dirty: true } : d)),
    );

  const submit = async (approve: boolean) => {
    const blank = incompleteScoreRows(drafts);
    if (blank.length) {
      toast(
        `Nhập đủ điểm các tiêu chí của câu ${blank.map((i) => e.questions[i].index + 1).join(', ')}.`,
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
        toast('Đã lưu điểm.');
        return;
      }
      toast('Đã duyệt bài làm.');
      const next = (await listEssayScripts(e.id)).find(
        (x) => x.status === 'NEEDS_REVIEW' && x.id !== s.id,
      );
      navigate(next ? P.essayScript(next.id) : P.essayReview(e.id));
    } catch (err) {
      toast(errorMessage(err, 'Chưa lưu được điểm.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TeacherShell
      active="Lớp"
      title={`${s.studentName ?? 'Ngoài danh sách lớp'} · ${s.studentId ?? 'chưa có MSSV'}`}
      sub={`${e.title} · đang chấm ${formatPoints(points)}/${formatPoints(total)} điểm`}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="ghost" to={P.essayReview(e.id)}>
            Danh sách bài làm
          </Button>
          {!locked && (
            <>
              <Button
                variant="secondary"
                icon={Save}
                onClick={() => void submit(false)}
                disabled={busy || !drafts.some((d) => d.dirty)}
              >
                Lưu
              </Button>
              <Button
                icon={CheckCircle2}
                onClick={() => void submit(true)}
                disabled={busy}
              >
                Duyệt
              </Button>
            </>
          )}
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Badge bg={SCRIPT_STATUS[s.status].bg}>
            {SCRIPT_STATUS[s.status].label}
          </Badge>
          <span className="sm muted">
            {s.pagesReceived}/{e.pageCount} trang
            {s.grade10 !== null &&
              ` · đã duyệt ${formatPoints(s.grade10)} điểm thang 10`}
          </span>
        </div>
        {s.status === 'AI_PENDING' && (
          <Notice tone="info" title="AI đang gợi ý điểm">
            Chờ gợi ý xong rồi duyệt; tải lại trang sau ít phút.
          </Notice>
        )}
        {s.status === 'INCOMPLETE' && (
          <Notice tone="warning" title="Thiếu trang">
            Bài làm chưa đủ {e.pageCount} trang. Chụp trang còn thiếu bằng app,
            hoặc chấm tay các câu không có ảnh.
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
                  Câu {q.index + 1} · {formatPoints(qPoints)}/
                  {formatPoints(q.maxPoints)} điểm
                </h2>
                {a?.needsManual !== false ? (
                  <Badge bg="var(--warning-bg)">
                    <TriangleAlert size={12} />{' '}
                    {manualLabel(a?.manualReason ?? null)}
                  </Badge>
                ) : (
                  a.aiConfidence !== null && (
                    <Badge bg="var(--info-bg)">
                      AI tin cậy {Math.round(a.aiConfidence * 100)}%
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
                      alt={`Ảnh câu trả lời câu ${q.index + 1}`}
                      style={{
                        width: '100%',
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                      }}
                    />
                  ) : (
                    <span className="sm muted">
                      Chưa có ảnh câu trả lời (thiếu trang hoặc ảnh đã xoá).
                    </span>
                  )}
                  {a?.transcript && (
                    <div>
                      <span className="sm" style={{ fontWeight: 600 }}>
                        AI chép lại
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
                            (tối đa {formatPoints(c.points)}
                            {ai ? `, AI gợi ý ${formatPoints(ai.points)}` : ''})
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
                          aria-label={`Điểm tiêu chí ${ci + 1} câu ${q.index + 1}`}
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
                    label="Nhận xét cho sinh viên"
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
                    Lịch sử điểm ({a.history.length})
                  </summary>
                  <ol
                    className="sm muted"
                    style={{ margin: '8px 0 0', paddingLeft: 20 }}
                  >
                    {a.history.map((e, k) => (
                      <li key={k}>
                        {new Date(e.at).toLocaleString('vi-VN', {
                          timeZone: 'Asia/Ho_Chi_Minh',
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}{' '}
                        · {scoreEventSummary(e)}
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
