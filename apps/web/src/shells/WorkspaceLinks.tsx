'use client';

import { BookOpen, GraduationCap, PenLine, ShieldCheck } from 'lucide-react';
import { Button } from '../ui';
import type { MeResponse, Mode } from '@aquora/contracts';
import { canTeachClasses, useMe } from '../lib/session';
import { homeFor } from '../routes';
import { tr, useLocale } from '../lib/i18n';
import { aShell } from '../lib/i18n/messages/a-shell';

/**
 * Tên giao diện theo tài khoản. Giao diện Giáo viên của tài khoản ngoài tổ chức (không có lớp)
 * gọi là "Soạn quiz", vì vai trò Giảng viên chỉ có trong tổ chức.
 */
export function modeLabel(mode: Mode, acc: MeResponse | null | undefined) {
  // Dịch lúc gọi (trong lúc vẽ) theo ngôn ngữ hiện tại.
  if (mode === 'admin')
    return { label: tr(aShell, 'mode.admin'), icon: ShieldCheck };
  if (mode === 'learner')
    return { label: tr(aShell, 'mode.learner'), icon: BookOpen };
  return canTeachClasses(acc)
    ? { label: tr(aShell, 'mode.teacher'), icon: GraduationCap }
    : { label: tr(aShell, 'mode.author'), icon: PenLine };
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
  // Đăng ký theo ngôn ngữ để vẽ lại nhãn khi đổi ngôn ngữ.
  useLocale((s) => s.locale);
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
