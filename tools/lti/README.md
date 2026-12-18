# Công cụ LTI phía Classail

Công cụ cho người phát triển và vận hành tích hợp LMS ([ADR-0013](../../docs/adr/0013-tich-hop-lms-lti.md), vận hành: [docs/backend/lti.md](../../docs/backend/lti.md)). Demo với Moodle không nằm ở đây: repo demo riêng [Classail/lti-demo](https://github.com/Classail/lti-demo) chạy Moodle như một hệ thống bên ngoài và chỉ gọi API công khai của Classail.

| Tệp                             | Việc                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `cleanup-lti-accounts.sql`      | Xoá tài khoản do LMS tạo sau buổi demo, thử nghiệm (chủ dự án chạy trong Supabase Dashboard của staging)                |
| `probes/ags-probe.mjs`          | Gọi AGS của Moodle trực tiếp bằng khoá của Classail: thử quy đổi thang điểm và luật `timestamp`                         |
| `probes/generatelink-probe.mjs` | Thử `createUser`, `generateLink`, `verifyOtp` trên GoTrue chạy riêng (nghiên cứu, `docs/research/lti-moodle.md` mục 10) |

## Kịch bản thử (probes)

Chỉ chạy với Moodle thử và khoá LTI của máy dev, không dùng khoá của staging hay production.

Thang điểm và luật `timestamp` của Moodle:

```bash
LTI_KEY_FILE=<thư mục Moodle thử>/classail-lti-key.pem LTI_CLIENT_ID=<Client ID> node tools/lti/probes/ags-probe.mjs '<lineitem URL>' <userId Moodle> 7.5 10
```

Lineitem URL và `userId` (`sub`) lấy ở bảng `lti_resource_links`, `lti_resource_link_members` của database `classail_lti`. Đổi điểm tối đa của hoạt động trên Moodle (ví dụ 100) trước khi chạy để thấy quy đổi.

Bàn giao phiên Supabase (`generateLink`) trên GoTrue chạy riêng, database tạm trong `classail-e2e-pg`:

```bash
docker exec classail-e2e-pg createdb -U postgres gotrue_lti
docker exec classail-e2e-pg psql -U postgres -d gotrue_lti -c 'create schema auth'
openssl rand -hex 32 > <thư mục Moodle thử>/gotrue-jwt-secret
docker run -d --name classail-gotrue-lti -p 127.0.0.1:59999:9999 -e GOTRUE_API_HOST=0.0.0.0 -e PORT=9999 -e API_EXTERNAL_URL=http://localhost:59999 -e GOTRUE_DB_DRIVER=postgres -e 'DATABASE_URL=postgres://postgres@host.docker.internal:55432/gotrue_lti?sslmode=disable&search_path=auth' -e GOTRUE_DB_NAMESPACE=auth -e GOTRUE_SITE_URL=http://localhost:3000 -e GOTRUE_JWT_SECRET=$(cat <thư mục Moodle thử>/gotrue-jwt-secret) -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_DISABLE_SIGNUP=true -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_SMTP_HOST=localhost -e GOTRUE_SMTP_PORT=2500 -e GOTRUE_SMTP_ADMIN_EMAIL=noreply@hcmus.edu.vn -e GOTRUE_MAILER_OTP_EXP=3600 supabase/auth:v2.177.0
```

```bash
GOTRUE_JWT_SECRET_FILE=<thư mục Moodle thử>/gotrue-jwt-secret node tools/lti/probes/generatelink-probe.mjs
```

SMTP trỏ vào cổng không có máy chủ: nếu GoTrue thử gửi email thì lệnh lỗi ngay, nên kết quả "ok" cũng chứng minh `generateLink` không gửi email.
