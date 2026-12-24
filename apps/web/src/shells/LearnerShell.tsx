'use client';

import { useEffect, useState } from 'react';
import type { LiveTheme } from '@classail/contracts';
import { Link } from '@classail/web-core/router';
import {
  Award,
  History,
  House,
  KeyRound,
  Trophy,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, Drawer, Ic } from '@classail/ui';
import { RoleBadge, RoleDot, type Role } from '@classail/ui';
import { WaveBand } from '@classail/ui';
import { P } from '../routes';
import { FEATURES } from '../lib/features';
import { LiveBackdrop, liveStageProps } from '../lib/liveTheme';
import { useIsMobile } from '../lib/useIsMobile';
import { AccountMenu } from './AccountMenu';
import { useSettingsDialog } from '../lib/settingsDialog';
import { Bell_, Brand, JoinPinButton, LogoMark } from './parts';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';

/** Mục điều hướng Người học (thanh bên desktop và drawer mobile). */
export type LearnerNavId =
  'home' | 'classes' | 'grades' | 'history' | 'tournaments';

/**
 * Nhóm Học tập (DESIGN.md §3b), dùng chung cho thanh bên desktop và drawer mobile. Tài khoản không phải trang: drawer
 * thêm mục Tài khoản mở hộp Cài đặt, desktop để tài khoản ở khối cuối thanh bên.
 */
const NAV: { id: LearnerNavId; icon: LucideIcon; to: string }[] = [
  { id: 'home', icon: House, to: P.learnerHome },
  { id: 'classes', icon: Users, to: P.myClasses },
  { id: 'grades', icon: Award, to: P.myGrades },
  { id: 'history', icon: History, to: P.history },
  // Giải đấu của tổ chức, lớp mình (BR-31); ẩn sau cờ (lib/features.ts).
  ...(FEATURES.tournaments
    ? [{ id: 'tournaments' as const, icon: Trophy, to: P.tournaments() }]
    : []),
];

type Props = {
  title: React.ReactNode;
  /** Phần bên phải thanh tiêu đề (trạng thái lưu, timer, …). */
  right?: React.ReactNode;
  children: React.ReactNode;
  /** Thanh hành động cố định ở đáy (mobile) hoặc cuối cột (desktop). */
  footer?: React.ReactNode;
  banner?: React.ReactNode;
  /** Mục đang mở ở thanh bên và drawer; `null` khi màn không thuộc mục nào (Thông báo). */
  active?: LearnerNavId | null;
  role?: Extract<Role, 'learner' | 'guest' | 'invite' | 'admin'>;
  /** Có thanh bên (Người học) hay không (Khách live: không thanh bên, cột 640). */
  sidebar?: boolean;
  /**
   * Mobile: nút ☰ ở đầu trang mở drawer điều hướng (màn điều hướng chính: Trang chính, Lớp của tôi, Kết quả bài, Lịch
   * sử, Điểm của tôi, Thông báo). Màn làm bài, vào lớp, lời mời tắt đi và giữ đầu trang cũ. Không có thanh tab dưới.
   */
  menu?: boolean;
  /** Bỏ chuông thông báo (màn làm bài, live). */
  noBell?: boolean;
  /** Mobile: cuộn bên trong khung thay vì cuộn trang (màn làm bài, live). */
  fixedHeight?: boolean;
  /** Sân khấu (`theme-stage`, nền tối): màn live của khách và người học (DESIGN.md §1, §5). */
  stage?: boolean;
  /** Chủ đề Phòng Live (BRD mục 7.11), chỉ đi cùng `stage`: bộ màu và lớp icon nền. */
  liveTheme?: LiveTheme;
  /**
   * Chỉ S-01 trên máy tính (có thanh bên): thanh tiêu đề thành dải sóng rộng hết vùng nội dung (DESIGN.md §2b), chữ
   * căn theo cột 760px như nội dung bên dưới. Điện thoại giữ thanh tiêu đề thường (dải sóng chưa có thiết kế).
   */
  wave?: {
    hello: React.ReactNode;
    name: React.ReactNode;
    sub?: React.ReactNode;
  };
};

/**
 * Learner / Guest: một cột ở < 1024px (header 52, nội dung, hành động ở đáy), có thanh bên 256px
 * và cột nội dung 760px từ 1024px. Khách live dùng `sidebar={false}`: cột 640, thanh tiêu đề có logo.
 */
export function LearnerShell({
  title,
  right,
  children,
  footer,
  banner,
  active = 'home',
  role = 'learner',
  sidebar = true,
  menu = true,
  noBell,
  fixedHeight,
  stage,
  liveTheme,
  wave,
}: Props) {
  const live = liveStageProps(liveTheme);
  const backdrop = liveTheme && <LiveBackdrop theme={liveTheme} />;
  const mobile = useIsMobile();
  const t = useT(aShell);
  const themeCls = `role-${role === 'invite' ? 'admin' : role}${stage ? ' theme-stage' : ''}`;
  const bell = !noBell && role === 'learner' ? <Bell_ /> : null;
  // Vai trò bằng ô tròn màu + biểu tượng; trang lời mời giữ nhãn chữ "Tổ chức" (ngữ cảnh tổ chức, không phải vai trò).
  // Đầu trang điện thoại không có ô vai trò: người học chỉ có ☰, tiêu đề (logo ở Trang chính) và chuông, vai trò xem ở
  // huy hiệu ảnh đại diện trong drawer (chốt 12/12); khách Phòng Live chỉ có logo, tên quiz, nhãn trạng thái
  // (chốt 14/12). Desktop giữ ô vai trò.
  const roleMark =
    role === 'invite' ? (
      <RoleBadge role="invite" />
    ) : mobile && (role === 'learner' || role === 'guest') ? (
      stage && !sidebar ? (
        <LogoMark size={28} />
      ) : null
    ) : (
      <RoleDot role={role} />
    );
  const withMenu = menu && sidebar && role === 'learner';

  if (mobile) {
    return (
      <div
        {...live}
        className={`aq m page-bg ${themeCls}${live.className}`}
        style={{
          width: '100%',
          minHeight: fixedHeight ? undefined : '100dvh',
          height: fixedHeight ? '100dvh' : undefined,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          overflow: fixedHeight ? 'hidden' : undefined,
        }}
      >
        {backdrop}
        {withMenu ? (
          // Đầu trang có ☰ (artboard MobileHeader): cao 52, nền surface, viền dưới; ☰, tiêu đề, chuông.
          <header
            className="mhead has-menu"
            style={{ position: 'sticky', top: 0, zIndex: 20 }}
          >
            <LearnerDrawer active={active} role={role} themeCls={themeCls} />
            {roleMark}
            <span className="mhead-title">{title}</span>
            <span className="mhead-end">
              {right}
              {!noBell && role === 'learner' && <Bell_ mobile />}
            </span>
          </header>
        ) : (
          <header
            style={{
              height: 60,
              flex: 'none',
              padding: '0 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              background: 'var(--bg)',
              position: 'sticky',
              top: 0,
              zIndex: 20,
            }}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
              }}
            >
              {roleMark}
              <span
                className="sm md"
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {title}
              </span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {right}
              {bell}
            </span>
          </header>
        )}
        {banner}
        <main
          style={{
            flex: 1,
            minHeight: 0,
            overflow: fixedHeight ? 'auto' : undefined,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {children}
        </main>
        {footer && (
          <footer
            style={{
              margin: '0 8px 8px',
              padding: '14px 16px 18px',
              background: 'var(--surface)',
              borderRadius: 28,
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              position: 'sticky',
              bottom: 0,
              zIndex: 20,
            }}
          >
            {footer}
          </footer>
        )}
      </div>
    );
  }

  const waveBand = sidebar && wave;
  const width = waveBand ? 760 : sidebar ? undefined : 640;
  const lead = sidebar ? (
    <span
      className="h3"
      style={{
        minWidth: 0,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {title}
    </span>
  ) : (
    <span
      style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}
    >
      <LogoMark wordmark />
      {roleMark}
      <span
        className="md"
        style={{
          minWidth: 0,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          color: 'var(--muted-foreground)',
        }}
      >
        {title}
      </span>
    </span>
  );
  return (
    <div
      {...live}
      className={`aq page-bg ${themeCls}${live.className}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        width: '100%',
        minHeight: '100vh',
        position: 'relative',
      }}
    >
      {backdrop}
      {sidebar && (
        <nav
          aria-label={t('navigation')}
          style={{
            flex: '0 0 256px',
            minWidth: 0,
            maxWidth: 256,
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
          <LearnerSideNav active={active} />
          <div style={{ flex: 1 }} />
          <AccountMenu role={role === 'invite' ? 'admin' : role} />
        </nav>
      )}
      <div
        style={{
          flex: '999 1 560px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {waveBand ? (
          <WaveBand
            aria-labelledby="shell-title"
            boats={[{ size: 80, right: 72, bottom: 30, rotate: -6 }]}
            style={{ padding: '30px 40px 118px' }}
          >
            <div
              style={{
                width: 760,
                maxWidth: '100%',
                margin: '0 auto',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 16,
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span className="wave-hello">{wave.hello}</span>
                <h1
                  id="shell-title"
                  className="wave-title"
                  style={{
                    fontSize: 32,
                    lineHeight: '38px',
                  }}
                >
                  {wave.name}
                </h1>
                {wave.sub && <span className="wave-lead">{wave.sub}</span>}
              </div>
              <span
                className="wave-on-sea"
                style={{ display: 'flex', alignItems: 'center', gap: 10 }}
              >
                {right}
                {bell}
              </span>
            </div>
          </WaveBand>
        ) : (
          <header
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              minHeight: 64,
              padding: '0 28px',
              background: 'var(--bg)',
            }}
          >
            {lead}
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {right}
              {bell}
            </span>
          </header>
        )}
        {banner}
        {/* Vùng nội dung chính (landmark main) để trình đọc màn hình nhảy tới. */}
        <main
          style={{
            flex: 1,
            padding: '28px 24px',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: width,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            {children}
            {footer && (
              <div
                className="dfoot"
                style={{
                  marginTop: 'auto',
                  paddingTop: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                {footer}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

/**
 * Phần trên thanh bên Người học (artboard Sidebar), dùng chung cho desktop và drawer mobile. Desktop: logo kèm dòng
 * phụ và nút nhập PIN dạng icon. Drawer (`close`): hàng đầu là logo kèm chữ Classail 24px và nút Đóng, rồi nút "Nhập mã
 * PIN tham gia" rộng hết drawer, nhóm Học tập thêm mục Tài khoản (mở hộp Cài đặt ở phần tài khoản). Chọn mục nào cũng
 * đóng drawer.
 */
function LearnerSideNav({
  active,
  close,
}: {
  active: LearnerNavId | null;
  /** Có thì đang ở drawer: đóng drawer. */
  close?: () => void;
}) {
  const t = useT(aShell);
  const openSettings = useSettingsDialog((s) => s.open);
  const items = (
    <>
      <span className="navlabel">{t('learnerNav.group')}</span>
      {NAV.map((n) => (
        <Link
          key={n.id}
          to={n.to}
          className={`navitem ${n.id === active ? 'navitem-active' : ''}`}
          aria-current={n.id === active ? 'page' : undefined}
          onClick={close}
        >
          <Ic i={n.icon} size={18} />
          {t(`learnerNav.${n.id}`)}
        </Link>
      ))}
    </>
  );
  if (!close)
    return (
      <>
        <div className="side-head">
          <Brand />
          <JoinPinButton />
        </div>
        {items}
      </>
    );
  return (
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
      <Button
        to={P.enter}
        variant="secondary"
        icon={KeyRound}
        full
        className="mdrawer-pin"
        onClick={close}
      >
        {t('join.pinTitle')}
      </Button>
      <nav
        aria-label={t('navigation')}
        style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        {items}
        <button
          type="button"
          className="navitem"
          aria-haspopup="dialog"
          onClick={() => {
            close();
            openSettings('account');
          }}
        >
          <Ic i={UserRound} size={18} />
          {t('learnerNav.account')}
        </button>
      </nav>
    </>
  );
}

/**
 * Nút ☰ và drawer điều hướng của Người học trên mobile (DESIGN.md §3b "Drawer mobile"): thanh bên Web ở chế độ drawer,
 * khối tài khoản ở đáy. Hộp Cài đặt mở (từ mục Tài khoản hay menu tài khoản) thì drawer đóng.
 */
function LearnerDrawer({
  active,
  role,
  themeCls,
}: {
  active: LearnerNavId | null;
  role: Role;
  themeCls: string;
}) {
  const t = useT(aShell);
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
      className={`m ${themeCls}`}
    >
      {(close) => (
        <>
          <LearnerSideNav active={active} close={close} />
          <div style={{ flex: 1, minHeight: 16 }} />
          <AccountMenu
            role={role}
            onSettings={() => {
              close();
              openSettings();
            }}
          />
        </>
      )}
    </Drawer>
  );
}

/** Khách và người học khi chơi live: cùng khung, không thanh bên, không chuông, Sân khấu. */
export function GuestShell(
  p: Omit<Props, 'sidebar' | 'role' | 'noBell'> & {
    role?: 'guest' | 'learner';
  },
) {
  return (
    <LearnerShell
      {...p}
      sidebar={false}
      role={p.role ?? 'guest'}
      noBell
      menu={false}
      stage
    />
  );
}
