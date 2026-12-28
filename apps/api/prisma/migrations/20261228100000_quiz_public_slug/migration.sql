-- Địa chỉ trang tự chơi theo tên quiz (BRD v1.0 RB-152; docs/backend/rest-api.md mục Public quizzes).
--
-- Thêm cột `slug` (null khi quiz chưa từng công khai) và đặt slug cho quiz đang công khai, quiz công khai trước được tên
-- đẹp trước. Cách bỏ dấu, cắt độ dài, thêm số khi trùng giống publicSlugOf, nextPublicSlug trong
-- quizzes.prisma-repository.ts. Link cũ dạng id không bị ảnh hưởng.
--
-- Rollback: ALTER TABLE "quizzes" DROP COLUMN "slug";

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN     "slug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_slug_key" ON "quizzes"("slug");

DO $$
DECLARE
  q RECORD;
  base TEXT;
  candidate TEXT;
  n INT;
BEGIN
  FOR q IN
    SELECT id, title FROM quizzes
    WHERE visibility = 'PUBLIC' AND status = 'PUBLISHED'
    ORDER BY published_at NULLS LAST, id
  LOOP
    base := regexp_replace(normalize(q.title, NFD), '[\u0300-\u036f]', '', 'g');
    base := lower(translate(base, 'đĐ', 'dD'));
    base := trim(BOTH '-' FROM regexp_replace(base, '[^a-z0-9]+', '-', 'g'));
    IF length(base) > 60 THEN
      base := left(regexp_replace(left(base, 61), '-[^-]*$', ''), 60);
    END IF;
    IF base = '' THEN
      base := 'quiz';
    END IF;
    candidate := base;
    n := 1;
    WHILE EXISTS (SELECT 1 FROM quizzes WHERE slug = candidate) LOOP
      n := n + 1;
      candidate := base || '-' || n;
    END LOOP;
    UPDATE quizzes SET slug = candidate WHERE id = q.id;
  END LOOP;
END $$;
