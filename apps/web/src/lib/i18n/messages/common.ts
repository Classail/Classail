import { defineMessages } from '../core';

/** Chữ dùng ở nhiều màn: nút chung, trạng thái tải, lỗi dự phòng. */
export const common = defineMessages(
  {
    error: {
      generic: 'Đã có lỗi xảy ra.',
      network: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
      server: 'Máy chủ không xử lý được yêu cầu.',
      rateLimited: 'Bạn thao tác quá nhanh, thử lại sau ít phút.',
      rateLimitedWait: 'Bạn thao tác quá nhanh, thử lại sau {seconds} giây.',
    },
    action: {
      save: 'Lưu',
      saveChanges: 'Lưu thay đổi',
      cancel: 'Huỷ',
      close: 'Đóng',
      retry: 'Thử lại',
      back: 'Quay lại',
      continue: 'Tiếp tục',
      confirm: 'Xác nhận',
      delete: 'Xoá',
      edit: 'Sửa',
      open: 'Mở',
      copy: 'Sao chép',
      search: 'Tìm',
    },
    state: {
      loading: 'Đang tải…',
      saving: 'Đang lưu…',
      saved: 'Đã lưu',
    },
    language: {
      label: 'Ngôn ngữ',
      vi: 'Tiếng Việt',
      en: 'English',
    },
  },
  {
    error: {
      generic: 'Something went wrong.',
      network: "Can't reach the server. Check your connection and try again.",
      server: "The server couldn't process the request.",
      rateLimited: "You're going too fast. Try again in a few minutes.",
      rateLimitedWait: "You're going too fast. Try again in {seconds} seconds.",
    },
    action: {
      save: 'Save',
      saveChanges: 'Save changes',
      cancel: 'Cancel',
      close: 'Close',
      retry: 'Try again',
      back: 'Back',
      continue: 'Continue',
      confirm: 'Confirm',
      delete: 'Delete',
      edit: 'Edit',
      open: 'Open',
      copy: 'Copy',
      search: 'Search',
    },
    state: {
      loading: 'Loading…',
      saving: 'Saving…',
      saved: 'Saved',
    },
    language: {
      label: 'Language',
      vi: 'Tiếng Việt',
      en: 'English',
    },
  },
);
