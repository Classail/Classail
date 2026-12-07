-- Quản trị hệ thống trong trang quản trị Aquora (E16, BRD v1.0 RB-115 đến RB-121, DR-33 đến DR-35):
--   - Gói dịch vụ (plans) và lịch sử gói của tổ chức (org_subscriptions); organizations.plan_id, plan_expires_at là
--     bản chép của dòng lịch sử đang hiệu lực. Ba gói mẫu và gán gói Tiêu chuẩn (200 thành viên, như hạn mức cũ
--     organizations.max_members) cho mọi tổ chức hiện có, không hết hạn.
--   - Tạm khoá tổ chức, khoá tài khoản (suspended_at, suspend_reason).
--   - Thông báo hệ thống (system_notices).
--   - ai_calls ghi thêm tính năng, tổ chức, tài khoản, token vào/ra, thời gian phản hồi; dòng cũ của kiểm duyệt quiz
--     (exam_id null, question_index -1) đánh dấu QUIZ_MODERATION.
--
-- Rollback (làm tay, theo thứ tự):
--   DROP TABLE "system_notices"; DROP TABLE "org_subscriptions";
--   ALTER TABLE "organizations" DROP COLUMN "plan_id", DROP COLUMN "plan_expires_at", DROP COLUMN "suspended_at",
--     DROP COLUMN "suspend_reason";
--   DROP TABLE "plans"; DROP TYPE "SystemNoticeLevel";
--   ALTER TABLE "accounts" DROP COLUMN "suspended_at", DROP COLUMN "suspend_reason";
--   DROP INDEX "ai_calls_feature_at_idx"; DROP INDEX "ai_calls_org_id_at_idx";
--   ALTER TABLE "ai_calls" DROP COLUMN "feature", DROP COLUMN "org_id", DROP COLUMN "account_id",
--     DROP COLUMN "input_tokens", DROP COLUMN "output_tokens", DROP COLUMN "latency_ms";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261207160000_platform_system_admin';
--   Cần triển khai lại API bản trước PR này cùng lúc.

-- CreateEnum
CREATE TYPE "SystemNoticeLevel" AS ENUM ('INFO', 'WARNING');

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "suspend_reason" TEXT,
ADD COLUMN     "suspended_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ai_calls" ADD COLUMN     "account_id" UUID,
ADD COLUMN     "feature" TEXT NOT NULL DEFAULT 'ESSAY_GRADING',
ADD COLUMN     "input_tokens" INTEGER,
ADD COLUMN     "latency_ms" INTEGER,
ADD COLUMN     "org_id" UUID,
ADD COLUMN     "output_tokens" INTEGER;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "plan_expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "plan_id" UUID,
ADD COLUMN     "suspend_reason" TEXT,
ADD COLUMN     "suspended_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "max_members" INTEGER NOT NULL,
    "max_classes" INTEGER NOT NULL,
    "max_concurrent_live" INTEGER NOT NULL,
    "ai_calls_per_month" INTEGER NOT NULL,
    "price_note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_subscriptions" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "note" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_notices" (
    "id" UUID NOT NULL,
    "level" "SystemNoticeLevel" NOT NULL,
    "text_vi" TEXT NOT NULL,
    "text_en" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "org_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(3),

    CONSTRAINT "system_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE INDEX "org_subscriptions_org_id_starts_at_idx" ON "org_subscriptions"("org_id", "starts_at");

-- CreateIndex
CREATE INDEX "system_notices_starts_at_ends_at_idx" ON "system_notices"("starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "ai_calls_feature_at_idx" ON "ai_calls"("feature", "at");

-- CreateIndex
CREATE INDEX "ai_calls_org_id_at_idx" ON "ai_calls"("org_id", "at");

-- CreateIndex
CREATE INDEX "organizations_plan_id_idx" ON "organizations"("plan_id");

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_subscriptions" ADD CONSTRAINT "org_subscriptions_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_subscriptions" ADD CONSTRAINT "org_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_notices" ADD CONSTRAINT "system_notices_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Dữ liệu: ba gói mẫu (RB-117). Quản trị nền tảng sửa, thêm gói trong trang quản trị.
INSERT INTO "plans" ("id", "code", "name", "description", "max_members", "max_classes", "max_concurrent_live", "ai_calls_per_month", "price_note")
VALUES
  ('a0000000-0000-4000-8000-000000000001', 'trial', 'Dùng thử', 'Cho tổ chức mới làm quen với Aquora.', 50, 10, 2, 200, 'Miễn phí 30 ngày'),
  ('a0000000-0000-4000-8000-000000000002', 'standard', 'Tiêu chuẩn', 'Một khoa hoặc bộ môn.', 200, 50, 5, 2000, NULL),
  ('a0000000-0000-4000-8000-000000000003', 'extended', 'Mở rộng', 'Cả trường hoặc nhiều khoa.', 1000, 300, 20, 10000, NULL);

-- Mọi tổ chức hiện có dùng gói Tiêu chuẩn, không hết hạn (giữ hạn mức 200 thành viên như trước).
INSERT INTO "org_subscriptions" ("id", "org_id", "plan_id", "starts_at", "note")
SELECT gen_random_uuid(), o."id", 'a0000000-0000-4000-8000-000000000002', o."created_at", 'Gán tự động khi bật gói dịch vụ (E16)'
FROM "organizations" o;

UPDATE "organizations" SET "plan_id" = 'a0000000-0000-4000-8000-000000000002';

-- Lượt gọi AI của kiểm duyệt quiz ghi trước đây: exam_id null, question_index -1.
UPDATE "ai_calls" SET "feature" = 'QUIZ_MODERATION' WHERE "exam_id" IS NULL AND "question_index" = -1;

-- RLS: API đọc ghi bằng vai trò postgres (bỏ qua RLS); bật RLS để khoá đường PostgREST của Supabase như các bảng khác.
ALTER TABLE "plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "org_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "system_notices" ENABLE ROW LEVEL SECURITY;
