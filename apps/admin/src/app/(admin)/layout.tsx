import { RequireAuth, RequirePlatformAdmin } from '@/components/Guards';

/** Mọi màn của trang quản trị Classail: cần đăng nhập và có cờ quản trị nền tảng (RB-98); API chặn người không có cờ. */
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAuth>
      <RequirePlatformAdmin>{children}</RequirePlatformAdmin>
    </RequireAuth>
  );
}
