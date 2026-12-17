import { defineMessages } from '@classail/web-core/i18n';

/** T-10 Danh sách hoạt động (Activities.tsx). */
export const dActivities = defineMessages(
  {
    filter: {
      all: 'Tất cả',
      LIVE: 'Trực tiếp',
      ASSIGNMENT: 'Giao bài',
    },
    liveMode: 'Trực tiếp · {mode}',
    assignment: 'Giao bài',
    people: '{count} người',
    submitted: '{done}/{total} đã nộp',
    filterGroup: 'Lọc theo loại hoạt động',
    title: 'Hoạt động',
    hostQuiz: 'Tổ chức quiz',
    loadFailed: 'Không tải được danh sách hoạt động',
    col: {
      quiz: 'Quiz',
      mode: 'Chế độ',
      status: 'Trạng thái',
      joined: 'Tham gia',
      started: 'Bắt đầu',
    },
    empty: {
      title: 'Chưa có hoạt động nào',
      text: 'Chọn một quiz đã xuất bản rồi bấm Tổ chức để mở phiên trực tiếp hoặc giao bài.',
      action: 'Đến thư viện quiz',
    },
    noneOfType: 'Không có hoạt động nào thuộc loại này.',
    page: 'Trang {page} / {pages}',
    prevPage: 'Trang trước',
    nextPage: 'Trang sau',
    editAssignment: 'Sửa bài',
  },
  {
    filter: {
      all: 'All',
      LIVE: 'Live',
      ASSIGNMENT: 'Assignments',
    },
    liveMode: 'Live · {mode}',
    assignment: 'Assignment',
    people: '{count, plural, one {# person} other {# people}}',
    submitted: '{done}/{total} submitted',
    filterGroup: 'Filter by activity type',
    title: 'Activities',
    hostQuiz: 'Host quiz',
    loadFailed: "Couldn't load activities",
    col: {
      quiz: 'Quiz',
      mode: 'Mode',
      status: 'Status',
      joined: 'Participants',
      started: 'Started',
    },
    empty: {
      title: 'No activities yet',
      text: 'Choose a published quiz and press Host to start a live session or assign it.',
      action: 'Go to quiz library',
    },
    noneOfType: 'No activities of this type.',
    page: 'Page {page} / {pages}',
    prevPage: 'Previous page',
    nextPage: 'Next page',
    editAssignment: 'Edit',
  },
);
