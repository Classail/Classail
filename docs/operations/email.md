# Gửi email

Aquora gửi email từ hai nơi. Cả hai cần SMTP riêng trên staging và môi trường release vì SMTP mặc định của Supabase chỉ gửi được vài email mỗi giờ, không đủ để kích hoạt cả lớp (BRD v0.7 RB-56, RB-57).

| Email                                                             | Ai gửi              | Cấu hình                                                      |
| ----------------------------------------------------------------- | ------------------- | ------------------------------------------------------------- |
| Lời mời vào tổ chức, kích hoạt tài khoản, "Bạn được thêm vào lớp" | API (`MailService`) | Biến `SMTP_*`, `MAIL_FROM` của API (mục 2)                    |
| Xác minh email khi tự đăng ký, đặt lại mật khẩu                   | Supabase Auth       | Authentication → Emails → SMTP Settings trên Supabase (mục 3) |

Không commit mật khẩu SMTP. Mật khẩu SMTP đặt ở Render (API) và trên trang Supabase; trên máy dev để trống `SMTP_HOST` để email in ra log.

## 1. Chọn nhà cung cấp

Dùng một nhà cung cấp email giao dịch có SMTP và gói miễn phí đủ cho pilot (ví dụ Resend, Brevo, Amazon SES). Yêu cầu:

- Gửi được ít nhất 300 email mỗi ngày (một lớp 100 sinh viên, gửi lại vài lần).
- Xác minh tên miền gửi (SPF, DKIM) để email không vào thư rác. Chưa có tên miền thì dùng địa chỉ gửi thử của nhà cung cấp, chỉ gửi được tới email đã đăng ký trước.
- Một tài khoản SMTP cho API và Supabase dùng chung là được; tách hai khoá để đổi khoá không ảnh hưởng nhau thì tốt hơn.

## 2. API

Biến môi trường (Render với staging, `apps/api/.env` khi thử trên máy):

| Biến            | Ví dụ                          | Ghi chú                                             |
| --------------- | ------------------------------ | --------------------------------------------------- |
| `SMTP_HOST`     | `smtp.resend.com`              | Bỏ trống thì in email ra log (`ConsoleMailService`) |
| `SMTP_PORT`     | `587`                          | 587 (STARTTLS) hoặc 465 (TLS)                       |
| `SMTP_USER`     | theo nhà cung cấp              |                                                     |
| `SMTP_PASSWORD` | khoá SMTP                      | Bí mật                                              |
| `MAIL_FROM`     | `Aquora <no-reply@<tên miền>>` | Bắt buộc khi có `SMTP_HOST` ở production            |

`MailModule` chọn `SmtpMailService` khi có `SMTP_HOST` (`apps/api/src/infrastructure/mail`). Cài đặt gửi thật thuộc F12. Nội dung email theo mẫu E-01 đến E-04 (`apps/web/src/screens/common/EmailPreview.tsx`). Gửi lại email kích hoạt tối đa 5 lần mỗi giờ cho một người (`ACTIVATION_RESEND_LIMIT`, cột `org_members.activation_send_count`).

## 3. Supabase Auth

Trên trang Supabase của từng dự án (dev, staging, release):

1. **Authentication → Emails → SMTP Settings:** bật Custom SMTP, điền host, cổng, tài khoản, mật khẩu, tên người gửi "Aquora", địa chỉ gửi giống `MAIL_FROM`.
2. **Authentication → Rate Limits:** tăng giới hạn email mỗi giờ (ví dụ 100) sau khi bật SMTP riêng.
3. **Authentication → Emails → Templates:** dán hai mẫu tiếng Việt dưới đây. Giữ nguyên biến `{{ .ConfirmationURL }}`.

**Confirm signup**, tiêu đề `Xác minh email Aquora`:

```html
<h2>Xác minh email của bạn</h2>
<p>Chào bạn,</p>
<p>
  Bạn vừa đăng ký tài khoản Aquora bằng email này. Bấm nút dưới đây để xác minh
  email và bắt đầu dùng Aquora.
</p>
<p><a href="{{ .ConfirmationURL }}">Xác minh email</a></p>
<p>Nếu bạn không đăng ký, hãy bỏ qua email này.</p>
<p>Aquora</p>
```

**Reset password**, tiêu đề `Đặt lại mật khẩu Aquora`:

```html
<h2>Đặt lại mật khẩu</h2>
<p>Chào bạn,</p>
<p>
  Có yêu cầu đặt lại mật khẩu cho tài khoản Aquora của bạn. Bấm nút dưới đây để
  đặt mật khẩu mới. Liên kết chỉ dùng được một lần.
</p>
<p><a href="{{ .ConfirmationURL }}">Đặt mật khẩu mới</a></p>
<p>Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu hiện tại không đổi.</p>
<p>Aquora</p>
```

Email kích hoạt tài khoản do giảng viên nhập không dùng mẫu của Supabase: API gửi liên kết `/activate/{token}` của Aquora (RB-57).

## 4. Kiểm tra

Tiêu chí của F8: gửi thử 50 email kích hoạt liên tiếp trên staging, không bị chặn. Cách thử: nhập một file 50 sinh viên dùng địa chỉ nhận thử của nhà cung cấp (hoặc hộp thư của nhóm có alias `+`, ví dụ `nhom+sv01@…`), xem bảng gửi của nhà cung cấp và log Render. Không gửi thử tới email sinh viên thật.
