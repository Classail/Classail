-- Hàm handle_new_auth_user là SECURITY DEFINER và chỉ dành cho trigger on_auth_user_created trên auth.users.
-- Thu quyền EXECUTE để không ai gọi được qua Data API (/rest/v1/rpc); trigger vẫn chạy bình thường.
-- Supabase advisor 0028, 0029. Postgres thường (không có schema auth, role anon) thì bỏ qua.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'handle_new_auth_user'
  ) THEN
    REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM anon, authenticated;
    END IF;
  END IF;
END $$;
