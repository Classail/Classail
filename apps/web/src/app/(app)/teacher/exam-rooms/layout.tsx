/** Phòng thi (BRD v1.0 RB-87); quyền và gói do API kiểm. */
import { notFound } from 'next/navigation';
import { FEATURES } from '@/lib/features';

export default function Layout({ children }: { children: React.ReactNode }) {
  // Phòng thi ẩn ở v1.0, làm tiếp ở v1.1.
  if (!FEATURES.examRooms) notFound();
  return children;
}
