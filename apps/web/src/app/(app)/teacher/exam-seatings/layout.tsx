/** Buổi thi của Phòng thi (BRD v1.0 RB-87); quyền và gói do API kiểm. */
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Buổi thi thuộc Phòng thi, ẩn ở v1.0.
  if (!FEATURES.examRooms) notFound();
  return children;
}
