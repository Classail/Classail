-- Bỏ phụ thuộc vai trò tổ chức (BRD 7.9, RB-46, RB-122, RB-127, DR-36, ADR-0015): tổ chức thêm loại và chủ để có
-- "không gian cá nhân" (chỗ chứa lớp, môn, danh bạ sinh viên của một chủ lớp), lớp thêm tên gọi Lớp học hay Nhóm học.
-- Dữ liệu cũ: mọi tổ chức đang có là ENTERPRISE, mọi lớp đang có là CLASS; lớp cũ giữ nguyên chỗ (RB-135). Không gian
-- cá nhân do API tạo khi tài khoản tạo lớp hay môn đầu tiên nên không cần chép dữ liệu.
--
-- Rollback (làm tay; mất lớp, môn đã tạo trong không gian cá nhân): DELETE FROM "organizations" WHERE "kind" = 'PERSONAL';
--   ALTER TABLE "classes" DROP COLUMN "kind"; ALTER TABLE "organizations" DROP CONSTRAINT "organizations_personal_owner_check",
--   DROP CONSTRAINT "organizations_owner_id_fkey", DROP COLUMN "owner_id", DROP COLUMN "kind";
--   DROP INDEX "organizations_suspended_at_idx"; DROP TYPE "ClassroomKind"; DROP TYPE "OrganizationKind";
--   rồi DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261223150000_personal_space_and_class_kind';

-- CreateEnum
CREATE TYPE "OrganizationKind" AS ENUM ('ENTERPRISE', 'PERSONAL');

-- CreateEnum
CREATE TYPE "ClassroomKind" AS ENUM ('CLASS', 'GROUP');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "kind" "OrganizationKind" NOT NULL DEFAULT 'ENTERPRISE',
ADD COLUMN     "owner_id" UUID;

-- AlterTable
ALTER TABLE "classes" ADD COLUMN     "kind" "ClassroomKind" NOT NULL DEFAULT 'CLASS';

-- Chỉ không gian cá nhân có chủ, và không gian cá nhân luôn có chủ.
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_personal_owner_check"
  CHECK (("kind" = 'PERSONAL') = ("owner_id" IS NOT NULL));

-- CreateIndex
CREATE UNIQUE INDEX "organizations_owner_id_key" ON "organizations"("owner_id");

-- CreateIndex
CREATE INDEX "organizations_suspended_at_idx" ON "organizations"("suspended_at");

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
