-- SCRUM-146 (F11): MSSV duy nhất trong tổ chức khi được nhập.
-- Rollback: DROP INDEX IF EXISTS "org_members_org_id_student_id_key"; ALTER TABLE "org_members" DROP COLUMN IF EXISTS "student_id";

-- AlterTable
ALTER TABLE "org_members" ADD COLUMN "student_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "org_members_org_id_student_id_key" ON "org_members"("org_id", "student_id") WHERE ("student_id" IS NOT NULL);
