/**
 * Giao diện giảng dạy: mọi tài khoản thường (RB-46), tài khoản quản trị tổ chức thì không (RB-43). Tính năng theo gói do
 * API kiểm, từng màn tự hiện khoá (lib/plan.ts).
 */
import { RequireRegularAccount } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireRegularAccount>{children}</RequireRegularAccount>;
}
