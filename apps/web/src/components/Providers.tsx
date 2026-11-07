'use client';

import { useEffect, useState } from 'react';
import { Toaster } from '@/ui';
import { DemoDock } from './DemoDock';

/**
 * Dữ liệu mẫu nằm ở localStorage nên chỉ dựng giao diện sau khi trình duyệt đã gắn (tránh lệch SSR).
 * Khi có API thật, bỏ cổng này và chuyển sang tải dữ liệu từ máy chủ.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return (
    <>
      {children}
      <Toaster />
      <DemoDock />
    </>
  );
}
