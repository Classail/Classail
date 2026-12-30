-- Lượt chấm AI của bài làm tự luận (docs/backend/essay-exams.md mục 3b).
--
-- Hai bản API chạy cùng lúc (bản cũ và bản mới khi deploy) không chấm trùng một bài: bản nào ghi được mã lượt vào
-- `grading_lease` thì chấm, quá `grading_lease_until` thì bản khác nhặt lại. Chỉ thêm cột null, bản API cũ chạy tiếp được.
--
-- Rollback: ALTER TABLE "essay_scripts" DROP COLUMN "grading_lease", DROP COLUMN "grading_lease_until";

-- AlterTable
ALTER TABLE "essay_scripts" ADD COLUMN     "grading_lease" UUID,
ADD COLUMN     "grading_lease_until" TIMESTAMPTZ(3);
