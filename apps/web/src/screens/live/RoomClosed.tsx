'use client';

import { useSearchParams } from '@/lib/router';
import { DoorClosed, Hourglass, SearchX } from 'lucide-react';
import { GuestShell } from '../../shells';
import { Button } from '../../ui';
import { P } from '../../routes';
import { CenterMessage } from './common';

/** G-07 Phòng đã kết thúc / không nhận / không tồn tại. */
export default function RoomClosed() {
  const [sp] = useSearchParams();
  const reason = sp.get('reason');
  const v =
    reason === 'ended'
      ? {
          icon: DoorClosed,
          title: 'Phòng đã kết thúc',
          text: 'Phiên này đã kết thúc. Hỏi giáo viên nếu cần xem lại kết quả.',
        }
      : reason === 'started'
        ? {
            icon: Hourglass,
            title: 'Phòng đang chạy',
            text: 'Phòng không nhận thêm người sau khi bắt đầu. Hỏi giáo viên mở phiên mới hoặc chờ phiên tiếp theo.',
          }
        : {
            icon: SearchX,
            title: 'Không tìm thấy phòng',
            text: 'Mã PIN không đúng hoặc phòng đã đóng. Kiểm tra lại mã với giáo viên rồi nhập lại.',
          };
  return (
    <GuestShell
      title="Aquora"
      footer={
        <>
          <Button full to={P.joinRoom()}>
            Nhập mã PIN khác
          </Button>
          <Button full variant="ghost" to={P.enter}>
            Về trang đầu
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
