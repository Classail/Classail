import { defineMessages } from '@classail/web-core/i18n';

/** Hạn nộp của bài giao (RB-153, RB-154): ô chọn hạn, giờ và thời gian còn lại ở mọi nơi có bài. */
export const eDue = defineMessages(
  {
    label: 'Hạn nộp',
    date: 'Ngày',
    time: 'Giờ',
    clear: 'Bỏ hạn',
    hint: {
      empty: 'Để trống thì bài mở đến khi bạn bấm Đóng bài.',
      set: 'Bài tự đóng lúc {when}. Kết quả công bố ngay khi đóng.',
      later:
        'Lùi thêm {span}: bài tự đóng lúc {when}. Người học thấy hạn mới ngay.',
      sooner:
        'Sớm hơn {span}: bài tự đóng lúc {when}. Người học thấy hạn mới ngay.',
      removed: 'Bỏ hạn thì bài mở đến khi bạn bấm Đóng bài.',
      reopen:
        'Bài tự đóng lúc {when}. Để trống thì bài mở đến khi bạn bấm Đóng bài.',
    },
    error: {
      tooSoon: 'Chọn thời điểm sau bây giờ ít nhất {min} phút.',
      incomplete: 'Nhập đủ ngày và giờ của hạn nộp, hoặc bấm Bỏ hạn.',
    },
    weekday: {
      sun: 'Chủ nhật',
      mon: 'Thứ hai',
      tue: 'Thứ ba',
      wed: 'Thứ tư',
      thu: 'Thứ năm',
      fri: 'Thứ sáu',
      sat: 'Thứ bảy',
    },
    today: '{time} hôm nay',
    day: '{time} {weekday} {date}',
    past: '{time}, {date}',
    span: { days: '{n} ngày', hours: '{n} giờ', minutes: '{n} phút' },
    left: '{when}, còn {span}',
    reached: '{when}, đã tới hạn',
    none: 'Không đặt hạn',
    live: 'Không có',
    closed: 'Đã đóng {date}',
    prefixed: 'Hạn {text}',
    inline: 'hạn {text}',
  },
  {
    label: 'Due date',
    date: 'Date',
    time: 'Time',
    clear: 'Remove due date',
    hint: {
      empty: 'Leave blank to keep the assignment open until you close it.',
      set: 'Closes automatically at {when}. Results are published right away.',
      later:
        'Extended by {span}: closes automatically at {when}. Learners see the new due date right away.',
      sooner:
        'Moved up by {span}: closes automatically at {when}. Learners see the new due date right away.',
      removed:
        'Without a due date, the assignment stays open until you close it.',
      reopen:
        'Closes automatically at {when}. Leave blank to keep it open until you close it.',
    },
    error: {
      tooSoon: 'Choose a time at least {min} minutes from now.',
      incomplete: 'Enter the full date and time, or remove the due date.',
    },
    weekday: {
      sun: 'Sunday',
      mon: 'Monday',
      tue: 'Tuesday',
      wed: 'Wednesday',
      thu: 'Thursday',
      fri: 'Friday',
      sat: 'Saturday',
    },
    today: '{time} today',
    day: '{time} {weekday}, {date}',
    past: '{time}, {date}',
    span: {
      days: '{n, plural, one {# day} other {# days}}',
      hours: '{n, plural, one {# hour} other {# hours}}',
      minutes: '{n, plural, one {# minute} other {# minutes}}',
    },
    left: '{when}, {span} left',
    reached: '{when}, time is up',
    none: 'No due date',
    live: 'None',
    closed: 'Closed {date}',
    prefixed: 'Due {text}',
    inline: 'due {text}',
  },
);
