'use client';

import { useEffect, useState } from 'react';
import { useNavigate } from '@/lib/router';
import { KeyRound, LogOut } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  ErrorState,
  Notice,
  Radio,
  Skel,
  TextField,
  toast,
} from '../../ui';
import {
  ACCOUNT_LIMITS,
  type InvitationView,
  type MeResponse,
  type OrgRole,
} from '@aquora/contracts';
import { api, errorMessage, fieldErrors } from '../../lib/api';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import { common, tr, useT } from '../../lib/i18n';
import { aAccount } from '../../lib/i18n/messages/a-account';
import { preferences } from '../../lib/i18n/messages/preferences';
import { useApiQuery } from '../../lib/query';
import { useMe, useSession } from '../../lib/session';
import { P } from '../../routes';
import { LearnerShell, TeacherShell } from '../../shells';
import { AccountPrivacyControls } from './AccountPrivacyControls';

/** Nhãn vai trò trong tổ chức; dịch lúc gọi (trong lúc vẽ hay trong toast). */
const orgRoleLabel = (role: OrgRole) => tr(aAccount, `account.orgRole.${role}`);

/** C-07 Tài khoản: hồ sơ, tổ chức đang làm việc, đăng xuất. Khung theo giao diện đang dùng (Giáo viên / Người học). */
export function AccountPage() {
  const mode = useSession((s) => s.mode);
  const status = useSession((s) => s.status);
  const load = useSession((s) => s.load);
  const me = useMe();
  const t = useT(aAccount);
  const loading = !me && status !== 'error';
  const body = me ? (
    <AccountBody me={me} />
  ) : status === 'error' ? (
    <div style={{ maxWidth: 760 }}>
      <ErrorState
        title={t('account.loadFailedTitle')}
        text={t('account.loadFailedText')}
        onRetry={() => void load()}
      />
    </div>
  ) : (
    <LoadingCard />
  );
  if (mode === 'learner')
    return (
      <LearnerShell title={t('account.title')} active="account">
        {body}
      </LearnerShell>
    );
  return (
    <TeacherShell
      title={t('account.title')}
      sub={loading ? t('account.loading') : t('account.sub')}
      active="account"
    >
      {body}
    </TeacherShell>
  );
}

function LoadingCard() {
  const t = useT(aAccount);
  return (
    <Card
      style={{
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        maxWidth: 760,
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
  const tp = useT(preferences);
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
    { isEmpty: (d) => d.length === 0 },
  );

  const myOrgs = me.memberships;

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
    <div
      style={{
        maxWidth: 760,
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {saveFailed && (
        <Notice tone="warning" title={t('account.saveFailedTitle')}>
          {t('account.saveFailedText')}
        </Notice>
      )}
      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h2 className="h3">{t('account.profile')}</h2>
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
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button disabled={saving} onClick={() => void save()}>
            {tc('action.saveChanges')}
          </Button>
        </div>
      </Card>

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
                  <Badge bg="var(--success-bg)">{t('account.activeOrg')}</Badge>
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
                    <Button size="sm" to={P.invitation(inv.memberId)}>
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

      <Card
        style={{
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <h2 className="h3">{tp('language.label')}</h2>
        <LanguageSwitch />
        <p className="cap muted">{tp('language.hint')}</p>
        <h2 className="h3">{tp('theme.label')}</h2>
        <ThemeSwitch />
        <p className="cap muted">{tp('theme.hint')}</p>
      </Card>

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
            onClick={() => void signOut().then(() => nav(P.login()))}
          >
            {t('account.signOut')}
          </Button>
        </div>
        <p className="cap muted">{t('account.signOutHint')}</p>
      </Card>

      <AccountPrivacyControls email={me.email} />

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
    </div>
  );
}
