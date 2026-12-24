'use client';

import { GraduationCap, Presentation, ShieldCheck } from 'lucide-react';
import { Button } from '@classail/ui';
import type { Mode } from '@classail/contracts';
import { useMe } from '@classail/web-core/session';
import { homeFor } from '../routes';
import { tr, useLocale } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';

/** Tên và biểu tượng của từng giao diện (biểu tượng trùng biểu tượng vai trò ở ui/Badge.tsx). */
export function modeLabel(mode: Mode) {
  // Dịch lúc gọi (trong lúc vẽ) theo ngôn ngữ hiện tại.
  if (mode === 'admin')
    return { label: tr(aShell, 'mode.admin'), icon: ShieldCheck };
  if (mode === 'learner')
    return { label: tr(aShell, 'mode.learner'), icon: GraduationCap };
  return { label: tr(aShell, 'mode.teacher'), icon: Presentation };
}

/**
 * Nút vào từng giao diện tài khoản được dùng: mọi tài khoản thường vừa dạy vừa học được (RB-46) nên không tự đưa
 * người dùng vào một giao diện; họ chọn ở đây.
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
        const l = modeLabel(m);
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
