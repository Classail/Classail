/** Trò chơi lớp học (BRD v1.0 RB-83); quyền và gói do API kiểm. */
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Trò chơi lớp học ẩn ở v1.0, làm tiếp ở v1.1.
  if (!FEATURES.games) notFound();
  return children;
}
