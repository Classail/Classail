# Gửi email

Mọi email của Classail do **Supabase Auth** gửi theo mẫu cấu hình trên trang Supabase; API không tự gửi email và không có cấu hình SMTP (BRD v1.0 RB-95, chủ sản phẩm chốt 22/11/2026). Thông báo cho người đã có tài khoản hiện ở mục Thông báo trong ứng dụng.

| Việc                                                                                      | Kênh                                                      | Mẫu Supabase   |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------- |
| Xác minh email khi tự đăng ký                                                             | Supabase Auth (web gọi `signUp`)                          | Confirm signup |
| Đặt lại mật khẩu                                                                          | Supabase Auth (web gọi `resetPasswordForEmail`)           | Reset password |
| Kích hoạt tài khoản do giảng viên nhập hoặc được mời khi chưa có tài khoản                | API gọi Supabase Admin `inviteUserByEmail` (RB-56, RB-57) | Invite user    |
| Gửi lại kích hoạt cho tài khoản đã xác minh mà chưa kích hoạt (tài khoản tạo trước 22/11) | API gọi `signInWithOtp`                                   | Magic link     |
| Lời mời vào tổ chức cho người đã có tài khoản; "Bạn được thêm vào lớp"                    | Thông báo trong ứng dụng, không có email                  | Không          |
| Báo cáo quiz công khai vi phạm                                                            | Hàng chờ của quản trị nền tảng (F52), không có email      | Không          |

Mã nguồn: `SupabaseAdminService.sendActivationEmail` (`apps/api/src/infrastructure/supabase`), gọi từ `OrganizationsService.onInvitationCreated`. Liên kết kích hoạt là trang của web `/activate/{token}` (token của Classail, hạn 7 ngày, gửi lại tối đa 5 lần mỗi giờ). Supabase chỉ là nơi gửi: mẫu email dẫn thẳng tới `{{ .RedirectTo }}`, nên liên kết không phụ thuộc hạn OTP của Supabase. Tài khoản mới được tạo ở trạng thái chưa xác minh; kích hoạt xong (đặt mật khẩu) API mới đánh dấu đã xác minh.

Máy dev chưa nối Supabase (`SUPABASE_URL`, `SUPABASE_SECRET_KEY` trống): API ghi liên kết kích hoạt vào log để thử (trừ khi `NODE_ENV=production`).

## 1. SMTP riêng cho Supabase

SMTP mặc định của Supabase chỉ gửi vài email mỗi giờ, chỉ tới email của thành viên tổ chức Supabase, và không cho sửa mẫu email (trang **Emails → Templates** khoá cho tới khi bật SMTP riêng), nên không đủ kích hoạt cả lớp. Mỗi dự án Supabase dùng thật (staging, release) cấu hình SMTP của một nhà cung cấp email giao dịch (ví dụ Resend, Brevo, Amazon SES) **trên trang Supabase**, không đặt trong repo:

- Gửi được ít nhất 300 email mỗi ngày (một lớp 100 sinh viên, gửi lại vài lần).
- Xác minh tên miền gửi (SPF, DKIM) để email không vào thư rác. Chưa có tên miền thì dùng địa chỉ gửi thử của nhà cung cấp, chỉ gửi được tới email đã đăng ký trước.
- Không commit mật khẩu SMTP; chỉ dán ở trang Supabase.

## 1b. Bản ghi email trên Cloudflare

DNS của `classail.live` ở Cloudflare ([cloudflare.md](cloudflare.md)), nên mọi bản ghi email thêm ở Cloudflare → **DNS → Records**, để **DNS only**. Hiện trạng tra DNS ngày 24/12/2026 (F80, SCRUM-335):

| Tên                               | Bản ghi                                                    | Dùng cho                                             |
| --------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| `classail.live`                   | MX `route1`, `route2`, `route3.mx.cloudflare.net`; TXT SPF | Nhận thư qua Email Routing                           |
| `send.classail.live`              | MX, TXT SPF do Resend cấp                                  | Gửi thư qua Resend                                   |
| `resend._domainkey.classail.live` | TXT khoá DKIM do Resend cấp                                | Ký thư gửi qua Resend                                |
| `_dmarc.classail.live`            | TXT `v=DMARC1; p=none;`                                    | Chế độ theo dõi, chưa có `rua` nên chưa nhận báo cáo |

Quy tắc khi thêm hay sửa:

- **Gửi (SPF, DKIM):** nhà cung cấp SMTP đưa ra các bản ghi khi xác minh tên miền gửi. Chép đúng tên và giá trị. Nhiều nhà cung cấp dùng tên con riêng cho thư gửi đi (ví dụ `send.classail.live`) để không đụng bản ghi của tên gốc.
- **Một tên chỉ có một bản ghi SPF** (TXT bắt đầu bằng `v=spf1`). Hai dịch vụ cùng gửi hay nhận ở một tên thì gộp các `include:` vào một bản ghi; hai bản ghi SPF làm cả hai không hợp lệ.
- **DMARC:** TXT tên `_dmarc`, bắt đầu ở chế độ theo dõi `v=DMARC1; p=none; rua=mailto:<hộp thư của nhóm>`. Sau vài tuần thư gửi đều đạt SPF và DKIM thì nâng lên `p=quarantine`.
- **Nhận thư (Email Routing):** Cloudflare → **Email → Email Routing** tự thêm MX và SPF cho tên gốc, chuyển thư gửi tới địa chỉ như `hotro@classail.live` về hộp thư của nhóm. Dùng cho email hỗ trợ (`NEXT_PUBLIC_SUPPORT_EMAIL`). Địa chỉ `no-reply@classail.live` cũng có quy tắc chuyển tiếp: tài khoản Google giữ avatar người gửi nhận mã và cảnh báo bảo mật qua đây (mục 1c), không xoá quy tắc này.
- Kiểm tra: gửi một email kích hoạt tới hộp thư Gmail của nhóm, mở **Show original**, thấy `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`.

## 1c. Avatar người gửi

Resend và Supabase không có chỗ đặt avatar; trình đọc thư tự chọn ảnh. Với Gmail, Classail dùng một tài khoản Google miễn phí đăng ký bằng chính địa chỉ gửi `no-reply@classail.live`, ảnh đại diện là logo buồm bốn ô. Đã làm và thấy logo hiện trong Gmail ngày 24/12/2026.

Làm lại khi đổi địa chỉ gửi:

1. Cloudflare → **Email → Email Routing → Routing rules:** chuyển tiếp địa chỉ gửi về hộp thư của nhóm, xác nhận hộp thư đích, gửi thử một thư.
2. Mở `accounts.google.com/signup` trong cửa sổ ẩn danh, chọn **Use your existing email** (không tạo Gmail mới), nhập địa chỉ gửi và mã xác minh được chuyển tiếp về.
3. `myaccount.google.com` → **Personal info:** tải logo lên, ảnh PNG vuông 512 × 512, nền đặc `#0B5471`, chừa lề vì Gmail cắt tròn (xuất từ `apps/web/public/brand/logo-boat-round.svg`). Nếu có mục chọn người xem thì chọn **Anyone**.
4. Gửi một email mới tới Gmail khác để kiểm tra; ảnh có thể mất 1–2 ngày mới hiện.

Cần giữ:

- Bật xác minh 2 bước cho tài khoản này; mật khẩu và mã dự phòng lưu ở trình quản lý mật khẩu, không ghi vào repo. Thỉnh thoảng đăng nhập lại, vì Google có thể xoá tài khoản không hoạt động trong 2 năm.
- Gmail tìm ảnh theo đúng địa chỉ gửi, nên dự án Supabase nào gửi từ địa chỉ khác sẽ không có logo này.

Giới hạn: Google không cam kết ảnh luôn hiện, và cách này chủ yếu có tác dụng trên Gmail; Outlook, gồm email trường dùng Microsoft 365, có thể vẫn hiện chữ cái đầu. Cách chính thức là BIMI, chưa dùng vì Gmail đòi chứng chỉ trả phí (VMC cần nhãn hiệu đã đăng ký, CMC cần logo đã dùng công khai ít nhất 12 tháng) và DMARC phải ở `p=quarantine` hoặc `p=reject`.

## 2. Cấu hình trên trang Supabase

### 2a. Địa chỉ gửi theo môi trường

Staging dùng địa chỉ gửi riêng để nhìn hộp thư là phân biệt được thư thử với thư thật (chủ dự án chốt 24/12/2026):

| Mục trong SMTP Settings               | Production                | Staging                            |
| ------------------------------------- | ------------------------- | ---------------------------------- |
| Sender email                          | `no-reply@classail.live`  | `no-reply-staging@classail.live`   |
| Sender name                           | Classail                  | Classail Staging                   |
| Khoá API Resend (ô Password)          | Khoá riêng của production | Khoá riêng, tên `classail-staging` |
| Avatar trong Gmail                    | Logo buồm bốn ô (mục 1c)  | Chữ cái đầu, không gắn logo        |
| Tài khoản Google, quy tắc chuyển tiếp | Có, phải giữ              | Không cần                          |

- Resend xác minh theo tên miền, nên địa chỉ của staging không cần thêm bản ghi DNS. Khoá API chỉ cần quyền **Sending access** cho `classail.live`; tách khoá để thu hồi được một bên mà không ảnh hưởng bên kia.
- Hai môi trường dùng cùng tài khoản Resend thì chung hạn mức thư. Đặt Rate Limits của Supabase staging thấp (ví dụ 20 thư mỗi giờ) và không thử kích hoạt cả lớp trên staging, để production không hết lượt.
- Không gửi từ staging tới địa chỉ không có thật: thư bị trả lại nhiều làm giảm uy tín của `classail.live`, thư production dễ vào thư rác hơn.

### 2b. Các bước

Làm cho từng dự án (dev, staging, release):

1. **Authentication → Emails → SMTP Settings:** bật Custom SMTP, điền host, cổng, tài khoản, mật khẩu, tên người gửi "Classail", địa chỉ gửi theo bảng ở mục 2a.
2. **Authentication → Rate Limits:** tăng giới hạn email mỗi giờ (production ví dụ 100, staging ví dụ 20) sau khi bật SMTP riêng.
3. **Authentication → URL Configuration:** Site URL là địa chỉ web; Redirect URLs thêm `<địa chỉ web>/**`. Supabase chỉ nhận `redirectTo` có trong danh sách này, so khớp cả đường dẫn, nên chỉ có `<địa chỉ web>/` là chưa đủ. Các đường dẫn đang dùng:
   - `/activate/{token}`: email kích hoạt (API, mẫu Invite user và Magic link);
   - `/login`: xác minh email khi tự đăng ký và gửi lại (web, mẫu Confirm signup);
   - `/reset-password`: đặt lại mật khẩu (web, mẫu Reset password).
4. **Authentication → Emails → Templates** (mở được sau bước 1): dán bốn mẫu tiếng Việt dưới đây. Chưa dán thì Supabase dùng mẫu tiếng Anh mặc định; mẫu Invite user mặc định dẫn qua `{{ .ConfirmationURL }}` nên liên kết kích hoạt hết hạn theo OTP của Supabase (mặc định 24 giờ) thay vì 7 ngày.

Bốn mẫu theo giao diện biển (DESIGN.md v3.0) và theme "Sóng biển & cát trắng" (DESIGN.md §2b, chốt 01/12/2026): nền cát #F7EFDF, thẻ trắng viền cát 1,5px #E8D9BC và bóng cứng #EFE3CB (Outlook bỏ qua bóng, vẫn còn viền), đầu email 600 × 140 `{{ .SiteURL }}/email/header.png` (dải sóng cung tròn có logo buồm bốn ô 42px kèm chữ "Classail" màu kem (chấm i hình buồm) và thuyền gấp phẳng trôi, sóng ở đáy chuyển sang thân email trắng, DESIGN.md §2b; tệp `apps/web/public/email/header.png`, ảnh 2x 1200 × 280), nút xanh sóng viền mực, chân email trong thẻ ngăn bằng nét đứt #E8D9BC. Ảnh lấy theo Site URL của từng dự án nên cùng một mẫu dùng được cho dev, staging, release; Site URL phải là địa chỉ web đã deploy bản có tệp này. Email dựng bằng bảng và style viết thẳng trong thẻ để Gmail, Outlook hiển thị đúng; ảnh bị chặn thì vẫn đọc được chữ và nút.

Mẫu đổi sang theme cát trắng ngày 01/12/2026 (ảnh đầu 600 × 140). Ngày 09/12/2026 chỉ ảnh `header.png` đổi sang logo mới, vẫn 600 × 140, nên không phải dán lại mẫu: ảnh mới hiện khi web deploy bản có tệp này. Staging (`classail-staging`, ngày 01/12/2026) và dev (`classail-dev`, ngày 02/12/2026) đã dán đủ bốn mẫu này, kèm tiêu đề tiếng Việt; release chưa dán, vẫn dùng mẫu cũ (ảnh `height="120"`). Ảnh đầu lấy theo Site URL nên chỉ hiện khi Site URL là địa chỉ web đã deploy bản có ảnh mới; trong lúc web chưa deploy ảnh mới, trình email đọc CSS (`height: auto`) vẫn hiện đúng tỉ lệ ảnh cũ, Outlook bản máy tính kéo ảnh cũ cao thêm 20px. Site URL của dev đang là `http://localhost:3000`, nên email gửi từ dev tới hộp thư thật không tải được ảnh đầu (chỉ hiện chữ thay ảnh, chữ và nút vẫn đọc được).

Ngày 17/12/2026 sản phẩm đổi tên sang Classail: chữ trong bốn mẫu, tiêu đề email và tên người gửi đổi theo, ảnh `header.png` mang chữ Classail. Dự án nào đã dán mẫu cũ (dev, staging) phải dán lại bốn mẫu, sửa tiêu đề và đổi tên người gửi trong SMTP Settings; ảnh đầu tự đổi khi web deploy bản có tệp mới.

Mẫu Confirm signup và Reset password có cả mã `{{ .Token }}` (chữ to, ở trên) lẫn nút liên kết (bên dưới); mã là cách chính (SCRUM-230). Người dùng nhập mã ở trang Xác minh email hoặc bước hai của trang Quên mật khẩu; web gọi `verifyOtp` của Supabase Auth, luồng chi tiết ở [supabase.md](../backend/supabase.md) mục 10. Lý do: hộp thư trường (Microsoft 365) có thể mở trước liên kết dùng một lần để quét, làm liên kết hết hiệu lực trước khi người dùng bấm; người dùng hay đọc email trên điện thoại nhưng dùng Classail trên máy tính, liên kết đặt lại mật khẩu chỉ tạo phiên ở máy mở liên kết. Mã và liên kết trong cùng một email dùng chung một lần: dùng cái này thì cái kia hết hiệu lực.

Cấu hình đi kèm ở **Authentication → Sign In / Providers → Email**:

- **Email OTP Length:** `6`. Đổi số này thì đổi cả `EMAIL_OTP_LENGTH` trong `libs/shared/web-core/src/supabase.ts`.
- **Email OTP Expiration:** `3600` (1 giờ). Đây là một hạn chung cho mã và liên kết của mọi mẫu dùng OTP (Confirm signup, Reset password, Magic link), tối đa 86400 giây (24 giờ); Supabase không cho đặt hạn riêng từng loại. Chủ dự án chốt 01/12/2026 dùng 1 giờ cho cả xác minh và đặt lại, thay cho "xác minh 24 giờ, đặt lại 30 phút" (04/11/2026). Đổi hạn thì sửa câu "có hiệu lực …" trong hai mẫu cho khớp. Mẫu Invite user không bị ảnh hưởng vì dẫn tới `{{ .RedirectTo }}` có hạn 7 ngày của Classail.

**Confirm signup**, tiêu đề `Xác minh email Classail`:

```html
<table
  role="presentation"
  width="100%"
  cellpadding="0"
  cellspacing="0"
  style="background: #f7efdf; padding: 24px 0"
>
  <tr>
    <td align="center">
      <table
        role="presentation"
        width="600"
        cellpadding="0"
        cellspacing="0"
        style="max-width: 600px; width: 100%; background: #ffffff; border: 1.5px solid #e8d9bc; border-radius: 14px; box-shadow: 5px 5px 0 0 #efe3cb; overflow: hidden; font-family: 'Be Vietnam Pro', Arial, sans-serif; color: #043042"
      >
        <tr>
          <td>
            <img
              src="{{ .SiteURL }}/email/header.png"
              width="600"
              height="140"
              alt="Classail"
              style="display: block; width: 100%; height: auto; border: 0"
            />
          </td>
        </tr>
        <tr>
          <td
            style="padding: 8px 32px 32px; font-size: 15px; line-height: 22px"
          >
            <h1
              style="margin: 0 0 16px; font-size: 22px; line-height: 28px; font-weight: 700"
            >
              Xác minh email của bạn
            </h1>
            <p style="margin: 0 0 14px">Chào bạn,</p>
            <p style="margin: 0 0 14px">
              Bạn vừa đăng ký tài khoản Classail bằng email này. Nhập mã dưới
              đây ở trang Xác minh email của Classail để bắt đầu dùng Classail.
            </p>
            <p
              style="margin: 0 0 8px; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Mã xác minh
            </p>
            <p style="margin: 0 0 22px">
              <span
                style="display: inline-block; padding: 12px 20px; background: #c2daea; color: #043042; border: 2px solid #043042; border-radius: 12px; font-family: 'Courier New', Courier, monospace; font-size: 32px; line-height: 40px; font-weight: 700; letter-spacing: 8px"
                >{{ .Token }}</span
              >
            </p>
            <p style="margin: 0 0 14px">
              Hoặc bấm nút dưới đây. Mã và nút dùng được một lần, có hiệu lực 1
              giờ.
            </p>
            <p style="margin: 22px 0">
              <a
                href="{{ .ConfirmationURL }}"
                style="display: inline-block; padding: 12px 22px; background: #40c2fb; color: #043042; font-weight: 700; text-decoration: none; border: 2px solid #043042; border-bottom-width: 5px; border-radius: 12px"
                >Xác minh email</a
              >
            </p>
            <p
              style="margin: 0 0 6px; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nếu bạn không đăng ký, hãy bỏ qua email này.
            </p>
            <p
              style="margin: 0; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nút không bấm được thì mở liên kết:
              <a href="{{ .ConfirmationURL }}" style="color: #0b5471"
                >{{ .ConfirmationURL }}</a
              >
            </p>
          </td>
        </tr>
        <tr>
          <td
            style="padding: 14px 32px; border-top: 1px dashed #e8d9bc; font-size: 12px; line-height: 18px; color: #565a61"
          >
            Classail · Quiz cho lớp học
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

**Reset password**, tiêu đề `Đặt lại mật khẩu Classail`:

```html
<table
  role="presentation"
  width="100%"
  cellpadding="0"
  cellspacing="0"
  style="background: #f7efdf; padding: 24px 0"
>
  <tr>
    <td align="center">
      <table
        role="presentation"
        width="600"
        cellpadding="0"
        cellspacing="0"
        style="max-width: 600px; width: 100%; background: #ffffff; border: 1.5px solid #e8d9bc; border-radius: 14px; box-shadow: 5px 5px 0 0 #efe3cb; overflow: hidden; font-family: 'Be Vietnam Pro', Arial, sans-serif; color: #043042"
      >
        <tr>
          <td>
            <img
              src="{{ .SiteURL }}/email/header.png"
              width="600"
              height="140"
              alt="Classail"
              style="display: block; width: 100%; height: auto; border: 0"
            />
          </td>
        </tr>
        <tr>
          <td
            style="padding: 8px 32px 32px; font-size: 15px; line-height: 22px"
          >
            <h1
              style="margin: 0 0 16px; font-size: 22px; line-height: 28px; font-weight: 700"
            >
              Đặt lại mật khẩu
            </h1>
            <p style="margin: 0 0 14px">Chào bạn,</p>
            <p style="margin: 0 0 14px">
              Có yêu cầu đặt lại mật khẩu cho tài khoản Classail của bạn. Nhập
              mã dưới đây ở trang Quên mật khẩu của Classail để đặt mật khẩu
              mới.
            </p>
            <p
              style="margin: 0 0 8px; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Mã đặt lại mật khẩu
            </p>
            <p style="margin: 0 0 22px">
              <span
                style="display: inline-block; padding: 12px 20px; background: #c2daea; color: #043042; border: 2px solid #043042; border-radius: 12px; font-family: 'Courier New', Courier, monospace; font-size: 32px; line-height: 40px; font-weight: 700; letter-spacing: 8px"
                >{{ .Token }}</span
              >
            </p>
            <p style="margin: 0 0 14px">
              Hoặc bấm nút dưới đây trên máy bạn đang dùng Classail. Mã và nút
              dùng được một lần, có hiệu lực 1 giờ.
            </p>
            <p style="margin: 22px 0">
              <a
                href="{{ .ConfirmationURL }}"
                style="display: inline-block; padding: 12px 22px; background: #40c2fb; color: #043042; font-weight: 700; text-decoration: none; border: 2px solid #043042; border-bottom-width: 5px; border-radius: 12px"
                >Đặt mật khẩu mới</a
              >
            </p>
            <p
              style="margin: 0 0 6px; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu hiện tại
              không đổi.
            </p>
            <p
              style="margin: 0; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nút không bấm được thì mở liên kết:
              <a href="{{ .ConfirmationURL }}" style="color: #0b5471"
                >{{ .ConfirmationURL }}</a
              >
            </p>
          </td>
        </tr>
        <tr>
          <td
            style="padding: 14px 32px; border-top: 1px dashed #e8d9bc; font-size: 12px; line-height: 18px; color: #565a61"
          >
            Classail · Quiz cho lớp học
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

**Invite user**, tiêu đề `Kích hoạt tài khoản Classail của bạn`. Dùng `{{ .RedirectTo }}`, không dùng `{{ .ConfirmationURL }}`:

```html
<table
  role="presentation"
  width="100%"
  cellpadding="0"
  cellspacing="0"
  style="background: #f7efdf; padding: 24px 0"
>
  <tr>
    <td align="center">
      <table
        role="presentation"
        width="600"
        cellpadding="0"
        cellspacing="0"
        style="max-width: 600px; width: 100%; background: #ffffff; border: 1.5px solid #e8d9bc; border-radius: 14px; box-shadow: 5px 5px 0 0 #efe3cb; overflow: hidden; font-family: 'Be Vietnam Pro', Arial, sans-serif; color: #043042"
      >
        <tr>
          <td>
            <img
              src="{{ .SiteURL }}/email/header.png"
              width="600"
              height="140"
              alt="Classail"
              style="display: block; width: 100%; height: auto; border: 0"
            />
          </td>
        </tr>
        <tr>
          <td
            style="padding: 8px 32px 32px; font-size: 15px; line-height: 22px"
          >
            <h1
              style="margin: 0 0 16px; font-size: 22px; line-height: 28px; font-weight: 700"
            >
              Kích hoạt tài khoản Classail
            </h1>
            <p style="margin: 0 0 14px">Chào bạn,</p>
            <p style="margin: 0 0 14px">
              Giảng viên hoặc tổ chức của bạn đã tạo tài khoản Classail cho
              email này. Bấm nút dưới đây để đặt mật khẩu và vào lớp. Liên kết
              có hiệu lực 7 ngày.
            </p>
            <p style="margin: 22px 0">
              <a
                href="{{ .RedirectTo }}"
                style="display: inline-block; padding: 12px 22px; background: #40c2fb; color: #043042; font-weight: 700; text-decoration: none; border: 2px solid #043042; border-bottom-width: 5px; border-radius: 12px"
                >Kích hoạt tài khoản</a
              >
            </p>
            <p
              style="margin: 0 0 6px; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nếu bạn không biết lời mời này, hãy bỏ qua email.
            </p>
            <p
              style="margin: 0; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nút không bấm được thì mở liên kết:
              <a href="{{ .RedirectTo }}" style="color: #0b5471"
                >{{ .RedirectTo }}</a
              >
            </p>
          </td>
        </tr>
        <tr>
          <td
            style="padding: 14px 32px; border-top: 1px dashed #e8d9bc; font-size: 12px; line-height: 18px; color: #565a61"
          >
            Classail · Quiz cho lớp học
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

**Magic link**, tiêu đề `Kích hoạt tài khoản Classail của bạn` (Classail không dùng magic link để đăng nhập; mẫu này chỉ gửi lại kích hoạt cho tài khoản cũ):

```html
<table
  role="presentation"
  width="100%"
  cellpadding="0"
  cellspacing="0"
  style="background: #f7efdf; padding: 24px 0"
>
  <tr>
    <td align="center">
      <table
        role="presentation"
        width="600"
        cellpadding="0"
        cellspacing="0"
        style="max-width: 600px; width: 100%; background: #ffffff; border: 1.5px solid #e8d9bc; border-radius: 14px; box-shadow: 5px 5px 0 0 #efe3cb; overflow: hidden; font-family: 'Be Vietnam Pro', Arial, sans-serif; color: #043042"
      >
        <tr>
          <td>
            <img
              src="{{ .SiteURL }}/email/header.png"
              width="600"
              height="140"
              alt="Classail"
              style="display: block; width: 100%; height: auto; border: 0"
            />
          </td>
        </tr>
        <tr>
          <td
            style="padding: 8px 32px 32px; font-size: 15px; line-height: 22px"
          >
            <h1
              style="margin: 0 0 16px; font-size: 22px; line-height: 28px; font-weight: 700"
            >
              Kích hoạt tài khoản Classail
            </h1>
            <p style="margin: 0 0 14px">Chào bạn,</p>
            <p style="margin: 0 0 14px">
              Bấm nút dưới đây để đặt mật khẩu và vào lớp trên Classail. Liên
              kết có hiệu lực 7 ngày.
            </p>
            <p style="margin: 22px 0">
              <a
                href="{{ .RedirectTo }}"
                style="display: inline-block; padding: 12px 22px; background: #40c2fb; color: #043042; font-weight: 700; text-decoration: none; border: 2px solid #043042; border-bottom-width: 5px; border-radius: 12px"
                >Kích hoạt tài khoản</a
              >
            </p>
            <p
              style="margin: 0 0 6px; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nếu bạn không yêu cầu, hãy bỏ qua email này.
            </p>
            <p
              style="margin: 0; font-size: 13px; line-height: 20px; color: #565a61"
            >
              Nút không bấm được thì mở liên kết:
              <a href="{{ .RedirectTo }}" style="color: #0b5471"
                >{{ .RedirectTo }}</a
              >
            </p>
          </td>
        </tr>
        <tr>
          <td
            style="padding: 14px 32px; border-top: 1px dashed #e8d9bc; font-size: 12px; line-height: 18px; color: #565a61"
          >
            Classail · Quiz cho lớp học
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

## 3. Kiểm tra

- Nhập một file vài sinh viên dùng hộp thư của nhóm có alias `+` (ví dụ `nhom+sv01@…`), không gửi thử tới email sinh viên thật. Mỗi địa chỉ nhận email "Kích hoạt tài khoản Classail", mở liên kết vào được `/activate/…`, đặt mật khẩu rồi vào lớp (AC-35).
- Thêm vào lớp một tài khoản đã có: không có email, người đó thấy thông báo "Bạn được thêm vào lớp" trong ứng dụng.
- Gửi lại kích hoạt: nhận email mới, liên kết cũ hết dùng được.
- Đăng ký bằng hộp thư của nhóm: email "Xác minh email Classail" có mã 6 số và nút. Nhập mã ở trang Xác minh email thì vào thẳng app; với một tài khoản khác, bấm nút thì mở trang đăng nhập và đăng nhập được.
- Quên mật khẩu: email "Đặt lại mật khẩu Classail" có mã và nút. Nhập mã thì sang trang đặt mật khẩu mới, đổi xong đăng nhập bằng mật khẩu mới được; nhập mã sai hoặc đã dùng thì trang báo mã không đúng hoặc đã hết hạn.
- Không thấy email: xem **Authentication → Logs** trên Supabase và bảng gửi của nhà cung cấp SMTP; log Render ghi "Không gửi được email kích hoạt tới …" kèm lý do (không kèm token).
