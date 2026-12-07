-- Khung Sprint 2 (BRD v1.0 bổ sung 05/12/2026):
--   * Giới hạn thời gian bài tự làm (RB-109): assignments.time_limit_minutes (1–300), attempts.deadline_at.
--   * Chống gian lận (RB-107, RB-108, DR-31): assignments.anti_cheat (AntiCheatSettings), attempts.violation_count,
--     bảng attempt_violations; lý do chốt lượt attempts.close_reason (RB-15). Lượt AUTO_CLOSED cũ đều do đóng bài nên
--     gán ASSIGNMENT_CLOSED.
--   * Điểm tốc độ trong live (RB-110): live_sessions.speed_scoring, mặc định tắt.
--   * Giải đấu nhiều vòng (RB-111 đến RB-113, DR-32): tournaments, tournament_participants, tournament_rounds.
-- Chỉ thêm cột có mặc định hoặc cho phép null và bảng mới: API bản trước vẫn chạy được trên schema này.
--
-- Rollback (làm tay, theo thứ tự; mất dữ liệu của các cột và bảng mới):
--   DROP TABLE "tournament_rounds"; DROP TABLE "tournament_participants"; DROP TABLE "tournaments";
--   DROP TABLE "attempt_violations";
--   ALTER TABLE "live_sessions" DROP COLUMN "speed_scoring";
--   ALTER TABLE "attempts" DROP CONSTRAINT "attempts_close_reason_check", DROP CONSTRAINT "attempts_violation_count_check",
--     DROP COLUMN "close_reason", DROP COLUMN "deadline_at", DROP COLUMN "violation_count";
--   ALTER TABLE "assignments" DROP CONSTRAINT "assignments_time_limit_minutes_check", DROP COLUMN "anti_cheat",
--     DROP COLUMN "time_limit_minutes";
--   DROP TYPE "TournamentRoundStatus"; DROP TYPE "TournamentRoundKind"; DROP TYPE "TournamentStatus";
--   DROP TYPE "AttemptViolationType"; DROP TYPE "AttemptCloseReason";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261205120000_sprint2_timer_anti_cheat_speed_tournament';

-- CreateEnum
CREATE TYPE "AttemptCloseReason" AS ENUM ('ASSIGNMENT_CLOSED', 'TIME_UP', 'VIOLATIONS');

-- CreateEnum
CREATE TYPE "AttemptViolationType" AS ENUM ('LEAVE_PAGE', 'FULLSCREEN_EXIT', 'SCREENSHOT_KEY', 'COPY', 'PASTE', 'CONTEXT_MENU');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('REGISTRATION', 'RUNNING', 'ENDED');

-- CreateEnum
CREATE TYPE "TournamentRoundKind" AS ENUM ('LIVE', 'ASSIGNMENT');

-- CreateEnum
CREATE TYPE "TournamentRoundStatus" AS ENUM ('PENDING', 'RUNNING', 'ENDED');

-- AlterTable
ALTER TABLE "assignments" ADD COLUMN     "anti_cheat" JSONB,
ADD COLUMN     "time_limit_minutes" INTEGER;

-- AlterTable
ALTER TABLE "attempts" ADD COLUMN     "close_reason" "AttemptCloseReason",
ADD COLUMN     "deadline_at" TIMESTAMPTZ(3),
ADD COLUMN     "violation_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "live_sessions" ADD COLUMN     "speed_scoring" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "attempt_violations" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "type" "AttemptViolationType" NOT NULL,
    "event_id" TEXT NOT NULL,
    "counted" BOOLEAN NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client_at" TIMESTAMPTZ(3),

    CONSTRAINT "attempt_violations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournaments" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "code" TEXT NOT NULL,
    "status" "TournamentStatus" NOT NULL DEFAULT 'REGISTRATION',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_participants" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminated_after_round" INTEGER,

    CONSTRAINT "tournament_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_rounds" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "round_index" INTEGER NOT NULL,
    "kind" "TournamentRoundKind" NOT NULL,
    "quiz_id" UUID NOT NULL,
    "live_session_id" UUID,
    "assignment_id" UUID,
    "status" "TournamentRoundStatus" NOT NULL DEFAULT 'PENDING',
    "keep_top_n" INTEGER,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "tournament_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attempt_violations_attempt_id_occurred_at_idx" ON "attempt_violations"("attempt_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "attempt_violations_attempt_id_event_id_key" ON "attempt_violations"("attempt_id", "event_id");

-- CreateIndex
CREATE INDEX "tournaments_owner_id_idx" ON "tournaments"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournaments_active_code_key" ON "tournaments"("code") WHERE (status <> 'ENDED');

-- CreateIndex
CREATE INDEX "tournament_participants_account_id_idx" ON "tournament_participants"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_participants_tournament_id_account_id_key" ON "tournament_participants"("tournament_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_rounds_live_session_id_key" ON "tournament_rounds"("live_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_rounds_assignment_id_key" ON "tournament_rounds"("assignment_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_rounds_tournament_id_round_index_key" ON "tournament_rounds"("tournament_id", "round_index");

-- AddForeignKey
ALTER TABLE "attempt_violations" ADD CONSTRAINT "attempt_violations_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_participants" ADD CONSTRAINT "tournament_participants_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_participants" ADD CONSTRAINT "tournament_participants_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_live_session_id_fkey" FOREIGN KEY ("live_session_id") REFERENCES "live_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Lượt bị chốt trước migration này đều do giáo viên đóng bài (RB-15).
UPDATE "attempts" SET "close_reason" = 'ASSIGNMENT_CLOSED' WHERE "status" = 'AUTO_CLOSED';

-- Ràng buộc không biểu diễn được trong schema.prisma.
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_time_limit_minutes_check"
  CHECK ("time_limit_minutes" IS NULL OR "time_limit_minutes" BETWEEN 1 AND 300);
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_close_reason_check"
  CHECK (("status" = 'AUTO_CLOSED') = ("close_reason" IS NOT NULL));
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_violation_count_check" CHECK ("violation_count" >= 0);
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_round_index_check" CHECK ("round_index" >= 1);
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_keep_top_n_check"
  CHECK ("keep_top_n" IS NULL OR "keep_top_n" >= 1);
ALTER TABLE "tournament_rounds" ADD CONSTRAINT "tournament_rounds_activity_check"
  CHECK (("kind" = 'LIVE' AND "assignment_id" IS NULL) OR ("kind" = 'ASSIGNMENT' AND "live_session_id" IS NULL));

-- Bảng mới bật RLS như mọi bảng (migration init): chỉ API NestJS đọc ghi, Data API của Supabase không đọc ghi được.
ALTER TABLE "attempt_violations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tournaments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tournament_participants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tournament_rounds" ENABLE ROW LEVEL SECURITY;
