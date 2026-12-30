import { defineMessages } from '@classail/web-core/i18n';

/** Báo cáo quiz công khai (BR-15, RB-67) và nhóm (RB-148) vi phạm: nút, hộp thoại chọn lý do. */
export const report = defineMessages(
  {
    button: 'Báo cáo vi phạm',
    signIn: 'Đăng nhập để báo cáo vi phạm',
    reported: 'Đã báo cáo',
    quiz: {
      title: 'Báo cáo quiz vi phạm',
      intro:
        'Báo cáo gửi tới quản trị nền tảng để xem xét. Chủ quiz không biết ai báo cáo. Mỗi tài khoản báo cáo một quiz một lần.',
      noteHint: 'Ví dụ: câu nào, sai ở đâu.',
      already: 'Bạn đã báo cáo quiz này rồi.',
      own: 'Bạn không báo cáo được quiz của chính mình.',
    },
    group: {
      button: 'Báo cáo nhóm',
      reported: 'Đã báo cáo nhóm này',
      title: 'Báo cáo nhóm',
      intro:
        'Báo cáo gửi tới quản trị Classail. Chủ nhóm không biết ai báo cáo. Bạn báo cáo mỗi nhóm một lần.',
      noteHint: 'Ví dụ: bài đăng nào, sai ở đâu.',
      already: 'Bạn đã báo cáo nhóm này rồi.',
      own: 'Bạn không báo cáo được nhóm của chính mình.',
    },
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
    cancel: 'Huỷ',
    submit: 'Gửi báo cáo',
    sent: 'Đã gửi báo cáo. Cảm ơn bạn.',
    failed: 'Chưa gửi được báo cáo. Thử lại.',
  },
  {
    button: 'Report',
    signIn: 'Sign in to report',
    reported: 'Reported',
    quiz: {
      title: 'Report this quiz',
      intro:
        "Reports go to platform admins for review. The owner won't know who reported it. Each account can report a quiz once.",
      noteHint: 'For example: which question and what is wrong.',
      already: "You've already reported this quiz.",
      own: "You can't report your own quiz.",
    },
    group: {
      button: 'Report group',
      reported: 'You reported this group',
      title: 'Report this group',
      intro:
        "Reports go to the Classail admins. The owner won't know who reported it. You can report each group once.",
      noteHint: 'For example: which post and what is wrong.',
      already: "You've already reported this group.",
      own: "You can't report your own group.",
    },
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
    cancel: 'Cancel',
    submit: 'Send report',
    sent: 'Report sent. Thank you.',
    failed: "Couldn't send the report. Try again.",
  },
);
