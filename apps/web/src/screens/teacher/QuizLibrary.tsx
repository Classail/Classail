'use client';

import { TeacherShell } from '../../shells';
import { useMe } from '@classail/web-core/session';
import { useT } from '@classail/web-core/i18n';
import { dQuizLibrary } from '../../lib/i18n/messages/d-quiz-library';
import { MyQuizzes, QuizCreateActions } from './MyQuizzes';

/**
 * T-01 Thư viện quiz của tôi, cho mọi tài khoản thường (RB-46).
 * Đầu trang là dải sóng (DESIGN.md §2b) có dòng chào, lời dẫn và nút Nhập từ file, Tạo quiz; dải giữ nguyên ở mọi
 * trạng thái của danh sách (đang tải, rỗng, lỗi).
 */
export default function QuizLibrary() {
  const me = useMe();
  const t = useT(dQuizLibrary);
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
      <MyQuizzes createInHeader />
    </TeacherShell>
  );
}
