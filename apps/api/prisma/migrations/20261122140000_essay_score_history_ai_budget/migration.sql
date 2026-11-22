-- SCRUM-182: lịch sử điểm từng câu (RB-82), lý do chấm tay và báo chạm hạn mức AI (RB-81), số lần thử lại và giữ
-- nhật ký ai_calls khi xoá bài.

-- CreateEnum
CREATE TYPE "EssayManualReason" AS ENUM ('LOW_CONFIDENCE', 'ILLEGIBLE', 'AI_ERROR', 'AI_DISABLED', 'BUDGET');

-- CreateEnum
CREATE TYPE "EssayScoreEventKind" AS ENUM ('AI_SUGGESTED', 'MANUAL_REQUIRED', 'LECTURER_SCORED', 'SUGGESTION_CLEARED', 'FINAL_CLEARED');

-- DropForeignKey
ALTER TABLE "ai_calls" DROP CONSTRAINT "ai_calls_exam_id_fkey";

-- AlterTable
ALTER TABLE "essay_exams" ADD COLUMN     "ai_budget_notified_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "essay_answers" ADD COLUMN     "manual_reason" "EssayManualReason";

-- AlterTable
ALTER TABLE "ai_calls" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 1,
ALTER COLUMN "exam_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "essay_score_events" (
    "id" UUID NOT NULL,
    "script_id" UUID NOT NULL,
    "question_index" INTEGER NOT NULL,
    "kind" "EssayScoreEventKind" NOT NULL,
    "scores" JSONB,
    "comment" TEXT,
    "confidence" DOUBLE PRECISION,
    "reason" "EssayManualReason",
    "actor_id" UUID,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "essay_score_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "essay_score_events_script_id_question_index_at_idx" ON "essay_score_events"("script_id", "question_index", "at");

-- AddForeignKey
ALTER TABLE "essay_score_events" ADD CONSTRAINT "essay_score_events_script_id_fkey" FOREIGN KEY ("script_id") REFERENCES "essay_scripts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "essay_score_events" ADD CONSTRAINT "essay_score_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "essay_exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Bảng mới chỉ API (Prisma, vai trò postgres) đọc ghi; chặn truy cập qua Data API của Supabase như các bảng khác.
ALTER TABLE "essay_score_events" ENABLE ROW LEVEL SECURITY;

-- Câu đã chấm tay trước migration không rõ lý do; câu có gợi ý nhưng tin cậy thấp hoặc không đọc được thì suy ra.
UPDATE "essay_answers" SET "manual_reason" = CASE
    WHEN "ai_confidence" = 0 THEN 'ILLEGIBLE'::"EssayManualReason"
    WHEN "ai_confidence" IS NOT NULL THEN 'LOW_CONFIDENCE'::"EssayManualReason"
    ELSE 'AI_ERROR'::"EssayManualReason"
  END
  WHERE "needs_manual" = true;
