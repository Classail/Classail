/** Cần đăng nhập và vai trò Giảng viên trong tổ chức (xem classes/layout.tsx). */
import PaperExams from '@/screens/teacher/PaperExams';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Bài kiểm tra giấy ẩn ở v1.0 (cần app giảng viên, v1.1).
  if (!FEATURES.paperExams) notFound();
  return <PaperExams />;
}
