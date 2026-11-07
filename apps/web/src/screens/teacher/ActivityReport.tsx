'use client';

import { useMemo, useState } from 'react';
import { Navigate, useParams } from '@/lib/router';
import { Check, FileText, Minus, X } from 'lucide-react';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  Ic,
  Key,
  ProgressBar,
  SkelTable,
  Stat,
  StatusBadge,
  Tabs,
  LETTERS,
  type BadgeKind,
} from '../../ui';
import { P } from '../../routes';
import { useStore } from '../../mock/store';
import { useMockQuery } from '../../mock/demo';
import {
  fmtPct,
  leaderboard,
  questionStats,
  scoreAnswers,
  scoreAttempt,
  type Score,
} from '../../mock/scoring';
import type { Question } from '../../mock/types';
import { Gate, useIsOwner } from './Gate';
import { downloadCsv, hhmm, liveModeLabel } from './format';

type Row = {
  id: string;
  name: string;
  badge?: BadgeKind;
  rank?: number;
  score: Score;
  get: (i: number) => number | null | undefined;
};

/** T-09 Báo cáo hoạt động (live hoặc bài giao). RB-17/18: 100 điểm mỗi câu, độ chính xác theo tổng số câu. */
export default function ActivityReport() {
  const { id = '' } = useParams();
  const live = useStore((s) => s.lives.find((l) => l.id === id));
  const asg = useStore((s) => s.assignments.find((a) => a.id === id));
  const accounts = useStore((s) => s.accounts);
  const owner = useIsOwner(live?.ownerId ?? asg?.ownerId);
  const [tab, setTab] = useState<'people' | 'questions'>('people');
  const [view, setView] = useState<Row | null>(null);

  const questions: Question[] = (live ?? asg)?.questions ?? [];

  const { rows, expected } = useMemo(() => {
    if (live) {
      const board = leaderboard(live);
      const r: Row[] = board.map((b) => ({
        id: b.id,
        name: b.name,
        rank: b.rank,
        score: b.score,
        get: (i) => live.answers[b.id]?.[i],
      }));
      return { rows: live.status === 'ended' ? r : [], expected: board.length };
    }
    if (asg) {
      const r: Row[] = Object.values(asg.attempts)
        .filter((a) => a.status === 'submitted' || a.status === 'auto_closed')
        .map((a) => ({
          id: a.accountId,
          name:
            asg.roster.find((x) => x.accountId === a.accountId)?.name ??
            accounts.find((x) => x.id === a.accountId)?.name ??
            'Người học',
          badge: (a.status === 'submitted'
            ? 'attempt-submitted'
            : 'attempt-auto-closed') as BadgeKind,
          score: scoreAttempt(asg.questions, a),
          get: (i: number) => a.answers[i],
        }))
        .sort((x, y) => y.score.points - x.score.points);
      return { rows: r, expected: asg.roster.length || r.length };
    }
    return { rows: [] as Row[], expected: 0 };
  }, [live, asg, accounts]);

  const q = useMockQuery(rows, { isEmpty: (d) => d.length === 0 });

  if ((!live && !asg) || !owner) return <Navigate to={P.forbidden} replace />;

  const title = (live ?? asg)?.title ?? '';
  const sub = live
    ? `Trực tiếp · ${live.className ?? 'Mở bằng PIN'} · Chế độ: ${liveModeLabel(live.mode)}${
        live.endedAt ? ` · Kết thúc ${hhmm(live.endedAt)}` : ' · Chưa kết thúc'
      }`
    : `Giao bài · ${asg?.className ?? 'Link mở'} · ${
        asg?.status === 'closed'
          ? `Đã đóng ${hhmm(asg.closedAt ?? asg.createdAt)}`
          : 'Đang mở'
      }`;

  const n = questions.length;
  const sum = rows.reduce(
    (a, r) => ({
      points: a.points + r.score.points,
      correct: a.correct + r.score.correct,
      blank: a.blank + r.score.blank,
    }),
    { points: 0, correct: 0, blank: 0 },
  );
  const avg = rows.length ? sum.points / rows.length : 0;
  const answerSlots = rows.length * n;
  const accuracy = answerSlots
    ? Math.round((sum.correct / answerSlots) * 10000) / 100
    : 0;
  const stats = questionStats(questions, rows);

  const exportCsv = () => {
    if (tab === 'people')
      downloadCsv(`bao-cao-${id}.csv`, [
        ['Người tham gia', 'Điểm', 'Đúng', 'Sai', 'Trống', 'Độ chính xác (%)'],
        ...rows.map((r) => [
          r.name,
          r.score.points,
          r.score.correct,
          r.score.wrong,
          r.score.blank,
          r.score.accuracy,
        ]),
      ]);
    else
      downloadCsv(`bao-cao-theo-cau-${id}.csv`, [
        ['Câu', 'Nội dung', 'Đúng', 'Tổng lượt', 'Tỷ lệ đúng (%)'],
        ...stats.map((s) => [
          s.index + 1,
          s.question.text,
          s.right,
          s.n,
          s.rate === null ? '' : Math.round(s.rate * 100) / 100,
        ]),
      ]);
  };

  return (
    <TeacherShell
      active="Hoạt động"
      title={`Báo cáo · ${title}`}
      sub={sub}
      actions={
        q.state === 'ready' ? (
          <Button variant="secondary" icon={FileText} onClick={exportCsv}>
            Xuất CSV
          </Button>
        ) : undefined
      }
    >
      <Gate
        state={q.state}
        retry={q.retry}
        error={{ title: 'Không tải được báo cáo' }}
        loading={
          <SkelTable
            heads={[
              'Người tham gia',
              'Lượt làm',
              'Điểm',
              'Đúng · sai · trống',
              '',
            ]}
            rows={4}
          />
        }
        empty={
          <Card>
            <EmptyState
              icon={FileText}
              title={
                live && live.status !== 'ended'
                  ? 'Phiên chưa kết thúc'
                  : 'Chưa có lượt nào được chốt'
              }
              text={
                live && live.status !== 'ended'
                  ? 'Báo cáo xuất hiện khi phiên trực tiếp kết thúc.'
                  : 'Báo cáo xuất hiện khi có ít nhất một lượt đã nộp hoặc bài được đóng.'
              }
              action={
                <Button variant="secondary" to={P.activities}>
                  Về Hoạt động
                </Button>
              }
            />
          </Card>
        }
      >
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat
            label="Điểm trung bình"
            value={Math.round(avg)}
            sub={`trên thang ${n * 100} điểm`}
          />
          <Stat
            label="Độ chính xác"
            value={fmtPct(accuracy)}
            sub={`${sum.correct} / ${answerSlots} câu đúng`}
          />
          <Stat
            label={live ? 'Người tham gia' : 'Lượt đã chốt'}
            value={rows.length}
            sub={live ? 'có mặt khi kết thúc' : `trên ${expected} người học`}
          />
          {live ? (
            <Stat
              label="Câu chưa trả lời"
              value={sum.blank}
              sub="tính là chưa trả lời"
            />
          ) : (
            <Stat
              label="Chưa có lượt"
              value={Math.max(0, expected - rows.length)}
              sub="không tính vào mẫu số"
            />
          )}
        </div>
        <Tabs
          label="Chế độ xem báo cáo"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'people', label: 'Theo người tham gia' },
            { id: 'questions', label: 'Theo câu' },
          ]}
        />
        {tab === 'people' ? (
          <Card style={{ overflow: 'hidden' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Người tham gia</th>
                  <th>{live ? 'Hạng' : 'Lượt làm'}</th>
                  <th>Điểm</th>
                  <th>Đúng · sai · trống</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="md">{r.name}</td>
                    <td className={live ? 'num' : undefined}>
                      {r.badge ? <StatusBadge kind={r.badge} /> : r.rank}
                    </td>
                    <td className="num md">{r.score.points}</td>
                    <td className="num muted">
                      {r.score.correct} · {r.score.wrong} · {r.score.blank}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setView(r)}
                      >
                        Xem lượt
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : (
          <Card>
            <div
              className="cap muted"
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid var(--border)',
              }}
            >
              Mẫu số là lượt đã chốt ({rows.length}). Câu dưới 60% đúng tô màu
              cảnh báo kèm số.
            </div>
            <ul>
              {stats.map((s) => {
                const low = s.rate !== null && s.rate < 60;
                return (
                  <li
                    key={s.index}
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        '56px minmax(120px,1fr) minmax(120px,220px) 130px',
                      gap: 16,
                      alignItems: 'center',
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span className="num muted">Câu {s.index + 1}</span>
                    <span className="sm md">{s.question.text}</span>
                    {s.rate === null ? (
                      <span className="sm muted">Chưa có dữ liệu</span>
                    ) : (
                      <span aria-hidden="true">
                        <ProgressBar value={s.rate} />
                      </span>
                    )}
                    <span
                      className="sm num"
                      style={{ color: low ? 'var(--warning)' : undefined }}
                    >
                      <span className="md">
                        {s.rate === null ? '—' : fmtPct(s.rate)}
                      </span>
                      <br />
                      <span className="muted">
                        đúng · {s.right}/{s.n}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </Gate>

      {view && (
        <Dialog
          title={`Lượt làm của ${view.name}`}
          width={640}
          onClose={() => setView(null)}
          actions={<Button onClick={() => setView(null)}>Đóng</Button>}
        >
          <p className="sm muted" style={{ marginBottom: 12 }}>
            {view.score.points} điểm ·{' '}
            {fmtPct(scoreAnswers(questions, view.get).accuracy)} · đúng{' '}
            {view.score.correct}, sai {view.score.wrong}, chưa trả lời{' '}
            {view.score.blank}
          </p>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {questions.map((qn, i) => {
              const v = view.get(i);
              const blank = v === null || v === undefined;
              const right = !blank && v === qn.correct;
              return (
                <li
                  key={qn.id}
                  style={{
                    borderBottom: '1px solid var(--border)',
                    paddingBottom: 10,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'flex-start',
                    }}
                  >
                    <span className="md" style={{ flex: 1 }}>
                      Câu {i + 1}. {qn.text}
                    </span>
                    <span
                      className="sm md"
                      style={{
                        display: 'inline-flex',
                        gap: 4,
                        alignItems: 'center',
                        color: blank
                          ? 'var(--muted-foreground)'
                          : right
                            ? 'var(--success)'
                            : 'var(--danger)',
                      }}
                    >
                      <Ic i={blank ? Minus : right ? Check : X} size={16} />
                      {blank ? 'Chưa trả lời' : right ? 'Đúng' : 'Sai'}
                    </span>
                  </div>
                  <div
                    className="sm"
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'center',
                      marginTop: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    {!blank && (
                      <>
                        <span className="muted">Đã chọn</span>
                        <Key letter={LETTERS[v as number]} size={24} />
                        <span>{qn.options[v as number]}</span>
                      </>
                    )}
                  </div>
                  {!right && qn.correct !== null && (
                    <div
                      className="sm"
                      style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        marginTop: 6,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="muted">Đáp án đúng</span>
                      <Key letter={LETTERS[qn.correct]} size={24} />
                      <span>{qn.options[qn.correct]}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}
    </TeacherShell>
  );
}
