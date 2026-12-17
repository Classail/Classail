import { defineMessages } from '@classail/web-core/i18n';

/** T-03 Kiểm tra và xuất bản (QuizPublish.tsx). */
export const dQuizPublish = defineMessages(
  {
    sub: '{title} · {count} câu',
    title: 'Kiểm tra & xuất bản',
    titleRevision: 'Kiểm tra & xuất bản lại',
    publishedPublic: 'Đã xuất bản và công khai',
    published: 'Đã xuất bản',
    publishFailed: 'Chưa xuất bản được quiz. Hãy thử lại.',
    valid: {
      title: 'Quiz hợp lệ',
      text: '{count} câu hợp lệ theo dạng đã chọn. Sau khi xuất bản bạn tổ chức live hoặc giao bài được ngay.',
    },
    invalid: {
      title: '{count} lỗi cần sửa trước khi xuất bản',
      text: 'Quiz chỉ xuất bản được khi mọi câu hợp lệ theo dạng đã chọn.',
    },
    results: 'Kết quả kiểm tra',
    question: 'Câu {n}',
    ok: 'Hợp lệ',
    publicLabel: 'Công khai trên trang chủ',
    publicHint:
      'Mọi người xem và tự chơi được, kể cả khách không có tài khoản; người soạn quiz khác nhân bản được về thư viện của họ. Đáp án đúng hiện sau mỗi câu khi tự chơi. Tắt bất cứ lúc nào bằng cách xuất bản lại.',
    backToEdit: 'Quay lại soạn',
    publish: 'Xuất bản',
    republish: 'Xuất bản lại',
    openActivityWarning: {
      title: 'Quiz đang được dùng cho hoạt động đang mở',
      text: 'Quiz này đang được dùng cho {count} hoạt động đang mở (bài tự làm chưa đóng hoặc phiên live chưa kết thúc). Trang tự chơi của quiz công khai hiện đáp án đúng sau mỗi câu, nên người đang làm bài có thể xem đáp án ở đó.',
      hint: 'Bạn vẫn có thể công khai ngay, hoặc để sau khi các hoạt động này kết thúc.',
      confirm: 'Vẫn công khai',
      later: 'Để sau',
    },
  },
  {
    sub: '{title} · {count, plural, one {# question} other {# questions}}',
    title: 'Check & publish',
    titleRevision: 'Check & republish',
    publishedPublic: 'Published and public',
    published: 'Published',
    publishFailed: "Couldn't publish the quiz. Try again.",
    valid: {
      title: 'Quiz is valid',
      text: '{count, plural, one {The question is valid for its type.} other {All # questions are valid for their types.}} Once published, you can host it live or assign it right away.',
    },
    invalid: {
      title:
        '{count, plural, one {# issue} other {# issues}} to fix before publishing',
      text: 'A quiz can only be published when every question is valid for its type.',
    },
    results: 'Check results',
    question: 'Q{n}',
    ok: 'Valid',
    publicLabel: 'Public on the home page',
    publicHint:
      'Anyone can view and play it on their own, including guests without an account; other quiz authors can duplicate it into their library. Correct answers show after each question in self-play. Turn it off any time by republishing.',
    backToEdit: 'Back to editing',
    publish: 'Publish',
    republish: 'Republish',
    openActivityWarning: {
      title: 'This quiz is in use by open activities',
      text: '{count, plural, one {# open activity uses} other {# open activities use}} this quiz (an assignment not yet closed or a live session not yet ended). The self-play page of a public quiz shows the correct answer after each question, so people still taking it could see the answers there.',
      hint: 'You can still make it public now, or wait until these activities end.',
      confirm: 'Make public anyway',
      later: 'Later',
    },
  },
);
