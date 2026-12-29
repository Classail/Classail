/** Host điều khiển phiên live: mọi tài khoản thường mở live được (xem RequireRegularAccount). */
import { RequireRegularAccount } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireRegularAccount>{children}</RequireRegularAccount>;
}
