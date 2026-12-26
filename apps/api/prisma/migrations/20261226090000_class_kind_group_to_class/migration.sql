-- Loại nhóm chọn lúc tạo và không đổi (BRD 7.12, RB-127, DR-36, ADR-0017): "Nhóm học" cũ chỉ là tên gọi, nay là loại
-- Lớp học. Chỉ cột "kind" đổi; tên, mã, thành viên, bài giao và điểm giữ nguyên. Bỏ hẳn giá trị GROUP để không ghi lại
-- được; loại mở sau này thêm giá trị enum riêng.
--
-- Rollback (làm tay; không biết lại được lớp nào từng gọi là Nhóm học): ALTER TYPE "ClassroomKind" ADD VALUE 'GROUP';
--   rồi DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261226090000_class_kind_group_to_class';

-- AlterEnum
CREATE TYPE "ClassroomKind_new" AS ENUM ('CLASS');
ALTER TABLE "classes" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE "classes" ALTER COLUMN "kind" TYPE "ClassroomKind_new" USING ('CLASS'::"ClassroomKind_new");
ALTER TYPE "ClassroomKind" RENAME TO "ClassroomKind_old";
ALTER TYPE "ClassroomKind_new" RENAME TO "ClassroomKind";
DROP TYPE "ClassroomKind_old";
ALTER TABLE "classes" ALTER COLUMN "kind" SET DEFAULT 'CLASS';
