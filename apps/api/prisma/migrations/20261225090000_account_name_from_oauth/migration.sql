-- Đăng ký bằng Microsoft (SCRUM-374, BR-TEA-24): Supabase Auth ghi họ tên từ Microsoft vào `full_name`, không có `name`
-- như Google hay form đăng ký, nên tài khoản mới bị đặt tên theo phần đầu email. Trigger đọc thêm `full_name`; tên trống
-- coi như không có. Phần còn lại giữ như 20261208090000. Chỉ chạy khi có schema auth (database của Supabase).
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
          COALESCE(
            NULLIF(btrim(NEW.raw_user_meta_data->>'name'), ''),
            NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'), ''),
            split_part(NEW.email, '@', 1)
          ),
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
