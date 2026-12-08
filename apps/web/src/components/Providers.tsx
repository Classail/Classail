'use client';

import { useEffect, useState } from 'react';
import { startSession } from '@aquora/web-core/session';
import { startTheme } from '@aquora/web-core/theme';
import { startLocale } from '@aquora/web-core/i18n';
import { Toaster } from '@aquora/ui';
import { SettingsDialog } from '@/screens/common/SettingsDialog';
import { SystemNotices } from './SystemNotices';

/**
 * Chỉ dựng giao diện sau khi trình duyệt đã gắn: phiên đăng nhập (Supabase hoặc tài khoản dev) nằm ở
 * trình duyệt, tránh lệch giữa SSR và client. Khi gắn thì tải hồ sơ từ GET /me. Hộp Cài đặt (C-07) gắn ở đây để
 * mở được từ mọi trang. Dải thông báo hệ thống (F72) nằm trên cùng mọi trang, tự ẩn ở màn live.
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
      <SystemNotices />
      {children}
      <SettingsDialog />
      <Toaster />
    </>
  );
}
