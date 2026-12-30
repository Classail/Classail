-- Ảnh trong câu hỏi và lựa chọn (SCRUM-178; BRD v1.0 RB-155 đến RB-157, DR-42; docs/backend/due-date-and-question-images.md).
--
-- Chỉ thêm: cột `questions.media` (null khi câu không có ảnh) và bảng `question_images`, nên bản API cũ chạy tiếp được
-- trong lúc deploy. Tệp nằm ở kho riêng tư, tiền tố `question-images` (R2 hoặc bucket Supabase cùng tên, ADR-0012);
-- database chỉ lưu đường dẫn. Xoá quiz chỉ gỡ liên kết (quiz_id về null) vì bài đã giao, phiên live còn dùng ảnh.
--
-- Rollback (mất liên kết ảnh của câu; xoá tệp trong kho `question-images` riêng nếu cần):
--   DROP TABLE "question_images";
--   ALTER TABLE "questions" DROP COLUMN "media";

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "media" JSONB;

-- CreateTable
CREATE TABLE "question_images" (
    "id" UUID NOT NULL,
    "quiz_id" UUID,
    "path" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "question_images_quiz_id_idx" ON "question_images"("quiz_id");

-- CreateIndex
CREATE INDEX "question_images_path_idx" ON "question_images"("path");

-- CreateIndex
CREATE INDEX "question_images_last_used_at_idx" ON "question_images"("last_used_at");

-- AddForeignKey
ALTER TABLE "question_images" ADD CONSTRAINT "question_images_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Chỉ API đọc ghi bảng này; bật RLS không policy để Data API của Supabase không mở được (docs/backend/supabase.md mục 2).
ALTER TABLE "question_images" ENABLE ROW LEVEL SECURITY;
