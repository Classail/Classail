'use client';

import { useEffect, useState } from 'react';
import { AriaProvider, Toaster } from '@aquora/ui';
import { startLocale } from '@aquora/web-core/i18n';
import { startSession } from '@aquora/web-core/session';
import { startTheme } from '@aquora/web-core/theme';

/**
 * Chỉ dựng giao diện sau khi trình duyệt đã gắn: phiên đăng nhập (Supabase hoặc tài khoản dev) nằm ở trình duyệt,
 * tránh lệch giữa SSR và client. Khi gắn thì tải hồ sơ từ GET /me. `AriaProvider` đặt ngôn ngữ và chuỗi dựng sẵn cho
 * lớp hành vi React Aria (ADR-0011).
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
    <AriaProvider>
      {children}
      <Toaster />
    </AriaProvider>
  );
}
