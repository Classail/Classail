'use client';

import { Building2, Users } from 'lucide-react';
import type {
  MeResponse,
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
  isAdminAccount,
  useMe,
} from '@classail/web-core/session';
import { P } from '../../routes';
import { OrgShell, PageShell, type PageParent } from '../../shells';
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
 * Ai tạo được giải (RB-111): quản trị của tổ chức đang làm việc (giải cấp tổ chức) và tài khoản có vai trò Giảng viên
 * (giải cấp lớp, SCRUM-385). Máy chủ vẫn kiểm quyền khi tạo (TournamentsPolicy).
 */
export function canCreateTournament(
  me: MeResponse | null | undefined,
): boolean {
  return isAdminAccount(me) ? activeRole(me) === 'ADMIN' : canTeachClasses(me);
}

export function useCanCreate() {
  return canCreateTournament(useMe());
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
  const me = useMe();
  const canCreate = useCanCreate();
  if (!canCreate)
    return (
      <Navigate
        to={P.forbiddenNeed(isAdminAccount(me) ? 'admin' : 'teacher')}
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

/** Khung trang Giải đấu: tài khoản quản trị tổ chức ở khung quản trị, tài khoản thường ở trang có đầu trang năm tab. */
export function TournamentFrame({
  title,
  name,
  sub,
  actions,
  parent = 'tournaments',
  children,
}: {
  title: string;
  /** Tên giải ở trang chi tiết (xem PageShell). */
  name?: string;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  parent?: PageParent;
  children: React.ReactNode;
}) {
  const me = useMe();
  if (isAdminAccount(me))
    return (
      <OrgShell
        title={name ?? title}
        sub={sub}
        actions={actions}
        active="tournaments"
      >
        {children}
      </OrgShell>
    );
  return (
    <PageShell
      title={title}
      name={name}
      sub={sub}
      actions={actions}
      parent={parent}
    >
      {children}
    </PageShell>
  );
}
