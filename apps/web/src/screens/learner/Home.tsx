'use client';

import { useState } from 'react';
import { useNavigate } from '@/lib/router';
import { ChevronRight, PenLine } from 'lucide-react';
import { Link } from '@/lib/router';
import {
  Button,
  EmptyState,
  ErrorState,
  Ic,
  SelectField,
  SkelCards,
} from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { useMe, useSession } from '../../lib/session';
import { P } from '../../routes';
import {
  AssignmentCard,
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
  phaseOf,
} from './data';

/** S-01 Trang chính người học: bài được giao (GET /me/assignments) và lớp của tôi (GET /me/classes). */
export function Home() {
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const me = useMe();
  const setMode = useSession((s) => s.setMode);
  const nav = useNavigate();
  const q = useApiQuery(
    ['learner-home', me?.id],
    async () => {
      const [rows, myClasses] = await Promise.all([
        fetchMyAssignments(),
        fetchMyClasses(),
      ]);
      return { rows, myClasses };
    },
    {
      enabled: !!me,
      isEmpty: (x) => x.rows.length === 0 && x.myClasses.length === 0,
    },
  );

  const shell = (children: React.ReactNode) => (
    <LearnerShell title="Aquora" active="Trang chính">
      {children}
    </LearnerShell>
  );
  const greeting = (
    <div>
      <p className="sm muted">Xin chào</p>
      <h1 className="h3">{me?.name}</h1>
    </div>
  );
  // Lối tắt sang giao diện Giáo viên chỉ hiện khi tài khoản được dùng giao diện đó (RB-43).
  const teach = me?.modes.includes('teacher') && (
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

  const d = q.data ?? { rows: [], myClasses: [] };
  const filteredRows = d.rows.filter((row) => {
    const matchesClass = classFilter === 'all' || row.classId === classFilter;
    const matchesStatus =
      statusFilter === 'all' || phaseOf(row) === statusFilter;
    return matchesClass && matchesStatus;
  });
  return shell(
    <>
      {greeting}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">Bài được giao</span>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <SelectField
            label="Lớp"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Tất cả lớp' },
              ...d.myClasses.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <SelectField
            label="Trạng thái"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Tất cả trạng thái' },
              { value: 'todo', label: 'Chưa làm' },
              { value: 'doing', label: 'Đang làm' },
              { value: 'waiting', label: 'Đã nộp' },
              { value: 'closed', label: 'Đã đóng' },
            ]}
          />
        </div>
        {filteredRows.length === 0 ? (
          <p className="sm muted">
            {d.rows.length === 0
              ? 'Chưa có bài nào được giao cho bạn.'
              : 'Không có bài phù hợp với bộ lọc.'}
          </p>
        ) : (
          filteredRows.map((r) => <AssignmentCard key={r.id} r={r} />)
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
                  {d.rows.filter((r) => inClass(r, c)).length} bài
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
