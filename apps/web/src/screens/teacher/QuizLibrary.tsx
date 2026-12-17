'use client';

import { Navigate } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import { P } from '../../routes';
import { isPersonalAuthor, useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { dQuizLibrary } from '../../lib/i18n/messages/d-quiz-library';
import { MyQuizzes, QuizCreateActions } from './MyQuizzes';

/**
 * T-01 Thư viện quiz của giảng viên trong tổ chức. Tài khoản soạn quiz ngoài tổ chức không có thư viện riêng:
 * quiz của họ nằm ở trang chính (P.enter), nên mọi liên kết về thư viện đưa họ về đó.
 * Đầu trang là dải sóng (DESIGN.md §2b) có dòng chào, lời dẫn và nút Nhập từ file, Tạo quiz; dải giữ nguyên ở mọi
 * trạng thái của danh sách (đang tải, rỗng, lỗi).
 */
export default function QuizLibrary() {
  const me = useMe();
  const t = useT(dQuizLibrary);
  if (isPersonalAuthor(me)) return <Navigate to={P.enter} replace />;
  return (
    <TeacherShell
      active="quiz"
      title={t('title')}
      sub={t('lead')}
      wave={{
        greeting: me?.name ? t('greeting', { name: me.name }) : undefined,
      }}
      actions={<QuizCreateActions />}
    >
      <MyQuizzes layout="table" createInHeader />
    </TeacherShell>
  );
}
