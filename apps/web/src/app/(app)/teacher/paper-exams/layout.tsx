/** Bài kiểm tra giấy gắn với lớp nên chỉ có trong tổ chức (xem RequireOrgTeacher). */
import { RequireOrgTeacher } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RequireOrgTeacher>{children}</RequireOrgTeacher>;
}
