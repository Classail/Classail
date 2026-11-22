'use client';

import {
  POINTS_PER_CORRECT,
  type AttemptResult,
  type AttemptView,
  type MyAssignmentView,
} from '@aquora/contracts';
import { Navigate, useParams } from '@/lib/router';
import { Check, CircleCheck, Minus, X } from 'lucide-react';
import {
  Button,
  EmptyState,
  ErrorState,
  Ic,
  Notice,
  Skel,
  SkelCards,
  StatusBadge,
} from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { api, isApiError } from '../../lib/api';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import { dmy, findMyAssignment, fmtPct, hm } from './data';

const L = ['A', 'B', 'C', 'D'];

type Loaded =
  /** Bài không có trong danh sách của tôi (RB-19). */
  | { kind: 'none' }
  | { kind: 'no-attempt'; row: MyAssignmentView }
  /** Bài còn mở: API trả RESULT_NOT_PUBLISHED (RB-16), lấy lượt để biết đã nộp lúc nào. */
  | { kind: 'pending'; row: MyAssignmentView; attempt: AttemptView }
  | { kind: 'result'; row: MyAssignmentView; result: AttemptResult };

async function loadResult(aid: string): Promise<Loaded> {
  const row = await findMyAssignment(aid);
  if (!row) return { kind: 'none' };
  if (!row.attemptId) return { kind: 'no-attempt', row };
  try {
    const result = await api<AttemptResult>(
      `/attempts/${row.attemptId}/result`,
    );
    return { kind: 'result', row, result };
  } catch (e) {
    if (!isApiError(e, 'RESULT_NOT_PUBLISHED')) throw e;
    const attempt = await api<AttemptView>(`/attempts/${row.attemptId}`);
    return { kind: 'pending', row, attempt };
  }
}

/** S-06 Chờ công bố (bài còn mở) và S-07 Kết quả cá nhân (bài đã đóng, RB-16/RB-17). Điểm do máy chủ tính. */
export function Result() {
  const { aid = '' } = useParams();
  const me = useMe();
  const q = useApiQuery(
    ['attempt-result', aid, me?.id],
    () => loadResult(aid),
    {
      enabled: !!me && !!aid,
    },
  );
  const d = q.data;
  const asg = d && d.kind !== 'none' ? d.row : undefined;

  const home = (
    <Button to={P.learnerHome} full>
      Về trang chính
    </Button>
  );
  const shell = (
    children: React.ReactNode,
    o: { footer?: React.ReactNode; tabs?: boolean; title?: string } = {},
  ) => (
    <LearnerShell
      title={o.title ?? asg?.title ?? 'Kết quả'}
      tabs={o.tabs ?? true}
      active="Trang chính"
      footer={o.footer}
    >
      {children}
    </LearnerShell>
  );

  if (q.state === 'loading')
    return shell(
      <>
        <div
          className="card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <Skel w={140} />
          <Skel w={90} />
          <Skel w="60%" />
        </div>
        <SkelCards n={2} />
      </>,
    );
  // GET /me/assignments trả 403 khi tài khoản không phải Người học trong tổ chức nào (RB-46).
  if (q.state === 'error' && q.error?.status === 403)
    return <Navigate to={P.forbiddenOrg} replace />;
  if (q.state === 'error')
    return shell(
      <ErrorState
        title="Không tải được kết quả"
        text="Kết quả của bạn vẫn an toàn. Kiểm tra mạng rồi bấm Thử lại."
        onRetry={q.retry}
      />,
    );

  if (!d || d.kind === 'none' || !asg)
    return shell(
      <Notice tone="warning" title="Bạn không xem được kết quả này">
        Kết quả chỉ hiện cho người đã làm bài này. Nếu bạn nghĩ đây là nhầm lẫn,
        hỏi giáo viên của lớp.
      </Notice>,
      { footer: home },
    );

  if (
    asg.status === 'OPEN' &&
    (d.kind === 'no-attempt' ||
      (d.kind === 'pending' && d.attempt.status === 'IN_PROGRESS'))
  )
    return <Navigate to={P.attempt(aid)} replace />;

  if (d.kind === 'pending') {
    const att = d.attempt;
    // S-06: đã nộp, chờ công bố. Không điểm, không tín hiệu đúng/sai.
    return shell(
      <>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            textAlign: 'center',
            padding: '24px 0 8px',
          }}
        >
          <span
            style={{
              width: 64,
              height: 64,
              borderRadius: 999,
              background: 'var(--c-primary)',
              border: '3px solid var(--ink)',
              boxShadow:
                '0 4px 0 0 var(--c-primary-shade),0 4px 0 3px var(--ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 8,
            }}
          >
            <Ic i={CircleCheck} size={30} />
          </span>
          <h1 className="h3">Đã nộp bài</h1>
          <p className="muted" style={{ maxWidth: 360 }}>
            Chờ giáo viên đóng bài để xem điểm và đáp án. Bạn sẽ thấy kết quả ở
            Trang chính.
          </p>
        </div>
        <div
          className="card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {[
            [
              'Bài',
              <span key="a" className="md">
                {asg.title}
              </span>,
            ],
            [
              'Nộp lúc',
              <span key="b" className="md num">
                {att?.submittedAt
                  ? `${hm(att.submittedAt)} · ${dmy(att.submittedAt)}`
                  : '—'}
              </span>,
            ],
            ['Lượt làm', <StatusBadge key="c" kind="attempt-submitted" />],
          ].map(([k, v], i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <span className="sm muted">{k}</span>
              {v}
            </div>
          ))}
        </div>
      </>,
      { footer: home, tabs: false, title: asg.title },
    );
  }

  // S-07: bài đã đóng
  if (d.kind !== 'result')
    return shell(
      <div className="card">
        <EmptyState
          title="Bạn chưa làm bài này"
          text="Bài đã đóng khi bạn chưa bắt đầu nên không có lượt làm hay điểm."
          action={home}
        />
      </div>,
    );

  const res = d.result;
  const gradedQuestionCount = res.gradedQuestionCount ?? res.questionCount;
  const blank = res.items.filter(
    (it) =>
      it.grade === 'BLANK' || (it.grade === undefined && it.choice === null),
  ).length;
  const wrong = res.items.filter(
    (it) =>
      it.grade === 'WRONG' ||
      (it.grade === undefined &&
        it.choice !== null &&
        it.choice !== undefined &&
        it.choice !== it.correctIndex),
  ).length;
  return shell(
    <>
      <div
        className="card"
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            alignItems: 'flex-start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <h1 className="h3">{res.title}</h1>
            <span className="sm muted">
              {asg.className ?? 'Giao qua link'} · Đã đóng
            </span>
          </div>
          <StatusBadge
            kind={
              res.status === 'AUTO_CLOSED'
                ? 'attempt-auto-closed'
                : 'attempt-submitted'
            }
          />
        </div>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display num">
              {res.score}
              <span className="h3 muted">
                /{gradedQuestionCount * POINTS_PER_CORRECT}
              </span>
            </span>
            <span className="sm muted">điểm</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display num">{fmtPct(res.accuracy)}</span>
            <span className="sm muted">độ chính xác</span>
          </div>
        </div>
        <div
          className="sm"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
        >
          <span className="md">{res.correctCount} đúng</span>
          <span className="md">{wrong} sai</span>
          <span className="muted md">{blank} chưa trả lời</span>
        </div>
        {res.status === 'AUTO_CLOSED' && (
          <Notice tone="warning" title="Lượt của bạn bị chốt khi đóng bài">
            Bài được đóng khi bạn chưa nộp; các câu đã chọn được tính, câu chưa
            làm tính là chưa trả lời.
          </Notice>
        )}
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '2px solid var(--border)',
          }}
        >
          <span className="label">Xem lại từng câu</span>
        </div>
        <ul>
          {res.items.map((qn, i) => {
            const v = qn.choice;
            const blank =
              qn.grade === 'BLANK' || (qn.grade === undefined && v === null);
            const ok =
              qn.grade === 'CORRECT' ||
              (qn.grade === undefined && v !== null && v === qn.correctIndex);
            const ungraded = qn.grade === 'UNGRADED';
            const status = ungraded
              ? 'Không chấm'
              : blank
                ? 'Chưa trả lời'
                : ok
                  ? 'Đúng'
                  : 'Sai';
            const answerText =
              qn.answer && 'text' in qn.answer
                ? qn.answer.text
                : qn.answer && 'choices' in qn.answer
                  ? qn.answer.choices
                      .map((choice) => String.fromCharCode(65 + choice))
                      .join(', ')
                  : qn.answer && 'choice' in qn.answer
                    ? String.fromCharCode(65 + qn.answer.choice)
                    : qn.answer && 'order' in qn.answer
                      ? qn.answer.order.map((item) => item + 1).join(' → ')
                      : qn.answer && 'matches' in qn.answer
                        ? qn.answer.matches
                            .map((match) => (match === null ? '—' : match + 1))
                            .join(', ')
                        : v === null || v === undefined
                          ? '—'
                          : `${L[v]}`;
            return (
              <li
                key={qn.index}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  padding: '12px 16px',
                  borderBottom:
                    i < res.items.length - 1
                      ? '1px solid var(--border)'
                      : undefined,
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    flex: 'none',
                    borderRadius: 999,
                    border: '2.5px solid var(--ink)',
                    background: ungraded
                      ? 'var(--surface)'
                      : blank
                        ? 'var(--muted)'
                        : ok
                          ? 'var(--success-bg)'
                          : 'var(--danger-bg)',
                    color: ungraded
                      ? 'var(--muted-foreground)'
                      : blank
                        ? 'var(--muted-foreground)'
                        : ok
                          ? 'var(--success)'
                          : 'var(--danger)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ic
                    i={ungraded ? Minus : blank ? Minus : ok ? Check : X}
                    size={16}
                  />
                </span>
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <span className="sm md">
                    Câu {qn.index + 1} · {qn.text}
                  </span>
                  <span className="cap muted">Bạn trả lời {answerText}</span>
                  {!ok && !ungraded && qn.correctAnswer && (
                    <span className="cap" style={{ color: 'var(--success)' }}>
                      Đáp án đúng được công bố trong dữ liệu chấm
                    </span>
                  )}
                </span>
                <span className="label" style={{ whiteSpace: 'nowrap' }}>
                  {status}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </>,
  );
}
