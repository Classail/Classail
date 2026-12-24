'use client';

import { useState } from 'react';
import { Navigate, useNavigate, useParams } from '@classail/web-core/router';
import {
  Building2,
  CircleCheck,
  CircleX,
  Info,
  TriangleAlert,
} from 'lucide-react';
import { LearnerShell } from '../../shells';
import type { InvitationView } from '@classail/contracts';
import { api, errorMessage, isApiError } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { useSession } from '@classail/web-core/session';
import {
  Button,
  Card,
  ErrorState,
  Ic,
  Notice,
  Skel,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { fmtDate, orgRoleLabel } from './hooks';
import { useT } from '@classail/web-core/i18n';
import { cAdmin } from '@/lib/i18n/messages/c-admin';
import { FEATURES } from '../../lib/features';

/** I-01 Lời mời vào tổ chức (TH1): chờ, đã chấp nhận, hết hạn, đã từ chối. Chỉ người nhận xem được (API kiểm). */
export function InvitationPage() {
  const { memberId = '' } = useParams();
  const nav = useNavigate();
  const t = useT(cAdmin);
  const load = useSession((s) => s.load);
  const q = useApiQuery(['invitation', memberId], () =>
    api<InvitationView>(`/invitations/${encodeURIComponent(memberId)}`),
  );
  const [busy, setBusy] = useState(false);

  // Không phải người nhận, không có lời mời hoặc id sai: không tiết lộ lời mời, sang C-06.
  if (
    q.state === 'error' &&
    isApiError(
      q.error,
      'NOT_OWNER',
      'INVITATION_NOT_FOUND',
      'VALIDATION_FAILED',
    )
  )
    return <Navigate to={P.forbiddenGeneric} replace />;

  const inv = q.data;
  const home = P.enter;
  const state: 'pending' | 'accepted' | 'expired' | 'declined' = !inv
    ? 'pending'
    : inv.status === 'JOINED'
      ? 'accepted'
      : inv.status === 'DECLINED'
        ? 'declined'
        : inv.expired
          ? 'expired'
          : 'pending';
  const roleLabel = inv ? orgRoleLabel(inv.role) : '';

  const answer = async (kind: 'accept' | 'decline') => {
    if (!inv || busy) return;
    setBusy(true);
    try {
      const next = await api<InvitationView>(
        `/invitations/${encodeURIComponent(inv.memberId)}/${kind}`,
        { method: 'POST' },
      );
      if (kind === 'accept') {
        q.setData(next);
        // Có tổ chức mới: tải lại /me để cập nhật vai trò và giao diện được dùng.
        await load();
        toast(t('invitation.joined'));
      } else {
        toast(t('invitation.declined'), 'info');
        nav(home);
      }
    } catch (err) {
      toast(errorMessage(err, t('invitation.answerFailed')), 'danger');
      // Lời mời có thể đã hết hạn hoặc đã được trả lời ở nơi khác: tải lại để hiện đúng trạng thái.
      if (isApiError(err, 'INVITATION_EXPIRED', 'INVITATION_ALREADY_ANSWERED'))
        void q.reload();
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  let footer: React.ReactNode;
  if (q.state === 'loading') {
    body = (
      <Card
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
        aria-busy="true"
      >
        <Skel w="70%" />
        <Skel w="40%" />
        <Skel w="90%" />
        <Skel w="60%" />
      </Card>
    );
  } else if (q.state === 'error') {
    body = <ErrorState onRetry={q.retry} title={t('invitation.loadFailed')} />;
  } else if (inv) {
    body = (
      <>
        <Card
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 'var(--radius-sm)',
                background: 'var(--primary-bg)',
                color: 'var(--primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flex: 'none',
              }}
            >
              <Ic i={Building2} size={22} />
            </span>
            <span>
              <span className="h3" style={{ display: 'block' }}>
                {inv.orgName}
              </span>
              {FEATURES.organizations && (
                <span className="sm muted">{t('enterprise')}</span>
              )}
            </span>
          </div>
          <div
            className="sm"
            style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            <Row k={t('invitation.invitedBy')} v={inv.invitedBy} />
            <Row k={t('invitation.role')} v={roleLabel} />
            <Row k={t('invitation.deadline')} v={fmtDate(inv.expiresAt)} num />
          </div>
        </Card>
        {state === 'pending' && (
          <Notice tone="info" title={t('invitation.optionalTitle')} icon={Info}>
            {t('invitation.optionalText')}
          </Notice>
        )}
        {state === 'accepted' && (
          <Notice
            tone="success"
            title={t('invitation.joinedTitle', { org: inv.orgName })}
            icon={CircleCheck}
          >
            {t('invitation.joinedText', { role: roleLabel })}
          </Notice>
        )}
        {state === 'expired' && (
          <Notice
            tone="warning"
            title={t('invitation.expiredTitle')}
            icon={TriangleAlert}
          >
            {t('invitation.expiredText', { date: fmtDate(inv.expiresAt) })}
          </Notice>
        )}
        {state === 'declined' && (
          <Notice
            tone="danger"
            title={t('invitation.declinedTitle')}
            icon={CircleX}
          >
            {t('invitation.declinedText')}
          </Notice>
        )}
      </>
    );
  }

  if (q.state === 'ready' && state === 'pending') {
    footer = (
      <>
        <Button full disabled={busy} onClick={() => void answer('accept')}>
          {t('invitation.accept')}
        </Button>
        <Button
          full
          variant="ghost"
          disabled={busy}
          onClick={() => void answer('decline')}
        >
          {t('invitation.decline')}
        </Button>
      </>
    );
  } else if (q.state === 'ready') {
    footer = (
      <Button full to={home}>
        {t('invitation.backHome')}
      </Button>
    );
  }

  return (
    <LearnerShell
      role="invite"
      sidebar={false}
      menu={false}
      noBell
      title={t('invitation.title')}
      footer={footer}
    >
      <h1 className="h3">{t('invitation.heading')}</h1>
      {body}
    </LearnerShell>
  );
}

function Row({ k, v, num }: { k: string; v: string; num?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span className="muted">{k}</span>
      <span className={`md ${num ? 'num' : ''}`}>{v}</span>
    </div>
  );
}
