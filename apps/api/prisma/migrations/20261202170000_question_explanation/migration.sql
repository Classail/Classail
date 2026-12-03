-- Giải thích đáp án cho từng câu hỏi (BRD v1.0 BR-24, RB-103, DR-02; docs/backend/rest-api.md mục Quizzes).
--
-- Chỉ thêm: câu cũ chưa có giải thích (explanation null). Bản chụp nội dung của hoạt động (assignments.questions,
-- live_sessions.questions, paper_exams.questions) là JSON nên không cần đổi cột; bản chụp cũ không có trường
-- `explanation`, bản chụp mới chép giải thích lúc mở hoạt động (RB-04). Thêm đáp án chấp nhận cho câu điền sau khi giao
-- (RB-104), sửa cài đặt và mở lại bài đã giao (RB-105), thêm một sinh viên vào lớp (RB-106) không đổi schema.
--
-- Rollback (giải thích đã nhập bị mất; bản chụp JSON còn trường `explanation` thì API bỏ qua):
--   ALTER TABLE "questions" DROP CONSTRAINT IF EXISTS "questions_explanation_length_check";
--   ALTER TABLE "questions" DROP COLUMN IF EXISTS "explanation";

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "explanation" TEXT;

-- Prisma không khai báo được CHECK; API vẫn kiểm tra QUESTION_EXPLANATION_MAX_LENGTH trước khi ghi (RB-103).
ALTER TABLE "questions" ADD CONSTRAINT "questions_explanation_length_check" CHECK ("explanation" IS NULL OR char_length("explanation") <= 1000);
