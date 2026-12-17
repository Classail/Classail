import { defineMessages } from '@classail/web-core/i18n';

/** Mở Classail từ LMS qua LTI 1.3 (F95): trang nhận vé /lti/launch và hộp chọn bài /lti/deep-link. */
export const gLti = defineMessages(
  {
    launch: {
      opening: 'Đang mở Classail từ LMS…',
      openingFrom: 'Đang mở Classail từ {platform}…',
      failed: 'Không mở được Classail từ LMS',
      noTicket: 'Thiếu vé mở bài. Quay lại LMS và bấm vào hoạt động lần nữa.',
      needDevBypass:
        'Máy chủ trả tài khoản dev nhưng web không bật NEXT_PUBLIC_AUTH_DEV_BYPASS.',
      needSupabase: 'Web chưa cấu hình Supabase để nhận phiên đăng nhập.',
      sessionFailed:
        'Không nhận được phiên đăng nhập từ LMS. Quay lại LMS và mở lại hoạt động.',
      loadFailed: 'Không tải được tài khoản Classail.',
    },
    deepLink: {
      title: 'Chọn bài Classail cho hoạt động',
      course: 'Khoá học trên {platform}: {course}',
      loading: 'Đang tải bài đang mở…',
      missing:
        'Thiếu mã phiên chọn bài. Đóng hộp này rồi chọn nội dung lần nữa.',
      empty:
        'Bạn chưa có bài nào đang mở. Giao bài trên Classail trước, rồi chọn nội dung lần nữa.',
      openClassail: 'Mở Classail để giao bài',
      noClass: 'Giao bằng link',
      submitted: '{done}/{total} đã nộp',
      pick: 'Thêm vào {platform}',
      sending: 'Đang gửi về {platform}…',
      hint: '{platform} sẽ điền sẵn tên hoạt động và cột điểm thang 10. Lưu hoạt động trên {platform} để hoàn tất.',
    },
  },
  {
    launch: {
      opening: 'Opening Classail from your LMS…',
      openingFrom: 'Opening Classail from {platform}…',
      failed: "Couldn't open Classail from your LMS",
      noTicket:
        'The launch ticket is missing. Go back to your LMS and open the activity again.',
      needDevBypass:
        "The server returned a dev account but the web app doesn't have NEXT_PUBLIC_AUTH_DEV_BYPASS turned on.",
      needSupabase:
        "The web app isn't set up with Supabase to receive the sign-in.",
      sessionFailed:
        "We didn't get a sign-in from your LMS. Go back and open the activity again.",
      loadFailed: "Couldn't load your Classail account.",
    },
    deepLink: {
      title: 'Choose an Classail assignment for this activity',
      course: 'Course on {platform}: {course}',
      loading: 'Loading open assignments…',
      missing:
        'The selection session is missing. Close this window and choose content again.',
      empty:
        "You don't have any open assignments. Assign a quiz on Classail first, then choose content again.",
      openClassail: 'Open Classail to assign a quiz',
      noClass: 'Shared by link',
      submitted: '{done}/{total} submitted',
      pick: 'Add to {platform}',
      sending: 'Sending to {platform}…',
      hint: '{platform} fills in the activity name and a grade column out of 10. Save the activity on {platform} to finish.',
    },
  },
);
