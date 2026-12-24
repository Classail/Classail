-- Gói cá nhân (BRD 7.9, RB-125, RB-134, DR-36, ADR-0015): gói thêm loại (Tổ chức, Cá nhân), danh sách tính năng và hạn mức
-- LMS; thêm hai gói Miễn phí, Cá nhân Pro. Mọi gói đang có là gói tổ chức và giữ đủ tính năng như trước (RB-135).
-- Không gian cá nhân chưa gán gói dùng Miễn phí nên không cần gán gói cho dữ liệu cũ.
--
-- Rollback (làm tay, theo thứ tự; tài khoản đang dùng gói cá nhân mất gói và lịch sử gói đó):
--   DELETE FROM "org_subscriptions" WHERE "plan_id" IN (SELECT "id" FROM "plans" WHERE "kind" = 'PERSONAL');
--   UPDATE "organizations" SET "plan_id" = NULL, "plan_expires_at" = NULL
--     WHERE "plan_id" IN (SELECT "id" FROM "plans" WHERE "kind" = 'PERSONAL');
--   DELETE FROM "plans" WHERE "kind" = 'PERSONAL';
--   ALTER TABLE "plans" DROP COLUMN "kind", DROP COLUMN "features", DROP COLUMN "max_lms"; DROP TYPE "PlanKind";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261223200000_personal_plans';
--   Cần triển khai lại API bản trước PR này cùng lúc.

-- CreateEnum
CREATE TYPE "PlanKind" AS ENUM ('ORGANIZATION', 'PERSONAL');

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "kind" "PlanKind" NOT NULL DEFAULT 'ORGANIZATION',
ADD COLUMN     "max_lms" INTEGER NOT NULL DEFAULT 0;

-- Dữ liệu: gói tổ chức đang có giữ mọi tính năng.
UPDATE "plans" SET "features" = ARRAY['SUBJECTS', 'ROSTER_IMPORT', 'CLASS_LIVE', 'GRADEBOOK', 'ANTI_CHEAT', 'LMS', 'PAPER_EXAMS', 'AI_GRADING', 'GAMES', 'EXAM_ROOMS'];

-- Dữ liệu: hai gói cá nhân (RB-125).
INSERT INTO "plans" ("id", "code", "name", "description", "kind", "features", "max_members", "max_classes", "max_concurrent_live", "ai_calls_per_month", "max_lms")
VALUES
  ('a0000000-0000-4000-8000-000000000011', 'personal-free', 'Miễn phí', 'Mặc định của mọi tài khoản.', 'PERSONAL', ARRAY[]::TEXT[], 50, 3, 0, 0, 0),
  ('a0000000-0000-4000-8000-000000000012', 'personal-pro', 'Cá nhân Pro', 'Cho giảng viên cần bảng điểm, nhập danh sách, live lớp và nối LMS.', 'PERSONAL', ARRAY['SUBJECTS', 'ROSTER_IMPORT', 'CLASS_LIVE', 'GRADEBOOK', 'ANTI_CHEAT', 'LMS', 'PAPER_EXAMS', 'AI_GRADING', 'GAMES', 'EXAM_ROOMS'], 500, 30, 3, 500, 3);
