-- SCRUM-164 (F28): bài kiểm tra tự luận trên giấy, rubric, bài làm, trang quét, câu trả lời và nhật ký gọi AI
-- (BRD v0.9 RB-75 đến RB-82, DR-20 đến DR-22; docs/backend/essay-exams.md).
--
-- Chỉ thêm bảng mới; không đổi dữ liệu cũ.
--
-- Rollback:
--   DROP TABLE IF EXISTS "ai_calls", "essay_answers", "essay_pages", "essay_scripts", "essay_questions",
--     "essay_exams" CASCADE;
--   DROP TYPE IF EXISTS "EssayPageStatus", "EssayScriptStatus", "EssayExamStatus";
-- CreateEnum
CREATE TYPE "EssayExamStatus" AS ENUM ('DRAFT', 'COLLECTING', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "EssayScriptStatus" AS ENUM ('INCOMPLETE', 'AI_PENDING', 'NEEDS_REVIEW', 'APPROVED');

-- CreateEnum
CREATE TYPE "EssayPageStatus" AS ENUM ('MATCHED', 'NEEDS_REVIEW', 'REJECTED');

-- CreateTable
CREATE TABLE "essay_exams" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "status" "EssayExamStatus" NOT NULL DEFAULT 'DRAFT',
    "ai_enabled" BOOLEAN NOT NULL DEFAULT true,
    "page_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "published_at" TIMESTAMPTZ(3),

    CONSTRAINT "essay_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "essay_questions" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "max_points" DOUBLE PRECISION NOT NULL,
    "sample_answer" TEXT NOT NULL DEFAULT '',
    "rubric" JSONB NOT NULL,
    "answer_lines" INTEGER NOT NULL,

    CONSTRAINT "essay_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "essay_scripts" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "student_id" TEXT,
    "account_id" UUID,
    "status" "EssayScriptStatus" NOT NULL DEFAULT 'INCOMPLETE',
    "grade10" DOUBLE PRECISION,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "essay_scripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "essay_pages" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "script_id" UUID,
    "page_number" INTEGER,
    "image_path" TEXT NOT NULL,
    "qr_payload" TEXT,
    "student_id_read" TEXT,
    "status" "EssayPageStatus" NOT NULL DEFAULT 'NEEDS_REVIEW',
    "issues" TEXT[],
    "client_upload_id" UUID,
    "scanned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "essay_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "essay_answers" (
    "id" UUID NOT NULL,
    "script_id" UUID NOT NULL,
    "question_index" INTEGER NOT NULL,
    "region_path" TEXT,
    "transcript" TEXT,
    "ai_scores" JSONB,
    "ai_comment" TEXT,
    "ai_confidence" DOUBLE PRECISION,
    "needs_manual" BOOLEAN NOT NULL DEFAULT false,
    "final_scores" JSONB,
    "final_comment" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),

    CONSTRAINT "essay_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_calls" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "question_index" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "units" INTEGER NOT NULL,
    "cost_usd" DOUBLE PRECISION NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error_code" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "essay_exams_owner_id_created_at_idx" ON "essay_exams"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "essay_exams_class_id_idx" ON "essay_exams"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "essay_questions_exam_id_position_key" ON "essay_questions"("exam_id", "position");

-- CreateIndex
CREATE INDEX "essay_scripts_exam_id_status_idx" ON "essay_scripts"("exam_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "essay_scripts_exam_id_student_id_key" ON "essay_scripts"("exam_id", "student_id");

-- CreateIndex
CREATE INDEX "essay_pages_script_id_idx" ON "essay_pages"("script_id");

-- CreateIndex
CREATE UNIQUE INDEX "essay_pages_exam_id_client_upload_id_key" ON "essay_pages"("exam_id", "client_upload_id");

-- CreateIndex
CREATE UNIQUE INDEX "essay_answers_script_id_question_index_key" ON "essay_answers"("script_id", "question_index");

-- CreateIndex
CREATE INDEX "ai_calls_exam_id_at_idx" ON "ai_calls"("exam_id", "at");

-- CreateIndex
CREATE INDEX "ai_calls_at_idx" ON "ai_calls"("at");

-- AddForeignKey
ALTER TABLE "essay_exams" ADD CONSTRAINT "essay_exams_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_exams" ADD CONSTRAINT "essay_exams_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_questions" ADD CONSTRAINT "essay_questions_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "essay_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_scripts" ADD CONSTRAINT "essay_scripts_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "essay_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_scripts" ADD CONSTRAINT "essay_scripts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_pages" ADD CONSTRAINT "essay_pages_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "essay_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_pages" ADD CONSTRAINT "essay_pages_script_id_fkey" FOREIGN KEY ("script_id") REFERENCES "essay_scripts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_answers" ADD CONSTRAINT "essay_answers_script_id_fkey" FOREIGN KEY ("script_id") REFERENCES "essay_scripts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "essay_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Bảng mới bật RLS như mọi bảng (migration init): chỉ API NestJS đọc ghi.
ALTER TABLE "essay_exams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "essay_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "essay_scripts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "essay_pages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "essay_answers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_calls" ENABLE ROW LEVEL SECURITY;
