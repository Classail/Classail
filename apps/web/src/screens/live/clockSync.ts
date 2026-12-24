/**
 * Độ lệch giữa đồng hồ máy chủ và `performance.now()` của trình duyệt, dùng để đếm ngược theo `questionEndsAt` của máy
 * chủ (ADR-0003: thời gian lấy từ REST).
 *
 * Mỗi lần tải trạng thái cho một mẫu đo: `offset = serverTime - (sentAt + receivedAt) / 2`, sai số tối đa bằng nửa
 * thời gian khứ hồi (`rtt`). Độ trễ mạng mỗi lần một khác nên lấy thẳng mẫu mới nhất làm độ lệch nhảy qua lại, thanh thời
 * gian lùi rồi chạy tiếp (SCRUM-406). Vì vậy chỉ giữ mẫu có khứ hồi ngắn nhất, như cách NTP chọn mẫu.
 */
export interface ClockSample {
  offset: number;
  rtt: number;
}

export function clockSample(
  serverTime: number,
  sentAt: number,
  receivedAt: number,
): ClockSample {
  return {
    offset: serverTime - (sentAt + receivedAt) / 2,
    rtt: Math.max(0, receivedAt - sentAt),
  };
}

/** Chọn mẫu giữ lại: mẫu mới thay mẫu cũ khi khứ hồi không dài hơn, nghĩa là sai số không lớn hơn. */
export function betterClock(
  current: ClockSample | null,
  next: ClockSample,
): ClockSample {
  if (!current || next.rtt <= current.rtt) return next;
  return current;
}
