-- Xoá ảnh phiếu trắc nghiệm 30 ngày sau khi công bố: mốc đã xoá ảnh và index tìm bài đến hạn (BRD v0.9 RB-53;
-- docs/backend/paper-exams.md mục 5).

-- AlterTable
ALTER TABLE "paper_exams" ADD COLUMN     "images_purged_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "paper_exams_status_published_at_idx" ON "paper_exams"("status", "published_at");

