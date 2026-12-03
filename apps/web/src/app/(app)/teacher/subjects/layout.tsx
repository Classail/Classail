/** Môn học chỉ có trong tổ chức: cần vai trò Giảng viên, như lớp (xem RequireOrgTeacher, RB-46). */
import { RequireOrgTeacher } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireOrgTeacher>{children}</RequireOrgTeacher>;
}
