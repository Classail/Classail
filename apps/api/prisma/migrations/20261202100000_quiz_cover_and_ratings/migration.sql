-- Ảnh bìa quiz, lượt tự chơi xong theo tài khoản và đánh giá sao quiz công khai (BRD v1.0 BR-22, BR-23, RB-101,
-- RB-102, DR-02, DR-29, DR-30; docs/backend/rest-api.md mục Quizzes, Public quizzes).
--
-- Chỉ thêm: quiz cũ chưa có ảnh bìa (cover_image_path null), chưa có lượt chơi theo tài khoản (lượt cũ chỉ nằm ở
-- quizzes.plays, không biết ai chơi) và chưa có đánh giá. Ảnh nằm ở bucket riêng tư `quiz-covers` của Supabase Storage
-- (tạo tay theo docs/production.md, docs/staging.md), database chỉ lưu đường dẫn.
--
-- Rollback (xoá ảnh trong bucket `quiz-covers` riêng nếu cần):
--   DROP TABLE IF EXISTS "quiz_ratings" CASCADE;
--   DROP TABLE IF EXISTS "quiz_plays" CASCADE;
--   ALTER TABLE "quizzes" DROP COLUMN IF EXISTS "cover_image_path";

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN     "cover_image_path" TEXT;

-- CreateTable
CREATE TABLE "quiz_plays" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "completed_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_plays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_ratings" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "stars" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_ratings_pkey" PRIMARY KEY ("id"),
    -- Prisma không khai báo được CHECK; API vẫn kiểm tra 1..5 trước khi ghi (RB-102).
    CONSTRAINT "quiz_ratings_stars_check" CHECK ("stars" BETWEEN 1 AND 5)
);

-- CreateIndex
CREATE INDEX "quiz_plays_quiz_id_idx" ON "quiz_plays"("quiz_id");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_plays_quiz_id_account_id_key" ON "quiz_plays"("quiz_id", "account_id");

-- CreateIndex
CREATE INDEX "quiz_ratings_quiz_id_idx" ON "quiz_ratings"("quiz_id");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_ratings_quiz_id_account_id_key" ON "quiz_ratings"("quiz_id", "account_id");

-- AddForeignKey
ALTER TABLE "quiz_plays" ADD CONSTRAINT "quiz_plays_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_plays" ADD CONSTRAINT "quiz_plays_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_ratings" ADD CONSTRAINT "quiz_ratings_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_ratings" ADD CONSTRAINT "quiz_ratings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bảng mới chỉ API (Prisma) đọc ghi; chặn Data API của Supabase như các bảng khác.
ALTER TABLE "quiz_plays" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quiz_ratings" ENABLE ROW LEVEL SECURITY;
