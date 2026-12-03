import { defineMessages } from '../core';

/** Trạng thái kiểm duyệt quiz công khai chủ quiz thấy (F53, RB-99). */
export const moderation = defineMessages(
  {
    pendingBadge: 'Chờ duyệt',
    rejectedBadge: 'Bị từ chối công khai',
    rejectedReason: 'Lý do: {reason}',
    pending: {
      title: 'Quiz đang chờ duyệt trước khi công khai',
      text: 'Hệ thống chưa chắc nội dung phù hợp để công khai nên chuyển quản trị nền tảng xem lại. Quiz chưa hiện ở trang chủ; bạn vẫn dùng quiz cho lớp và live như bình thường, hoặc tắt Công khai bất cứ lúc nào.',
    },
    revisionPending: {
      title: 'Bản sửa đang chờ duyệt',
      text: 'Quiz vẫn công khai trong lúc quản trị nền tảng xem lại nội dung mới.',
    },
    rejected: {
      title: 'Quiz chưa được công khai',
      text: 'Lý do của quản trị nền tảng: {reason}. Sửa nội dung rồi bật Công khai lại để kiểm lần nữa.',
    },
    toastPending:
      'Đã xuất bản. Quiz đang chờ duyệt trước khi hiện ở trang chủ.',
  },
  {
    pendingBadge: 'Pending review',
    rejectedBadge: 'Not approved for public',
    rejectedReason: 'Reason: {reason}',
    pending: {
      title: 'Quiz is waiting for review before going public',
      text: "We couldn't confirm the content is suitable to be public, so a platform admin will review it. It isn't on the home page yet; you can still use it for classes and live sessions, or turn Public off at any time.",
    },
    revisionPending: {
      title: 'Revision is waiting for review',
      text: 'The quiz stays public while a platform admin reviews the new content.',
    },
    rejected: {
      title: "Quiz wasn't made public",
      text: "Platform admin's reason: {reason}. Edit the content, then turn Public on again to have it checked.",
    },
    toastPending:
      'Published. The quiz is waiting for review before it appears on the home page.',
  },
);
