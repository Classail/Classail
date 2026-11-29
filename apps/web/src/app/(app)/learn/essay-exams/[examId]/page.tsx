/** Cần đăng nhập (xem (app)/layout.tsx). */
import { MyEssayResult } from '@/screens/learner/MyEssayResult';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Bài kiểm tra giấy ẩn ở v1.0 (cần app giảng viên, v1.1).
  if (!FEATURES.paperExams) notFound();
  return <MyEssayResult />;
}
