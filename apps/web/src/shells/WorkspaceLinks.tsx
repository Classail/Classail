'use client';

import { BookOpen, GraduationCap, PenLine, ShieldCheck } from 'lucide-react';
import { Button } from '../ui';
import type { MeResponse, Mode } from '@aquora/contracts';
import { canTeachClasses, useMe } from '../lib/session';
import { homeFor } from '../routes';

/**
 * Tên giao diện theo tài khoản. Giao diện Giáo viên của tài khoản ngoài tổ chức (không có lớp)
 * gọi là "Soạn quiz", vì vai trò Giảng viên chỉ có trong tổ chức.
 */
export function modeLabel(mode: Mode, acc: MeResponse | null | undefined) {
  if (mode === 'admin') return { label: 'Quản trị tổ chức', icon: ShieldCheck };
  if (mode === 'learner') return { label: 'Người học', icon: BookOpen };
  return canTeachClasses(acc)
    ? { label: 'Giáo viên', icon: GraduationCap }
    : { label: 'Soạn quiz', icon: PenLine };
}

/**
 * Nút vào từng giao diện tài khoản được dùng. Vai trò chỉ có nghĩa trong tổ chức nên không tự đưa
 * người dùng vào trang quản lý; họ chọn ở đây.
 */
export function WorkspaceLinks({
  size,
  full,
}: {
  size?: 'sm' | 'md';
  full?: boolean;
}) {
  const me = useMe();
  if (!me) return null;
  return (
    <>
      {me.modes.map((m) => {
        const l = modeLabel(m, me);
        return (
          <Button
            key={m}
            to={homeFor(m)}
            variant="secondary"
            size={size}
            full={full}
            icon={l.icon}
          >
            {l.label}
          </Button>
        );
      })}
    </>
  );
}
