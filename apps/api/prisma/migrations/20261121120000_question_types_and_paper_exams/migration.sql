-- SCRUM-152 (F17): dạng câu hỏi mới và kiểm tra giấy (BRD v0.7; docs/backend/question-types.md, paper-exams.md).
--
-- Chỉ thêm, không đổi dữ liệu có sẵn: câu cũ nhận type = SINGLE_CHOICE và giữ options, correct_index; đáp án cũ
-- giữ choice. Bản chụp câu hỏi trong assignments.questions và live_sessions.questions không có "type" vẫn đọc
-- được (thiếu type là SINGLE_CHOICE).
--
-- Rollback (chỉ khi chưa có câu dạng mới, chưa có bài kiểm tra giấy; live_answers phải chưa có choice null):
--   DROP TABLE IF EXISTS "paper_sheets", "paper_exam_versions", "paper_exams";
--   ALTER TABLE "live_answers" DROP COLUMN IF EXISTS "response",
--     ALTER COLUMN "choice" SET NOT NULL, ALTER COLUMN "correct" SET NOT NULL;
--   ALTER TABLE "attempt_answers" DROP COLUMN IF EXISTS "response";
--   ALTER TABLE "questions" DROP COLUMN IF EXISTS "type", DROP COLUMN IF EXISTS "details";
--   DROP TYPE IF EXISTS "PaperSheetSource", "PaperSheetStatus", "PaperSheetLayout", "PaperExamStatus", "QuestionType";
-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_IN', 'ORDERING', 'MATCHING', 'POLL', 'OPEN_ENDED');

-- CreateEnum
CREATE TYPE "PaperExamStatus" AS ENUM ('DRAFT', 'SCANNING', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "PaperSheetLayout" AS ENUM ('Q20', 'Q40', 'Q60');

-- CreateEnum
CREATE TYPE "PaperSheetStatus" AS ENUM ('NEEDS_REVIEW', 'CONFIRMED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaperSheetSource" AS ENUM ('CAMERA', 'UPLOAD');

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "details" JSONB,
ADD COLUMN     "type" "QuestionType" NOT NULL DEFAULT 'SINGLE_CHOICE';

-- AlterTable
ALTER TABLE "attempt_answers" ADD COLUMN     "response" JSONB;

-- AlterTable
ALTER TABLE "live_answers" ADD COLUMN     "response" JSONB,
ALTER COLUMN "choice" DROP NOT NULL,
ALTER COLUMN "correct" DROP NOT NULL;

-- CreateTable
CREATE TABLE "paper_exams" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "status" "PaperExamStatus" NOT NULL DEFAULT 'DRAFT',
    "layout" "PaperSheetLayout" NOT NULL,
    "version_count" INTEGER NOT NULL DEFAULT 1,
    "shuffle_questions" BOOLEAN NOT NULL DEFAULT true,
    "shuffle_options" BOOLEAN NOT NULL DEFAULT true,
    "questions" JSONB NOT NULL,
    "excluded" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),

    CONSTRAINT "paper_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_exam_versions" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "question_order" INTEGER[],
    "option_orders" JSONB NOT NULL,

    CONSTRAINT "paper_exam_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_sheets" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "version_id" UUID,
    "student_id" TEXT,
    "account_id" UUID,
    "source" "PaperSheetSource" NOT NULL,
    "image_path" TEXT NOT NULL,
    "status" "PaperSheetStatus" NOT NULL DEFAULT 'NEEDS_REVIEW',
    "recognition" JSONB NOT NULL,
    "marks" JSONB NOT NULL,
    "result" JSONB,
    "issues" TEXT[],
    "scanned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(3),
    "reviewed_by" UUID,

    CONSTRAINT "paper_sheets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_exams_owner_id_idx" ON "paper_exams"("owner_id");

-- CreateIndex
CREATE INDEX "paper_exams_class_id_idx" ON "paper_exams"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_exam_versions_exam_id_code_key" ON "paper_exam_versions"("exam_id", "code");

-- CreateIndex
CREATE INDEX "paper_sheets_exam_id_status_idx" ON "paper_sheets"("exam_id", "status");

-- CreateIndex
CREATE INDEX "paper_sheets_exam_id_student_id_idx" ON "paper_sheets"("exam_id", "student_id");

-- AddForeignKey
ALTER TABLE "paper_exams" ADD CONSTRAINT "paper_exams_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_exams" ADD CONSTRAINT "paper_exams_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_exams" ADD CONSTRAINT "paper_exams_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_exam_versions" ADD CONSTRAINT "paper_exam_versions_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "paper_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_sheets" ADD CONSTRAINT "paper_sheets_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "paper_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_sheets" ADD CONSTRAINT "paper_sheets_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "paper_exam_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_sheets" ADD CONSTRAINT "paper_sheets_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Bảng mới cũng bật RLS như mọi bảng (migration init): không mở cho Data API, chỉ API NestJS đọc ghi.
ALTER TABLE "paper_exams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paper_exam_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "paper_sheets" ENABLE ROW LEVEL SECURITY;
