/** Cần đăng nhập (xem (app)/layout.tsx). */
import PaperExamEditor from '@/screens/teacher/PaperExamEditor';
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Page() {
  // Bài kiểm tra giấy ẩn sau cờ NEXT_PUBLIC_PAPER_EXAMS (lib/features.ts).
  if (!FEATURES.paperExams) notFound();
  return <PaperExamEditor />;
}
