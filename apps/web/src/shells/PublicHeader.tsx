'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Globe,
  House,
  LifeBuoy,
  LogOut,
  MessageSquare,
  Play,
  Settings,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, Drawer, Ic } from '@classail/ui';
import { Link, useNavigate } from '@classail/web-core/router';
import {
  isAdminAccount,
  managesOrg,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { MyAvatar } from '../components/AccountAvatar';
import { P } from '../routes';
import { useIsMobile } from '../lib/useIsMobile';
import { useSettingsDialog } from '../lib/settingsDialog';
import { feedbackChannel, openFeedback } from '../lib/feedback';
import { gFeedback } from '../lib/i18n/messages/g-feedback';
import { gHelp } from '../lib/i18n/messages/g-help';
import { AccountMenu } from './AccountMenu';
import { NotificationBell } from './NotificationBell';
import { LogoMark } from './parts';

type TabId = 'home' | 'community' | 'groups' | 'quiz' | 'activities';
type TabItem = { id: TabId; to: string; icon: LucideIcon };

const PUBLIC_TABS: TabItem[] = [
  { id: 'home', to: P.enter, icon: House },
  { id: 'community', to: P.explore, icon: Globe },
];
/** Mọi tài khoản thường có cùng năm mục (RB-149), không chia theo vai trò. */
const TABS: TabItem[] = [
  ...PUBLIC_TABS,
  { id: 'groups', to: P.groups, icon: Users },
  { id: 'quiz', to: P.quizzes, icon: BookOpen },
  { id: 'activities', to: P.activities, icon: Play },
];

/**
 * Tab của trang đang mở. Quiz công khai, tự chơi và mở phòng từ đó thuộc Quiz (khách không có tab này); bài được giao, kết quả và điểm của mình
 * (`/learn`) mở từ Trang chủ nên thuộc Trang chủ, riêng vào nhóm bằng mã thuộc Nhóm. Theo dõi bài giao thuộc Hoạt động;
 * môn học, bài kiểm tra giấy, phòng thi, giải đấu mở từ Nhóm. Trang khác (Trợ giúp, đăng nhập…) không chọn tab nào.
 */
function activeTab(path: string): TabId | null {
  if (path === P.enter) return 'home';
  if (path === P.joinClass()) return 'groups';
  if (path === P.publicQuizzes()) return 'quiz';
  if (path.startsWith('/teacher/assignments/')) return 'activities';
  if (path.startsWith(P.games)) return 'quiz';
  const top = /^\/([a-z]+)/.exec(path);
  switch (top?.[1]) {
    case 'learn':
      return 'home';
    case 'explore':
      return 'community';
    case 'practice':
    case 'play':
      return 'quiz';
    case 'groups':
    case 'teacher':
    case 'tournaments':
      return 'groups';
    case 'quizzes':
      return 'quiz';
    case 'activities':
      return 'activities';
    default:
      return null;
  }
}

/** Mục của đầu trang: tài khoản thường đủ năm mục; khách và quản trị tổ chức chỉ Trang chủ, Cộng đồng. */
function useTabs() {
  const me = useMe();
  return me && !isAdminAccount(me) ? TABS : PUBLIC_TABS;
}

/**
 * Đầu trang chung của web (RB-149, DESIGN.md §3b): năm tab Trang chủ, Cộng đồng, Nhóm, Quiz, Hoạt động, chuông và menu
 * tài khoản. Khách thấy Trang chủ, Cộng đồng và Đăng nhập, Đăng ký. Tài khoản quản trị một tổ chức có thêm nút Vào làm
 * việc sang trang Thành viên. Điện thoại: các mục nằm trong drawer mở bằng ☰, `title` thay logo ở giữa.
 */
export function PublicHeader({
  title,
  phoneEnd,
}: {
  title?: React.ReactNode;
  /** Điện thoại: nội dung bên phải thay cho chuông (trang Thông báo hiện số mới). */
  phoneEnd?: React.ReactNode;
} = {}) {
  const phone = useIsMobile(768);
  const me = useMe();
  const loading = useSession((s) => s.status === 'loading');
  const t = useT(aShell);
  const active = activeTab(usePathname());
  const tabs = useTabs();

  if (phone)
    return (
      <header className="m mhead has-menu public-mhead">
        <PublicDrawer active={active} />
        <span className="mhead-title">{title ?? <HomeLogo size={28} />}</span>
        {me && (
          <span className="mhead-end">
            {phoneEnd ?? <NotificationBell mobile />}
          </span>
        )}
      </header>
    );

  return (
    <header className="topnav">
      <div className="topnav-in">
        <HomeLogo size={32} />
        <nav className="topnav-tabs" aria-label={t('navigation')}>
          {tabs.map((tab) => (
            <Link
              key={tab.id}
              to={tab.to}
              className={`topnav-tab${tab.id === active ? ' topnav-on' : ''}`}
              aria-current={tab.id === active ? 'page' : undefined}
            >
              {t(`publicNav.${tab.id}`)}
            </Link>
          ))}
        </nav>
        {/* Đang tải phiên thì để trống, không nháy nút của khách. */}
        {!loading && (
          <div className="topnav-end">
            {me ? (
              <>
                {managesOrg(me) && (
                  <Button to={P.orgMembers} variant="secondary" size="sm">
                    {t('publicNav.work')}
                    <Ic i={ArrowRight} size={16} />
                  </Button>
                )}
                <NotificationBell />
                <AccountMenu compact showName />
              </>
            ) : (
              <>
                <Button to={P.login()} variant="ghost" size="sm">
                  {t('public.signIn')}
                </Button>
                <Button to={P.register} variant="secondary" size="sm">
                  {t('public.signUp')}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function HomeLogo({ size }: { size: number }) {
  const t = useT(aShell);
  return (
    <Link
      to={P.enter}
      className="topnav-logo tap-link"
      aria-label={t('backToEnter')}
    >
      <LogoMark wordmark size={size} />
    </Link>
  );
}

/**
 * Drawer ☰ trên điện thoại: các mục của đầu trang; đáy là Trợ giúp, Góp ý, Cài đặt, Đăng xuất và khối tài khoản (chỉ để xem
 * đang đăng nhập bằng ai). Hộp Cài đặt mở thì drawer đóng, để focus vào được hộp.
 */
function PublicDrawer({ active }: { active: TabId | null }) {
  const me = useMe();
  const loading = useSession((s) => s.status === 'loading');
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const t = useT(aShell);
  const th = useT(gHelp);
  const tf = useT(gFeedback);
  const tabs = useTabs();
  const [open, setOpen] = useState(false);
  const openSettings = useSettingsDialog((s) => s.open);
  const settingsOpen = useSettingsDialog((s) => s.section !== null);
  useEffect(() => {
    if (settingsOpen) setOpen(false);
  }, [settingsOpen]);
  return (
    <Drawer
      openLabel={t('drawer.open')}
      label={t('drawer.label')}
      isOpen={open}
      onOpenChange={setOpen}
      className="m"
    >
      {(close) => (
        <>
          <div className="mdrawer-head">
            <LogoMark wordmark size={36} />
            <button
              type="button"
              className="btn btn-quiet btn-icon mdrawer-close"
              aria-label={t('drawer.close')}
              title={t('drawer.close')}
              onClick={close}
            >
              <Ic i={X} size={20} />
            </button>
          </div>
          <nav
            aria-label={t('navigation')}
            style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            {tabs.map((tab) => (
              <Link
                key={tab.id}
                to={tab.to}
                className={`navitem ${tab.id === active ? 'navitem-active' : ''}`}
                aria-current={tab.id === active ? 'page' : undefined}
                onClick={close}
              >
                <Ic i={tab.icon} size={20} />
                {t(`publicNav.${tab.id}`)}
              </Link>
            ))}
            {managesOrg(me) && (
              <Link to={P.orgMembers} className="navitem" onClick={close}>
                <Ic i={ArrowRight} size={20} />
                {t('publicNav.work')}
              </Link>
            )}
          </nav>
          <div style={{ flex: 1, minHeight: 16 }} />
          <Link to={P.help()} className="navitem" onClick={close}>
            <Ic i={LifeBuoy} size={20} />
            {th('menu')}
          </Link>
          {feedbackChannel() && (
            <button
              type="button"
              className="navitem"
              onClick={() => {
                close();
                openFeedback();
              }}
            >
              <Ic i={MessageSquare} size={20} />
              {tf('title')}
            </button>
          )}
          {me ? (
            <>
              <button
                type="button"
                className="navitem"
                aria-haspopup="dialog"
                onClick={() => {
                  close();
                  openSettings();
                }}
              >
                <Ic i={Settings} size={20} />
                {t('menu.settings')}
              </button>
              <button
                type="button"
                className="navitem"
                onClick={() => {
                  close();
                  void signOut('local').then(() => nav(P.login()));
                }}
              >
                <Ic i={LogOut} size={20} />
                {t('menu.signOut')}
              </button>
              <div className="mdrawer-account">
                <MyAvatar />
                <span>
                  <span className="mdrawer-name">{me.name}</span>
                  <span className="cap muted">{me.email}</span>
                </span>
              </div>
            </>
          ) : (
            !loading && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: '12px 6px 6px',
                }}
              >
                <Button to={P.login()} variant="secondary" onClick={close}>
                  {t('public.signIn')}
                </Button>
                <Button to={P.register} variant="secondary" onClick={close}>
                  {t('public.signUp')}
                </Button>
              </div>
            )
          )}
        </>
      )}
    </Drawer>
  );
}
