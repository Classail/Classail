# @aquora/ui

Thành phần giao diện dùng chung cho các frontend Next.js (hiện là `apps/web`; trang quản trị tách riêng sẽ dùng lại): nút, ô nhập, huy hiệu vai trò, thẻ, hộp
thoại, thông báo, hình minh hoạ, logo, chọn ngôn ngữ và chủ đề, CAPTCHA Turnstile. Thiết kế theo `DESIGN.md`.

| Import                       | Nội dung                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `@aquora/ui`                 | mọi thành phần (`src/index.ts`)                                               |
| `@aquora/ui/turnstile`       | `useCaptcha`, `captchaEnabled`, `captchaPending`                              |
| `@aquora/ui/styles/base.css` | token, kiểu thành phần, tên màu Tailwind; app nạp sau `@import 'tailwindcss'` |

Chữ của thành phần ở `@aquora/web-core/i18n/messages/a-ui`. Test: `pnpm nx test ui`.
