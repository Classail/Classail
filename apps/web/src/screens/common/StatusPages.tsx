'use client';

import { useSearchParams } from '@classail/web-core/router';
import { Button, IllForbidden, IllNotFound, Wordmark } from '@classail/ui';
import { useMe } from '@classail/web-core/session';
import { P } from '../../routes';
import { Frame } from './Frame';
import { useT } from '@classail/web-core/i18n';
import { aShell } from '@classail/web-core/i18n/messages/a-shell';
import { usePageName } from '@/lib/pageTitle';

/** "Về trang chính" luôn là trang vào (người chơi thường), không phải trang quản lý của vai trò. */
function useHome() {
  return P.enter;
}

type ForbiddenKind =
  | 'org'
  | 'role'
  | 'generic'
  | 'ownClass'
  | 'needTeacher'
  | 'needAdmin'
  | 'needLearner'
  | 'assignment';

const NEED_KIND: Record<string, ForbiddenKind> = {
  teacher: 'needTeacher',
  admin: 'needAdmin',
  learner: 'needLearner',
};

/**
 * Chọn thông báo theo `type` (và `need`) trên URL. `type=org&need=<giao diện>`: người đã ở trong tổ chức thì báo
 * thiếu vai trò (RB-46, RB-43), người chưa thuộc tổ chức nào thì báo trang chỉ có trong tổ chức.
 */
function forbiddenKind(
  type: string | null,
  need: string | null,
  inOrg: boolean,
): ForbiddenKind {
  if (type === 'org') return (inOrg && need && NEED_KIND[need]) || 'org';
  if (type === 'role') return 'role';
  if (type === 'class') return 'ownClass';
  if (type === 'generic') return 'generic';
  return 'assignment';
}

/** C-06 Không có quyền: giải thích và lối ra, không redirect im lặng (RB-19). */
export function ForbiddenPage() {
  const [sp] = useSearchParams();
  const me = useMe();
  const home = useHome();
  const kind = forbiddenKind(
    sp.get('type'),
    sp.get('need'),
    !!me && me.memberships.length > 0,
  );
  // Vào lớp bằng mã chỉ giúp được học sinh mở bài của lớp mình chưa vào.
  const joinClass = !!me && kind === 'assignment';
  const t = useT(aShell);
  return (
    <Frame
      title={t('forbidden.title')}
      center
      footer={
        <>
          {joinClass && (
            <Button to={P.joinClass()} full>
              {t('forbidden.joinClass')}
            </Button>
          )}
          <Button to={home} variant={joinClass ? 'ghost' : 'primary'} full>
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
        <h1 className="h3">{t(`forbidden.${kind}Title`)}</h1>
        <p className="muted">{t(`forbidden.${kind}Text`)}</p>
      </div>
    </Frame>
  );
}

/** C-06 404: liên kết sai hoặc nội dung đã bị xoá. */
export function NotFoundPage() {
  const home = useHome();
  const t = useT(aShell);
  // Địa chỉ lạ hoặc trang của tính năng đang ẩn: không lấy tên trang theo địa chỉ.
  usePageName(t('notFound.title'));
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
