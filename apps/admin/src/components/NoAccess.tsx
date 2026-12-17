'use client';

import { Button, IllForbidden } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { useNavigate } from '@classail/web-core/router';
import { useMe, useSession } from '@classail/web-core/session';
import { admin } from '../messages/admin';
import { P, WEB } from '../routes';
import { CenterFrame } from './CenterFrame';

/**
 * Không có quyền ở trang quản trị Classail: giải thích và cho đổi tài khoản; không chuyển hướng im lặng. Tài khoản thường
 * và Quản trị tổ chức (làm việc ở web) đều thấy màn này.
 */
export function NoAccess() {
  const me = useMe();
  const signOut = useSession((s) => s.signOut);
  const nav = useNavigate();
  const t = useT(admin);
  const email = me?.email ?? '';
  return (
    <CenterFrame
      footer={
        <>
          <Button to={WEB.home} full>
            {t('noAccess.toWeb')}
          </Button>
          <Button
            variant="ghost"
            full
            onClick={async () => {
              await signOut('local');
              nav(P.login(), { replace: true });
            }}
          >
            {t('noAccess.switchAccount')}
          </Button>
        </>
      }
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          textAlign: 'center',
        }}
      >
        <IllForbidden size={140} />
        <h1 className="h3">{t('noAccess.title')}</h1>
        <p className="muted">{t('noAccess.text', { email })}</p>
      </div>
    </CenterFrame>
  );
}
