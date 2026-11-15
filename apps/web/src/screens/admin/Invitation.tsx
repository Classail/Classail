'use client';

import { useState } from 'react';
import { Navigate, useNavigate, useParams } from '@/lib/router';
import {
  Building2,
  CircleCheck,
  CircleX,
  Info,
  TriangleAlert,
} from 'lucide-react';
import { LearnerShell } from '../../shells';
import type { InvitationView } from '@aquora/contracts';
import { api, errorMessage, isApiError } from '@/lib/api';
import { useApiQuery } from '@/lib/query';
import { useSession } from '@/lib/session';
import { Button, Card, ErrorState, Ic, Notice, Skel, toast } from '../../ui';
import { P } from '../../routes';
import { fmtDate, ORG_ROLE_LABEL } from './hooks';

/** I-01 Lời mời vào tổ chức (TH1): chờ, đã chấp nhận, hết hạn, đã từ chối. Chỉ người nhận xem được (API kiểm). */
export function InvitationPage() {
  const { memberId = '' } = useParams();
  const nav = useNavigate();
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
    return <Navigate to={P.forbidden} replace />;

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
  const roleLabel = inv ? ORG_ROLE_LABEL[inv.role] : '';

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
        toast('Đã tham gia tổ chức');
      } else {
        toast('Đã từ chối lời mời', 'info');
        nav(home);
      }
    } catch (err) {
      toast(errorMessage(err, 'Chưa trả lời được lời mời.'), 'danger');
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
    body = <ErrorState onRetry={q.retry} title="Chưa tải được lời mời" />;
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
              <span className="sm muted">Gói Enterprise</span>
            </span>
          </div>
          <div
            className="sm"
            style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            <Row k="Người mời" v={inv.invitedBy} />
            <Row k="Vai trò" v={roleLabel} />
            <Row k="Hạn chấp nhận" v={fmtDate(inv.expiresAt)} num />
          </div>
        </Card>
        {state === 'pending' && (
          <Notice tone="info" title="Không bắt buộc" icon={Info}>
            Bạn vẫn soạn quiz, tổ chức live và làm bài như bình thường dù không
            tham gia. Tham gia để được xếp vào nhóm của trường.
          </Notice>
        )}
        {state === 'accepted' && (
          <Notice
            tone="success"
            title={`Đã tham gia ${inv.orgName}`}
            icon={CircleCheck}
          >
            Vai trò: {roleLabel}. Quản trị viên có thể đổi vai trò của bạn sau.
          </Notice>
        )}
        {state === 'expired' && (
          <Notice
            tone="warning"
            title="Lời mời đã hết hạn"
            icon={TriangleAlert}
          >
            Hạn chấp nhận là {fmtDate(inv.expiresAt)}. Hỏi quản trị viên gửi lại
            lời mời.
          </Notice>
        )}
        {state === 'declined' && (
          <Notice tone="danger" title="Bạn đã từ chối lời mời" icon={CircleX}>
            Tài khoản của bạn không thay đổi. Nếu đổi ý, hỏi quản trị viên gửi
            lại lời mời.
          </Notice>
        )}
      </>
    );
  }

  if (q.state === 'ready' && state === 'pending') {
    footer = (
      <>
        <Button full disabled={busy} onClick={() => void answer('accept')}>
          Chấp nhận
        </Button>
        <Button
          full
          variant="ghost"
          disabled={busy}
          onClick={() => void answer('decline')}
        >
          Từ chối
        </Button>
      </>
    );
  } else if (q.state === 'ready') {
    footer = (
      <Button full to={home}>
        Về trang chính
      </Button>
    );
  }

  return (
    <LearnerShell
      role="invite"
      sidebar={false}
      tabs={false}
      noBell
      title="Lời mời"
      footer={footer}
    >
      <h1 className="h3">Lời mời vào tổ chức</h1>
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
