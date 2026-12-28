/** Bài được giao, kết quả, điểm của mình: mọi tài khoản thường (xem RequireRegularAccount). */
import { RequireRegularAccount } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireRegularAccount>{children}</RequireRegularAccount>;
}
