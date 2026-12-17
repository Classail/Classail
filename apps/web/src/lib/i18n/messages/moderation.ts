import { defineMessages } from '@classail/web-core/i18n';

/** Trạng thái kiểm duyệt quiz công khai chủ quiz thấy (F53, RB-99). */
export const moderation = defineMessages(
  {
    pendingBadge: 'Chờ duyệt',
    rejectedBadge: 'Bị từ chối công khai',
    rejectedReason: 'Lý do: {reason}',
    pending: {
      title: 'Quiz đang chờ duyệt trước khi công khai',
      text: 'Quản trị nền tảng duyệt nội dung trước khi quiz hiện ở trang chủ. Trong lúc chờ, bạn vẫn dùng quiz cho lớp và live như bình thường, hoặc tắt Công khai bất cứ lúc nào.',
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
      text: 'A platform admin reviews the content before the quiz appears on the home page. Meanwhile, you can still use it for classes and live sessions, or turn Public off at any time.',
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
