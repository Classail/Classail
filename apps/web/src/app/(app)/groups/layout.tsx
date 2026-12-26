/** Nhóm: mọi tài khoản thường, dù đang dạy hay đang học (xem RequireAuthor). */
import { RequireAuthor } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireAuthor>{children}</RequireAuthor>;
}
