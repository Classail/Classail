/** Trò chơi lớp học cần vai trò Giảng viên trong tổ chức (BRD v1.0 RB-83, xem RequireOrgTeacher). */
import { notFound } from 'next/navigation';
import { RequireOrgTeacher } from '@/components/Guards';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Trò chơi lớp học ẩn ở v1.0, làm tiếp ở v1.1.
  if (!FEATURES.games) notFound();
  return <RequireOrgTeacher>{children}</RequireOrgTeacher>;
}
