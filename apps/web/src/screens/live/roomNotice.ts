import type { ParticipantStateView } from '@classail/contracts';

export interface RoomNoticeInput {
  /** Câu báo lỗi đang hiện; chuỗi rỗng là không lỗi. */
  error: string;
  /** Kênh realtime còn nối hay không. */
  connected: boolean;
  kicked: boolean;
  status: ParticipantStateView['status'];
}

export interface RoomNotice {
  /** `error`: khối báo lỗi có nút thử lại; `fallback`: câu đang cập nhật dự phòng mỗi 10 giây. */
  notice: 'error' | 'fallback' | null;
  /** Có hiện nội dung theo trạng thái phòng (phòng chờ, chờ câu tiếp, đã làm hết…) dưới thông báo không. */
  showBody: boolean;
}

/**
 * Màn trạng thái Phòng Live của người chơi (ngoài khung câu hỏi G-03) chỉ hiện một thông báo kết nối.
 * Có lỗi thì báo lỗi thay cho câu cập nhật dự phòng, giống khung câu hỏi, và ẩn nội dung phòng vì trạng thái đã cũ;
 * bấm thử lại tải được thì nội dung hiện lại. Bị mời ra hay phiên đã kết thúc thì không còn đồng bộ nên giữ nội dung.
 */
export function roomNotice({
  error,
  connected,
  kicked,
  status,
}: RoomNoticeInput): RoomNotice {
  const settled = kicked || status === 'ENDED';
  if (error) return { notice: 'error', showBody: settled };
  return { notice: !connected && !settled ? 'fallback' : null, showBody: true };
}
