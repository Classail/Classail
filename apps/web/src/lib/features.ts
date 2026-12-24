/**
 * Cờ tính năng của web, đọc lúc build từ biến NEXT_PUBLIC_*.
 *
 * - `paperExams`: bài kiểm tra giấy (trắc nghiệm F21, tự luận F28 đến F30). Cần app giảng viên để quét phiếu, mà app
 *   thuộc v1.1, nên bản v1.0 ẩn mọi lối vào và trả 404 cho các trang này. Đặt `NEXT_PUBLIC_PAPER_EXAMS=on` để bật.
 * - `games`: trò chơi lớp học (F42, F43). Chủ dự án chốt 29/11/2026 để sang v1.1. Bật bằng `NEXT_PUBLIC_GAMES=on`.
 * - `examRooms`: phòng thi, buổi thi và đồng hồ phòng thi (F45 đến F48). Sang v1.1 cùng ngày. Bật bằng
 *   `NEXT_PUBLIC_EXAM_ROOMS=on`.
 * - `tournaments`: giải đấu nhiều vòng trong tổ chức, lớp (F61, BRD v1.0 BR-31, RB-111 đến RB-113). API và giao
 *   diện đã nối dữ liệu thật (SCRUM-278); mặc định tắt tới khi kiểm thử xong, kịp thì bật ở v1.0. Bật bằng
 *   `NEXT_PUBLIC_TOURNAMENTS=on`.
 * - `organizations`: đăng ký tổ chức, chuyển tổ chức đang làm việc, thẻ Tổ chức trong Cài đặt. Chủ dự án chốt 23/12/2026:
 *   bản beta chỉ dành cho Giảng viên và Người học, nên ẩn mọi lối vào và `/org/new` trả 404. Lớp vẫn chạy trên một tổ chức
 *   ở phía sau (RB-46): tài khoản quản trị đã có vẫn vào `/org/members`, người được mời vẫn mở được lời mời. Bật bằng
 *   `NEXT_PUBLIC_ORGANIZATIONS=on`.
 */
const on = (v: string | undefined) => v?.trim() === 'on';

export const FEATURES = {
  paperExams: on(process.env.NEXT_PUBLIC_PAPER_EXAMS),
  games: on(process.env.NEXT_PUBLIC_GAMES),
  examRooms: on(process.env.NEXT_PUBLIC_EXAM_ROOMS),
  tournaments: on(process.env.NEXT_PUBLIC_TOURNAMENTS),
  organizations: on(process.env.NEXT_PUBLIC_ORGANIZATIONS),
} as const;
