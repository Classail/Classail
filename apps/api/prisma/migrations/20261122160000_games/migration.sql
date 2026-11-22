-- SCRUM-193: trò chơi lớp học trình chiếu (BRD v1.0 RB-83 đến RB-86, DR-23).

-- CreateEnum
CREATE TYPE "GameKind" AS ENUM ('KEYWORD', 'PICTURE');

-- CreateTable
CREATE TABLE "games" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "kind" "GameKind" NOT NULL,
    "title" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "image_path" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "games_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "games_owner_id_updated_at_idx" ON "games"("owner_id", "updated_at");

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bảng mới chỉ API (Prisma) đọc ghi; chặn Data API của Supabase như các bảng khác.
ALTER TABLE "games" ENABLE ROW LEVEL SECURITY;
