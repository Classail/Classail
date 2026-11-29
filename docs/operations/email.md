# Gửi email

Mọi email của Aquora do **Supabase Auth** gửi theo mẫu cấu hình trên trang Supabase; API không tự gửi email và không có cấu hình SMTP (BRD v1.0 RB-95, chủ sản phẩm chốt 22/11/2026). Thông báo cho người đã có tài khoản hiện ở mục Thông báo trong ứng dụng.

| Việc                                                                                      | Kênh                                                      | Mẫu Supabase   |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------- |
| Xác minh email khi tự đăng ký                                                             | Supabase Auth (web gọi `signUp`)                          | Confirm signup |
| Đặt lại mật khẩu                                                                          | Supabase Auth (web gọi `resetPasswordForEmail`)           | Reset password |
| Kích hoạt tài khoản do giảng viên nhập hoặc được mời khi chưa có tài khoản                | API gọi Supabase Admin `inviteUserByEmail` (RB-56, RB-57) | Invite user    |
| Gửi lại kích hoạt cho tài khoản đã xác minh mà chưa kích hoạt (tài khoản tạo trước 22/11) | API gọi `signInWithOtp`                                   | Magic link     |
| Lời mời vào tổ chức cho người đã có tài khoản; "Bạn được thêm vào lớp"                    | Thông báo trong ứng dụng, không có email                  | Không          |
| Báo cáo quiz công khai vi phạm                                                            | Hàng chờ của quản trị nền tảng (F52), không có email      | Không          |

Mã nguồn: `SupabaseAdminService.sendActivationEmail` (`apps/api/src/infrastructure/supabase`), gọi từ `OrganizationsService.onInvitationCreated`. Liên kết kích hoạt là trang của web `/activate/{token}` (token của Aquora, hạn 7 ngày, gửi lại tối đa 5 lần mỗi giờ). Supabase chỉ là nơi gửi: mẫu email dẫn thẳng tới `{{ .RedirectTo }}`, nên liên kết không phụ thuộc hạn OTP của Supabase. Tài khoản mới được tạo ở trạng thái chưa xác minh; kích hoạt xong (đặt mật khẩu) API mới đánh dấu đã xác minh.

Máy dev chưa nối Supabase (`SUPABASE_URL`, `SUPABASE_SECRET_KEY` trống): API ghi liên kết kích hoạt vào log để thử (trừ khi `NODE_ENV=production`).

## 1. SMTP riêng cho Supabase

SMTP mặc định của Supabase chỉ gửi vài email mỗi giờ, chỉ tới email của thành viên tổ chức Supabase, và không cho sửa mẫu email (trang **Emails → Templates** khoá cho tới khi bật SMTP riêng), nên không đủ kích hoạt cả lớp. Mỗi dự án Supabase dùng thật (staging, release) cấu hình SMTP của một nhà cung cấp email giao dịch (ví dụ Resend, Brevo, Amazon SES) **trên trang Supabase**, không đặt trong repo:

- Gửi được ít nhất 300 email mỗi ngày (một lớp 100 sinh viên, gửi lại vài lần).
- Xác minh tên miền gửi (SPF, DKIM) để email không vào thư rác. Chưa có tên miền thì dùng địa chỉ gửi thử của nhà cung cấp, chỉ gửi được tới email đã đăng ký trước.
- Không commit mật khẩu SMTP; chỉ dán ở trang Supabase.

## 2. Cấu hình trên trang Supabase

Làm cho từng dự án (dev, staging, release):

1. **Authentication → Emails → SMTP Settings:** bật Custom SMTP, điền host, cổng, tài khoản, mật khẩu, tên người gửi "Aquora", địa chỉ gửi (ví dụ `no-reply@<tên miền>`).
2. **Authentication → Rate Limits:** tăng giới hạn email mỗi giờ (ví dụ 100) sau khi bật SMTP riêng.
3. **Authentication → URL Configuration:** Site URL là địa chỉ web; Redirect URLs thêm `<địa chỉ web>/**`. Supabase chỉ nhận `redirectTo` có trong danh sách này, so khớp cả đường dẫn, nên chỉ có `<địa chỉ web>/` là chưa đủ. Các đường dẫn đang dùng:
   - `/activate/{token}`: email kích hoạt (API, mẫu Invite user và Magic link);
   - `/login`: xác minh email khi tự đăng ký và gửi lại (web, mẫu Confirm signup);
   - `/reset-password`: đặt lại mật khẩu (web, mẫu Reset password).
4. **Authentication → Emails → Templates** (mở được sau bước 1): dán bốn mẫu tiếng Việt dưới đây. Chưa dán thì Supabase dùng mẫu tiếng Anh mặc định; mẫu Invite user mặc định dẫn qua `{{ .ConfirmationURL }}` nên liên kết kích hoạt hết hạn theo OTP của Supabase (mặc định 24 giờ) thay vì 7 ngày.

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

**Invite user**, tiêu đề `Kích hoạt tài khoản Aquora của bạn`. Dùng `{{ .RedirectTo }}`, không dùng `{{ .ConfirmationURL }}`:

```html
<h2>Kích hoạt tài khoản Aquora</h2>
<p>Chào bạn,</p>
<p>
  Giảng viên hoặc tổ chức của bạn đã tạo tài khoản Aquora cho email này. Bấm nút
  dưới đây để đặt mật khẩu và vào lớp. Liên kết có hiệu lực 7 ngày.
</p>
<p><a href="{{ .RedirectTo }}">Kích hoạt tài khoản</a></p>
<p>Nếu bạn không biết lời mời này, hãy bỏ qua email.</p>
<p>Aquora</p>
```

**Magic link**, tiêu đề `Kích hoạt tài khoản Aquora của bạn` (Aquora không dùng magic link để đăng nhập; mẫu này chỉ gửi lại kích hoạt cho tài khoản cũ):

```html
<h2>Kích hoạt tài khoản Aquora</h2>
<p>Chào bạn,</p>
<p>
  Bấm nút dưới đây để đặt mật khẩu và vào lớp trên Aquora. Liên kết có hiệu lực
  7 ngày.
</p>
<p><a href="{{ .RedirectTo }}">Kích hoạt tài khoản</a></p>
<p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
<p>Aquora</p>
```

## 3. Kiểm tra

- Nhập một file vài sinh viên dùng hộp thư của nhóm có alias `+` (ví dụ `nhom+sv01@…`), không gửi thử tới email sinh viên thật. Mỗi địa chỉ nhận email "Kích hoạt tài khoản Aquora", mở liên kết vào được `/activate/…`, đặt mật khẩu rồi vào lớp (AC-35).
- Thêm vào lớp một tài khoản đã có: không có email, người đó thấy thông báo "Bạn được thêm vào lớp" trong ứng dụng.
- Gửi lại kích hoạt: nhận email mới, liên kết cũ hết dùng được.
- Không thấy email: xem **Authentication → Logs** trên Supabase và bảng gửi của nhà cung cấp SMTP; log Render ghi "Không gửi được email kích hoạt tới …" kèm lý do (không kèm token).
