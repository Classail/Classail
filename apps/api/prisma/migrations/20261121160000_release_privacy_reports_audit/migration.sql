-- SCRUM-171 (F33): đồng ý điều khoản, xoá tài khoản, ẩn quiz công khai, báo cáo vi phạm, nhật ký thao tác
-- (BRD v0.8 RB-62 đến RB-69, DR-17 đến DR-19; docs/backend/rest-api.md mục Accounts, Public quizzes).
--
-- Chỉ thêm: tài khoản cũ có terms_version null (web hỏi đồng ý ở lần vào tiếp theo), chưa bị xoá; quiz cũ chưa bị ẩn.
-- audit_logs không có khoá ngoại để dòng nhật ký còn lại khi đối tượng bị xoá.
--
-- Rollback:
--   DROP TABLE IF EXISTS "quiz_reports", "audit_logs" CASCADE;
--   ALTER TABLE "quizzes" DROP COLUMN IF EXISTS "public_hidden_at";
--   ALTER TABLE "accounts" DROP COLUMN IF EXISTS "terms_version", DROP COLUMN IF EXISTS "terms_accepted_at",
--     DROP COLUMN IF EXISTS "deleted_at";
--   DROP TYPE IF EXISTS "QuizReportReason";
-- CreateEnum
CREATE TYPE "QuizReportReason" AS ENUM ('SPAM', 'INAPPROPRIATE', 'COPYRIGHT', 'INCORRECT', 'OTHER');

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "deleted_at" TIMESTAMPTZ(3),
ADD COLUMN     "terms_accepted_at" TIMESTAMPTZ(3),
ADD COLUMN     "terms_version" TEXT;

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN     "public_hidden_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "quiz_reports" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reason" "QuizReportReason" NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target_id" UUID,
    "org_id" UUID,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quiz_reports_created_at_idx" ON "quiz_reports"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_reports_quiz_id_reporter_id_key" ON "quiz_reports"("quiz_id", "reporter_id");

-- CreateIndex
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_at_idx" ON "audit_logs"("actor_id", "at");

-- CreateIndex
CREATE INDEX "audit_logs_target_id_idx" ON "audit_logs"("target_id");

-- AddForeignKey
ALTER TABLE "quiz_reports" ADD CONSTRAINT "quiz_reports_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_reports" ADD CONSTRAINT "quiz_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Bảng mới bật RLS như mọi bảng (migration init): chỉ API NestJS đọc ghi.
ALTER TABLE "quiz_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
