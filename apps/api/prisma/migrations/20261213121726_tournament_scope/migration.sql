-- Giải đấu chỉ trong một tổ chức hoặc một lớp (BRD BR-31, RB-111, DR-32, quyết định 13/12/2026): thêm phạm vi
-- (scope, org_id, class_id) và bảng người dẫn giải tournament_hosts. Bảng tournaments chưa có dòng nào vì mọi endpoint
-- giải đấu còn trả 501, nên thêm cột NOT NULL không cần giá trị mặc định.
--
-- Rollback (làm tay): DROP TABLE "tournament_hosts";
--   ALTER TABLE "tournaments" DROP CONSTRAINT "tournaments_scope_class_check", DROP COLUMN "class_id",
--   DROP COLUMN "org_id", DROP COLUMN "scope"; DROP TYPE "TournamentScope";
--   rồi DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261213121726_tournament_scope';

-- CreateEnum
CREATE TYPE "TournamentScope" AS ENUM ('ORG', 'CLASS');

-- AlterTable
ALTER TABLE "tournaments" ADD COLUMN     "class_id" UUID,
ADD COLUMN     "org_id" UUID NOT NULL,
ADD COLUMN     "scope" "TournamentScope" NOT NULL;

-- Giải cấp lớp có class_id, giải cấp tổ chức thì không.
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_scope_class_check"
  CHECK (("scope" = 'CLASS') = ("class_id" IS NOT NULL));

-- CreateTable
CREATE TABLE "tournament_hosts" (
    "tournament_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_hosts_pkey" PRIMARY KEY ("tournament_id","account_id")
);

-- CreateIndex
CREATE INDEX "tournament_hosts_account_id_idx" ON "tournament_hosts"("account_id");

-- CreateIndex
CREATE INDEX "tournaments_org_id_created_at_idx" ON "tournaments"("org_id", "created_at");

-- CreateIndex
CREATE INDEX "tournaments_class_id_idx" ON "tournaments"("class_id");

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_hosts" ADD CONSTRAINT "tournament_hosts_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_hosts" ADD CONSTRAINT "tournament_hosts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bảng mới chỉ API (Prisma) đọc ghi; chặn Data API của Supabase như các bảng khác.
ALTER TABLE "tournament_hosts" ENABLE ROW LEVEL SECURITY;
