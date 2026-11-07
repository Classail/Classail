import { RequireAuth } from '@/components/Guards';

/** Mọi màn trong nhóm này cần đăng nhập (giáo viên, người học, tổ chức, tài khoản, thông báo, host). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
