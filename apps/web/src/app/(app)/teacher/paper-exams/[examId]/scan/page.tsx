/** Cần đăng nhập (xem (app)/layout.tsx). */
import PaperScan from '@/screens/teacher/PaperScan';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Bài kiểm tra giấy ẩn sau cờ NEXT_PUBLIC_PAPER_EXAMS (lib/features.ts).
  if (!FEATURES.paperExams) notFound();
  return <PaperScan />;
}
