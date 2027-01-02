-- Vai trò trong nhóm (BRD 7.12, RB-142, RB-159, DR-38, ADR-0017): thành viên nhóm thêm vai trò (Admin, Thành viên), thời
-- điểm đặt vai trò và dấu tự rời hay bị loại; gói thêm số Admin tối đa mỗi nhóm (RB-125). Chỉ thêm cột có giá trị mặc định
-- nên bản API cũ chạy tiếp được: mọi thành viên đang có là Thành viên, dòng đã rời từ trước tính là bị loại.
--
-- Rollback (làm tay, theo thứ tự; mất vai trò Admin đã đặt và dấu tự rời hay bị loại):
--   ALTER TABLE "class_members" DROP COLUMN "role", DROP COLUMN "role_set_at", DROP COLUMN "removal";
--   ALTER TABLE "plans" DROP COLUMN "max_admins";
--   DROP TYPE "ClassMemberRole"; DROP TYPE "ClassMemberRemoval";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20270102100000_class_member_role';
--   Cần triển khai lại API bản trước PR này cùng lúc.

-- CreateEnum
CREATE TYPE "ClassMemberRole" AS ENUM ('ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "ClassMemberRemoval" AS ENUM ('LEFT', 'REMOVED');

-- AlterTable
ALTER TABLE "class_members" ADD COLUMN     "removal" "ClassMemberRemoval",
ADD COLUMN     "role" "ClassMemberRole" NOT NULL DEFAULT 'MEMBER',
ADD COLUMN     "role_set_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "max_admins" INTEGER NOT NULL DEFAULT 1;

-- Dữ liệu: dòng đã rời trước khi có dấu tính là bị loại (RB-159).
UPDATE "class_members" SET "removal" = 'REMOVED' WHERE "removed_at" IS NOT NULL;

-- Dữ liệu: Cá nhân Pro được 10 Admin mỗi nhóm (RB-125); các gói khác giữ mặc định 1.
UPDATE "plans" SET "max_admins" = 10 WHERE "code" = 'personal-pro';
