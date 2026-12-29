'use client';

import { useEffect, useState } from 'react';
import { startSession } from '@classail/web-core/session';
import { startTheme } from '@classail/web-core/theme';
import { startLocale } from '@classail/web-core/i18n';
import { AriaProvider, Toaster } from '@classail/ui';
import { SettingsDialog } from '@/screens/common/SettingsDialog';
import { FeedbackDialog } from '@/screens/common/FeedbackDialog';
import { DocumentTitle } from './DocumentTitle';
import { RequireTermsAccepted } from './Guards';
import { PlanDialog } from './PlanDialog';
import { SystemNotices } from './SystemNotices';

/**
 * Chỉ dựng giao diện sau khi trình duyệt đã gắn: phiên đăng nhập (Supabase hoặc tài khoản dev) nằm ở
 * trình duyệt, tránh lệch giữa SSR và client. Khi gắn thì tải hồ sơ từ GET /me. Hộp Cài đặt (C-07), hộp
 * giới thiệu gói Pro và hộp Góp ý, báo lỗi gắn ở đây để mở được từ mọi trang. Dải thông báo hệ thống (F72) nằm trên cùng mọi trang, tự ẩn ở màn live. `AriaProvider` đặt
 * ngôn ngữ và chuỗi dựng sẵn cho lớp hành vi React Aria (ADR-0011). `RequireTermsAccepted` chặn mọi trang khi tài
 * khoản chưa đồng ý điều khoản (RB-62), kể cả trang khách. `DocumentTitle` đặt tiêu đề thẻ trình duyệt theo trang.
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
      <DocumentTitle />
      <SystemNotices />
      <RequireTermsAccepted>{children}</RequireTermsAccepted>
      <SettingsDialog />
      <PlanDialog />
      <FeedbackDialog />
      <Toaster />
    </AriaProvider>
  );
}
