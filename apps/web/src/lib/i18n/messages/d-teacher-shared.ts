import { defineMessages } from '@classail/web-core/i18n';

/** Chữ dùng chung của nhóm soạn quiz: dạng câu hỏi, gợi ý kiểm tra (validate.ts), ngày giờ (format.ts), Gate. */
export const dTeacherShared = defineMessages(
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
    issue: {
      missingText: 'Thiếu nội dung câu hỏi.',
      fourOptions: 'Nhập đủ 4 lựa chọn.',
      noCorrect: 'Chưa chọn đáp án đúng.',
      atLeastOneCorrect: 'Chọn ít nhất một đáp án đúng, không trùng.',
      trueFalse: 'Chọn đáp án Đúng hoặc Sai.',
      fillInCount: 'Nhập từ 1 đến 10 đáp án không trống.',
      numeric: 'Đáp án số phải đọc được thành số.',
      orderingCount: 'Nhập từ 3 đến 6 mục không trống.',
      matchingCount: 'Nhập từ 3 đến 6 cặp không trống.',
      pollCount: 'Nhập từ 2 đến 6 lựa chọn không trống.',
      maxLength: 'Giới hạn ký tự từ 1 đến 2000.',
    },
    questionTitle: 'Câu {n} · {text}',
    noContent: 'Chưa có nội dung',
    time: {
      todayAt: 'Hôm nay {time}',
      today: 'hôm nay',
      justNow: 'vừa xong',
      minuteAgo: '{n} phút trước',
      minutesAgo: '{n} phút trước',
      hourAgo: '{n} giờ trước',
      hoursAgo: '{n} giờ trước',
      yesterday: 'hôm qua',
      daysAgo: '{n} ngày trước',
    },
    liveMode: {
      auto: 'tự động chuyển câu',
      teacher: 'giáo viên chuyển câu',
    },
    gate: {
      errorText:
        'Máy chủ không phản hồi. Dữ liệu của bạn không bị mất; kiểm tra mạng rồi bấm Thử lại.',
    },
    importFailed: 'Không nhập được file.',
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
    issue: {
      missingText: 'Question text is missing.',
      fourOptions: 'Fill in all 4 options.',
      noCorrect: 'No correct answer selected.',
      atLeastOneCorrect: 'Select at least one correct answer, no duplicates.',
      trueFalse: 'Choose True or False.',
      fillInCount: 'Enter 1 to 10 non-empty answers.',
      numeric: 'Numeric answers must be valid numbers.',
      orderingCount: 'Enter 3 to 6 non-empty items.',
      matchingCount: 'Enter 3 to 6 non-empty pairs.',
      pollCount: 'Enter 2 to 6 non-empty options.',
      maxLength: 'Character limit must be between 1 and 2000.',
    },
    questionTitle: 'Q{n} · {text}',
    noContent: 'No content yet',
    time: {
      todayAt: 'Today {time}',
      today: 'today',
      justNow: 'just now',
      minuteAgo: '{n} minute ago',
      minutesAgo: '{n} minutes ago',
      hourAgo: '{n} hour ago',
      hoursAgo: '{n} hours ago',
      yesterday: 'yesterday',
      daysAgo: '{n} days ago',
    },
    liveMode: {
      auto: 'auto-advance',
      teacher: 'teacher-paced',
    },
    gate: {
      errorText:
        "The server isn't responding. Your data is safe; check your connection and press Try again.",
    },
    importFailed: "Couldn't import the file.",
  },
);
