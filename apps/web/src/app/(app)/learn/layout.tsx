/** Chỉ giao diện Người học (xem RequireMode). */
import { RequireMode } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireMode mode="learner">{children}</RequireMode>;
}
