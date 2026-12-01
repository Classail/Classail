import { create } from 'zustand';
import type { SettingsSection } from '../routes';

/**
 * Hộp Cài đặt (C-07): mở từ menu tài khoản, tab Cài đặt (mobile Người học) hoặc liên kết `/?settings=<mục>`
 * (`/account` cũ chuyển hướng về đây). `section` là mục đang xem; `null` là hộp đang đóng.
 */
export const useSettingsDialog = create<{
  section: SettingsSection | null;
  open: (section?: SettingsSection) => void;
  close: () => void;
}>((set) => ({
  section: null,
  open: (section = 'account') => set({ section }),
  close: () => set({ section: null }),
}));
