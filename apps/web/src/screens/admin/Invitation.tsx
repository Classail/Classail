'use client';

import { Navigate, useParams } from '@/lib/router';
import { useNavigate } from '@/lib/router';
import {
  Building2,
  CircleCheck,
  CircleX,
  Info,
  TriangleAlert,
} from 'lucide-react';
import { LearnerShell } from '../../shells';
import { Button, Card, ErrorState, Ic, Notice, Skel, toast } from '../../ui';
import { useMockQuery } from '../../mock/demo';
import { useMe, useStore } from '../../mock/store';
import { ORG_ROLE_LABEL } from '../../mock/types';
import { P } from '../../routes';
import { fmtDate } from './hooks';

/** I-01 Lời mời vào tổ chức (TH1): chờ, đã chấp nhận, hết hạn, đã từ chối. Chỉ người nhận xem được. */
export function InvitationPage() {
  const { memberId = '' } = useParams();
  const me = useMe();
  const nav = useNavigate();
  const member = useStore((s) => s.members.find((m) => m.id === memberId));
  const org = useStore((s) => s.orgs.find((o) => o.id === member?.orgId));
  const accept = useStore((s) => s.acceptInvite);
  const decline = useStore((s) => s.declineInvite);
  const q = useMockQuery(member);

  if (!member || !org || !me || member.accountId !== me.id)
    return <Navigate to={P.forbidden} replace />;

  const home = P.enter;
  const expired = member.status === 'pending' && member.expiresAt < Date.now();
  const state: 'pending' | 'accepted' | 'expired' | 'declined' = expired
    ? 'expired'
    : member.status === 'joined'
      ? 'accepted'
      : member.status === 'declined'
        ? 'declined'
        : 'pending';
  const roleLabel = ORG_ROLE_LABEL[member.role];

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
  } else {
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
                {org.name}
              </span>
              <span className="sm muted">Gói Enterprise</span>
            </span>
          </div>
          <div
            className="sm"
            style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            <Row k="Người mời" v={member.invitedBy} />
            <Row k="Vai trò" v={roleLabel} />
            <Row k="Hạn chấp nhận" v={fmtDate(member.expiresAt)} num />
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
            title={`Đã tham gia ${org.name}`}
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
            Hạn chấp nhận là {fmtDate(member.expiresAt)}. Hỏi quản trị viên gửi
            lại lời mời.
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
        <Button
          full
          onClick={() => {
            accept(member.id);
            toast('Đã tham gia tổ chức');
          }}
        >
          Chấp nhận
        </Button>
        <Button
          full
          variant="ghost"
          onClick={() => {
            decline(member.id);
            toast('Đã từ chối lời mời', 'info');
            nav(home);
          }}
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
