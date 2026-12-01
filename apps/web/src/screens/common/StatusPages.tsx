'use client';

import { useSearchParams } from '@/lib/router';
import { Button, IllForbidden, IllNotFound, Wordmark } from '../../ui';
import { useMe } from '../../lib/session';
import { P } from '../../routes';
import { Frame } from './Frame';
import { useT } from '../../lib/i18n';
import { aShell } from '../../lib/i18n/messages/a-shell';

/** "Về trang chính" luôn là trang vào (người chơi thường), không phải trang quản lý của vai trò. */
function useHome() {
  return P.enter;
}

/** C-06 Không có quyền: giải thích và lối ra, không redirect im lặng (RB-19). */
export function ForbiddenPage() {
  const [sp] = useSearchParams();
  const me = useMe();
  const home = useHome();
  const type = sp.get('type');
  const role = type === 'role';
  const org = type === 'org';
  const generic = type === 'generic' || role || org;
  const t = useT(aShell);
  return (
    <Frame
      title={t('forbidden.title')}
      center
      footer={
        <>
          {me && !generic && (
            <Button to={P.joinClass()} full>
              {t('forbidden.joinClass')}
            </Button>
          )}
          <Button to={home} variant={me && !generic ? 'ghost' : 'primary'} full>
            {t('forbidden.home')}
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
        <IllForbidden size={160} />
        <h1 className="h3">
          {org
            ? t('forbidden.orgTitle')
            : role
              ? t('forbidden.roleTitle')
              : generic
                ? t('forbidden.genericTitle')
                : t('forbidden.classTitle')}
        </h1>
        <p className="muted">
          {org
            ? t('forbidden.orgText')
            : role
              ? t('forbidden.roleText')
              : generic
                ? t('forbidden.genericText')
                : t('forbidden.classText')}
        </p>
      </div>
    </Frame>
  );
}

/** C-06 404: liên kết sai hoặc nội dung đã bị xoá. */
export function NotFoundPage() {
  const home = useHome();
  const t = useT(aShell);
  return (
    <Frame
      title={<Wordmark size={14} />}
      center
      footer={
        <>
          <Button to={home} full>
            {t('notFound.home')}
          </Button>
          <Button to={P.enter} variant="ghost" full>
            {t('notFound.otherPin')}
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
        <IllNotFound size={160} />
        <span className="cap muted num">404</span>
        <h1 className="h3">{t('notFound.title')}</h1>
        <p className="muted">{t('notFound.text')}</p>
      </div>
    </Frame>
  );
}
