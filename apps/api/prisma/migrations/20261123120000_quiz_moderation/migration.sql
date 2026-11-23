-- F53: AI kiểm duyệt quiz trước khi công khai (BR-21, RB-99, DR-28).
ALTER TYPE "QuizVisibility" ADD VALUE 'PENDING_REVIEW';

CREATE TYPE "QuizModerationTrigger" AS ENUM ('MAKE_PUBLIC', 'REVISION');
CREATE TYPE "QuizModerationVerdict" AS ENUM ('SAFE', 'SUSPICIOUS', 'ERROR');
CREATE TYPE "QuizModerationStatus" AS ENUM ('AUTO_APPROVED', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

CREATE TABLE "quiz_moderations" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "quiz_version" INTEGER NOT NULL,
    "trigger" "QuizModerationTrigger" NOT NULL,
    "verdict" "QuizModerationVerdict" NOT NULL,
    "categories" TEXT[],
    "ai_reason" TEXT NOT NULL DEFAULT '',
    "ai_model" TEXT,
    "checked_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "QuizModerationStatus" NOT NULL,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_moderations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "quiz_moderations_quiz_id_created_at_idx" ON "quiz_moderations"("quiz_id", "created_at");
CREATE INDEX "quiz_moderations_status_created_at_idx" ON "quiz_moderations"("status", "created_at");

ALTER TABLE "quiz_moderations" ADD CONSTRAINT "quiz_moderations_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bảng mới nằm trong schema public: bật RLS như các bảng khác (chỉ API truy cập qua Prisma).
ALTER TABLE "quiz_moderations" ENABLE ROW LEVEL SECURITY;
