'use client';

import {
  GraduationCap,
  PenLine,
  Presentation,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@classail/ui';
import type { MeResponse, Mode } from '@classail/contracts';
import {
  canTeachClasses,
  isPersonalAuthor,
  useMe,
} from '@classail/web-core/session';
import { homeFor } from '../routes';
import { tr, useLocale } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';

/**
 * Tên và biểu tượng giao diện theo tài khoản (biểu tượng trùng biểu tượng vai trò ở ui/Badge.tsx). Giao diện
 * Giảng viên của tài khoản ngoài tổ chức (không có lớp) gọi là "Soạn quiz", vì vai trò Giảng viên chỉ có trong tổ chức.
 */
export function modeLabel(mode: Mode, acc: MeResponse | null | undefined) {
  // Dịch lúc gọi (trong lúc vẽ) theo ngôn ngữ hiện tại.
  if (mode === 'admin')
    return { label: tr(aShell, 'mode.admin'), icon: ShieldCheck };
  if (mode === 'learner')
    return { label: tr(aShell, 'mode.learner'), icon: GraduationCap };
  return canTeachClasses(acc)
    ? { label: tr(aShell, 'mode.teacher'), icon: Presentation }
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
  // Tài khoản soạn quiz ngoài tổ chức có trang chính là trang vào (quiz của tôi ở đó), không cần nút riêng.
  const personal = isPersonalAuthor(me);
  return (
    <>
      {me.modes
        .filter((m) => !(personal && m === 'teacher'))
        .map((m) => {
          const l = modeLabel(m, me);
          return (
            <Button
              key={m}
              to={homeFor(m, personal)}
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
