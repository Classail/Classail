/** Host điều khiển phiên live: mọi tài khoản thường mở live được, không đổi giao diện đang dùng (xem RequireAuthor). */
import { RequireAuthor } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireAuthor>{children}</RequireAuthor>;
}
