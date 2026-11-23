'use client';

import { useSearchParams } from '@/lib/router';
import { DoorClosed, Hourglass, SearchX } from 'lucide-react';
import { GuestShell } from '../../shells';
import { Button } from '../../ui';
import { P } from '../../routes';
import { CenterMessage } from './common';
import { useT } from '@/lib/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';

/** G-07 Phòng đã kết thúc / không nhận / không tồn tại. */
export default function RoomClosed() {
  const [sp] = useSearchParams();
  const t = useT(bLivePlayer);
  const reason = sp.get('reason');
  const v =
    reason === 'ended'
      ? {
          icon: DoorClosed,
          title: t('closed.endedTitle'),
          text: t('closed.endedText'),
        }
      : reason === 'started'
        ? {
            icon: Hourglass,
            title: t('closed.startedTitle'),
            text: t('closed.startedText'),
          }
        : {
            icon: SearchX,
            title: t('closed.notFoundTitle'),
            text: t('closed.notFoundText'),
          };
  return (
    <GuestShell
      title="Aquora"
      footer={
        <>
          <Button full to={P.joinRoom()}>
            {t('closed.otherPin')}
          </Button>
          <Button full variant="ghost" to={P.enter}>
            {t('home')}
          </Button>
        </>
      }
    >
      <CenterMessage icon={v.icon} title={v.title}>
        {v.text}
      </CenterMessage>
    </GuestShell>
  );
}
