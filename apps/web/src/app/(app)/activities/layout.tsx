/** Hoạt động và báo cáo: mọi tài khoản thường, không đổi giao diện đang dùng (xem RequireAuthor). */
import { RequireAuthor } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireAuthor>{children}</RequireAuthor>;
}
