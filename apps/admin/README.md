# @classail/admin

Trang quản trị của Classail, tách khỏi `apps/web` (SCRUM-277). Next.js App Router như web, chỉ là lớp giao diện: mọi quy tắc và kiểm tra quyền nằm ở API NestJS, trang này không có Route Handlers hay Server Actions và không đọc ghi database.

Chỉ dành cho đội vận hành Classail (Quản trị nền tảng, RB-98): tài khoản có cờ quản trị nền tảng trong `/me`.

| Trang                        | Việc                                               |
| ---------------------------- | -------------------------------------------------- |
| `/platform`                  | hàng chờ duyệt, báo cáo quiz và nhóm (F52, RB-148) |
| `/platform/quizzes/[quizId]` | xem, quyết định một quiz                           |
| `/platform/groups/[groupId]` | xem, ẩn, bỏ ẩn một nhóm bị báo cáo (RB-148)        |
| `/platform/audit`            | nhật ký thao tác (RB-69)                           |

Trang có đăng nhập riêng (`/login`). Tài khoản khác, kể cả Quản trị tổ chức, đăng nhập được nhưng thấy trang giải thích kèm nút đổi tài khoản, không bị chuyển hướng im lặng. Quản trị tổ chức (thành viên, lời mời, đăng ký tổ chức), nhận lời mời và kích hoạt tài khoản vẫn ở web. Web không có liên kết hay chuyển hướng nào sang trang này: đội vận hành mở thẳng địa chỉ trang quản trị.

```bash
pnpm nx dev @classail/admin        # http://localhost:3001
pnpm nx build @classail/admin
pnpm nx typecheck @classail/admin
pnpm nx lint @classail/admin
pnpm nx test @classail/admin
pnpm nx run @classail/admin:check-i18n
```

## Chạy trên máy

1. `cp apps/admin/.env.example apps/admin/.env.local`, điền cùng giá trị API và Supabase như `apps/web/.env.local`.
2. API phải cho phép địa chỉ này: `WEB_ORIGIN=http://localhost:3000,http://localhost:3001` trong `apps/api/.env` (địa chỉ đầu là web, dùng cho liên kết trong email).

Phiên Supabase lưu theo địa chỉ (origin), nên đã đăng nhập ở web vẫn phải đăng nhập lại ở đây. Chế độ dev không có Supabase (`NEXT_PUBLIC_AUTH_DEV_BYPASS=true`) hiện hai tài khoản mẫu: quản trị nền tảng, và quản trị tổ chức HCMUS để thử trang không có quyền.

## Cấu trúc

```
src/
  app/
    login/            đăng nhập (email, mật khẩu, CAPTCHA); quên mật khẩu sang web
    (admin)/          layout bọc RequireAuth và RequirePlatformAdmin; page.tsx sang /platform
      platform/       trang chính, audit/, quizzes/[quizId]/, groups/[groupId]/
  components/         AdminShell (thanh bên Nền tảng), Guards, NoAccess, CenterFrame, Providers
  lib/access.ts       isPlatformAdmin
  messages/           chữ riêng của trang quản trị (vi, en)
  screens/            Login, platform/ (hàng chờ, xem quiz, xem nhóm, nhật ký)
  routes.ts           đường dẫn trong trang (P) và liên kết sang web (WEB, NEXT_PUBLIC_WEB_URL)
  styles/globals.css  Tailwind và @classail/ui/styles/base.css
```

Thành phần giao diện lấy từ `@classail/ui`, gọi API, phiên, i18n, điều hướng lấy từ `@classail/web-core`, giống web. Quy tắc viết màn hình (trạng thái rỗng, tải, lỗi; không viết chữ cứng; điều hướng qua `@classail/web-core/router`) như `apps/web/README.md`.

## Deploy

Project Vercel riêng, **Root Directory** `apps/admin`: staging theo `docs/staging.md` mục 1.4b, production theo `docs/production.md` mục 1.4b. Sau khi có địa chỉ, thêm vào `WEB_ORIGIN` của API, thêm Redirect URLs trên Supabase và hostname trên widget Turnstile. Project web không cần biết địa chỉ này.
