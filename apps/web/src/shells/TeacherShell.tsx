'use client';

import { Link } from '@/lib/router';
import {
  BookOpen,
  DoorOpen,
  Gamepad2,
  Play,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { Ic } from '../ui/Ic';
import { RoleBadge, type Role } from '../ui/Badge';
import { P } from '../routes';
import { canTeachClasses, useMe, useSession } from '../lib/session';
import { AccountMenu } from './AccountMenu';
import { Bell_, Brand, JoinPinNav } from './parts';
import { useT } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';

/** Mục thanh bên Giáo viên / Quản trị. */
export type TeacherNavId =
  | 'quiz'
  | 'activities'
  | 'subjects'
  | 'classes'
  | 'games'
  | 'examRooms'
  | 'members'
  | 'platform'
  | 'account';

export type TeacherNav = TeacherNavId;

const navId = (n: TeacherNav): TeacherNavId => n;

/**
 * Teacher workspace (≥1024): thanh bên 256px, nội dung một cột rộng tối đa 1120px.
 * `role="admin"` là khung Quản trị tổ chức: màu tím, menu chỉ có quản lý thành viên.
 * Bỏ trống `role` thì theo giao diện đang dùng (màn chung như Tài khoản, Thông báo).
 */
export function TeacherShell({
  title,
  sub,
  actions,
  active,
  role: roleProp,
  children,
  banner,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  active: TeacherNav;
  role?: Extract<Role, 'teacher' | 'admin'>;
  children: React.ReactNode;
  banner?: React.ReactNode;
}) {
  const mode = useSession((s) => s.mode);
  const me = useMe();
  const orgTeacher = canTeachClasses(me);
  const role = roleProp ?? (mode === 'admin' ? 'admin' : 'teacher');
  const t = useT(aShell);
  const activeId = navId(active);
  const items: { id: TeacherNavId; icon: typeof User; to: string }[] =
    role === 'admin'
      ? [{ id: 'members', icon: Users, to: P.orgMembers }]
      : [
          { id: 'quiz', icon: BookOpen, to: P.quizzes },
          { id: 'activities', icon: Play, to: P.activities },
          // Lớp chỉ có trong tổ chức.
          ...(orgTeacher
            ? [
                { id: 'subjects' as const, icon: BookOpen, to: P.subjects },
                { id: 'classes' as const, icon: Users, to: P.classes },
                { id: 'games' as const, icon: Gamepad2, to: P.games },
                { id: 'examRooms' as const, icon: DoorOpen, to: P.examRooms },
              ]
            : []),
        ];
  // Quản trị nền tảng (RB-98): chỉ hiện với tài khoản có cờ, ở mọi giao diện.
  const tail: typeof items = [
    ...(me?.isPlatformAdmin
      ? [{ id: 'platform' as const, icon: ShieldCheck, to: P.platform }]
      : []),
    { id: 'account', icon: User, to: P.account },
  ];
  const link = (it: (typeof items)[number]) => (
    <Link
      key={it.id}
      to={it.to}
      className={`navitem ${it.id === activeId ? 'navitem-active' : ''}`}
      aria-current={it.id === activeId ? 'page' : undefined}
    >
      <Ic i={it.icon} size={18} />
      {t(`teacherNav.${it.id}`)}
    </Link>
  );
  return (
    <div
      className={`aq page-bg role-${role === 'admin' ? 'admin' : 'teacher'}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        width: '100%',
        minHeight: '100vh',
        position: 'relative',
      }}
    >
      <nav
        aria-label={t('navigation')}
        style={{
          flex: '0 0 256px',
          // Không để tên tổ chức dài đẩy thanh bên rộng ra.
          minWidth: 0,
          maxWidth: 256,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          padding: 12,
          background: 'var(--sidebar)',
          position: 'sticky',
          top: 0,
          alignSelf: 'flex-start',
          minHeight: '100vh',
        }}
      >
        <Brand />
        <div style={{ padding: '0 8px 6px' }}>
          <RoleBadge
            role={
              role === 'admin' ? 'admin' : orgTeacher ? 'teacher' : 'personal'
            }
          />
        </div>
        <span className="navlabel">
          {role === 'admin'
            ? t('teacherNav.groupOrg')
            : t('teacherNav.groupWork')}
        </span>
        {items.map(link)}
        {tail.map(link)}
        {role !== 'admin' && <JoinPinNav />}
        <div style={{ flex: 1 }} />
        <AccountMenu />
      </nav>
      <main
        style={{
          flex: '999 1 560px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {banner}
        <div
          style={{
            padding: 28,
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
            width: '100%',
          }}
        >
          <header
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 16,
              alignItems: 'flex-start',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <h1 className="h1">{title}</h1>
              {sub && <p className="sm muted">{sub}</p>}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <Bell_ />
              {actions}
            </div>
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
