import { defineMessages } from '../core';

/** Bộ chọn giao diện (RB-97) và ngôn ngữ (RB-96). */
export const preferences = defineMessages(
  {
    theme: {
      label: 'Giao diện',
      light: 'Sáng',
      dark: 'Tối',
      system: 'Theo máy',
      hint: 'Theo máy đổi theo chế độ sáng, tối của thiết bị. Màn live và màn chiếu luôn dùng nền tối Sân khấu.',
      notSaved:
        'Đã đổi giao diện trên máy này nhưng chưa lưu được vào tài khoản.',
    },
    language: {
      label: 'Ngôn ngữ',
      hint: 'Nội dung quiz, tên và câu trả lời giữ nguyên ngôn ngữ người soạn nhập.',
      notSaved:
        'Đã đổi ngôn ngữ trên máy này nhưng chưa lưu được vào tài khoản.',
    },
  },
  {
    theme: {
      label: 'Appearance',
      light: 'Light',
      dark: 'Dark',
      system: 'System',
      hint: "System follows your device's light or dark mode. Live and projector screens always use the dark Stage look.",
      notSaved:
        "Appearance changed on this device but couldn't be saved to your account.",
    },
    language: {
      label: 'Language',
      hint: 'Quiz content, names and answers stay in the language they were written in.',
      notSaved:
        "Language changed on this device but couldn't be saved to your account.",
    },
  },
);
