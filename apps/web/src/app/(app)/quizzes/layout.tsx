/** Quiz của tôi, soạn, xuất bản, mở live: mọi tài khoản thường, không đổi giao diện đang dùng (xem RequireAuthor). */
import { RequireAuthor } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireAuthor>{children}</RequireAuthor>;
}
