/** Phòng thi cần vai trò Giảng viên trong tổ chức (BRD v1.0 RB-87, xem RequireOrgTeacher). */
import { notFound } from 'next/navigation';
import { RequireOrgTeacher } from '@/components/Guards';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Buổi thi thuộc Phòng thi, ẩn ở v1.0.
  if (!FEATURES.examRooms) notFound();
  return <RequireOrgTeacher>{children}</RequireOrgTeacher>;
}
