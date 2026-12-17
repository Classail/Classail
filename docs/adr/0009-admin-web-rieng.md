# ADR-0009: Quản trị nền tảng tách thành frontend riêng `apps/admin`

- Ngày: 05/12/2026; sửa 07/12/2026 (chủ dự án thu hẹp phạm vi: chỉ tách quản trị nền tảng, quản trị tổ chức ở lại web)
- Trạng thái: **đề xuất** (chốt hướng trong buổi họp với giảng viên hướng dẫn 05/12/2026; chờ duyệt cùng PR dựng khung `apps/admin`)
- Căn cứ: BRD v1.0 BR-32, RB-114, RB-98 (quản trị nền tảng), RB-99, RB-67, RB-68, RB-69, RB-43 (cổng quản trị tổ chức, giữ ở web); ADR-0001 (monorepo Nx), ADR-0002 (mọi kiểm tra quyền ở NestJS)
- Tài liệu đi kèm: `docs/staging.md`, `docs/production.md`, `docs/operations/runbook.md` mục 8.2 (Turnstile)
- Task Jira: SCRUM-277 (ưu tiên P1, làm trên nhánh riêng, không chặn bản phát hành v1.0 ngày 25/12/2026)

## Bối cảnh

Hiện mọi màn hình nằm chung trong `apps/web`:

- Cổng quản trị tổ chức: `(app)/org/members`, `(app)/org/invite` (A-02, A-03), bọc bởi `RequireMode mode="admin"` (`apps/web/src/components/Guards.tsx`); màn ở `apps/web/src/screens/admin/`. Đăng ký tổ chức `(public)/org/new` (A-01) do tài khoản chưa thuộc tổ chức nào dùng.
- Quản trị nền tảng: `(app)/platform` (hàng chờ duyệt, báo cáo), `(app)/platform/quizzes/[quizId]`, `(app)/platform/audit`; màn ở `apps/web/src/screens/platform/`. Web chỉ kiểm cần đăng nhập, API chặn người không có cờ `isPlatformAdmin`.

Có hai loại quản trị. Quản trị tổ chức là người của trường: quản lý thành viên, lời mời trong tổ chức của mình, làm việc cùng chỗ với giảng viên và người học (RB-43). Quản trị nền tảng là đội vận hành Classail (RB-98): duyệt quiz công khai, xử lý báo cáo, xem nhật ký trên toàn hệ thống. Nhóm thứ hai không phải người dùng của trường: để màn của họ chung app nghĩa là thanh bên, khung, gói JavaScript của web mang theo lối vào mà người dùng thường không bao giờ dùng, và mỗi lần sửa màn vận hành dễ đụng tệp dùng chung của web. Buổi họp 05/12/2026 với giảng viên hướng dẫn chốt tách trang quản trị thành ứng dụng riêng, làm ở mức P1, không được làm chậm bản v1.0. Ngày 07/12/2026 chủ dự án chốt chỉ tách quản trị nền tảng; cổng quản trị tổ chức ở lại web.

Ràng buộc:

- Mọi quy tắc nghiệp vụ và kiểm tra quyền vẫn ở NestJS (ADR-0002); frontend mới không thêm Route Handlers, Server Actions hay đọc database.
- Cùng một dự án Supabase và cùng API cho cả hai frontend; không có loại tài khoản hay cơ chế xác thực riêng (trang quản trị có màn đăng nhập riêng nhưng dùng cùng tài khoản Supabase).
- Nhóm nhỏ, lịch v1.0 kín: chi phí dựng thêm app phải thấp, dùng lại được thành phần giao diện đang có.
- Hạ tầng: web trên Vercel (staging `aquora-dev.vercel.app`, production project `classail-web-prod`), API trên Render có CORS theo `WEB_ORIGIN` (danh sách cách nhau bằng dấu phẩy, `apps/api/src/config/env.validation.ts`, `main.ts` dùng cho cả REST và Socket.IO).

## Các phương án

| Phương án                                                       | Ưu                                                                                                                                                               | Nhược                                                                                                                                                               |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ trong `apps/web`, chặn bằng guard theo vai trò (hiện trạng) | Không tốn công; một lần deploy, một bộ cấu hình                                                                                                                  | Màn quản trị và màn người học dính nhau: shell, route, gói JS chung; thay đổi quản trị dễ xung đột với PR của web; khó giới hạn riêng (tên miền, CSP, theo dõi lỗi) |
| **Ứng dụng Next.js riêng `apps/admin` trong cùng monorepo Nx**  | Ranh giới rõ theo người dùng; deploy, tên miền, biến môi trường riêng; dùng chung contracts và thư viện giao diện qua lib Nx; `nx affected` chỉ build app bị đổi | Thêm một project Vercel mỗi môi trường; thêm origin ở Render, Supabase, Turnstile; phải tách mã dùng chung ra lib                                                   |
| Repo riêng cho trang quản trị                                   | Tách hẳn quyền truy cập mã, CI riêng                                                                                                                             | Không dùng chung `@classail/contracts` và giao diện trực tiếp (phải phát hành gói); hai nơi cấu hình CI, quy tắc agent, hook; không đáng với quy mô đồ án           |

## Quyết định

### 1. Phạm vi

`apps/admin`: Next.js App Router, cùng stack với `apps/web` (React, Tailwind 4, thành phần kiểu shadcn, Be Vietnam Pro, Sáng/Tối, Việt/Anh). Chỉ là lớp giao diện gọi API NestJS như web.

| Chuyển sang `apps/admin`                                                                                                    | Ở lại `apps/web`                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quản trị nền tảng: hàng chờ duyệt, báo cáo vi phạm, xem quiz, duyệt hay từ chối, ẩn và bỏ ẩn, nhật ký (RB-98, RB-68, RB-69) | Mọi màn người học, giảng viên, chủ quiz, live, trang công khai                                                                                           |
|                                                                                                                             | Cổng quản trị tổ chức: thành viên, lời mời, vai trò (A-02, A-03, RB-43), đăng ký tổ chức (A-01), nhận lời mời và kích hoạt tài khoản, như trước khi tách |

Web không có lối vào trang quản trị: không có mục ở thanh bên hay menu tài khoản, không liên kết, không chuyển hướng, không biết địa chỉ trang quản trị. Đội vận hành mở thẳng địa chỉ trang quản trị. Đường dẫn `/platform/...` cũ trên web trả 404.

### 2. Tên miền

| Môi trường | Địa chỉ                                                                                                     | Vercel                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Staging    | đề xuất `https://aquora-admin-dev.vercel.app`                                                               | project riêng, Root Directory `apps/admin`, tự deploy khi `main` đổi |
| Production | tên miền con `admin.<tên miền riêng>` nếu có tên miền riêng; chưa có thì địa chỉ `*.vercel.app` của project | project riêng (như `classail-web-prod`), build nhánh `release`       |

Mỗi khi thêm hay đổi địa chỉ trang quản trị, cùng lúc:

- Render: thêm origin vào `WEB_ORIGIN` (ví dụ `https://aquora-dev.vercel.app,https://aquora-admin-dev.vercel.app`). API đã tách danh sách bằng dấu phẩy cho cả CORS REST và Socket.IO, không cần sửa mã.
- Supabase → Authentication → URL Configuration: thêm `https://<địa chỉ admin>/**` vào Redirect URLs (Site URL vẫn là web).
- Cloudflare Turnstile: thêm hostname của trang quản trị vào widget của môi trường đó (runbook mục 8.2), đặt `NEXT_PUBLIC_TURNSTILE_SITE_KEY` cho project admin.

### 3. Đăng nhập và phân quyền

- Trang quản trị có màn đăng nhập riêng (`/login`: email, mật khẩu, CAPTCHA), cùng dự án Supabase, cùng API. Phiên Supabase lưu theo origin, nên đã đăng nhập ở web vẫn phải đăng nhập ở đây; không chia sẻ phiên giữa hai tên miền. Quên mật khẩu và điều khoản dẫn sang trang của web.
- Phân quyền ở API giữ nguyên: endpoint `platform` kiểm cờ quản trị nền tảng. Trang quản trị chỉ dùng `GET /me` (`isPlatformAdmin`) để chọn màn hiện, không thay cho kiểm tra ở máy chủ.
- Chỉ tài khoản có cờ quản trị nền tảng dùng được trang quản trị. Tài khoản khác, kể cả quản trị tổ chức, đăng nhập được nhưng thấy trang "Không có quyền" kèm nút đổi tài khoản, không bị chuyển hướng im lặng. Quản trị nền tảng vẫn là tài khoản thường (RB-98): ở web họ dùng các vai trò khác của mình, không thấy lối vào quản trị nền tảng.
- Đăng xuất ở trang nào chỉ có hiệu lực ở origin đó.

### 4. Mã dùng chung

- Lib Nx dùng chung cho cả hai app (đã làm ở SCRUM-277: `libs/shared/web-core` cho API client, phiên, Supabase Auth, i18n, điều hướng; `libs/shared/ui` cho thành phần và token giao diện). Đề xuất ban đầu: thành phần giao diện (thành phần shadcn, `src/ui`), token giao diện (`styles/tokens.css`), khung i18n (`lib/i18n/core`), API client có kiểu (`lib/api.ts`) và client Supabase Auth. Tên, số lượng lib (một hay hai, ví dụ giao diện tách khỏi API client) chốt ở SCRUM-277. Chuỗi dịch của màn nào ở app đó.
- `@classail/contracts` giữ nguyên; không đổi request, response hay endpoint vì ADR này.
- SCRUM-277 dựng app và lib bằng generator của Nx (dùng skill `nx-generate`, `@nx/next` cho app, `@nx/js` hay `@nx/react` cho lib), không chép tay cấu hình.

### 5. Cách chuyển

1. Dựng `libs/shared/web-core`, `libs/shared/ui`; web đổi import sang lib, không đổi hành vi (PR riêng, merge trước).
2. Dựng `apps/admin`, chuyển cả ba màn quản trị nền tảng trong một PR và xoá chúng khỏi web cùng lúc, kèm bỏ lối vào ở thanh bên và menu tài khoản của web. Không chuyển dần từng màn và không giữ chuyển hướng: web không cần biết địa chỉ trang quản trị, nên merge không làm hỏng bản web đang chạy.
3. Sau khi merge, chủ dự án dựng project Vercel cho trang quản trị (mục 2). Trong lúc chưa dựng, đội vận hành chưa có màn duyệt quiz trên staging; API và dữ liệu không đổi.

Bản v1.0 (25/12/2026) phát hành được ở bất kỳ bước nào.

## Hệ quả

- Thêm project Nx `apps/admin`, ít nhất một lib dùng chung; CI (`nx affected -t lint test typecheck build`) tự gồm project mới.
- Thêm hai project Vercel (staging, production) và các biến môi trường như web (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, Sentry); trang quản trị thêm `NEXT_PUBLIC_WEB_URL` (liên kết quên mật khẩu, điều khoản sang web); web không thêm biến nào. `docs/staging.md`, `docs/production.md`, `docs/onboarding.md` và `AGENTS.md` (danh sách app) cập nhật trong PR của SCRUM-277.
- API không đổi mã; chỉ đổi cấu hình `WEB_ORIGIN`.

Rủi ro:

| Rủi ro                                                                                                             | Cách giảm                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Xung đột với PR khác đang sửa tệp dùng chung của web (`ui`, `lib/api.ts`, i18n, shell) khi tách ra lib             | Tách lib trong một PR riêng, ngắn, merge sớm; chuyển màn sau; tránh trùng thời điểm với các PR lớn trước 25/12 |
| Hai bộ cấu hình deploy dễ lệch (biến môi trường, origin, Redirect URLs, hostname Turnstile)                        | Bảng việc khi thêm địa chỉ ở mục 2; kiểm CORS bằng lệnh `curl` preflight ở `docs/staging.md` cho cả hai origin |
| CSP, cookie: phiên Supabase theo origin, Turnstile và Sentry cần nằm trong chính sách nội dung nếu sau này bật CSP | Đặt CSP riêng cho từng app khi bật; không dựa vào cookie dùng chung giữa tên miền                              |

## Việc còn lại (SCRUM-277)

- Đã xong: lib dùng chung (`web-core`, `ui`); A-01, lời mời, kích hoạt ở lại web cùng cổng quản trị tổ chức.
- Chủ dự án tạo project Vercel staging, thêm origin vào `WEB_ORIGIN`, Redirect URLs, hostname Turnstile; ghi địa chỉ thật vào `docs/staging.md`.
- Sau khi staging chạy ổn: tạo project production, rồi đổi trạng thái ADR này sang chấp nhận.
