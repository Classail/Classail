/** Chỉ quản trị tổ chức (xem RequireOrgAdmin). */
import { RequireOrgAdmin } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireOrgAdmin>{children}</RequireOrgAdmin>;
}
