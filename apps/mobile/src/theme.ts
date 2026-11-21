// Token "Đất sét" của DESIGN.md v2.0 cho khu làm việc của giảng viên. Không viết mã màu trực tiếp trong màn hình.
export const colors = {
  bg: '#F3F2F8',
  surface: '#FFFFFF',
  muted: '#F7F6FB',
  border: '#ECEAF4',
  ink: '#1F1B3A',
  textMuted: '#5F5B7D',
  brand: '#4B3BD1',
  /** Màu nút chính của vai trò Giảng viên. */
  face: '#FFB82E',
  onFace: '#3A2200',
  roleTint: '#FFF0D6',
  roleText: '#8A4B00',
  success: '#1E7A45',
  successBg: '#DDF6E7',
  info: '#0B6A85',
  infoBg: '#DCF3FA',
  warning: '#8F4A00',
  warningBg: '#FFEFD2',
  danger: '#B3214E',
  dangerBg: '#FFE3EB',
} as const;

export const radius = { sm: 12, md: 16, lg: 20, xl: 28, pill: 999 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Vùng chạm tối thiểu 44 điểm (DESIGN.md mục 4). */
export const touch = 44;

export const shadow = {
  shadowColor: '#1F1B3A',
  shadowOpacity: 0.12,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;
