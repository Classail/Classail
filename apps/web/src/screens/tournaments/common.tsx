'use client';

import { Building2, Users } from 'lucide-react';
import type { TournamentStatus } from '@aquora/contracts';
import { Badge, Notice } from '@aquora/ui';
import { useT } from '@aquora/web-core/i18n';
import { useSession } from '@aquora/web-core/session';
import { LearnerShell, TeacherShell } from '../../shells';
import { useIsMobile } from '../../lib/useIsMobile';
import { gTournaments } from '../../lib/i18n/messages/g-tournaments';
import {
  SAMPLE_VIEWER,
  type SampleScope,
  type SampleStanding,
  type SampleTournament,
} from '../../mock/tournaments';
import s from './tournaments.module.css';

/**
 * Phần dùng chung của các màn giải đấu (F61, BR-31). KHUNG: quyền người xem suy từ giao diện đang dùng và dữ liệu mẫu;
 * khi có API, quyền lấy từ máy chủ (người tạo, người dẫn, người tham gia).
 */

/** Vai trò của người đang xem với một giải (RB-111, RB-112). */
export type ViewerRole = 'creator' | 'host' | 'player' | 'none';

export function useViewerRole() {
  const mode = useSession((s) => s.mode);
  return (t: SampleTournament): ViewerRole => {
    // Quản trị tổ chức tạo, kết thúc giải cấp tổ chức; không chơi (RB-43).
    if (mode === 'admin') return t.scope.kind === 'org' ? 'creator' : 'none';
    if (mode === 'teacher') {
      if (t.hosts.includes(SAMPLE_VIEWER.teacher)) return 'host';
      // Giảng viên chơi giải cấp tổ chức; giải của lớp khác không thuộc phạm vi của họ.
      return t.scope.kind === 'org' ? 'player' : 'none';
    }
    return 'player';
  };
}

/**
 * Dữ liệu mẫu ghi "đã vào giải" và "dòng của tôi" theo người học mẫu; giao diện khác (giảng viên, quản trị) không phải
 * người đó nên bỏ hai dấu này.
 */
export function useAsViewer() {
  const mode = useSession((s) => s.mode);
  return (t: SampleTournament): SampleTournament =>
    mode === 'learner'
      ? t
      : {
          ...t,
          joined: false,
          standings: t.standings.map((r) => ({ ...r, isMe: false })),
        };
}

/** Ai tạo được giải: quản trị tổ chức (cấp tổ chức) và giảng viên (cấp lớp). Người học không tạo (RB-111). */
export function useCanCreate() {
  const mode = useSession((s) => s.mode);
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
export function ScopeLine({ scope }: { scope: SampleScope }) {
  const t = useT(gTournaments);
  const Icon = scope.kind === 'org' ? Building2 : Users;
  return (
    <span className={s.scope}>
      <Icon size={16} aria-hidden />
      {scope.kind === 'org'
        ? t('scope.org')
        : t('scope.classLine', {
            code: scope.code,
            name: scope.name,
            section: scope.section,
          })}
    </span>
  );
}

/** Ghi chú khung: mọi màn giải đấu đều có, để không ai nhầm dữ liệu mẫu là dữ liệu thật. */
export function FrameNotice() {
  const t = useT(gTournaments);
  return (
    <div style={{ marginBottom: 16 }}>
      <Notice tone="warning" title={t('frame.title')}>
        {t('frame.text')}
      </Notice>
    </div>
  );
}

/**
 * Khung trang theo giao diện đang dùng: Người học dùng LearnerShell, Giảng viên và Quản trị tổ chức dùng TeacherShell.
 * Cả hai có mục "Giải đấu" ở thanh bên khi bật cờ.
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
  const mode = useSession((s) => s.mode);
  const mobile = useIsMobile();
  if (mode === 'learner') {
    // Điện thoại: nút chính nằm ở đáy màn, trải rộng (DESIGN.md §4).
    const bar = actions && (
      <div className={mobile ? s.footerActions : s.actions}>{actions}</div>
    );
    return (
      <LearnerShell
        title={title}
        active="tournaments"
        footer={mobile ? bar : undefined}
      >
        <FrameNotice />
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
      banner={<FrameNotice />}
    >
      {children}
    </TeacherShell>
  );
}

export type RankedRow = SampleStanding & { rank: number; total: number };

/**
 * Xếp hạng giải (RB-113): tổng các vòng đã kết thúc, giảm dần; đồng điểm cùng hạng kiểu 1, 1, 3; trong cùng hạng sắp
 * theo tên chỉ để thứ tự ổn định. Giống `rankStandings` ở API; khung web tự tính vì chưa có API.
 */
export function rankRows(rows: readonly SampleStanding[]): RankedRow[] {
  const withTotal = rows.map((r) => ({
    ...r,
    total: r.rounds.reduce((sum, p) => sum + p, 0),
  }));
  return withTotal
    .map((r) => ({
      ...r,
      rank: 1 + withTotal.filter((o) => o.total > r.total).length,
    }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'vi'));
}
