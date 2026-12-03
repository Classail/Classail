-- Lịch sử kiểm duyệt ghi cả thao tác ẩn, bỏ ẩn quiz của quản trị nền tảng (RB-68, RB-98, DR-28): mỗi lần ẩn hay bỏ ẩn
-- thêm một dòng quiz_moderations (trigger ADMIN_HIDE/ADMIN_UNHIDE, status HIDDEN/UNHIDDEN) kèm người làm
-- (decided_by_id), giờ (decided_at) và lý do (decision_reason, chỉ có khi ẩn). Dòng này không gọi AI nên verdict null.
--
-- ADD VALUE chạy được trong giao dịch của prisma migrate (PostgreSQL 12 trở lên) vì migration này không dùng giá trị mới.
--
-- Rollback (làm tay, theo thứ tự; Postgres không có lệnh bỏ một giá trị enum):
--   1. Xoá các dòng dùng giá trị mới (mất lịch sử ẩn, bỏ ẩn; quizzes.public_hidden_at vẫn giữ trạng thái ẩn):
--        DELETE FROM "quiz_moderations" WHERE "trigger" IN ('ADMIN_HIDE', 'ADMIN_UNHIDE');
--   2. ALTER TABLE "quiz_moderations" ALTER COLUMN "verdict" SET NOT NULL;
--   3. Dựng lại hai enum không có giá trị mới:
--        ALTER TYPE "QuizModerationTrigger" RENAME TO "QuizModerationTrigger_old";
--        CREATE TYPE "QuizModerationTrigger" AS ENUM ('MAKE_PUBLIC', 'REVISION');
--        ALTER TABLE "quiz_moderations" ALTER COLUMN "trigger" TYPE "QuizModerationTrigger"
--          USING "trigger"::text::"QuizModerationTrigger";
--        DROP TYPE "QuizModerationTrigger_old";
--        ALTER TYPE "QuizModerationStatus" RENAME TO "QuizModerationStatus_old";
--        CREATE TYPE "QuizModerationStatus" AS ENUM ('AUTO_APPROVED', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');
--        ALTER TABLE "quiz_moderations" ALTER COLUMN "status" TYPE "QuizModerationStatus"
--          USING "status"::text::"QuizModerationStatus";
--        DROP TYPE "QuizModerationStatus_old";
--   4. DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261203120000_quiz_moderation_admin_hide';
--   Cần triển khai lại API bản trước PR này cùng lúc (bản mới ghi các giá trị đã bỏ).

-- AlterEnum
ALTER TYPE "QuizModerationTrigger" ADD VALUE 'ADMIN_HIDE';
ALTER TYPE "QuizModerationTrigger" ADD VALUE 'ADMIN_UNHIDE';

-- AlterEnum
ALTER TYPE "QuizModerationStatus" ADD VALUE 'HIDDEN';
ALTER TYPE "QuizModerationStatus" ADD VALUE 'UNHIDDEN';

-- AlterTable
ALTER TABLE "quiz_moderations" ALTER COLUMN "verdict" DROP NOT NULL;
