'use client';

import { Navigate } from '@/lib/router';
import { TeacherShell } from '../../shells';
import { P } from '../../routes';
import { isPersonalAuthor, useMe } from '../../lib/session';
import { useT } from '../../lib/i18n';
import { dQuizLibrary } from '../../lib/i18n/messages/d-quiz-library';
import { MyQuizzes } from './MyQuizzes';

/**
 * T-01 Thư viện quiz của giảng viên trong tổ chức. Tài khoản soạn quiz ngoài tổ chức không có thư viện riêng:
 * quiz của họ nằm ở trang chính (P.enter), nên mọi liên kết về thư viện đưa họ về đó.
 */
export default function QuizLibrary() {
  const me = useMe();
  const t = useT(dQuizLibrary);
  if (isPersonalAuthor(me)) return <Navigate to={P.enter} replace />;
  return (
    <TeacherShell active="quiz" title={t('title')}>
      <MyQuizzes layout="table" />
    </TeacherShell>
  );
}
