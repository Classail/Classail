'use client';

import {
  type LucideIcon,
  BookOpen,
  Building2,
  GraduationCap,
  PenLine,
  User,
} from 'lucide-react';
import { Ic } from './Ic';

/** Nhãn trạng thái đúng thuật ngữ BRD §2.3 (DESIGN.md §6): chữ, chấm tròn và màu theo trạng thái. */
export const BADGES = {
  'quiz-draft': ['Nháp', 'neutral'],
  'quiz-published': ['Đã xuất bản', 'success'],
  'live-waiting': ['Đang chờ', 'info'],
  'live-running': ['Đang chạy', 'live'],
  'live-ended': ['Đã kết thúc', 'neutral'],
  'assign-open': ['Đang mở', 'info'],
  'assign-closed': ['Đã đóng', 'neutral'],
  'attempt-not-started': ['Chưa bắt đầu', 'neutral'],
  'attempt-in-progress': ['Đang làm', 'info'],
  'attempt-submitted': ['Đã nộp', 'success'],
  'attempt-auto-closed': ['Bị chốt khi đóng', 'warning'],
  'member-joined': ['Đã tham gia', 'success'],
  'member-pending': ['Chờ chấp nhận', 'info'],
  'member-inactive': ['Chưa kích hoạt', 'warning'],
  'member-declined': ['Đã từ chối', 'neutral'],
  'class-active': ['Đang hoạt động', 'success'],
  'class-archived': ['Đã lưu trữ', 'neutral'],
} as const;
export type BadgeKind = keyof typeof BADGES;
export type Tone =
  'success' | 'warning' | 'danger' | 'info' | 'live' | 'neutral';

export function StatusBadge({
  kind,
}: {
  kind: BadgeKind;
  /** Giữ cho tương thích: trên Sân khấu nhãn tự đổi màu theo `theme-stage`. */
  dark?: boolean;
}) {
  const [text, tone] = BADGES[kind];
  return <span className={`badge badge-dot tone-${tone}`}>{text}</span>;
}

export type Role =
  'teacher' | 'personal' | 'learner' | 'guest' | 'admin' | 'invite';
export const ROLES: Record<
  Role,
  { label: string; icon: LucideIcon; cls: string }
> = {
  teacher: { label: 'Giáo viên', icon: GraduationCap, cls: 'role-teacher' },
  // Tài khoản ngoài tổ chức: soạn quiz và mở live, không có lớp.
  personal: { label: 'Cá nhân', icon: PenLine, cls: 'role-teacher' },
  learner: { label: 'Người học', icon: BookOpen, cls: 'role-learner' },
  guest: { label: 'Khách', icon: User, cls: 'role-guest' },
  admin: { label: 'Quản trị tổ chức', icon: Building2, cls: 'role-admin' },
  invite: { label: 'Tổ chức', icon: Building2, cls: 'role-admin' },
};

/** Nhãn vai trò: nhìn màu là biết đang ở vai trò nào (DESIGN.md §2). */
export function RoleBadge({ role }: { role: Role }) {
  const r = ROLES[role];
  return (
    <span className="badge role-badge">
      <Ic i={r.icon} size={14} stroke={2} />
      {r.label}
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
