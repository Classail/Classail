import { defineMessages } from '@classail/web-core/i18n';

/**
 * Chữ khi xem câu hỏi của một quiz (PlatformQuiz, QuestionAnswers): tên dạng câu, Đúng / Sai. Chép từ nhóm soạn quiz
 * của web (d-teacher-shared, d-question-editor); sửa chữ ở đó thì sửa cả ở đây.
 */
export const questionReview = defineMessages(
  {
    questionType: {
      SINGLE_CHOICE: 'Một đáp án',
      MULTIPLE_CHOICE: 'Nhiều đáp án',
      TRUE_FALSE: 'Đúng / Sai',
      FILL_IN: 'Điền đáp án',
      ORDERING: 'Sắp xếp',
      MATCHING: 'Ghép cặp',
      POLL: 'Khảo sát',
      OPEN_ENDED: 'Trả lời mở',
    },
    true: 'Đúng',
    false: 'Sai',
  },
  {
    questionType: {
      SINGLE_CHOICE: 'Single choice',
      MULTIPLE_CHOICE: 'Multiple choice',
      TRUE_FALSE: 'True / False',
      FILL_IN: 'Fill in the blank',
      ORDERING: 'Ordering',
      MATCHING: 'Matching',
      POLL: 'Poll',
      OPEN_ENDED: 'Open-ended',
    },
    true: 'True',
    false: 'False',
  },
);
