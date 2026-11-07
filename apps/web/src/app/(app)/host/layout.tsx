/** Chỉ giao diện Giáo viên: host điều khiển phiên live (xem RequireMode). */
import { RequireMode } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireMode mode="teacher">{children}</RequireMode>;
}
