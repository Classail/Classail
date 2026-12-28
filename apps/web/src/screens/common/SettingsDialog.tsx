'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useNavigate } from '@classail/web-core/router';
import {
  KeyRound,
  Languages,
  LogOut,
  Package,
  Plug,
  ShieldCheck,
  SunMoon,
  User,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  ErrorState,
  Ic,
  Notice,
  Radio,
  Skel,
  TextField,
  toast,
} from '@classail/ui';
import {
  ACCOUNT_LIMITS,
  type InvitationView,
  type MeResponse,
  type OrgRole,
} from '@classail/contracts';
import { api, errorMessage, fieldErrors } from '@classail/web-core/api';
import { ThemeSwitch } from '@classail/ui';
import { LanguageSwitch } from '@classail/ui';
import { common, tr, useT } from '@classail/web-core/i18n';
import { aAccount } from '../../lib/i18n/messages/a-account';
import { preferences } from '@classail/web-core/i18n/messages/preferences';
import { useApiQuery } from '@classail/web-core/query';
import { useMe, useSession } from '@classail/web-core/session';
import { useIsMobile } from '../../lib/useIsMobile';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';
import { useSettingsDialog } from '../../lib/settingsDialog';
import {
  P,
  SETTINGS_PARAM,
  SETTINGS_SECTIONS,
  isSettingsSection,
  type SettingsSection,
} from '../../routes';
import { AppVersion } from '../../components/AppVersion';
import { AvatarSettings } from './AvatarSettings';
import { AccountPrivacyControls } from './AccountPrivacyControls';
import { LmsSection } from './LmsSection';
import { PlanSection } from './PlanSection';
import { FEATURES } from '../../lib/features';

/** Nhãn vai trò trong tổ chức; dịch lúc gọi (trong lúc vẽ hay trong toast). */
const orgRoleLabel = (role: OrgRole) => tr(aAccount, `account.orgRole.${role}`);

const SECTION_ICONS: Record<SettingsSection, LucideIcon> = {
  account: User,
  plan: Package,
  lms: Plug,
  appearance: SunMoon,
  language: Languages,
  privacy: ShieldCheck,
};

/**
 * C-07 Cài đặt (thay trang Tài khoản cũ): hộp thoại dùng chung cho mọi vai trò, gắn một lần ở Providers.
 * Danh sách mục bên trái (Tài khoản, Gói, Tích hợp LMS, Giao diện, Ngôn ngữ, Quyền riêng tư); dưới 768px hộp phủ cả màn hình
 * và các mục thành hàng tab cuộn ngang. Mở bằng `useSettingsDialog().open(mục)` hoặc `?settings=<mục>`.
 */
export function SettingsDialog() {
  const section = useSettingsDialog((s) => s.section);
  const close = useSettingsDialog((s) => s.close);
  const status = useSession((s) => s.status);
  useOpenFromUrl();
  // Đăng xuất (hay xoá tài khoản) khi hộp đang mở: đóng hộp.
  useEffect(() => {
    if (section && status === 'anonymous') close();
  }, [section, status, close]);
  if (!section || status === 'anonymous') return null;
  return <SettingsModal section={section} />;
}

/** `?settings=<mục>` trên đường dẫn: mở hộp rồi bỏ tham số khỏi URL; chưa đăng nhập thì sang đăng nhập rồi quay lại. */
function useOpenFromUrl() {
  const pathname = usePathname();
  const status = useSession((s) => s.status);
  const open = useSettingsDialog((s) => s.open);
  const nav = useNavigate();
  // useNavigate trả hàm mới mỗi lần vẽ: giữ trong ref để effect chỉ chạy khi đổi trang hay trạng thái đăng nhập.
  const navRef = useRef(nav);
  navRef.current = nav;
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get(SETTINGS_PARAM);
    if (value === null || status === 'loading') return;
    if (status === 'anonymous') {
      navRef.current(P.login(pathname + window.location.search), {
        replace: true,
      });
      return;
    }
    params.delete(SETTINGS_PARAM);
    const rest = params.toString();
    navRef.current(pathname + (rest ? `?${rest}` : '') + window.location.hash, {
      replace: true,
    });
    open(isSettingsSection(value) ? value : 'account');
  }, [pathname, status, open]);
}

function SettingsModal({ section }: { section: SettingsSection }) {
  const t = useT(aAccount);
  const tu = useT(aUi);
  const open = useSettingsDialog((s) => s.open);
  const close = useSettingsDialog((s) => s.close);
  const mobile = useIsMobile(768);
  const pathname = usePathname();
  const startPath = useRef(pathname);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Hộp con (chọn tổ chức) tự đóng bằng Escape: chỉ đóng Cài đặt khi không còn hộp nào khác mở.
      if (
        e.key === 'Escape' &&
        document.querySelectorAll('[role="dialog"]').length === 1
      )
        close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [close]);
  // Bấm liên kết trong hộp (Đổi mật khẩu, Xem lời mời) thì sang trang khác: đóng hộp.
  useEffect(() => {
    if (pathname !== startPath.current) close();
  }, [pathname, close]);

  const label = (id: SettingsSection) => t(`settings.section.${id}`);
  // Tài khoản quản trị tổ chức không có gói cá nhân (RB-43), nên cũng không tự nối LMS.
  const hasPlan = !!useMe()?.plan;
  const sections = SETTINGS_SECTIONS.filter(
    (id) => hasPlan || (id !== 'plan' && id !== 'lms'),
  );
  // Vùng cuộn không phải flex: để các thẻ bên trong giữ chiều cao thật, không bị co lại rồi tự hiện thanh cuộn.
  const body = (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        overflowY: 'auto',
        padding: mobile ? '4px 16px 24px' : '4px 24px 24px',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <SectionBody section={section} />
        {mobile && <AppVersion style={{ textAlign: 'center' }} />}
      </div>
    </div>
  );
  return (
    <div
      className="scrim-fixed"
      style={mobile ? { padding: 0 } : undefined}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={ref}
        className="card aq"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        style={{
          width: '100%',
          maxWidth: mobile ? undefined : 880,
          height: mobile ? '100%' : 'min(680px, 92vh)',
          borderRadius: mobile ? 0 : undefined,
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            padding: mobile ? '16px 16px 12px' : '20px 24px 16px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h2 id="settings-title" className="h2">
              {t('settings.title')}
            </h2>
            {!mobile && <p className="sm muted">{t('settings.sub')}</p>}
          </div>
          <button
            type="button"
            aria-label={tu('layout.close')}
            onClick={close}
            className="btn btn-ghost btn-icon btn-sm"
          >
            <Ic i={X} size={18} />
          </button>
        </header>
        {mobile ? (
          <>
            {/* Màn hẹp: hàng tab cuộn ngang thay vì tràn khỏi hộp. */}
            <nav
              aria-label={t('settings.navLabel')}
              style={{
                overflowX: 'auto',
                maxWidth: '100%',
                flex: 'none',
                padding: '0 16px 12px',
              }}
            >
              <div className="tabs">
                {sections.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`tab ${id === section ? 'tab-active' : ''}`}
                    aria-current={id === section ? 'true' : undefined}
                    style={{ minHeight: 44 }}
                    onClick={() => open(id)}
                  >
                    {label(id)}
                  </button>
                ))}
              </div>
            </nav>
            {body}
          </>
        ) : (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: '208px minmax(0, 1fr)',
            }}
          >
            <nav
              aria-label={t('settings.navLabel')}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                padding: '4px 12px 24px 16px',
                borderRight: '1px solid var(--border)',
              }}
            >
              {sections.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`navitem ${id === section ? 'navitem-active' : ''}`}
                  aria-current={id === section ? 'true' : undefined}
                  style={{
                    width: '100%',
                    border: 0,
                    background: id === section ? undefined : 'transparent',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                  onClick={() => open(id)}
                >
                  <Ic i={SECTION_ICONS[id]} size={18} />
                  {label(id)}
                </button>
              ))}
              <AppVersion style={{ marginTop: 'auto', paddingLeft: 12 }} />
            </nav>
            {body}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionBody({ section }: { section: SettingsSection }) {
  const t = useT(aAccount);
  const tp = useT(preferences);
  // Giao diện và ngôn ngữ không cần hồ sơ: đổi ngay trên máy, ThemeSwitch/LanguageSwitch tự lưu lên tài khoản.
  if (section === 'appearance')
    return (
      <PreferenceCard
        title={tp('theme.label')}
        intro={t('settings.appearanceIntro')}
        hint={tp('theme.hint')}
      >
        <ThemeSwitch />
      </PreferenceCard>
    );
  if (section === 'language')
    return (
      <PreferenceCard
        title={tp('language.label')}
        intro={t('settings.languageIntro')}
        hint={tp('language.hint')}
      >
        <LanguageSwitch />
      </PreferenceCard>
    );
  return (
    <WithMe>
      {(me) =>
        section === 'privacy' ? (
          <AccountPrivacyControls email={me.email} />
        ) : section === 'plan' && me.plan ? (
          <PlanSection plan={me.plan} />
        ) : section === 'lms' && me.plan ? (
          <LmsSection />
        ) : (
          <AccountBody me={me} />
        )
      }
    </WithMe>
  );
}

function PreferenceCard({
  title,
  intro,
  hint,
  children,
}: {
  title: string;
  intro: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Card
      style={{
        padding: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <h2 className="h3">{title}</h2>
      <p className="sm muted">{intro}</p>
      {children}
      <p className="cap muted">{hint}</p>
    </Card>
  );
}

/** Mục cần hồ sơ (Tài khoản, Quyền riêng tư): chờ tải, báo lỗi có Thử lại. */
function WithMe({
  children,
}: {
  children: (me: MeResponse) => React.ReactNode;
}) {
  const status = useSession((s) => s.status);
  const load = useSession((s) => s.load);
  const me = useMe();
  const t = useT(aAccount);
  if (me) return children(me);
  if (status === 'error')
    return (
      <ErrorState
        title={t('account.loadFailedTitle')}
        text={t('account.loadFailedText')}
        onRetry={() => void load()}
      />
    );
  return <LoadingCard />;
}

function LoadingCard() {
  const t = useT(aAccount);
  // Điện thoại (C-07 · 360, chốt 16/12/2026): bốn thẻ khung xương, mỗi thẻ ba dòng, như các thẻ của mục Tài khoản.
  const phone = useIsMobile(768);
  if (phone)
    return (
      <div
        aria-busy="true"
        aria-label={t('account.loading')}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {[0, 1, 2, 3].map((i) => (
          <Card
            key={i}
            style={{
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <Skel w="40%" />
            <Skel w="80%" />
            <Skel w="55%" />
          </Card>
        ))}
      </div>
    );
  return (
    <Card
      style={{
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      <div
        aria-busy="true"
        aria-label={t('account.loading')}
        style={{ display: 'contents' }}
      >
        <Skel w={200} />
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="skel skel-pulse"
            style={{ height: 46, borderRadius: 16 }}
          />
        ))}
      </div>
    </Card>
  );
}

function AccountBody({ me }: { me: MeResponse }) {
  const nav = useNavigate();
  const setActiveOrg = useSession((s) => s.setActiveOrg);
  const signOut = useSession((s) => s.signOut);
  const t = useT(aAccount);
  const tc = useT(common);
  const [name, setName] = useState(me.name);
  const [nameError, setNameError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [pick, setPick] = useState<string>(me.activeOrgId ?? '');
  useEffect(() => setName(me.name), [me.name]);
  // Lời mời đang chờ gửi tới tài khoản này (GET /me/invitations), mở I-01 để chấp nhận hay từ chối.
  const invitations = useApiQuery(
    ['me-invitations', me.id],
    () => api<InvitationView[]>('/me/invitations'),
    { enabled: FEATURES.organizations, isEmpty: (d) => d.length === 0 },
  );

  const myOrgs = me.memberships;
  // Điện thoại: báo chưa lưu được nằm trong thẻ Hồ sơ, ngay dưới tiêu đề và trên nút Lưu thay đổi (C-07 · 360).
  const phone = useIsMobile(768);
  const saveFailedNotice = saveFailed && (
    <Notice tone="warning" title={t('account.saveFailedTitle')}>
      {t('account.saveFailedText')}
    </Notice>
  );

  const save = async () => {
    const clean = name.trim();
    if (!clean || clean.length > ACCOUNT_LIMITS.nameMaxLength) {
      setNameError(
        t('account.nameInvalid', { max: ACCOUNT_LIMITS.nameMaxLength }),
      );
      setSaveFailed(true);
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      const updated = await api<MeResponse>('/me', {
        method: 'PATCH',
        body: { name: clean },
      });
      useSession.setState({ me: updated });
      setSaveFailed(false);
      toast(tr(aAccount, 'account.saved'));
    } catch (e) {
      const fe = fieldErrors(e);
      setNameError(fe.name ?? '');
      setSaveFailed(true);
      if (!fe.name)
        toast(errorMessage(e, tr(aAccount, 'account.saveFailed')), 'danger');
    } finally {
      setSaving(false);
    }
  };

  const switchTo = async (orgId: string) => {
    if (switching) return;
    setSwitching(true);
    try {
      await setActiveOrg(orgId || null);
      const o = myOrgs.find((x) => x.orgId === orgId);
      toast(
        o
          ? tr(aAccount, 'account.switchedOrg', {
              org: o.orgName,
              role: orgRoleLabel(o.role),
            })
          : tr(aAccount, 'account.switchedPersonal'),
      );
    } catch (e) {
      toast(errorMessage(e, tr(aAccount, 'account.switchFailed')), 'danger');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <>
      {!phone && saveFailedNotice}
      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h2 className="h3">{t('account.profile')}</h2>
        {phone && saveFailedNotice}
        <AvatarSettings me={me} />
        <TextField
          label={t('account.name')}
          hint={t('account.nameHint')}
          value={name}
          error={nameError}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label={t('account.email')}
          hint={t('account.emailHint')}
          value={me.email}
          readOnly
        />
        <div
          style={{
            display: 'flex',
            justifyContent: phone ? 'flex-start' : 'flex-end',
          }}
        >
          <Button disabled={saving} onClick={() => void save()}>
            {tc('action.saveChanges')}
          </Button>
        </div>
      </Card>

      {FEATURES.organizations && (
        <Card
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <h2 className="h3">{t('account.orgs')}</h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPick(me.activeOrgId ?? '');
                setDialog(true);
              }}
            >
              {t('account.change')}
            </Button>
          </div>
          <p className="sm muted">{t('account.orgsIntro')}</p>
          {myOrgs.length === 0 ? (
            <p className="sm" style={{ padding: '12px 0' }}>
              {t('account.noOrgs')}
            </p>
          ) : (
            <ul>
              {myOrgs.map(({ orgId, orgName, role }) => (
                <li
                  key={orgId}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'center',
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="md" style={{ display: 'block' }}>
                      {orgName}
                    </span>
                    <span className="sm muted">
                      {t('account.roleLine', { role: orgRoleLabel(role) })}
                    </span>
                  </span>
                  {me.activeOrgId === orgId ? (
                    <Badge bg="var(--success-bg)">
                      {t('account.activeOrg')}
                    </Badge>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={switching}
                      onClick={() => void switchTo(orgId)}
                    >
                      {t('account.switchTo')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {invitations.state === 'ready' && invitations.data && (
            <>
              <h3 className="md" style={{ marginTop: 8 }}>
                {t('account.pendingInvites')}
              </h3>
              <ul>
                {invitations.data.map((inv) => (
                  <li
                    key={inv.memberId}
                    style={{
                      display: 'flex',
                      gap: 12,
                      alignItems: 'center',
                      padding: '12px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="md" style={{ display: 'block' }}>
                        {inv.orgName}
                      </span>
                      <span className="sm muted">
                        {t('account.inviteLine', {
                          role: orgRoleLabel(inv.role),
                          name: inv.invitedBy,
                        })}
                      </span>
                    </span>
                    {inv.expired ? (
                      <Badge>{t('account.expired')}</Badge>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        to={P.invitation(inv.memberId)}
                      >
                        {t('account.viewInvite')}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {invitations.state === 'error' && (
            <p
              className="sm muted"
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                flexWrap: 'wrap',
                padding: '8px 0',
              }}
            >
              {t('account.invitesFailed')}
              <Button variant="ghost" size="sm" onClick={invitations.retry}>
                {tc('action.retry')}
              </Button>
            </p>
          )}
        </Card>
      )}

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <h2 className="h3">{t('account.signInSection')}</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={KeyRound} to={P.forgot}>
            {t('account.changePassword')}
          </Button>
          <Button
            variant="secondary"
            icon={LogOut}
            onClick={() => void signOut('local').then(() => nav(P.login()))}
          >
            {t('account.signOut')}
          </Button>
        </div>
        <p className="cap muted">{t('account.signOutHint')}</p>
      </Card>

      {dialog && (
        <Dialog
          title={t('account.switchDialog')}
          width={480}
          onClose={() => setDialog(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(false)}>
                {tc('action.cancel')}
              </Button>
              <Button
                disabled={switching}
                onClick={() => {
                  setDialog(false);
                  void switchTo(pick);
                }}
              >
                {t('account.switch')}
              </Button>
            </>
          }
        >
          <div className="field">
            {myOrgs.map(({ orgId, orgName, role }) => (
              <Radio
                key={orgId}
                name="org"
                label={orgName}
                sub={orgRoleLabel(role)}
                checked={pick === orgId}
                onChange={() => setPick(orgId)}
              />
            ))}
            <Radio
              name="org"
              label={t('account.personal')}
              sub={t('account.personalHint')}
              checked={pick === ''}
              onChange={() => setPick('')}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}
