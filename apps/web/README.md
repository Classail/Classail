# @classail/web

Frontend của Classail: **Next.js (App Router)**, React 19, Tailwind 4, Zustand, Lucide, dựng từ canvas Design v2 (`DESIGN.md`). Mọi màn đọc và ghi qua API NestJS (`apps/api`) ở `NEXT_PUBLIC_API_URL`; đăng nhập dùng Supabase Auth (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), hồ sơ và quyền lấy từ `GET /me`. Next.js chỉ làm lớp giao diện: không dùng Route Handlers hay Server Actions cho nghiệp vụ, không đọc ghi database (`docs/adr/0001-stack-do-an.md`).

```bash
pnpm nx dev @classail/web          # http://localhost:3000
pnpm nx build @classail/web
pnpm nx start @classail/web        # chạy bản đã build
pnpm nx typecheck @classail/web
pnpm nx lint @classail/web
```

## Cấu trúc

Thành phần giao diện (Button, Form, Card, Dialog, Toast, logo, hình vẽ tay, chuyển ngôn ngữ và chủ đề) ở `@classail/ui` (`libs/shared/ui`); gọi API, phiên, Supabase Auth, i18n và điều hướng ở `@classail/web-core` (`libs/shared/web-core`). Trang quản trị tách riêng sẽ dùng lại hai thư viện này.

```
src/
  app/            Next.js App Router: chỉ chứa layout và page.tsx (mỗi page.tsx import một màn hình)
    (public)/     trang công khai: / · /join · /room/[sid] · /login · /register · /emails/[id] · /activate/[token] …
    (app)/        trang cần đăng nhập (layout.tsx bọc RequireAuth): /account · /notifications · /invitations/[memberId]
      quizzes/    quiz của tôi, soạn, xuất bản, mở live (/quizzes/[quizId]…), RequireRegularAccount: mọi tài khoản thường
      activities/ Hoạt động: Tôi tổ chức, Tôi tham gia (?tab=joined), báo cáo (/activities/[id]/report), RequireRegularAccount; host/ cũng vậy
      groups/     Nhóm: nhóm mình quản lý và tham gia, tạo nhóm (/groups, /groups/new), RequireRegularAccount
      teacher/    môn học, bài giao, phòng thi (/teacher/subjects, /teacher/assignments…), RequireRegularAccount
      learn/      bài được giao, làm bài, kết quả, điểm (/learn, /learn/assignments/[aid]…), RequireRegularAccount
      org/        Quản trị tổ chức (/org/members, /org/invite: RequireOrgAdmin; /org/new: đăng ký tổ chức, ẩn sau cờ NEXT_PUBLIC_ORGANIZATIONS)
    layout.tsx    font Be Vietnam Pro và Bricolage Grotesque (Fontsource, đóng gói cục bộ), metadata, Providers; icon.svg, apple-icon.png, opengraph-image.png
    not-found.tsx 404 (C-06)
    robots.ts, sitemap.ts   chỉ production cho máy tìm kiếm vào trang công khai (lib/siteMetadata.ts)
  screens/        màn hình theo nhóm: common · groups · teacher · live (host + khách + live lớp) · learner · admin
  shells/         khung trang: PageShell (đầu trang năm tab, mọi trang của tài khoản thường), LearnerShell (làm bài, lời mời), OrgShell (quản trị tổ chức, có thanh bên), GuestShell, HostShell, PublicShell
  components/     Providers (gắn trình duyệt, tải phiên, Toaster), Guards (RequireAuth, RequireRegularAccount, RequireOrgAdmin)
  lib/            gradebook, features (cờ tính năng), i18n/messages của riêng web, sound/ (bộ phát âm thanh quiz live); gọi API, phiên, Supabase, i18n, điều hướng nằm ở @classail/web-core
  mock/           bản đặc tả hành vi cũ (store, scoring) để đối chiếu và vài hàm tiện ích (useIsMobile, fmtClock); màn hình không đọc dữ liệu từ đây nữa
  routes.ts       mọi đường dẫn (P.xxx), dùng thay cho chuỗi cứng
  styles/         globals.css: chỉ import Tailwind và @classail/ui/styles/base.css (token, clay, app.css nằm ở libs/shared/ui)
public/sounds/    tệp âm thanh của quiz live (.ogg và .mp3, giấy phép ở LICENSES.md), tự sinh, không chép của ai
scripts/          check-i18n.mjs (CI chặn chữ viết cứng), generate-sounds.mjs (tổng hợp lại public/sounds/, cần ffmpeg)
```

## Chạy trên máy

Chép `.env.example` thành `.env.local`. Có hai cách đăng nhập:

- **Supabase thật**: điền `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; API dùng cùng dự án Supabase (`docs/backend/supabase.md`). Tài khoản seed có mật khẩu chung là `SEED_PASSWORD` trong `apps/api/.env`. Đặt thêm `NEXT_PUBLIC_DEV_LOGIN_PASSWORD` bằng mật khẩu đó thì trang đăng nhập có khung "Đăng nhập nhanh" theo vai trò (`@classail/web-core/dev-accounts`); không đặt ở production vì mật khẩu nằm trong bundle.
- **Chế độ dev, không cần Supabase**: API chạy với `AUTH_DEV_BYPASS=true` trên Postgres của máy đã seed (không có Supabase thì seed dùng id cố định), web đặt `NEXT_PUBLIC_AUTH_DEV_BYPASS=true`. Trang đăng nhập hiện danh sách tài khoản mẫu (`@classail/web-core/dev-accounts`); chọn một tài khoản thì mọi yêu cầu gửi `X-Dev-Account-Id`. Không bật hai cờ này ở staging hay production.

Dữ liệu mẫu dùng HCMUS (Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM, tên miền `hcmus.edu.vn`) và Trung tâm Tin học của trường (`csc.hcmus.edu.vn`, cho luồng lời mời từ tổ chức khác). Môn học mẫu: CSC10004, CSC10002. Không dùng dữ liệu của trường khác.

| Email                    | Tên           | Dùng để thử                                 |
| ------------------------ | ------------- | ------------------------------------------- |
| `ha.nt@hcmus.edu.vn`     | Nguyễn Thu Hà | Chủ nhóm: quiz, nhóm, giao bài, mở live     |
| `vinh.lq@hcmus.edu.vn`   | Lê Quang Vinh | Tài khoản quản trị tổ chức: thành viên, mời |
| `minh.tran@hcmus.edu.vn` | Trần Minh     | Thành viên nhóm: làm bài, xem điểm          |

Tài khoản thường có **một giao diện**, không chọn vai trò (RB-46, RB-149): ai cũng soạn quiz, tạo nhóm, giao bài, vào nhóm và làm bài; trang một nhóm hiện khác nhau theo vai trò trong nhóm đó. Tài khoản quản trị tổ chức tách riêng (RB-43): vào `/quizzes`, `/groups`, `/activities`, `/teacher/*`, `/learn/*`, `/host/*` sẽ sang trang Không có quyền. Web chặn bằng `RequireRegularAccount`, `RequireOrgAdmin` (`components/Guards.tsx`), dựa trên `modes` trong `GET /me`; trường này còn ở hợp đồng API vì app di động và luồng LTI dùng.

Quiz công khai (BRD RB-45): bật ở trang xuất bản; hiện ở trang vào `/` và `/explore/quizzes`; ô tìm ở trang vào mở `/explore/quizzes?q=<từ khoá>` (BR-GST-06); thẻ quiz có hai nút: **Tự chơi** tới `/practice/[slug]`, địa chỉ theo tên quiz, link dạng id vẫn mở được (RB-152; không lưu kết quả, chỉ tăng lượt chơi), **Chơi** mở phòng live mở từ quiz đó rồi vào sảnh chờ `/host/[sid]` (BR-42, RB-129; chưa đăng nhập thì popup nhắc Đăng nhập, Đăng ký hoặc tự chơi với tư cách khách, đăng nhập xong về `/play/[quizId]` để mở phòng). Sảnh chờ của mọi phiên live (`HostLobby`) có khung tham gia, Ẩn mã, "Tham gia trên thiết bị này" và cột cài đặt lối chơi, hiển thị, âm thanh (RB-130 đến RB-132); người soạn quiz khác bấm "Nhân bản về thư viện". Thư viện chỉ hiện quiz của chính mình; mở trang soạn, xuất bản, tổ chức của quiz người khác thì API trả lỗi không có quyền và màn chuyển sang trang Không có quyền.

Vai trò chỉ có nghĩa trong một tổ chức, nên sau khi đăng nhập (không có `returnTo`), bấm logo hay "Trang chủ" đều về `/`: ô nhập PIN, bài cần làm, việc đang quản lý và nhóm của mình (`HomeWork`). Trang này, các trang dùng `PageShell` và `PublicShell` có chung đầu trang `PublicHeader` (RB-149): tab Trang chủ, Cộng đồng (`/explore`), Nhóm (`/groups`), Quiz (`/quizzes`, tab Thư viện ở `?tab=library`), Hoạt động (`/activities`), chuông và menu tài khoản. Khách thấy hai tab đầu, Đăng nhập, Đăng ký; quản trị tổ chức thấy hai tab đầu và Vào làm việc. Điện thoại: các mục nằm trong ☰. Địa chỉ cũ `/teacher/classes`, `/learn/classes` chuyển về `/groups` (`next.config.js`); `/teacher/classes/[id]` và `/learn/classes?id=` chuyển về trang một nhóm `/groups/[id]` (`screens/groups/Group.tsx`), tab và nút theo vai trò trong nhóm đó. Công cụ lớp, môn học, soạn quiz, lịch sử, điểm còn dùng thanh bên cũ tới các đợt sau của BRD mục 7.12.

## Quy ước

- URL viết tiếng Anh, chữ thường, nối bằng gạch ngang (`/learn/join-class`), kể cả tham số truy vấn (`?code=`, `?reason=`). Chữ hiển thị qua i18n (tiếng Việt mặc định, tiếng Anh).
- Màn hình nằm ở `src/screens/<nhóm>/`, dòng đầu `'use client'`. `page.tsx` trong `src/app` chỉ import màn hình và render, ví dụ `import Classes from '@/screens/teacher/Classes'; export default function Page() { return <Classes />; }`.
- Điều hướng import từ `@classail/web-core/router`, không import trực tiếp `next/navigation`; tham số động trong tên thư mục (`[classId]`) phải khớp tên màn hình đọc qua `useParams`.
- **Tiêu đề trang (SCRUM-445):** thẻ trình duyệt hiện "Tên trang · Classail" theo ngôn ngữ đang chọn, do `components/DocumentTitle.tsx` đặt. Thêm trang thì thêm một dòng vào `ROUTE_TITLES` (`lib/pageTitle.ts`) và tên hai ngôn ngữ ở `messages/page-titles.ts`; trang không công khai thì thêm đầu địa chỉ vào `PRIVATE_PATHS` (`lib/siteMetadata.ts`). Test báo đỏ nếu thiếu. Trang của một quiz, nhóm, bài gọi `usePageName(tên)` sau khi tải xong.
- **Xem trước khi chia sẻ link (SCRUM-445):** máy chủ web dựng thẻ `og:*` cho `/practice/[slug]` (`lib/quizPreview.ts`): tên quiz, số câu, ảnh bìa. Chỉ gọi API công khai như một khách, không gửi token, chờ tối đa 1,5 giây; bỏ qua khi chuyển trang hay tải trước trong app; quiz không công khai hay API lỗi thì chỉ hiện thông tin chung.
- Dùng token qua biến CSS (`var(--ink)`, `var(--c-primary)`, …) hoặc lớp Tailwind đã ánh xạ (`text-ink`, `bg-c-primary`). Không viết hex. Màu vai trò đổi bằng class `role-*` ở khung.
- Mỗi màn có dữ liệu máy chủ phải có đủ rỗng, đang tải, lỗi (và mất kết nối, đã khoá, không có quyền nếu áp dụng). Tải dữ liệu bằng `useApiQuery` (`@classail/web-core/query`), gọi API bằng `api()` (`@classail/web-core/api`); hiện trạng thái bằng `Gate` hoặc `ErrorState`/`EmptyState`/`Skel*`. Thông báo lỗi lấy bằng `errorMessage()` (tiếng Việt dùng câu máy chủ trả, tiếng Anh dùng câu theo mã lỗi), lỗi theo trường lấy bằng `fieldErrors()`.
- Copy tiếng Việt theo `DESIGN.md` §8; mã BRD không hiện trong giao diện.
- **Ngôn ngữ (F54, RB-96):** không viết chữ cứng trong màn hình. Chữ của mỗi nhóm màn nằm ở `src/lib/i18n/messages/*.ts` (`defineMessages(vi, en)`), lấy bằng `useT`/`tr`; ngày giờ dùng `localeTag()`/`useLocaleTag()`. `useT`, `tr`, `defineMessages` import từ `@classail/web-core/i18n`; chữ dùng chung giữa các frontend ở `@classail/web-core/i18n/messages/*`. Hướng dẫn và bảng thuật ngữ: `libs/shared/web-core/src/i18n/GUIDE.md`. CI chạy `pnpm nx run @classail/web:check-i18n` để chặn chuỗi tiếng Việt viết cứng.
- **Giao diện Sáng, Tối (F55, RB-97):** `@classail/web-core/theme` đặt `data-theme` ở `<html>`; màn hình chỉ dùng token để tự đổi theo (`DESIGN.md` §2, Biển tối).
- Kiểu request/response, mã lỗi và hằng số dùng chung với backend import từ `@classail/contracts` (`libs/shared/contracts`), không định nghĩa lại. Điểm, hạng, tỷ lệ lấy từ API, web không tự tính lại.
- Phiên đăng nhập nằm ở trình duyệt nên `components/Providers.tsx` chỉ dựng giao diện sau khi trình duyệt đã gắn (tránh lệch SSR), rồi tải `GET /me`.

## Thêm màn hình mới (cho thành viên dùng AI)

Làm theo quy trình "Thêm một màn hình mới" ở `docs/design/README.md` (đặt mã, sinh bằng AI, thêm artboard, cập nhật số liệu, review). Hướng dẫn cho AI: `docs/design/06-ai-screen-guide.md` (prompt mẫu, khuôn màn hình, danh sách kiểm tra) và `DESIGN.md` §10.
