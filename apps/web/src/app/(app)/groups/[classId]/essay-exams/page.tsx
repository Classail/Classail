/** Cần đăng nhập (xem groups/layout.tsx); chỉ Chủ nhóm, máy chủ kiểm tra. */
import EssayExams from '@/screens/teacher/EssayExams';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Bài kiểm tra giấy ẩn ở v1.0 (cần app giảng viên, v1.1).
  if (!FEATURES.paperExams) notFound();
  return <EssayExams />;
}
