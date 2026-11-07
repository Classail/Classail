'use client';

import { useNavigate } from '@/lib/router';
import { ChevronRight, PenLine, Radio } from 'lucide-react';
import { Link } from '@/lib/router';
import { Button, EmptyState, ErrorState, Ic, SkelCards } from '../../ui';
import { LearnerShell } from '../../shells';
import { useMockQuery } from '../../mock/demo';
import { useStore } from '../../mock/store';
import { P } from '../../routes';
import { AssignmentCard, useLearnerData } from './data';

export function Home() {
  const d = useLearnerData();
  const setMode = useStore((s) => s.setMode);
  const nav = useNavigate();
  const q = useMockQuery(d, {
    isEmpty: (x) => x.rows.length === 0 && x.myClasses.length === 0,
  });

  const shell = (children: React.ReactNode) => (
    <LearnerShell title="Aquora" active="Trang chính">
      {children}
    </LearnerShell>
  );
  const greeting = (
    <div>
      <p className="sm muted">Xin chào</p>
      <h1 className="h3">{d.me?.name}</h1>
    </div>
  );
  const teach = (
    <section
      className="card"
      style={{
        padding: '14px 16px',
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        background: 'var(--primary-bg)',
        borderColor: 'transparent',
        boxShadow: 'none',
      }}
    >
      <span style={{ color: 'var(--primary)', display: 'inline-flex' }}>
        <Ic i={PenLine} size={20} />
      </span>
      <span style={{ flex: 1 }}>
        <span className="sm md" style={{ display: 'block' }}>
          Bạn cũng soạn quiz được
        </span>
        <span className="cap muted">
          Mọi tài khoản đều tạo quiz, tổ chức live và giao bài.
        </span>
      </span>
      <button
        type="button"
        className="sm md"
        style={{
          whiteSpace: 'nowrap',
          color: 'var(--primary)',
          background: 'none',
          border: 0,
          cursor: 'pointer',
          textDecoration: 'underline',
        }}
        onClick={() => {
          setMode('teacher');
          nav(P.quizzes);
        }}
      >
        Mở
      </button>
    </section>
  );

  if (q.state === 'loading')
    return shell(
      <>
        {greeting}
        <SkelCards n={3} />
      </>,
    );
  if (q.state === 'error')
    return shell(
      <ErrorState
        title="Không tải được trang chính"
        text="Máy chủ không phản hồi. Bài đang làm của bạn vẫn được lưu; bấm Thử lại."
        onRetry={q.retry}
      />,
    );
  if (q.state === 'empty')
    return shell(
      <>
        {greeting}
        <EmptyState
          title="Chưa có bài nào được giao"
          text="Vào lớp bằng mã giáo viên đưa để nhận bài và tham gia live của lớp."
          action={<Button to={P.joinClass()}>Vào lớp bằng mã</Button>}
        />
        {teach}
      </>,
    );

  const live = d.waitingLive;
  return shell(
    <>
      {greeting}
      {live && (
        <Link
          to={P.classLive}
          className="card"
          style={{
            padding: '14px 16px',
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            textDecoration: 'none',
            color: 'var(--ink)',
            background: 'var(--live-bg)',
          }}
        >
          <span style={{ color: 'var(--live)', display: 'inline-flex' }}>
            <Ic i={Radio} size={22} />
          </span>
          <span style={{ flex: 1 }}>
            <span className="sm md" style={{ display: 'block' }}>
              Live đang chờ: {live.title}
            </span>
            <span className="cap muted">
              {live.className} · vào bằng PIN hoặc mã QR của giáo viên
            </span>
          </span>
          <span className="sm md" style={{ color: 'var(--primary)' }}>
            Vào
          </span>
        </Link>
      )}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Bài được giao</span>
        {d.rows.length === 0 ? (
          <p className="sm muted">Chưa có bài nào được giao cho bạn.</p>
        ) : (
          d.rows.map((r) => <AssignmentCard key={r.a.id} r={r} />)
        )}
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Lớp của tôi</span>
        {d.myClasses.length > 0 && (
          <div className="card" style={{ overflow: 'hidden' }}>
            {d.myClasses.map((c, i) => (
              <Link
                key={c.id}
                to={P.myClasses}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  height: 48,
                  padding: '0 16px',
                  borderBottom:
                    i < d.myClasses.length - 1
                      ? '1px solid var(--border)'
                      : undefined,
                  textDecoration: 'none',
                  color: 'var(--ink)',
                }}
              >
                <span className="md" style={{ flex: 1 }}>
                  {c.name}
                </span>
                <span className="sm muted">
                  {d.rows.filter((r) => r.a.classId === c.id).length} bài
                </span>
                <Ic i={ChevronRight} size={18} />
              </Link>
            ))}
          </div>
        )}
        <Button to={P.joinClass()} variant="secondary" full>
          Vào lớp bằng mã
        </Button>
      </section>
      {teach}
    </>,
  );
}
