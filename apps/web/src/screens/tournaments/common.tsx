'use client';

import { Building2, Users } from 'lucide-react';
import type {
  TournamentScope,
  TournamentStatus,
  TournamentViewer,
} from '@classail/contracts';
import { Badge } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { useSession } from '@classail/web-core/session';
import { LearnerShell, TeacherShell } from '../../shells';
import { useIsMobile } from '../../lib/useIsMobile';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import s from './tournaments.module.css';

/** Vai trò của người đang xem với một giải (RB-111, RB-112). */
export type ViewerRole = 'creator' | 'host' | 'player';

/** Quyền người xem lấy trực tiếp từ `viewer` do máy chủ trả về. */
export function viewerRoleOf(viewer: TournamentViewer): ViewerRole {
  if (viewer.isHost) return 'host';
  if (viewer.isCreator) return 'creator';
  return 'player';
}

/** Ai tạo được giải: quản trị tổ chức (cấp tổ chức) và giảng viên (cấp lớp). Người học không tạo (RB-111). */
export function useCanCreate() {
  const mode = useSession((st) => st.mode);
  return mode === 'admin' || mode === 'teacher';
}

const STATUS_TONE = {
  REGISTRATION: 'info',
  RUNNING: 'success',
  ENDED: 'neutral',
} as const;

export function TournamentStatusBadge({
  status,
}: {
  status: TournamentStatus;
}) {
  const t = useT(gTournaments);
  return <Badge tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Badge>;
}

/** Phạm vi của giải: icon tòa nhà cho cả tổ chức, icon nhóm người cho một lớp. */
export function ScopeLine({
  scope,
  className,
}: {
  scope: TournamentScope;
  className: string | null;
}) {
  const t = useT(gTournaments);
  const Icon = scope === 'ORG' ? Building2 : Users;
  return (
    <span className={s.scope}>
      <Icon size={16} aria-hidden />
      {scope === 'ORG' ? t('scope.org') : (className ?? t('create.scopeClass'))}
    </span>
  );
}

/**
 * Khung trang theo giao diện đang dùng: Người học dùng LearnerShell, Giảng viên và Quản trị tổ chức dùng TeacherShell.
 */
export function TournamentFrame({
  title,
  sub,
  actions,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const mode = useSession((st) => st.mode);
  const mobile = useIsMobile();
  if (mode === 'learner') {
    const bar = actions && (
      <div className={mobile ? s.footerActions : s.actions}>{actions}</div>
    );
    return (
      <LearnerShell
        title={title}
        active="tournaments"
        footer={mobile ? bar : undefined}
      >
        {(sub || (bar && !mobile)) && (
          <div className={s.learnerHead}>
            {sub && <p className="muted">{sub}</p>}
            {!mobile && bar}
          </div>
        )}
        {children}
      </LearnerShell>
    );
  }
  return (
    <TeacherShell
      title={title}
      sub={sub}
      actions={actions && <div className={s.actions}>{actions}</div>}
      active="tournaments"
    >
      {children}
    </TeacherShell>
  );
}
