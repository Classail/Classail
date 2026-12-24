-- LMS tự khai báo (F96; BRD 7.9, RB-136 đến RB-138, DR-37, ADR-0015): LMS có người khai báo và mức tin (Tự khai báo, Đã
-- xác minh); thêm loại dữ liệu tạm LAUNCH cho lần mở chờ người dùng đăng nhập. Mọi LMS đang có do đội vận hành khai báo nên
-- chuyển thành Đã xác minh, giữ nguyên cách hoạt động. Bỏ org_id: người học mở bài từ LMS vào lớp, không vào tổ chức nữa.
--
-- Rollback (làm tay, theo thứ tự; LMS tự khai báo và liên kết của nó mất, org_id cũ không lấy lại được):
--   DELETE FROM "lti_platforms" WHERE "owner_id" IS NOT NULL;
--   DROP TABLE "lti_tool_keys";
--   DELETE FROM "lti_sessions" WHERE "kind" = 'LAUNCH';
--   ALTER TABLE "lti_platforms" DROP COLUMN "owner_id", DROP COLUMN "status", DROP COLUMN "verified_at",
--     DROP COLUMN "verified_by_id", DROP COLUMN "locked_at", ADD COLUMN "org_id" UUID;
--   ALTER TABLE "lti_platforms" ADD CONSTRAINT "lti_platforms_org_id_fkey" FOREIGN KEY ("org_id")
--     REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
--   DROP TYPE "LtiPlatformStatus";  (giá trị LAUNCH của "LtiSessionKind" để lại, không ảnh hưởng)
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261224100000_lti_self_declared';
--   Cần triển khai lại API bản trước PR này cùng lúc.

-- CreateEnum
CREATE TYPE "LtiPlatformStatus" AS ENUM ('SELF_DECLARED', 'VERIFIED');

-- AlterEnum
ALTER TYPE "LtiSessionKind" ADD VALUE 'LAUNCH';

-- DropForeignKey
ALTER TABLE "lti_platforms" DROP CONSTRAINT "lti_platforms_org_id_fkey";

-- AlterTable
ALTER TABLE "lti_platforms" DROP COLUMN "org_id",
ADD COLUMN     "locked_at" TIMESTAMPTZ(3),
ADD COLUMN     "owner_id" UUID,
ADD COLUMN     "status" "LtiPlatformStatus" NOT NULL DEFAULT 'SELF_DECLARED',
ADD COLUMN     "verified_at" TIMESTAMPTZ(3),
ADD COLUMN     "verified_by_id" UUID;

-- Dữ liệu: LMS đang có là LMS đội vận hành đã khai báo cho trường.
UPDATE "lti_platforms" SET "status" = 'VERIFIED', "verified_at" = "created_at", "verified_by_id" = "created_by_id";

-- LMS tự khai báo luôn có người khai báo và không có tên miền email, nên không ghép hay tạo tài khoản theo email được (RB-137).
ALTER TABLE "lti_platforms" ADD CONSTRAINT "lti_platforms_self_declared_check"
  CHECK ("status" = 'VERIFIED' OR ("owner_id" IS NOT NULL AND cardinality("email_domains") = 0));
ALTER TABLE "lti_platforms" ADD CONSTRAINT "lti_platforms_verified_at_check"
  CHECK (("status" = 'VERIFIED') = ("verified_at" IS NOT NULL));

-- CreateIndex
CREATE INDEX "lti_platforms_owner_id_idx" ON "lti_platforms"("owner_id");

-- AddForeignKey
ALTER TABLE "lti_platforms" ADD CONSTRAINT "lti_platforms_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: khoá ký riêng cho LMS của từng người khai báo. Moodle không kiểm `aud` khi cấp token gửi điểm, nên dùng khoá
-- chung thì yêu cầu ký cho LMS của người này dùng lại được ở LMS của trường khác.
CREATE TABLE "lti_tool_keys" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "kid" TEXT NOT NULL,
    "public_jwk" JSONB NOT NULL,
    "sealed_private_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lti_tool_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lti_tool_keys_owner_id_key" ON "lti_tool_keys"("owner_id");

-- AddForeignKey
ALTER TABLE "lti_tool_keys" ADD CONSTRAINT "lti_tool_keys_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data API của Supabase không đọc được bảng này; API dùng quyền chủ bảng nên không bị ảnh hưởng.
ALTER TABLE "lti_tool_keys" ENABLE ROW LEVEL SECURITY;
