import { defineMessages } from '@classail/web-core/i18n';

/**
 * Giới hạn thời gian (RB-109) và chống gian lận (RB-107) khi giao bài tự làm: thẻ Giao bài ở T-04 (QuizHost.tsx) và
 * hộp Giao bài ở trang môn học (SubjectDetail.tsx), cùng dùng AssignmentSettingsFields.tsx.
 */
export const dAssignmentSettings = defineMessages(
  {
    timeLimit: 'Giới hạn thời gian (phút)',
    timeLimitPlaceholder: 'Không giới hạn',
    timeLimitHint:
      'Từ {min} đến {max} phút, tính từ lúc người học bắt đầu. Hết giờ, hệ thống tự nộp các câu đã lưu.',
    timeLimitDueHint: 'Bắt đầu sát hạn nộp thì chỉ còn thời gian tới hạn.',
    timeLimitError: 'Nhập số phút nguyên từ {min} đến {max}, hoặc để trống.',
    antiCheat: 'Chống gian lận',
    antiCheatHint:
      'Hệ thống ghi nhận vi phạm và hiện ở trang theo dõi bài giao, báo cáo. Không chặn được mọi cách chụp màn hình.',
    flag: {
      detectLeavePage: 'Ghi nhận rời trang',
      requireFullscreen: 'Yêu cầu toàn màn hình',
      blockCopy: 'Chặn sao chép, dán và chuột phải',
      blurOnLeave: 'Làm mờ đề khi rời trang',
      watermark: 'Hình mờ họ tên, MSSV trên đề',
    },
    flagHint: {
      detectLeavePage: 'Chuyển tab, thu nhỏ hoặc rời cửa sổ đều tính.',
      requireFullscreen:
        'Trên máy tính; thoát toàn màn hình tính một lần vi phạm.',
      blockCopy: 'Chỉ ghi nhận, không tính vào giới hạn.',
      blurOnLeave: 'Đề mờ đi cho tới khi người học quay lại.',
      watermark: 'Giúp truy ra người chụp màn hình.',
    },
    maxViolations: 'Tự nộp khi quá số lần vi phạm',
    maxViolationsPlaceholder: 'Chỉ ghi nhận',
    maxViolationsHint:
      'Từ {min} đến {max}. Để trống thì chỉ ghi nhận, không tự nộp.',
    maxViolationsError: 'Nhập số nguyên từ {min} đến {max}, hoặc để trống.',
  },
  {
    timeLimit: 'Time limit (minutes)',
    timeLimitPlaceholder: 'No limit',
    timeLimitHint:
      '{min} to {max} minutes, counted from when the learner starts. When time is up, saved answers are submitted automatically.',
    timeLimitDueHint:
      'Starting close to the due date leaves only the time until then.',
    timeLimitError:
      'Enter a whole number of minutes from {min} to {max}, or leave it blank.',
    antiCheat: 'Anti-cheating',
    antiCheatHint:
      'Violations are recorded and shown on the assignment tracker and report. Not every way of taking a screenshot can be blocked.',
    flag: {
      detectLeavePage: 'Record leaving the page',
      requireFullscreen: 'Require full screen',
      blockCopy: 'Block copy, paste and right-click',
      blurOnLeave: 'Blur questions when leaving the page',
      watermark: 'Watermark name and student ID on questions',
    },
    flagHint: {
      detectLeavePage:
        'Switching tabs, minimizing or leaving the window all count.',
      requireFullscreen:
        'On computers; exiting full screen counts as one violation.',
      blockCopy: 'Recorded only, not counted toward the limit.',
      blurOnLeave: 'Questions stay blurred until the learner comes back.',
      watermark: 'Helps trace who took a screenshot.',
    },
    maxViolations: 'Auto-submit after this many violations',
    maxViolationsPlaceholder: 'Record only',
    maxViolationsHint:
      '{min} to {max}. Leave blank to record only, without auto-submitting.',
    maxViolationsError:
      'Enter a whole number from {min} to {max}, or leave it blank.',
  },
);
