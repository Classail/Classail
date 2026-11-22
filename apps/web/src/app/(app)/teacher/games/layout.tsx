/** Trò chơi lớp học cần vai trò Giảng viên trong tổ chức (BRD v1.0 RB-83, xem RequireOrgTeacher). */
import { RequireOrgTeacher } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireOrgTeacher>{children}</RequireOrgTeacher>;
}
