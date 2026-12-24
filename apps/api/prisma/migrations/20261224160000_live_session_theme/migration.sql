-- Chủ đề Phòng Live (BRD BR-45, RB-139): chủ đề chủ phòng chọn, mặc định AUTO (tự động theo ngày). Phiên cũ nhận AUTO.
-- Mã chủ đề là chữ, không phải enum: danh sách nằm ở LIVE_THEMES (@classail/contracts), thêm chủ đề không cần migration.
-- Chủ đề đang dùng không lưu: suy ra từ cột này và started_at (RB-140).
--
-- Rollback (làm tay; mất lựa chọn chủ đề của các phiên):
--   ALTER TABLE "live_sessions" DROP COLUMN "theme_choice";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261224160000_live_session_theme';
--   Cần triển khai lại API bản trước PR này cùng lúc.

-- AlterTable
ALTER TABLE "live_sessions" ADD COLUMN     "theme_choice" TEXT NOT NULL DEFAULT 'AUTO';
