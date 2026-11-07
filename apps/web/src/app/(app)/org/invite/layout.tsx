/** Chỉ giao diện Quản trị (xem RequireMode). */
import { RequireMode } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireMode mode="admin">{children}</RequireMode>;
}
