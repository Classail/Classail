-- F30: duyệt, công bố điểm tự luận. Đánh dấu bài đã xoá ảnh 30 ngày sau khi công bố (BRD v0.9 RB-53, RB-82;
-- docs/backend/essay-exams.md).

-- AlterTable
ALTER TABLE "essay_exams" ADD COLUMN     "images_purged_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "essay_exams_status_published_at_idx" ON "essay_exams"("status", "published_at");

