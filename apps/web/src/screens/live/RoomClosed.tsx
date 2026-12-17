'use client';

import { useSearchParams } from '@classail/web-core/router';
import { GuestShell } from '../../shells';
import {
  Button,
  IllBoatAshore,
  IllEmptyRoomPlate,
  IllRoomPlate,
} from '@classail/ui';
import { P } from '../../routes';
import { CenterMessage } from './common';
import { useT } from '@classail/web-core/i18n';
import { bLivePlayer } from '@/lib/i18n/messages/b-live-player';

/** G-07 Phòng đã kết thúc / không nhận / không tồn tại. */
export default function RoomClosed() {
  const [sp] = useSearchParams();
  const t = useT(bLivePlayer);
  const reason = sp.get('reason');
  const v =
    reason === 'ended'
      ? {
          visual: <IllBoatAshore size={150} />,
          title: t('closed.endedTitle'),
          text: t('closed.endedText'),
        }
      : reason === 'started'
        ? {
            visual: <IllRoomPlate size={128} />,
            title: t('closed.startedTitle'),
            text: t('closed.startedText'),
          }
        : {
            visual: <IllEmptyRoomPlate size={160} />,
            title: t('closed.notFoundTitle'),
            text: t('closed.notFoundText'),
          };
  return (
    <GuestShell
      title={t('room.title')}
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
      <CenterMessage visual={v.visual} title={v.title}>
        {v.text}
      </CenterMessage>
    </GuestShell>
  );
}
