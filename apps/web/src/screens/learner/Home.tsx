'use client';

import { useState } from 'react';
import { useNavigate } from '@classail/web-core/router';
import { ChevronRight, KeyRound, PenLine } from 'lucide-react';
import { Link } from '@classail/web-core/router';
import {
  BrandLockup,
  Button,
  EmptyState,
  ErrorState,
  Ic,
  SelectField,
  SkelCards,
  IllNoAssignments,
  Wordmark,
} from '@classail/ui';
import { useIsMobile } from '../../lib/useIsMobile';
import { LearnerShell } from '../../shells';
import { useApiQuery } from '@classail/web-core/query';
import { useMe, useSession } from '@classail/web-core/session';
import { P } from '../../routes';
import { common, useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { cLearner } from '../../lib/i18n/messages/c-learner';
import {
  AssignmentCard,
  fetchMyAssignments,
  fetchMyClasses,
  inClass,
  phaseOf,
} from './data';

/**
 * S-01 Trang chính người học: bài được giao (GET /me/assignments) và lớp của tôi (GET /me/classes). Máy tính: đầu
 * trang là dải sóng có lời chào, tên và số bài đang mở (không có dòng phụ khi đang tải hay lỗi); điện thoại giữ khối
 * chào ở đầu cột, dưới tên là cùng dòng tóm tắt số bài đang mở.
 */
export function Home() {
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const me = useMe();
  const setMode = useSession((s) => s.setMode);
  const nav = useNavigate();
  const t = useT(cLearner);
  const mobile = useIsMobile();
  const tc = useT(common);
  const ts = useT(aShell);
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

  const shell = (children: React.ReactNode, sub?: React.ReactNode) => (
    <LearnerShell
      title={mobile ? <BrandLockup size={28} /> : <Wordmark size={17} />}
      active="home"
      wave={
        mobile ? undefined : { hello: t('home.hello'), name: me?.name, sub }
      }
    >
      {children}
    </LearnerShell>
  );
  // Điện thoại: nút chính duy nhất của màn, ngay dưới lời chào (DESIGN.md §5); nhập mã không cần dữ liệu Trang chính
  // nên hiện cả khi đang tải và khi lỗi. Máy tính nhập mã ở nút PIN trên thanh bên.
  const pin = mobile && (
    <Button to={P.enter} size="lg" icon={KeyRound} full>
      {ts('join.pinTitle')}
    </Button>
  );
  // Điện thoại: dòng tóm tắt dưới tên cùng chữ với dải sóng máy tính (S-01, S-01 rỗng); không có khi đang tải.
  const greeting = (summary?: string) =>
    mobile && (
      <>
        <div>
          <p className="sm muted">{t('home.hello')}</p>
          <h1 className="h3">{me?.name}</h1>
          {summary && <p className="sm muted">{summary}</p>}
        </div>
        {pin}
      </>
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
          {t('home.teachTitle')}
        </span>
        <span className="cap muted">{t('home.teachText')}</span>
      </span>
      <button
        type="button"
        className="sm md"
        style={{
          // Vùng chạm tối thiểu 44×44px theo quy tắc a11y của DESIGN.md; chữ vẫn là liên kết gạch chân.
          minWidth: 44,
          minHeight: 44,
          padding: '0 8px',
          margin: '-8px -8px -8px 0',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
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
        {tc('action.open')}
      </button>
    </section>
  );

  if (q.state === 'loading')
    return shell(
      <>
        {greeting()}
        <SkelCards n={3} />
      </>,
    );
  if (q.state === 'error')
    return shell(
      <>
        {pin}
        <ErrorState
          title={t('home.errorTitle')}
          text={t('home.errorText')}
          onRetry={q.retry}
        />
      </>,
    );
  if (q.state === 'empty')
    return shell(
      <>
        {greeting(t('home.noneAssignedYet'))}
        <EmptyState
          illustration={<IllNoAssignments />}
          title={t('home.emptyTitle')}
          text={t('home.emptyText')}
          action={
            // Điện thoại: nút Nhập mã PIN tham gia ở trên đã là nút chính.
            <Button
              to={P.joinClass()}
              variant={mobile ? 'secondary' : 'primary'}
            >
              {t('common.joinByCode')}
            </Button>
          }
        />
        {teach}
      </>,
      t('home.noneAssignedYet'),
    );

  const d = q.data ?? { rows: [], myClasses: [] };
  const openCount = d.rows.filter((row) => {
    const phase = phaseOf(row);
    return phase === 'todo' || phase === 'doing';
  }).length;
  const waveSub =
    d.rows.length === 0
      ? t('home.noneAssignedYet')
      : openCount === 0
        ? t('home.openNone')
        : openCount === 1
          ? t('home.openOne')
          : t('home.openMany', { count: openCount });
  const filteredRows = d.rows.filter((row) => {
    const matchesClass = classFilter === 'all' || row.classId === classFilter;
    const matchesStatus =
      statusFilter === 'all' || phaseOf(row) === statusFilter;
    return matchesClass && matchesStatus;
  });
  return shell(
    <>
      {greeting(waveSub)}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">{t('home.assigned')}</span>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <SelectField
            label={t('home.classLabel')}
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            options={[
              { value: 'all', label: t('home.allClasses') },
              ...d.myClasses.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <SelectField
            label={t('home.statusLabel')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: t('home.allStatuses') },
              { value: 'todo', label: t('home.statusTodo') },
              { value: 'doing', label: t('home.statusDoing') },
              { value: 'waiting', label: t('home.statusWaiting') },
              { value: 'closed', label: t('home.statusClosed') },
            ]}
          />
        </div>
        {filteredRows.length === 0 ? (
          <p className="sm muted">
            {d.rows.length === 0 ? t('home.noneAssigned') : t('home.noMatch')}
          </p>
        ) : (
          filteredRows.map((r) => <AssignmentCard key={r.id} r={r} />)
        )}
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="label">{t('home.myClasses')}</span>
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
                  {t('home.assignmentCount', {
                    count: d.rows.filter((r) => inClass(r, c)).length,
                  })}
                </span>
                <Ic i={ChevronRight} size={18} />
              </Link>
            ))}
          </div>
        )}
        <Button to={P.joinClass()} variant="secondary" full>
          {t('common.joinByCode')}
        </Button>
      </section>
      {teach}
    </>,
    waveSub,
  );
}
