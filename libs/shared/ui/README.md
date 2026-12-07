# @aquora/ui

Thành phần giao diện dùng chung cho `apps/web` và `apps/admin` (ADR-0009): nút, ô nhập, huy hiệu vai trò, thẻ, hộp
thoại, thông báo, hình minh hoạ, logo, chọn ngôn ngữ và chủ đề, CAPTCHA Turnstile. Thiết kế theo `DESIGN.md`.

| Import                       | Nội dung                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `@aquora/ui`                 | mọi thành phần (`src/index.ts`)                                               |
| `@aquora/ui/turnstile`       | `useCaptcha`, `captchaEnabled`, `captchaPending`                              |
| `@aquora/ui/styles/base.css` | token, kiểu thành phần, tên màu Tailwind; app nạp sau `@import 'tailwindcss'` |

Chữ của thành phần ở `@aquora/web-core/i18n/messages/a-ui`. Test: `pnpm nx test ui`.
