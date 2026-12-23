'use client';

import { Building2, Users } from 'lucide-react';
import type {
  MeResponse,
  Mode,
  TournamentScope,
  TournamentStatus,
  TournamentViewer,
} from '@classail/contracts';
import { Badge } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { Navigate } from '@classail/web-core/router';
import {
  activeRole,
  canTeachClasses,
  useMe,
  useSession,
} from '@classail/web-core/session';
import { P } from '../../routes';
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

/**
 * Ai tạo được giải (RB-111): quản trị của tổ chức đang làm việc (giải cấp tổ chức, giao diện Quản trị) và tài khoản có
 * vai trò Giảng viên (giải cấp lớp). Không xét theo giao diện đang dùng: mọi tài khoản thường đều có giao diện soạn quiz
 * (`teacher`), kể cả người học (SCRUM-385). Máy chủ vẫn kiểm quyền khi tạo (TournamentsPolicy).
 */
export function canCreateTournament(
  me: MeResponse | null | undefined,
  mode: Mode,
): boolean {
  if (!me) return false;
  if (mode === 'admin') return activeRole(me) === 'ADMIN';
  return canTeachClasses(me);
}

export function useCanCreate() {
  const me = useMe();
  const mode = useSession((st) => st.mode);
  return canCreateTournament(me, mode);
}

/**
 * Trang tạo giải: người không tạo được giải mở thẳng đường dẫn thì sang trang Không có quyền (C-06) thay vì thấy form
 * rồi mới nhận lỗi khi bấm tạo (SCRUM-385). Dùng bên trong RequireOrgMember.
 */
export function RequireTournamentCreator({
  children,
}: {
  children: React.ReactNode;
}) {
  const mode = useSession((st) => st.mode);
  const canCreate = useCanCreate();
  if (!canCreate)
    return (
      <Navigate
        to={P.forbiddenNeed(mode === 'admin' ? 'admin' : 'teacher')}
        replace
      />
    );
  return <>{children}</>;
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
