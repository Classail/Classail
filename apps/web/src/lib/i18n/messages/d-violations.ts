import { defineMessages } from '@classail/web-core/i18n';

/**
 * Số vi phạm chống gian lận (RB-107, RB-108) ở trang theo dõi bài giao (T-08), báo cáo (T-09) và tệp CSV xuất từ báo
 * cáo. Dùng chung cho AssignmentTracker.tsx, ActivityReport.tsx và screens/teacher/violations.ts.
 */
export const dViolations = defineMessages(
  {
    col: {
      leavePage: 'Rời trang',
      fullscreenExit: 'Thoát toàn màn hình',
      copyPaste: 'Sao chép, dán',
      copyPasteHint:
        'Gồm sao chép, cắt, dán và chuột phải; chỉ ghi nhận, không tính vào giới hạn.',
      counted: 'Vi phạm tính',
      countedHint:
        'Rời trang, thoát toàn màn hình và phím chụp màn hình; cùng loại cách nhau dưới 2 giây tính một lần.',
    },
    note: {
      limit: 'Chống gian lận đang bật · tự nộp khi quá {max} vi phạm',
      recordOnly: 'Chống gian lận đang bật · chỉ ghi nhận, không tự nộp',
    },
    autoSubmitted: 'Tự nộp do vi phạm',
    details: 'Chi tiết',
    detailsFor: 'Xem chi tiết vi phạm của {name}',
    csv: {
      participant: 'Người tham gia',
      score: 'Điểm',
      correct: 'Đúng',
      wrong: 'Sai',
      blank: 'Trống',
      accuracy: 'Độ chính xác (%)',
      type: {
        LEAVE_PAGE: 'Rời trang',
        FULLSCREEN_EXIT: 'Thoát toàn màn hình',
        SCREENSHOT_KEY: 'Phím chụp màn hình',
        COPY: 'Sao chép, cắt',
        PASTE: 'Dán',
        CONTEXT_MENU: 'Chuột phải',
      },
      counted: 'Vi phạm tính giới hạn',
      limit: 'Giới hạn',
      autoSubmitted: 'Tự nộp do vi phạm',
      yes: 'Có',
    },
  },
  {
    col: {
      leavePage: 'Left page',
      fullscreenExit: 'Exited full screen',
      copyPaste: 'Copy, paste',
      copyPasteHint:
        'Includes copy, cut, paste and right-click; recorded only, not counted toward the limit.',
      counted: 'Counted',
      countedHint:
        'Leaving the page, exiting full screen and the screenshot key; repeats of the same kind within 2 seconds count once.',
    },
    note: {
      limit:
        'Anti-cheating on · auto-submits after {max, plural, one {# violation} other {# violations}}',
      recordOnly: 'Anti-cheating on · recorded only, no auto-submit',
    },
    autoSubmitted: 'Auto-submitted for violations',
    details: 'Details',
    detailsFor: 'View violation details for {name}',
    csv: {
      participant: 'Participant',
      score: 'Score',
      correct: 'Correct',
      wrong: 'Wrong',
      blank: 'Blank',
      accuracy: 'Accuracy (%)',
      type: {
        LEAVE_PAGE: 'Left page',
        FULLSCREEN_EXIT: 'Exited full screen',
        SCREENSHOT_KEY: 'Screenshot key',
        COPY: 'Copy, cut',
        PASTE: 'Paste',
        CONTEXT_MENU: 'Right-click',
      },
      counted: 'Counted violations',
      limit: 'Limit',
      autoSubmitted: 'Auto-submitted for violations',
      yes: 'Yes',
    },
  },
);
