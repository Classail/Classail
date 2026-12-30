'use client';

import { Globe, Lock } from 'lucide-react';
import type { ClassPrivacy } from '@classail/contracts';
import { Ic } from '@classail/ui';
import { useT } from '@classail/web-core/i18n';
import { eGroups } from '../../lib/i18n/messages/e-groups';

/** Riêng tư hay Công khai, có biểu tượng. Máy chủ chưa trả `privacy` thì mọi nhóm đều Riêng tư (RB-144). */
export function PrivacyLabel({ privacy }: { privacy?: ClassPrivacy }) {
  const t = useT(eGroups);
  const open = privacy === 'PUBLIC';
  return (
    <span>
      <Ic i={open ? Globe : Lock} size={16} />
      {t(open ? 'form.public' : 'form.private')}
    </span>
  );
}
