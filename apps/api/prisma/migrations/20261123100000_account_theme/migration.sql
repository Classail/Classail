-- F55: giao diện Sáng, Tối, Theo máy lưu theo tài khoản (RB-97, DR-27).
CREATE TYPE "ThemePreference" AS ENUM ('LIGHT', 'DARK', 'SYSTEM');
ALTER TABLE "accounts" ADD COLUMN "theme" "ThemePreference" NOT NULL DEFAULT 'SYSTEM';
