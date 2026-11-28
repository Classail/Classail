-- Bảng _prisma_migrations do Prisma tự tạo, không nằm trong migration nào nên chưa được bật RLS như các bảng khác.
-- Khi Data API của Supabase còn mở schema public, khoá publishable (công khai, nằm trong bundle web) đọc và sửa được
-- lịch sử migration qua /rest/v1/_prisma_migrations (Supabase advisor 0013 rls_disabled_in_public).
-- Bật RLS và không tạo policy: anon, authenticated không đọc ghi được; Prisma nối bằng role chủ bảng nên không bị chặn.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;
