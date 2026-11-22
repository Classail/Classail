'use client';

import { Link } from '@/lib/router';
import { BookOpen, DoorOpen, Gamepad2, Play, User, Users } from 'lucide-react';
import { Ic } from '../ui/Ic';
import { RoleBadge, type Role } from '../ui/Badge';
import { P } from '../routes';
import { canTeachClasses, useMe, useSession } from '../lib/session';
import { AccountMenu } from './AccountMenu';
import { Bell_, Brand, JoinPinNav } from './parts';

export type TeacherNav =
  | 'Quiz'
  | 'Hoạt động'
  | 'Môn học'
  | 'Lớp'
  | 'Trò chơi'
  | 'Phòng thi'
  | 'Thành viên'
  | 'Tài khoản';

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
  const items: { label: TeacherNav; icon: typeof User; to: string }[] =
    role === 'admin'
      ? [{ label: 'Thành viên', icon: Users, to: P.orgMembers }]
      : [
          { label: 'Quiz', icon: BookOpen, to: P.quizzes },
          { label: 'Hoạt động', icon: Play, to: P.activities },
          // Lớp chỉ có trong tổ chức.
          ...(orgTeacher
            ? [
                { label: 'Môn học' as const, icon: BookOpen, to: P.subjects },
                { label: 'Lớp' as const, icon: Users, to: P.classes },
                { label: 'Trò chơi' as const, icon: Gamepad2, to: P.games },
                {
                  label: 'Phòng thi' as const,
                  icon: DoorOpen,
                  to: P.examRooms,
                },
              ]
            : []),
        ];
  const tail: typeof items = [
    { label: 'Tài khoản', icon: User, to: P.account },
  ];
  const link = (it: (typeof items)[number]) => (
    <Link
      key={it.label}
      to={it.to}
      className={`navitem ${it.label === active ? 'navitem-active' : ''}`}
      aria-current={it.label === active ? 'page' : undefined}
    >
      <Ic i={it.icon} size={18} />
      {it.label}
    </Link>
  );
  return (
    <div
      className={`aq dots role-${role === 'admin' ? 'admin' : 'teacher'}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        width: '100%',
        minHeight: '100vh',
        position: 'relative',
      }}
    >
      <nav
        aria-label="Điều hướng"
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
          borderRight: '3px solid var(--sidebar-border)',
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
          {role === 'admin' ? 'Tổ chức' : 'Làm việc'}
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
              {sub && (
                <p className="sm muted" style={{ fontWeight: 700 }}>
                  {sub}
                </p>
              )}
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
