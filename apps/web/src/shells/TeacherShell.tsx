'use client';

import { Link, useLocation } from '@classail/web-core/router';
import {
  BookOpen,
  ChevronsLeft,
  ChevronsRight,
  DoorOpen,
  Gamepad2,
  KeyRound,
  Play,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { Ic } from '@classail/ui';
import { RoleDot, type Role } from '@classail/ui';
import { WaveBand } from '@classail/ui';
import { P } from '../routes';
import { FEATURES } from '../lib/features';
import {
  canTeachClasses,
  isPersonalAuthor,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { AccountMenu } from './AccountMenu';
import { useIsMobile } from '../lib/useIsMobile';
import { Bell_, Brand, JoinPinButton, LogoMark } from './parts';
import { ClassNavGroup, useSideCollapsed } from './TeacherClassNav';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';

/** Mục thanh bên Giáo viên / Quản trị. */
export type TeacherNavId =
  | 'quiz'
  | 'activities'
  | 'subjects'
  | 'classes'
  | 'games'
  | 'examRooms'
  | 'tournaments'
  | 'members';

export type TeacherNav = TeacherNavId;

const navId = (n: TeacherNav): TeacherNavId => n;

/**
 * Teacher workspace (≥1024): thanh bên 256px, nội dung một cột rộng tối đa 1120px. Thanh bên có nhóm "Lớp của tôi"
 * (từng lớp đang dùng) và thu gọn được thành dải icon 76px, nhớ lựa chọn trên máy.
 * `role="admin"` là khung Quản trị tổ chức: màu tím, menu chỉ có quản lý thành viên.
 * Bỏ trống `role` thì theo giao diện đang dùng (màn chung như Thông báo). Bỏ trống `active` khi trang
 * không ứng với mục nào của thanh bên (Thông báo).
 * `wave` (chỉ T-01): đầu trang thành dải sóng tràn sát mép vùng nội dung, có dòng chào; dưới 1024px giữ đầu trang
 * thường vì dải sóng trên điện thoại chưa có thiết kế.
 */
export function TeacherShell({
  title,
  sub,
  actions,
  active,
  role: roleProp,
  children,
  banner,
  wave,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** Đầu trang dạng dải sóng (DESIGN.md §2b); `greeting` là dòng chào nhỏ trên tiêu đề. */
  wave?: { greeting?: React.ReactNode };
  actions?: React.ReactNode;
  active?: TeacherNav;
  role?: Extract<Role, 'teacher' | 'admin'>;
  children: React.ReactNode;
  banner?: React.ReactNode;
}) {
  const mode = useSession((s) => s.mode);
  const me = useMe();
  const orgTeacher = canTeachClasses(me);
  const role = roleProp ?? (mode === 'admin' ? 'admin' : 'teacher');
  // Vai trò hiện ở ảnh đại diện và ô tròn, theo khung. Quản trị nền tảng ở trang quản trị Classail riêng (apps/admin).
  const userRole: Role =
    role === 'admin' ? 'admin' : orgTeacher ? 'teacher' : 'personal';
  const t = useT(aShell);
  // Dưới 1024px thanh bên 256px chiếm chỗ và đè lên nội dung khi xuống dòng: đổi sang thanh trên gọn.
  const narrow = useIsMobile();
  const [collapsed, toggleCollapsed] = useSideCollapsed();
  const { pathname } = useLocation();
  const activeId = active && navId(active);
  const items: { id: TeacherNavId; icon: typeof User; to: string }[] =
    role === 'admin'
      ? [
          { id: 'members', icon: Users, to: P.orgMembers },
          // Quản trị tổ chức tạo giải cấp tổ chức (BR-31, RB-111); ẩn sau cờ (lib/features.ts).
          ...(FEATURES.tournaments
            ? [
                {
                  id: 'tournaments' as const,
                  icon: Trophy,
                  to: P.tournaments(),
                },
              ]
            : []),
        ]
      : [
          { id: 'quiz', icon: BookOpen, to: P.quizzes },
          { id: 'activities', icon: Play, to: P.activities },
          // Lớp chỉ có trong tổ chức.
          ...(orgTeacher
            ? [
                { id: 'subjects' as const, icon: BookOpen, to: P.subjects },
                { id: 'classes' as const, icon: Users, to: P.classes },
                // Trò chơi, Phòng thi ẩn ở v1.0 (lib/features.ts).
                ...(FEATURES.games
                  ? [{ id: 'games' as const, icon: Gamepad2, to: P.games }]
                  : []),
                ...(FEATURES.examRooms
                  ? [
                      {
                        id: 'examRooms' as const,
                        icon: DoorOpen,
                        to: P.examRooms,
                      },
                    ]
                  : []),
                // Giải đấu trong tổ chức, lớp (BR-31): giảng viên tạo, dẫn giải của lớp mình.
                ...(FEATURES.tournaments
                  ? [
                      {
                        id: 'tournaments' as const,
                        icon: Trophy,
                        to: P.tournaments(),
                      },
                    ]
                  : []),
              ]
            : []),
        ];
  // Cài đặt không có mục riêng: đã có trong menu người dùng (AccountMenu). Quản trị nền tảng (RB-98) không có lối vào
  // ở đây: dùng trang quản trị Classail riêng, đăng nhập riêng (ADR-0009).
  const link = (it: (typeof items)[number]) => (
    <Link
      key={it.id}
      to={it.to}
      className={`navitem ${it.id === activeId ? 'navitem-active' : ''}`}
      aria-current={it.id === activeId ? 'page' : undefined}
      title={collapsed ? t(`teacherNav.${it.id}`) : undefined}
    >
      <Ic i={it.icon} size={18} />
      <span className="navtext">{t(`teacherNav.${it.id}`)}</span>
    </Link>
  );
  // Thanh bên rộng: lớp nằm trong nhóm "Lớp của tôi" nên bỏ mục Lớp ở nhóm Làm việc. Mục đang chọn của trang lớp
  // (`classes`) được tô ở nhóm đó: trang danh sách tô "Tất cả lớp", trang một lớp tô đúng lớp.
  const sideItems = items.filter((it) => it.id !== 'classes');
  const classGroup = role !== 'admin' && orgTeacher;
  const onClassList =
    activeId === 'classes' && /^\/teacher\/classes\/?$/.test(pathname ?? '');
  const headerActions = (
    <>
      <Bell_ />
      {actions}
    </>
  );
  const header =
    wave && !narrow ? (
      // Lề âm bằng đệm của khối nội dung (28) để dải tràn sát mép; đệm đáy 118 chừa chỗ cho sóng.
      <WaveBand
        aria-labelledby="shell-title"
        boats={[{ size: 84, right: 84, bottom: 30, rotate: -6 }]}
        style={{ margin: '-28px -28px 0', padding: '30px 28px 118px' }}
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
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              flex: '1 1 300px',
              minWidth: 0,
            }}
          >
            {wave.greeting && <p className="wave-hello">{wave.greeting}</p>}
            <h1
              id="shell-title"
              className="wave-title"
              style={{
                fontSize: 34,
                lineHeight: '40px',
              }}
            >
              {title}
            </h1>
            {sub && <p className="wave-lead">{sub}</p>}
          </div>
          <div
            className="shell-actions wave-on-sea"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              alignItems: 'center',
              paddingTop: 2,
            }}
          >
            {headerActions}
          </div>
        </header>
      </WaveBand>
    ) : (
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
        <div
          className="shell-actions"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
          }}
        >
          {headerActions}
        </div>
      </header>
    );
  const content = (
    <div
      style={{
        padding: narrow ? '20px 16px 28px' : 28,
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
        width: '100%',
        minWidth: 0,
      }}
    >
      {header}
      {children}
    </div>
  );
  // Tài khoản soạn quiz ngoài tổ chức: không có thanh bên quản lý, chỉ thanh trên gọn (quiz của tôi ở trang vào).
  if (role !== 'admin' && isPersonalAuthor(me)) {
    const top = [
      {
        id: 'quiz' as const,
        icon: BookOpen,
        to: P.enter,
        label: t('personalNav.myQuizzes'),
      },
      {
        id: 'activities' as const,
        icon: Play,
        to: P.activities,
        label: t('teacherNav.activities'),
      },
    ];
    return (
      <div
        className="aq page-bg role-teacher"
        style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
      >
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 12,
            padding: '10px 28px',
            background: 'var(--bg)',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <Link
            to={P.enter}
            aria-label={t('backToEnter')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: 'var(--ink)',
              textDecoration: 'none',
            }}
          >
            <LogoMark wordmark />
          </Link>
          <nav
            aria-label={t('navigation')}
            style={{ display: 'flex', gap: 4, marginLeft: 12 }}
          >
            {top.map((it) => (
              <Link
                key={it.id}
                to={it.to}
                className={`btn btn-sm ${it.id === activeId ? 'btn-secondary' : 'btn-ghost'}`}
                aria-current={it.id === activeId ? 'page' : undefined}
              >
                <Ic i={it.icon} size={16} />
                {it.label}
              </Link>
            ))}
          </nav>
          <span style={{ flex: 1 }} />
          <AccountMenu compact role={userRole} />
        </header>
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          {banner}
          <div
            style={{
              width: '100%',
              maxWidth: 1180,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {content}
          </div>
        </main>
      </div>
    );
  }
  const roleMark = <RoleDot role={userRole} />;
  if (narrow) {
    const compactItem: React.CSSProperties = {
      flex: 'none',
      height: 38,
      padding: '0 12px',
      whiteSpace: 'nowrap',
    };
    return (
      <div
        className={`aq page-bg role-${role === 'admin' ? 'admin' : 'teacher'}`}
        style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}
      >
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: '8px 16px 6px',
            background: 'var(--sidebar)',
            boxShadow: '0 1px 0 var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link
              to={P.enter}
              aria-label={t('backToEnter')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--ink)',
                textDecoration: 'none',
              }}
            >
              <LogoMark size={32} wordmark />
            </Link>
            {roleMark}
            <span style={{ flex: 1 }} />
            <AccountMenu compact role={userRole} roleAvatar={false} />
          </div>
          <nav
            aria-label={t('navigation')}
            className="scroll-x-thin"
            style={{
              display: 'flex',
              gap: 4,
              overflowX: 'auto',
              paddingBottom: 4,
            }}
          >
            {items.map((it) => (
              <Link
                key={it.id}
                to={it.to}
                className={`navitem ${it.id === activeId ? 'navitem-active' : ''}`}
                aria-current={it.id === activeId ? 'page' : undefined}
                style={compactItem}
              >
                <Ic i={it.icon} size={18} />
                {t(`teacherNav.${it.id}`)}
              </Link>
            ))}
            {role !== 'admin' && (
              <Link to={P.enter} className="navitem" style={compactItem}>
                <Ic i={KeyRound} size={18} />
                {t('join.enterCode')}
              </Link>
            )}
          </nav>
        </header>
        <main
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {banner}
          {content}
        </main>
      </div>
    );
  }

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
        className={`teacher-side ${collapsed ? 'is-collapsed' : ''}`}
        style={{
          flex: collapsed ? '0 0 76px' : '0 0 256px',
          // Không để tên tổ chức dài đẩy thanh bên rộng ra.
          minWidth: 0,
          maxWidth: collapsed ? 76 : 256,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          padding: 12,
          background: 'var(--sidebar)',
          borderRight: '1.5px solid var(--sidebar-border)',
          position: 'sticky',
          top: 0,
          alignSelf: 'flex-start',
          minHeight: '100vh',
        }}
      >
        <div className="side-head">
          {collapsed ? (
            <Link
              to={P.enter}
              aria-label={t('backToEnter')}
              className="side-logo"
            >
              <LogoMark />
            </Link>
          ) : (
            <Brand />
          )}
          <JoinPinButton />
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm side-toggle"
            onClick={toggleCollapsed}
            aria-label={collapsed ? t('expandSide') : t('collapseSide')}
            aria-expanded={!collapsed}
            title={collapsed ? t('expandSide') : t('collapseSide')}
          >
            <Ic i={collapsed ? ChevronsRight : ChevronsLeft} size={18} />
          </button>
        </div>
        <span className="navlabel">
          <span className="navtext">
            {role === 'admin'
              ? t('teacherNav.groupOrg')
              : t('teacherNav.groupWork')}
          </span>
        </span>
        {(classGroup ? sideItems : items).map(link)}
        {classGroup && (
          <ClassNavGroup collapsed={collapsed} allActive={onClassList} />
        )}
        <div style={{ flex: 1 }} />
        <AccountMenu rail={collapsed} role={userRole} />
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
        {content}
      </main>
    </div>
  );
}
