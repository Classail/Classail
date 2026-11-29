/** Phòng thi cần vai trò Giảng viên trong tổ chức (BRD v1.0 RB-87, xem RequireOrgTeacher). */
import { notFound } from 'next/navigation';
import { RequireOrgTeacher } from '@/components/Guards';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Phòng thi ẩn ở v1.0, làm tiếp ở v1.1.
  if (!FEATURES.examRooms) notFound();
  return <RequireOrgTeacher>{children}</RequireOrgTeacher>;
}
