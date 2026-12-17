'use client';

/** Chỉ chủ sở hữu quiz (xem RequireQuizOwner). */
import { useParams } from '@classail/web-core/router';
import { RequireQuizOwner } from '@/components/Guards';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { quizId = '' } = useParams();
  return <RequireQuizOwner quizId={quizId}>{children}</RequireQuizOwner>;
}
