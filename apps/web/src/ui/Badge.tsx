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

/** Nhãn trạng thái đúng thuật ngữ BRD §2.3 (DESIGN.md §6). Không viết hoa toàn bộ. */
export const BADGES = {
  'quiz-draft': ['Nháp', '#F3EFFA'],
  'quiz-published': ['Đã xuất bản', 'var(--success-bg)'],
  'live-waiting': ['Đang chờ', 'var(--info-bg)'],
  'live-running': ['Đang chạy', 'var(--live-bg)'],
  'live-ended': ['Đã kết thúc', '#F3EFFA'],
  'assign-open': ['Đang mở', 'var(--success-bg)'],
  'assign-closed': ['Đã đóng', '#F3EFFA'],
  'attempt-not-started': ['Chưa bắt đầu', '#FFFFFF'],
  'attempt-in-progress': ['Đang làm', 'var(--info-bg)'],
  'attempt-submitted': ['Đã nộp', 'var(--success-bg)'],
  'attempt-auto-closed': ['Bị chốt khi đóng', 'var(--warning-bg)'],
  'member-joined': ['Đã tham gia', 'var(--success-bg)'],
  'member-pending': ['Chờ chấp nhận', 'var(--info-bg)'],
  'member-inactive': ['Chưa kích hoạt', 'var(--warning-bg)'],
  'member-declined': ['Đã từ chối', '#F3EFFA'],
  'class-active': ['Đang hoạt động', 'var(--success-bg)'],
  'class-archived': ['Đã lưu trữ', '#F3EFFA'],
} as const;
export type BadgeKind = keyof typeof BADGES;

export function StatusBadge({
  kind,
  dark,
}: {
  kind: BadgeKind;
  dark?: boolean;
}) {
  const [text, bg] = BADGES[kind];
  return (
    <span
      className="badge"
      style={{
        color: 'var(--ink)',
        background: bg,
        borderColor: dark ? '#141127' : 'var(--ink)',
      }}
    >
      {text}
    </span>
  );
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
      <Ic i={r.icon} size={12} />
      {r.label}
    </span>
  );
}

export function Badge({
  children,
  bg = '#F3EFFA',
}: {
  children: React.ReactNode;
  bg?: string;
}) {
  return (
    <span className="badge" style={{ background: bg, color: 'var(--ink)' }}>
      {children}
    </span>
  );
}
