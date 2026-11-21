-- SCRUM-143 (F8): môn học, lớp theo học kỳ, gắn người tham gia live lớp với sinh viên, giới hạn gửi lại email kích
-- hoạt (BRD v0.7 RB-54 đến RB-58; docs/backend/rest-api.md mục Subjects, Gradebook).
--
-- Chỉ thêm: lớp cũ có subject_id null (nhóm "Chưa phân loại"), semester và academic_year null; người tham gia cũ
-- chưa gắn ai (linked_account_id null).
--
-- Rollback:
--   DROP TABLE IF EXISTS "subject_quizzes", "subjects" CASCADE;
--   DROP INDEX IF EXISTS "live_participants_session_id_linked_account_id_key";
--   ALTER TABLE "live_participants" DROP COLUMN IF EXISTS "linked_account_id", DROP COLUMN IF EXISTS "linked_at",
--     DROP COLUMN IF EXISTS "linked_manually", DROP COLUMN IF EXISTS "rejoin_allowed_at";
--   ALTER TABLE "classes" DROP COLUMN IF EXISTS "subject_id", DROP COLUMN IF EXISTS "semester",
--     DROP COLUMN IF EXISTS "academic_year";
--   ALTER TABLE "org_members" DROP COLUMN IF EXISTS "activation_sent_at", DROP COLUMN IF EXISTS "activation_send_count";
--   DROP TYPE IF EXISTS "Semester";
-- CreateEnum
CREATE TYPE "Semester" AS ENUM ('HK1', 'HK2', 'HK3');

-- AlterTable
ALTER TABLE "org_members" ADD COLUMN     "activation_send_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "activation_sent_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "classes" ADD COLUMN     "academic_year" TEXT,
ADD COLUMN     "semester" "Semester",
ADD COLUMN     "subject_id" UUID;

-- AlterTable
ALTER TABLE "live_participants" ADD COLUMN     "linked_account_id" UUID,
ADD COLUMN     "linked_at" TIMESTAMPTZ(3),
ADD COLUMN     "linked_manually" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rejoin_allowed_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_quizzes" (
    "subject_id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subject_quizzes_pkey" PRIMARY KEY ("subject_id","quiz_id")
);

-- CreateIndex
CREATE INDEX "subjects_org_id_idx" ON "subjects"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_owner_id_code_key" ON "subjects"("owner_id", "code");

-- CreateIndex
CREATE INDEX "subject_quizzes_quiz_id_idx" ON "subject_quizzes"("quiz_id");

-- CreateIndex
CREATE INDEX "classes_subject_id_idx" ON "classes"("subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "live_participants_session_id_linked_account_id_key" ON "live_participants"("session_id", "linked_account_id");

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_quizzes" ADD CONSTRAINT "subject_quizzes_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_quizzes" ADD CONSTRAINT "subject_quizzes_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_participants" ADD CONSTRAINT "live_participants_linked_account_id_fkey" FOREIGN KEY ("linked_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Bảng mới bật RLS như mọi bảng (migration init): chỉ API NestJS đọc ghi.
ALTER TABLE "subjects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subject_quizzes" ENABLE ROW LEVEL SECURITY;
