-- SCRUM-163 (F27): app giảng viên gửi lại ảnh phiếu từ hàng đợi khi mất mạng không tạo phiếu trùng
-- (BRD v0.9 RB-73; docs/backend/paper-exams.md mục 4). Mỗi ảnh có một mã do app sinh lúc chụp.
--
-- Chỉ thêm: phiếu cũ có client_upload_id null; Postgres cho nhiều dòng null trong chỉ mục unique.
--
-- Rollback:
--   DROP INDEX IF EXISTS "paper_sheets_exam_id_client_upload_id_key";
--   ALTER TABLE "paper_sheets" DROP COLUMN IF EXISTS "client_upload_id";
-- AlterTable
ALTER TABLE "paper_sheets" ADD COLUMN     "client_upload_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "paper_sheets_exam_id_client_upload_id_key" ON "paper_sheets"("exam_id", "client_upload_id");

