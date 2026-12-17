'use client';

import { useState } from 'react';
import { ArrowLeft, Crown, Lock, LockOpen } from 'lucide-react';
import {
  SUSPEND_REASON_MAX_LENGTH,
  type PlatformAccountDetail,
} from '@classail/contracts';
import {
  Button,
  Card,
  Dialog,
  ErrorState,
  Ic,
  IllForbidden,
  Notice,
  Skel,
  Stat,
  TextArea,
  toast,
} from '@classail/ui';
import { errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useParams } from '@classail/web-core/router';
import { useLocaleTag, useT } from '@classail/web-core/i18n';
import { AdminShell } from '../../components/AdminShell';
import { platform } from '../../messages/platform';
import { system } from '../../messages/system';
import { P } from '../../routes';
import { ACCOUNT_STATUS_TONE } from './SystemAccounts';
import { systemApi } from './api';

/**
 * Chi tiết tài khoản theo `accountId` ở đường dẫn (F70, RB-118): tổ chức và vai trò (chỉ xem), số quiz công khai, số
 * báo cáo, lần đăng nhập gần nhất, thao tác gần nhất; khoá kèm lý do và mở khoá. Không có bài làm, điểm.
 */
export default function SystemAccount() {
  const { accountId = '' } = useParams<{ accountId: string }>();
  const t = useT(system);
  const tp = useT(platform);
  const q = useApiQuery(['system-account', accountId], () =>
    systemApi.account(accountId),
  );

  let body: React.ReactNode;
  if (q.state === 'loading')
    body = (
      <Card style={{ padding: 24, display: 'grid', gap: 12 }}>
        <Skel w="50%" />
        <Skel />
        <Skel w="70%" />
      </Card>
    );
  else if (q.state === 'error')
    body = isApiError(q.error, 'PLATFORM_ADMIN_ONLY') ? (
      <ErrorState
        illustration={<IllForbidden size={120} />}
        title={tp('forbidden.title')}
        text={tp('forbidden.text')}
      />
    ) : isApiError(q.error, 'ACCOUNT_NOT_FOUND', 'VALIDATION_FAILED') ? (
      <ErrorState
        title={t('account.notFound')}
        text={t('account.notFoundText')}
      />
    ) : (
      <ErrorState title={t('account.loadFailed')} onRetry={q.retry} />
    );
  else if (q.data)
    body = (
      <AccountView account={q.data} onChange={(next) => q.setData(next)} />
    );

  return (
    <AdminShell
      active="systemAccounts"
      title={q.data?.name ?? t('account.title')}
      sub={q.data?.email ?? t('account.sub')}
      actions={
        <Button variant="ghost" icon={ArrowLeft} to={P.systemAccounts}>
          {t('account.back')}
        </Button>
      }
    >
      <div style={{ maxWidth: 960 }}>{body}</div>
    </AdminShell>
  );
}

function AccountView({
  account: a,
  onChange,
}: {
  account: PlatformAccountDetail;
  onChange: (next: PlatformAccountDetail) => void;
}) {
  const t = useT(system);
  const tag = useLocaleTag();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const fmt = (iso: string) => new Date(iso).toLocaleString(tag);
  const deleted = a.status === 'DELETED';

  const run = async (
    action: () => Promise<PlatformAccountDetail>,
    done: 'account.suspended' | 'account.unsuspended',
  ) => {
    setBusy(true);
    try {
      onChange(await action());
      toast(t(done));
      setDialog(false);
      setReason('');
    } catch (e) {
      toast(errorMessage(e, t('account.failed')), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const submitSuspend = () => {
    const text = reason.trim();
    if (!text) {
      setReasonError(t('account.reasonRequired'));
      return;
    }
    void run(() => systemApi.suspendAccount(a.id, text), 'account.suspended');
  };

  const card = {
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  } as const;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {a.status === 'SUSPENDED' && a.suspendedAt && (
        <Notice
          tone="danger"
          title={t('account.suspendedTitle', { at: fmt(a.suspendedAt) })}
        >
          {t('account.suspendedText', { reason: a.suspendReason ?? '' })}
        </Notice>
      )}
      {deleted && (
        <Notice tone="info" title={t('account.deletedTitle')}>
          {t('account.deletedText')}
        </Notice>
      )}

      <Card
        style={{
          padding: 16,
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <span className={`badge ${ACCOUNT_STATUS_TONE[a.status]}`}>
          {t(`accountStatus.${a.status}`)}
        </span>
        {a.isPlatformAdmin && (
          <span className="badge tone-info">
            <Ic i={Crown} size={14} /> {t('accounts.platformAdmin')}
          </span>
        )}
        <span style={{ flex: 1 }} />
        {a.isPlatformAdmin ? (
          <span className="sm muted">{t('account.adminNote')}</span>
        ) : a.status === 'SUSPENDED' ? (
          <Button
            variant="secondary"
            icon={LockOpen}
            disabled={busy}
            onClick={() =>
              void run(
                () => systemApi.unsuspendAccount(a.id),
                'account.unsuspended',
              )
            }
          >
            {t('account.unsuspend')}
          </Button>
        ) : (
          !deleted && (
            <Button
              variant="danger-flat"
              icon={Lock}
              disabled={busy}
              onClick={() => setDialog(true)}
            >
              {t('account.suspend')}
            </Button>
          )
        )}
      </Card>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Stat label={t('account.publicQuizzes')} value={a.publicQuizCount} />
        <Stat
          label={t('account.reports')}
          value={a.reportCount}
          sub={t('account.reportsSub')}
        />
      </div>

      <Card style={card}>
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'max-content 1fr',
            gap: '8px 16px',
            margin: 0,
          }}
        >
          <dt className="sm muted">{t('account.email')}</dt>
          <dd style={{ margin: 0 }}>{a.email}</dd>
          <dt className="sm muted">{t('account.createdAt')}</dt>
          <dd style={{ margin: 0 }}>{fmt(a.createdAt)}</dd>
          <dt className="sm muted">{t('account.lastSignIn')}</dt>
          <dd style={{ margin: 0 }}>
            {a.lastSignInAt ? fmt(a.lastSignInAt) : t('account.never')}
          </dd>
        </dl>
      </Card>

      <Card style={card}>
        <h2 className="h3">{t('account.memberships')}</h2>
        <p className="sm muted">{t('account.membershipsNote')}</p>
        {a.memberships.length === 0 ? (
          <p className="muted">{t('account.noOrg')}</p>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            {a.memberships.map((m) => (
              <li
                key={m.orgId}
                style={{ display: 'flex', gap: 10, alignItems: 'center' }}
              >
                <span style={{ flex: 1 }}>{m.orgName}</span>
                <span className="badge tone-neutral">
                  {t(`orgRole.${m.role}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card style={card}>
        <h2 className="h3">{t('account.history')}</h2>
        {a.auditLogs.length === 0 ? (
          <p className="muted">{t('account.historyEmpty')}</p>
        ) : (
          a.auditLogs.map((log) => (
            <div
              key={log.id}
              data-testid="account-history-row"
              style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'baseline',
              }}
            >
              <code className="sm">{log.action}</code>
              <span className="cap muted" title={log.actorId ?? undefined}>
                {log.actorId
                  ? `${log.actorId.slice(0, 4)}…${log.actorId.slice(-4)}`
                  : t('account.system')}
              </span>
              <span style={{ flex: 1 }} />
              <span className="cap muted">{fmt(log.at)}</span>
            </div>
          ))
        )}
      </Card>

      {dialog && (
        <Dialog
          title={t('account.suspendTitle', { name: a.name })}
          onClose={() => setDialog(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(false)}>
                {t('account.cancel')}
              </Button>
              <Button variant="danger" disabled={busy} onClick={submitSuspend}>
                {t('account.suspend')}
              </Button>
            </>
          }
        >
          <p className="sm muted" style={{ marginBottom: 12 }}>
            {t('account.suspendText')}
          </p>
          <TextArea
            label={t('account.reason')}
            hint={t('account.reasonHint', { max: SUSPEND_REASON_MAX_LENGTH })}
            value={reason}
            maxLength={SUSPEND_REASON_MAX_LENGTH}
            error={reasonError}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError('');
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
