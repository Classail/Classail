# @classail/ui

Thành phần giao diện dùng chung cho `apps/web` và `apps/admin` (ADR-0009): nút, ô nhập, huy hiệu vai trò, thẻ, hộp
thoại, menu, tab, thông báo, hình minh hoạ, logo, chọn ngôn ngữ và chủ đề, CAPTCHA Turnstile. Thiết kế theo `DESIGN.md`.

| Import                         | Nội dung                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `@classail/ui`                 | mọi thành phần (`src/index.ts`)                                               |
| `@classail/ui/turnstile`       | `useCaptcha`, `captchaEnabled`, `captchaPending`                              |
| `@classail/ui/styles/base.css` | token, kiểu thành phần, tên màu Tailwind; app nạp sau `@import 'tailwindcss'` |

Menu, tab và các component tương tác phức tạp dựng trên `react-aria-components` (ADR-0011): thư viện lo bàn phím,
focus, ARIA; hình là class của `clay.css`. Màn hình không import thẳng thư viện. `AriaProvider` (gắn trong `Providers`
của web và trang quản trị) đặt ngôn ngữ cho React Aria và cấp chuỗi dựng sẵn từ
`@classail/web-core/i18n/messages/a-aria`; dùng thêm component cần chuỗi thì thêm nhóm ở đó và tên gói trong
`ARIA_PACKAGES`.

Chữ của thành phần ở `@classail/web-core/i18n/messages/a-ui`. Test: `pnpm nx test ui`.
