'use client';

import { useEffect, useState } from 'react';
import { startSession } from '@/lib/session';
import { startTheme } from '@/lib/theme';
import { startLocale } from '@/lib/i18n';
import { Toaster } from '@/ui';
import { SettingsDialog } from '@/screens/common/SettingsDialog';

/**
 * Chỉ dựng giao diện sau khi trình duyệt đã gắn: phiên đăng nhập (Supabase hoặc tài khoản dev) nằm ở
 * trình duyệt, tránh lệch giữa SSR và client. Khi gắn thì tải hồ sơ từ GET /me. Hộp Cài đặt (C-07) gắn ở đây để
 * mở được từ mọi trang.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    startTheme();
    startLocale();
    startSession();
    setMounted(true);
  }, []);
  if (!mounted) return null;
  return (
    <>
      {children}
      <SettingsDialog />
      <Toaster />
    </>
  );
}
