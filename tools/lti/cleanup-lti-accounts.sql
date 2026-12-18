-- Xoá tài khoản do tích hợp LTI tạo từ LMS (ADR-0013) sau buổi demo, thử nghiệm. Chủ dự án chạy trong Supabase Dashboard
-- của dự án classail-staging: SQL Editor, dán từng phần, đọc kết quả bước 1 trước khi chạy bước 2. Không chạy trên Supabase dev.
--
-- Tài khoản tạo từ LMS có user_metadata.created_via = 'lti', lti_platform = id dòng lti_platforms (lti.service.ts, accountFor). Tài khoản đã có
-- sẵn trên staging mà chỉ được ghép theo email thì không bị đánh dấu và không bị xoá ở đây.
-- Dòng public.accounts không có khoá ngoại tới auth.users nên phải xoá cả hai. Các bảng trỏ tới accounts (lượt làm bài,
-- thông báo…) đều ON DELETE CASCADE hoặc SET NULL; riêng org_members là SET NULL (dòng thành viên còn lại với email) nên
-- xoá trước: người học tạo từ LMS được thêm vào tổ chức của lớp hoặc của LMS với vai trò Người học.

-- 1. Xem trước: những tài khoản sẽ bị xoá, Moodle đã tạo chúng, số lượt làm bài.
select
  u.id,
  u.email,
  u.raw_user_meta_data ->> 'name' as name,
  u.raw_user_meta_data ->> 'lti_platform' as lti_platform_id,
  u.created_at,
  (select count(*) from public.attempts t where t.account_id = u.id) as attempts,
  (select string_agg(m.org_id::text || ':' || m.role, ', ') from public.org_members m where m.account_id = u.id) as orgs
from auth.users u
where u.raw_user_meta_data ->> 'created_via' = 'lti'
order by u.created_at;

-- 2. Xoá (một giao dịch; lỗi thì không xoá gì).
begin;

create temporary table lti_created on commit drop as
select id from auth.users where raw_user_meta_data ->> 'created_via' = 'lti';

delete from public.org_members where account_id in (select id from lti_created);
delete from public.accounts where id in (select id from lti_created);
delete from auth.users where id in (select id from lti_created);

select count(*) as da_xoa from lti_created;

commit;

-- 3. Kiểm lại: phải trả 0.
select count(*) from auth.users where raw_user_meta_data ->> 'created_via' = 'lti';

-- 4. Liên kết cột điểm Moodle: Storage > bucket lti-prototype > xoá line-items.json (hoặc xoá cả bucket).
