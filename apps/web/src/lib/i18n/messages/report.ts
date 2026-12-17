import { defineMessages } from '@classail/web-core/i18n';

/** Báo cáo quiz công khai vi phạm (BR-15, RB-67): nút ở màn tự chơi và hộp thoại chọn lý do. */
export const report = defineMessages(
  {
    button: 'Báo cáo vi phạm',
    signIn: 'Đăng nhập để báo cáo vi phạm',
    reported: 'Đã báo cáo',
    title: 'Báo cáo quiz vi phạm',
    intro:
      'Báo cáo gửi tới quản trị nền tảng để xem xét. Chủ quiz không biết ai báo cáo. Mỗi tài khoản báo cáo một quiz một lần.',
    reasonLabel: 'Lý do',
    reason: {
      SPAM: 'Spam hoặc quảng cáo',
      INAPPROPRIATE: 'Nội dung không phù hợp',
      COPYRIGHT: 'Vi phạm bản quyền',
      INCORRECT: 'Sai kiến thức',
      OTHER: 'Lý do khác',
    },
    reasonRequired: 'Chọn một lý do.',
    noteLabel: 'Ghi chú (không bắt buộc)',
    noteHint: 'Tối đa {max} ký tự. Ví dụ: câu nào, sai ở đâu.',
    cancel: 'Huỷ',
    submit: 'Gửi báo cáo',
    sent: 'Đã gửi báo cáo. Cảm ơn bạn.',
    already: 'Bạn đã báo cáo quiz này rồi.',
    own: 'Bạn không báo cáo được quiz của chính mình.',
    failed: 'Chưa gửi được báo cáo. Thử lại.',
  },
  {
    button: 'Report',
    signIn: 'Sign in to report',
    reported: 'Reported',
    title: 'Report this quiz',
    intro:
      "Reports go to platform admins for review. The owner won't know who reported it. Each account can report a quiz once.",
    reasonLabel: 'Reason',
    reason: {
      SPAM: 'Spam or advertising',
      INAPPROPRIATE: 'Inappropriate content',
      COPYRIGHT: 'Copyright violation',
      INCORRECT: 'Incorrect information',
      OTHER: 'Other reason',
    },
    reasonRequired: 'Choose a reason.',
    noteLabel: 'Note (optional)',
    noteHint:
      'Up to {max} characters. For example: which question and what is wrong.',
    cancel: 'Cancel',
    submit: 'Send report',
    sent: 'Report sent. Thank you.',
    already: "You've already reported this quiz.",
    own: "You can't report your own quiz.",
    failed: "Couldn't send the report. Try again.",
  },
);
