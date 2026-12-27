-- Ảnh đại diện tài khoản (SCRUM-442; BRD v1.0 BR-50, RB-150, RB-151, DR-41; docs/backend/rest-api.md mục Accounts).
--
-- Chỉ thêm cột: tài khoản cũ giữ avatar_choice = PROVIDER, chưa có ảnh nên giao diện hiện chữ cái đầu của tên. Ảnh nằm ở
-- kho tệp riêng tư, tiền tố `avatars` (R2 hoặc bucket Supabase cùng tên, ADR-0012); database chỉ lưu đường dẫn.
--
-- Rollback (xoá ảnh trong kho `avatars` riêng nếu cần):
--   ALTER TABLE "accounts" DROP COLUMN "avatar_choice", DROP COLUMN "avatar_preset", DROP COLUMN "avatar_image_path",
--     DROP COLUMN "provider_avatar_path", DROP COLUMN "provider_avatar_checked_at";
--   DROP TYPE "AvatarChoice";

-- CreateEnum
CREATE TYPE "AvatarChoice" AS ENUM ('PROVIDER', 'PRESET', 'UPLOAD', 'NONE');

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "avatar_choice" "AvatarChoice" NOT NULL DEFAULT 'PROVIDER',
ADD COLUMN     "avatar_image_path" TEXT,
ADD COLUMN     "avatar_preset" TEXT,
ADD COLUMN     "provider_avatar_checked_at" TIMESTAMPTZ(3),
ADD COLUMN     "provider_avatar_path" TEXT;
