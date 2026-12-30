'use client';

import {
  type LucideIcon,
  Building2,
  Crown,
  GraduationCap,
  Presentation,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Ic } from './Ic';
import { tr, useT } from '@classail/web-core/i18n';
import { aUi } from '@classail/web-core/i18n/messages/a-ui';

/** Tông màu của từng nhãn trạng thái; chữ lấy theo ngôn ngữ ở `aUi.status` (cùng khoá). */
const BADGE_TONES = {
  'quiz-draft': 'neutral',
  'quiz-published': 'success',
  'live-waiting': 'info',
  'live-running': 'live',
  'live-ended': 'neutral',
  'assign-open': 'info',
  'assign-closed': 'neutral',
  'attempt-not-started': 'neutral',
  'attempt-in-progress': 'info',
  'attempt-submitted': 'success',
  'attempt-auto-closed': 'warning',
  'attempt-due-closed': 'warning',
  'member-joined': 'success',
  'member-pending': 'info',
  'member-inactive': 'warning',
  'member-declined': 'neutral',
  'class-active': 'success',
  'class-archived': 'neutral',
} as const;
export type BadgeKind = keyof typeof BADGE_TONES;
export type Tone =
  'success' | 'warning' | 'danger' | 'info' | 'live' | 'neutral';

/**
 * Nhãn trạng thái đúng thuật ngữ BRD §2.3 (DESIGN.md §6): `[chữ, tông]`. Chữ dịch lúc đọc theo ngôn ngữ hiện tại
 * (getter), nên đọc trong lúc vẽ; trong component nên dùng StatusBadge.
 */
export const BADGES = Object.defineProperties(
  {},
  Object.fromEntries(
    (Object.keys(BADGE_TONES) as BadgeKind[]).map((kind) => [
      kind,
      {
        enumerable: true,
        get: () => [tr(aUi, `status.${kind}`), BADGE_TONES[kind]] as const,
      },
    ]),
  ),
) as { readonly [K in BadgeKind]: readonly [string, Tone] };

export function StatusBadge({
  kind,
}: {
  kind: BadgeKind;
  /** Giữ cho tương thích: trên Sân khấu nhãn tự đổi màu theo `theme-stage`. */
  dark?: boolean;
}) {
  const t = useT(aUi);
  return (
    <span className={`badge badge-dot tone-${BADGE_TONES[kind]}`}>
      {t(`status.${kind}`)}
    </span>
  );
}

export type Role =
  | 'teacher'
  | 'personal'
  | 'learner'
  | 'guest'
  | 'admin'
  | 'invite'
  | 'platform';
/** Bộ màu vai trò (`.rk-<tông>` ở app.css, token `--role-<tông>-*` ở tokens.css). */
type RoleTone = 'learner' | 'teacher' | 'admin' | 'guest' | 'platform';
const ROLE_META: Record<
  Role,
  { icon: LucideIcon; cls: string; tone: RoleTone }
> = {
  teacher: { icon: Presentation, cls: 'role-teacher', tone: 'teacher' },
  // Tài khoản ngoài tổ chức: soạn quiz và mở live, không có lớp. Cùng màu, biểu tượng với Giảng viên.
  personal: { icon: Presentation, cls: 'role-teacher', tone: 'teacher' },
  learner: { icon: GraduationCap, cls: 'role-learner', tone: 'learner' },
  guest: { icon: User, cls: 'role-guest', tone: 'guest' },
  admin: { icon: ShieldCheck, cls: 'role-admin', tone: 'admin' },
  // Trang lời mời (I01, I02): ngữ cảnh tổ chức, không phải vai trò; giữ nhãn chữ "Tổ chức" (RoleBadge).
  invite: { icon: Building2, cls: 'role-admin', tone: 'admin' },
  // Quản trị nền tảng (RB-98), chỉ ở các trang /platform.
  platform: { icon: Crown, cls: 'role-teacher', tone: 'platform' },
};
/** Nhãn, icon, lớp màu của vai trò; `label` dịch lúc đọc theo ngôn ngữ hiện tại (getter). */
export const ROLES = Object.fromEntries(
  (Object.keys(ROLE_META) as Role[]).map((role) => [
    role,
    {
      ...ROLE_META[role],
      get label() {
        return tr(aUi, `role.${role}`);
      },
    },
  ]),
) as Record<
  Role,
  { label: string; icon: LucideIcon; cls: string; tone: RoleTone }
>;

/**
 * Nhãn chữ dạng viên thuốc. Vai trò người dùng không dùng nhãn này nữa (RoleDot, RoleAvatar); chỉ còn cho ngữ cảnh
 * "Tổ chức" ở trang lời mời.
 */
export function RoleBadge({ role }: { role: Role }) {
  const t = useT(aUi);
  const r = ROLE_META[role];
  return (
    <span className="badge role-badge">
      <Ic i={r.icon} size={14} stroke={2} />
      {t(`role.${role}`)}
    </span>
  );
}

/**
 * Vai trò bằng ô tròn 28px màu vai trò chứa biểu tượng (đầu trang điện thoại, phòng Live). Màu không đứng một mình:
 * luôn có biểu tượng, và trình đọc màn hình đọc "Vai trò: …" (WCAG 1.4.1).
 */
export function RoleDot({ role }: { role: Role }) {
  const t = useT(aUi);
  const r = ROLE_META[role];
  const label = t('roleMark', { role: t(`role.${role}`) });
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`role-dot rk-${r.tone}`}
    >
      <Ic i={r.icon} size={15} />
    </span>
  );
}

/**
 * Ảnh đại diện chữ cái mang màu vai trò, chữ trắng, huy hiệu 18px chứa biểu tượng vai trò ở góc dưới phải (chân
 * thanh bên). Phần tử chứa (nút tài khoản) đọc tên vai trò; ảnh chỉ để nhìn.
 */
export function RoleAvatar({
  role,
  initials,
}: {
  role: Role;
  initials: string;
}) {
  const r = ROLE_META[role];
  return (
    <span aria-hidden="true" className={`avatar role-avatar rk-${r.tone}`}>
      {initials}
      <span className="role-avatar-badge">
        <Ic i={r.icon} size={11} />
      </span>
    </span>
  );
}

/**
 * Số hạng trong bảng xếp hạng: hạng 1–3 nằm trong vòng tròn vàng 28px chữ mực (DESIGN.md §2, nhấn), hạng khác là số
 * thường. Màu giữ nguyên ở Sáng, Tối và sân khấu.
 */
export function RankMark({ rank }: { rank: number }) {
  return (
    <span className={rank >= 1 && rank <= 3 ? 'rank rank-top' : 'rank'}>
      {rank}
    </span>
  );
}

/** Màu nền cũ (v1.0) sang tông trạng thái v2.0, để các chỗ còn truyền `bg` vẫn theo bảng màu mới. */
function toneFromBg(bg: string): Tone | 'role' {
  const v = bg.toLowerCase();
  if (v.includes('success') || v === '#edfdf5' || v === '#ecfdf5')
    return 'success';
  if (v.includes('warning')) return 'warning';
  if (v.includes('danger') || v === '#fee2e2' || v === '#fef2f2')
    return 'danger';
  if (v.includes('info') || v === '#eff6ff') return 'info';
  if (v.includes('live')) return 'live';
  if (v.includes('c-primary') || v === '#fff0d6') return 'role';
  return 'neutral';
}

/** Nhãn phụ theo tông trạng thái. `bg` (cách cũ) được quy về tông gần nhất. */
export function Badge({
  children,
  tone,
  bg,
}: {
  children: React.ReactNode;
  tone?: Tone;
  bg?: string;
}) {
  const t = tone ?? (bg ? toneFromBg(bg) : 'neutral');
  return (
    <span className={t === 'role' ? 'badge role-badge' : `badge tone-${t}`}>
      {children}
    </span>
  );
}
