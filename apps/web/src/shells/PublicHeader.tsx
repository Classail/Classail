'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  Globe,
  House,
  LifeBuoy,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, Drawer, Ic } from '@classail/ui';
import { Link } from '@classail/web-core/router';
import { useMe, useSession } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { P, homeFor } from '../routes';
import { useIsMobile } from '../lib/useIsMobile';
import { useSettingsDialog } from '../lib/settingsDialog';
import { gHelp } from '../lib/i18n/messages/g-help';
import { AccountMenu } from './AccountMenu';
import { Bell_, LogoMark } from './parts';

type TabId = 'home' | 'community';

const TABS: { id: TabId; to: string; icon: LucideIcon }[] = [
  { id: 'home', to: P.enter, icon: House },
  { id: 'community', to: P.explore, icon: Globe },
];

/** Tab của trang đang mở; Tự chơi và mở phòng từ quiz công khai thuộc Cộng đồng. Trang khác không chọn tab nào. */
function activeTab(path: string): TabId | null {
  if (path === P.enter) return 'home';
  return /^\/(explore|practice|play)(\/|$)/.test(path) ? 'community' : null;
}

/**
 * Đầu trang của các trang ngoài khu làm việc: trang vào và mọi trang dùng PublicShell (màn MG-03, MG-12). Tab Trang chủ,
 * Cộng đồng; khách có Đăng nhập, Đăng ký; người đã đăng nhập có một nút Vào làm việc mở giao diện dùng gần nhất, chuông
 * và menu tài khoản. Ở đây tài khoản không mang vai trò: mọi tài khoản thường vừa dạy vừa học được (RB-46). Điện thoại:
 * các mục nằm trong drawer mở bằng ☰.
 */
export function PublicHeader() {
  const phone = useIsMobile(768);
  const me = useMe();
  const loading = useSession((s) => s.status === 'loading');
  const mode = useSession((s) => s.mode);
  const t = useT(aShell);
  const active = activeTab(usePathname());

  if (phone)
    return (
      <header className="m mhead has-menu public-mhead">
        <PublicDrawer active={active} />
        <span className="mhead-title">
          <HomeLogo size={28} />
        </span>
        {me && (
          <span className="mhead-end">
            <Bell_ mobile />
          </span>
        )}
      </header>
    );

  return (
    <header className="topnav">
      <div className="topnav-in">
        <HomeLogo size={32} />
        <nav className="topnav-tabs" aria-label={t('navigation')}>
          {TABS.map((tab) => (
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
                <Button to={homeFor(mode)} variant="secondary" size="sm">
                  {t('publicNav.work')}
                  <Ic i={ArrowRight} size={16} />
                </Button>
                <Bell_ />
                <AccountMenu compact showName noRole />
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

/** Drawer ☰ của trang ngoài trên điện thoại; hộp Cài đặt mở thì drawer đóng (như drawer của Người học). */
function PublicDrawer({ active }: { active: TabId | null }) {
  const me = useMe();
  const loading = useSession((s) => s.status === 'loading');
  const mode = useSession((s) => s.mode);
  const t = useT(aShell);
  const th = useT(gHelp);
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
            style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            {TABS.map((tab) => (
              <Link
                key={tab.id}
                to={tab.to}
                className={`navitem ${tab.id === active ? 'navitem-active' : ''}`}
                aria-current={tab.id === active ? 'page' : undefined}
                onClick={close}
              >
                <Ic i={tab.icon} size={18} />
                {t(`publicNav.${tab.id}`)}
              </Link>
            ))}
            {me && (
              <Link to={homeFor(mode)} className="navitem" onClick={close}>
                <Ic i={ArrowRight} size={18} />
                {t('publicNav.work')}
              </Link>
            )}
          </nav>
          <div style={{ flex: 1, minHeight: 16 }} />
          {me ? (
            <AccountMenu
              noRole
              onNavigate={close}
              onSettings={() => {
                close();
                openSettings();
              }}
            />
          ) : (
            !loading && (
              <>
                <Link to={P.help()} className="navitem" onClick={close}>
                  <Ic i={LifeBuoy} size={18} />
                  {th('menu')}
                </Link>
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
              </>
            )
          )}
        </>
      )}
    </Drawer>
  );
}
