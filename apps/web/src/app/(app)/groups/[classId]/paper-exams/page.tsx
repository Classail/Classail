/** Cần đăng nhập (xem groups/layout.tsx); chỉ Chủ nhóm, máy chủ kiểm tra. */
import PaperExams from '@/screens/teacher/PaperExams';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Bài kiểm tra giấy ẩn sau cờ NEXT_PUBLIC_PAPER_EXAMS (lib/features.ts).
  if (!FEATURES.paperExams) notFound();
  return <PaperExams />;
}
