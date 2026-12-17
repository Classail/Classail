'use client';

import { Hammer } from 'lucide-react';
import { EmptyState } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { AdminShell, type AdminNav } from '../../components/AdminShell';
import { system } from '../../messages/system';

type Screen =
  | 'overview'
  | 'orgs'
  | 'org'
  | 'plans'
  | 'accounts'
  | 'account'
  | 'ai'
  | 'notices';

/**
 * Khung tạm cho màn quản trị hệ thống chưa làm (F66). Mỗi task F67–F72 thay màn của mình bằng màn thật, giữ đường dẫn
 * trong routes.ts và mục thanh bên.
 */
export function SystemPending({
  screen,
  active,
  task,
}: {
  screen: Screen;
  active: AdminNav;
  task: string;
}) {
  const t = useT(system);
  return (
    <AdminShell
      active={active}
      title={t(`${screen}.title`)}
      sub={t(`${screen}.sub`)}
    >
      <EmptyState
        icon={Hammer}
        title={t('pending.title')}
        text={t('pending.text', { task })}
      />
    </AdminShell>
  );
}
