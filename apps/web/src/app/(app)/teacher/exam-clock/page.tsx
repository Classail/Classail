/** Cần đăng nhập và giao diện Giáo viên (xem teacher/layout.tsx). */
import { notFound } from 'next/navigation';
import ExamClock from '@/screens/teacher/ExamClock';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Đồng hồ phòng thi thuộc Phòng thi, ẩn ở v1.0.
  if (!FEATURES.examRooms) notFound();
  return <ExamClock />;
}
