'use client';

import type { MyClassView } from '@aquora/contracts';
import { LogIn, School } from 'lucide-react';
import {
  Button,
  EmptyState,
  ErrorState,
  SkelCards,
  StatusBadge,
} from '../../ui';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '../../lib/query';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import {
  AssignmentCard,
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
} from './data';

/** S-11 Lớp của tôi: lớp đang học và đã lưu trữ; chỉ thấy bài của mình và số người học. */
export function MyClasses() {
  const me = useMe();
  const q = useApiQuery(
    ['my-classes', me?.id],
    async () => {
      const [myClasses, rows] = await Promise.all([
        fetchMyClasses(),
        fetchMyAssignments(),
      ]);
      return { myClasses, rows };
    },
    { enabled: !!me, isEmpty: (x) => x.myClasses.length === 0 },
  );
  const back = (
    <Button to={P.learnerHome} variant="secondary" full>
      Về trang chính
    </Button>
  );
  const shell = (children: React.ReactNode, footer?: React.ReactNode) => (
    <LearnerShell title="Lớp của tôi" active="Trang chính" footer={footer}>
      {children}
    </LearnerShell>
  );

  if (q.state === 'loading') return shell(<SkelCards n={3} />);
  if (q.state === 'error')
    return shell(
      <ErrorState
        title="Không tải được lớp"
        text="Máy chủ không phản hồi. Bài của bạn vẫn được lưu; bấm Thử lại."
        onRetry={q.retry}
      />,
    );
  if (q.state === 'empty')
    return shell(
      <EmptyState
        icon={School}
        title="Bạn chưa vào lớp nào"
        text="Nhập mã lớp hoặc quét mã QR của giáo viên để vào lớp."
        action={
          <Button to={P.joinClass()} icon={LogIn}>
            Vào lớp bằng mã
          </Button>
        }
      />,
    );

  const d = q.data ?? { myClasses: [], rows: [] };
  const active = d.myClasses.filter((c) => !c.archived);
  const archived = d.myClasses.filter((c) => c.archived);
  const block = (c: MyClassView) => {
    const rows = d.rows.filter((r) => inClass(r, c));
    return (
      <section
        key={c.id}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div
          className="card"
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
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
            <h2 className="h3">{c.name}</h2>
            <StatusBadge
              kind={c.archived ? 'class-archived' : 'class-active'}
            />
          </div>
          <p className="sm muted">
            Giáo viên: {c.teacherName} · {c.memberCount} người học
          </p>
          {c.archived && (
            <p className="sm">
              Lớp đã lưu trữ: không nhận bài hay live mới, lịch sử của bạn vẫn
              được giữ.
            </p>
          )}
        </div>
        <span className="label">Bài được giao của lớp</span>
        {rows.length === 0 ? (
          <p className="sm muted">Lớp chưa có bài được giao cho bạn.</p>
        ) : (
          rows.map((r) => <AssignmentCard key={r.id} r={r} showClass={false} />)
        )}
      </section>
    );
  };

  return shell(
    <>
      {active.map(block)}
      {archived.length > 0 && (
        <>
          <span className="label">Lớp đã lưu trữ</span>
          {archived.map(block)}
        </>
      )}
      <p className="cap muted">
        Bạn chỉ thấy bài của mình và số người học trong lớp, không thấy danh
        sách người học khác.
      </p>
      <Button to={P.joinClass()} variant="secondary" icon={LogIn}>
        Vào lớp bằng mã
      </Button>
    </>,
    back,
  );
}
