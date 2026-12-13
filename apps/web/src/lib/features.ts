/**
 * Cờ tính năng của web, đọc lúc build từ biến NEXT_PUBLIC_*.
 *
 * - `paperExams`: bài kiểm tra giấy (trắc nghiệm F21, tự luận F28 đến F30). Cần app giảng viên để quét phiếu, mà app
 *   thuộc v1.1, nên bản v1.0 ẩn mọi lối vào và trả 404 cho các trang này. Đặt `NEXT_PUBLIC_PAPER_EXAMS=on` để bật.
 * - `games`: trò chơi lớp học (F42, F43). Chủ dự án chốt 29/11/2026 để sang v1.1. Bật bằng `NEXT_PUBLIC_GAMES=on`.
 * - `examRooms`: phòng thi, buổi thi và đồng hồ phòng thi (F45 đến F48). Sang v1.1 cùng ngày. Bật bằng
 *   `NEXT_PUBLIC_EXAM_ROOMS=on`.
 * - `tournaments`: giải đấu nhiều vòng trong tổ chức, lớp (F61, BRD v1.0 BR-31, RB-111 đến RB-113). Làm trên nhánh
 *   riêng, chỉ có khung giao diện với dữ liệu mẫu tới khi API xong; kiểm thử kịp thì bật ở v1.0. Bật bằng
 *   `NEXT_PUBLIC_TOURNAMENTS=on`.
 */
const on = (v: string | undefined) => v?.trim() === 'on';

export const FEATURES = {
  paperExams: on(process.env.NEXT_PUBLIC_PAPER_EXAMS),
  games: on(process.env.NEXT_PUBLIC_GAMES),
  examRooms: on(process.env.NEXT_PUBLIC_EXAM_ROOMS),
  tournaments: on(process.env.NEXT_PUBLIC_TOURNAMENTS),
} as const;
