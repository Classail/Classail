-- F54: ngôn ngữ giao diện web lưu theo tài khoản (RB-96, DR-27).
CREATE TYPE "Locale" AS ENUM ('VI', 'EN');
ALTER TABLE "accounts" ADD COLUMN "locale" "Locale" NOT NULL DEFAULT 'VI';
