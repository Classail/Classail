/** Chỉ giao diện Giáo viên (xem RequireMode). */
import { RequireMode } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireMode mode="teacher">{children}</RequireMode>;
}
