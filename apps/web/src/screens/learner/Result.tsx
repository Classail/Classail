'use client';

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
import { useMockQuery } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import { fmtPct, scoreAttempt } from '../../mock/scoring';
import { P } from '../../routes';
import { dmy, hm } from './data';

const L = ['A', 'B', 'C', 'D'];

/** S-06 Chờ công bố (bài còn mở) và S-07 Kết quả cá nhân (bài đã đóng, RB-16/RB-17). */
export function Result() {
  const { aid = '' } = useParams();
  const me = useMe();
  const asg = useStore((s) => s.assignments.find((a) => a.id === aid));
  const q = useMockQuery(asg);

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
  if (q.state === 'error')
    return shell(
      <ErrorState
        title="Không tải được kết quả"
        text="Kết quả của bạn vẫn an toàn. Kiểm tra mạng rồi bấm Thử lại."
        onRetry={q.retry}
      />,
    );

  const att = me ? asg?.attempts[me.id] : undefined;
  if (!asg || !me || !asg.roster.some((r) => r.accountId === me.id))
    return shell(
      <Notice tone="warning" title="Bạn không xem được kết quả này">
        Kết quả chỉ hiện cho người đã làm bài này. Nếu bạn nghĩ đây là nhầm lẫn,
        hỏi giáo viên của lớp.
      </Notice>,
      { footer: home },
    );

  if (
    asg.status === 'open' &&
    (!att || att.status === 'not_started' || att.status === 'in_progress')
  )
    return <Navigate to={P.attempt(aid)} replace />;

  if (asg.status === 'open')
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

  // S-07: bài đã đóng
  if (!att || att.status === 'not_started')
    return shell(
      <div className="card">
        <EmptyState
          title="Bạn chưa làm bài này"
          text="Bài đã đóng khi bạn chưa bắt đầu nên không có lượt làm hay điểm."
          action={home}
        />
      </div>,
    );

  const score = scoreAttempt(asg.questions, att);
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
            <h1 className="h3">{asg.title}</h1>
            <span className="sm muted">
              {asg.className ?? 'Giao qua link'} · Đã đóng{' '}
              {asg.closedAt ? hm(asg.closedAt) : ''}
            </span>
          </div>
          <StatusBadge
            kind={
              att.status === 'auto_closed'
                ? 'attempt-auto-closed'
                : 'attempt-submitted'
            }
          />
        </div>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display num">
              {score.points}
              <span className="h3 muted">/{score.total * 100}</span>
            </span>
            <span className="sm muted">điểm</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display num">{fmtPct(score.accuracy)}</span>
            <span className="sm muted">độ chính xác</span>
          </div>
        </div>
        <div
          className="sm"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}
        >
          <span className="md">{score.correct} đúng</span>
          <span className="md">{score.wrong} sai</span>
          <span className="muted md">{score.blank} chưa trả lời</span>
        </div>
        {att.status === 'auto_closed' && (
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
          {asg.questions.map((qn, i) => {
            const v = att.answers[i];
            const blank = v === null || v === undefined;
            const ok = !blank && v === qn.correct;
            const status = blank ? 'Chưa trả lời' : ok ? 'Đúng' : 'Sai';
            return (
              <li
                key={qn.id}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  padding: '12px 16px',
                  borderBottom:
                    i < asg.questions.length - 1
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
                    background: blank
                      ? 'var(--muted)'
                      : ok
                        ? 'var(--success-bg)'
                        : 'var(--danger-bg)',
                    color: blank
                      ? 'var(--muted-foreground)'
                      : ok
                        ? 'var(--success)'
                        : 'var(--danger)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ic i={blank ? Minus : ok ? Check : X} size={16} />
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
                    Câu {i + 1} · {qn.text}
                  </span>
                  <span className="cap muted">
                    Bạn chọn{' '}
                    {blank
                      ? '—'
                      : `${L[v as number]}. ${qn.options[v as number]}`}
                  </span>
                  {!ok && qn.correct !== null && (
                    <span className="cap" style={{ color: 'var(--success)' }}>
                      Đáp án {L[qn.correct]}. {qn.options[qn.correct]}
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
