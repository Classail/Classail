-- Tự đăng ký (RB-96, SCRUM-320): web gửi ngôn ngữ đang hiển thị (theo trình duyệt nếu chưa chọn) trong metadata
-- đăng ký (`locale` = 'VI' hoặc 'EN'); trigger ghi vào accounts.locale. Thiếu hay sai giá trị thì giữ mặc định VI,
-- như tài khoản do tổ chức hay lớp tạo hộ. Chỉ chạy khi có schema auth (database của Supabase).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.handle_new_auth_user() RETURNS trigger
      LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $body$
      BEGIN
        INSERT INTO public.accounts (id, email, name, locale)
        VALUES (
          NEW.id,
          NEW.email,
          COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
          CASE WHEN NEW.raw_user_meta_data->>'locale' = 'EN' THEN 'EN'::"Locale" ELSE 'VI'::"Locale" END
        )
        ON CONFLICT (id) DO NOTHING;
        RETURN NEW;
      END;
      $body$;
    $fn$;
    -- Giữ như migration 20261107010000: không ai gọi được hàm qua Data API, chỉ trigger dùng.
    REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM anon, authenticated;
    END IF;
  END IF;
END $$;
