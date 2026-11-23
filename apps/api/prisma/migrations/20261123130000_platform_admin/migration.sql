-- F52: quản trị nền tảng (RB-98, DR-27). Cờ đặt bằng SQL, ví dụ:
--   UPDATE accounts SET is_platform_admin = true WHERE email = 'ops@hcmus.edu.vn';
ALTER TABLE "accounts" ADD COLUMN "is_platform_admin" BOOLEAN NOT NULL DEFAULT false;

-- Báo cáo đã xử lý (ẩn quiz hoặc bỏ qua) ra khỏi hàng chờ.
ALTER TABLE "quiz_reports" ADD COLUMN "resolved_at" TIMESTAMPTZ(3);
CREATE INDEX "quiz_reports_resolved_at_quiz_id_idx" ON "quiz_reports"("resolved_at", "quiz_id");
