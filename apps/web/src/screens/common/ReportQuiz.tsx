'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { report } from '../../lib/i18n/messages/report';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { ReportDialog } from './ReportDialog';

/**
 * Nút "Báo cáo vi phạm" ở màn tự chơi quiz công khai (BR-15, RB-67). Cần đăng nhập: khách bấm thì sang đăng nhập rồi
 * quay lại. Gửi POST /public-quizzes/{id}/reports; máy chủ chặn tự báo cáo và báo cáo lặp.
 */
export function ReportQuizButton({
  quizId,
  slug,
}: {
  quizId: string;
  slug: string | null;
}) {
  const me = useMe();
  const t = useT(report);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  if (!me)
    return (
      <Button
        variant="ghost"
        icon={Flag}
        full
        to={P.login(P.practice(slug ?? quizId))}
      >
        {t('signIn')}
      </Button>
    );
  return (
    <>
      <Button
        variant="ghost"
        icon={Flag}
        full
        disabled={done}
        onClick={() => setOpen(true)}
      >
        {done ? t('reported') : t('button')}
      </Button>
      {open && (
        <ReportDialog
          target="quiz"
          id={quizId}
          onClose={() => setOpen(false)}
          onDone={() => {
            setDone(true);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
