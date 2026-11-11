# @aquora/web

Frontend của Aquora: **Next.js (App Router)**, React 19, Tailwind 4, Zustand, Lucide, dựng từ canvas Design v2 (`DESIGN.md`). Luồng tổ chức live gọi NestJS qua `NEXT_PUBLIC_API_URL` để lấy quiz đã xuất bản, danh sách lớp, tạo phiên và theo dõi màn host. Đăng nhập cho luồng này dùng Supabase Auth qua `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Các API tương ứng phải được triển khai ở backend; phần danh sách lớp thuộc mô-đun `classes`. Màn khách và danh mục nhân vật được tích hợp trong các PR riêng; các màn soạn quiz, bài giao và quản lý lớp ngoài luồng live vẫn dùng `src/mock`. Backend là NestJS (`apps/api`); Next.js chỉ làm lớp giao diện (không dùng Route Handlers hay Server Actions cho nghiệp vụ, xem `docs/adr/0001-stack-do-an.md`).

```bash
pnpm nx dev @aquora/web          # http://localhost:3000
pnpm nx build @aquora/web
pnpm nx start @aquora/web        # chạy bản đã build
pnpm nx typecheck @aquora/web
pnpm nx lint @aquora/web
```

## Cấu trúc

```
src/
  app/            Next.js App Router: chỉ chứa layout và page.tsx (mỗi page.tsx import một màn hình)
    (public)/     trang công khai: / · /join · /room/[sid] · /login · /register · /emails/[id] · /activate/[token] …
    (app)/        trang cần đăng nhập (layout.tsx bọc RequireAuth): /account · /notifications · /invitations/[memberId]
      teacher/    giao diện Giáo viên (/teacher/quizzes, /teacher/classes…), layout.tsx bọc RequireMode teacher; host/ cũng vậy
      learn/      giao diện Người học (/learn, /learn/assignments/[aid]…), RequireMode learner
      org/        Quản trị tổ chức (/org/members, /org/invite: RequireMode admin; /org/new: đăng ký tổ chức)
    layout.tsx    font Baloo 2 (next/font), metadata, Providers
    not-found.tsx 404 (C-06)
  screens/        màn hình theo nhóm: common · teacher · live (host + khách + live lớp) · learner · admin
  ui/             thành phần Chibi dùng chung: Button, Form, Badge, Feedback, Layout (Card, Dialog, Choice…), Character (nhân vật SVG), Toast
  shells/         khung theo vai trò: TeacherShell, LearnerShell, GuestShell, HostShell, PublicShell
  components/     Providers (cổng chờ gắn trình duyệt, Toaster), DemoDock (bảng demo, không thuộc sản phẩm), Guards (RequireAuth, RequireMode)
  lib/router.tsx  bộ chuyển API điều hướng (Link, useNavigate, useParams, useSearchParams, useLocation, Navigate) sang Next.js
  mock/           types, seed (dữ liệu mẫu), store (zustand + localStorage + đồng bộ giữa tab), live, scoring, demo (ép trạng thái)
  routes.ts       mọi đường dẫn (P.xxx), dùng thay cho chuỗi cứng
  styles/         tokens.css (token DESIGN.md §2), chibi.css (nút, thẻ, ô nhập… cùng class với canvas), app.css, globals.css
```

## Tài khoản mẫu

Dữ liệu mẫu dùng HCMUS (Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM, tên miền `hcmus.edu.vn`) và Trung tâm Tin học của trường (`csc.hcmus.edu.vn`, cho luồng lời mời từ tổ chức khác). Môn học mẫu: CSC10004 Cấu trúc dữ liệu và giải thuật, CSC10002 Kỹ thuật lập trình. Không dùng dữ liệu của trường khác.

Mật khẩu bất kỳ từ 8 ký tự; bảng **Demo** ở góc phải dưới đổi nhanh giữa ba tài khoản.

| Email                    | Tên           | Giao diện                                                 |
| ------------------------ | ------------- | --------------------------------------------------------- |
| `ha.nt@hcmus.edu.vn`     | Nguyễn Thu Hà | Giáo viên (Giảng viên trong tổ chức: quiz, lớp, giao bài) |
| `vinh.lq@hcmus.edu.vn`   | Lê Quang Vinh | Chỉ Quản trị tổ chức: thành viên, mời                     |
| `minh.tran@hcmus.edu.vn` | Trần Minh     | Người học trong tổ chức, có thêm Soạn quiz cá nhân        |

Quản trị là tài khoản riêng, không soạn quiz, không dạy lớp, không làm bài: vào trang `/teacher/*`, `/learn/*`, `/host/*` sẽ sang trang Không có quyền. Quy tắc nằm ở `modesFor` (`mock/store.ts`) và `RequireMode` (`components/Guards.tsx`).

Tài khoản tự đăng ký (chưa thuộc tổ chức) chỉ có giao diện **Soạn quiz** (nhãn "Cá nhân"): soạn, xuất bản, mở live bằng PIN; không có Lớp, Giao bài, giao diện Người học (BRD RB-46). Kiểm tra bằng `canTeachClasses`, `RequireOrgTeacher`; thiếu vai trò thì sang `/forbidden?type=org`.

Quiz công khai (BRD RB-45): bật ở trang xuất bản; hiện ở trang vào `/` và `/explore`; tự chơi ở `/practice/[quizId]` (không lưu kết quả, chỉ tăng lượt chơi); người soạn quiz khác bấm "Nhân bản về thư viện". Thư viện chỉ hiện quiz của chính mình; trang soạn, xuất bản, tổ chức của quiz người khác bị chặn (`RequireQuizOwner`).

Vai trò chỉ có nghĩa trong một tổ chức, nên sau khi đăng nhập (không có `returnTo`), khi đổi tài khoản ở bảng Demo, bấm logo hay nút "Về trang chính" đều về trang vào `/` (người chơi thường, nhập PIN). Từ đó người dùng chọn giao diện qua các nút `WorkspaceLinks` (Giáo viên, Người học, Quản trị tổ chức tuỳ tài khoản).

## Quy ước

- URL viết tiếng Anh, chữ thường, nối bằng gạch ngang (`/learn/join-class`), kể cả tham số truy vấn (`?code=`, `?reason=`). Chữ hiển thị vẫn là tiếng Việt.
- Màn hình nằm ở `src/screens/<nhóm>/`, dòng đầu `'use client'`. `page.tsx` trong `src/app` chỉ import màn hình và render, ví dụ `import Classes from '@/screens/teacher/Classes'; export default function Page() { return <Classes />; }`.
- Điều hướng import từ `@/lib/router`, không import trực tiếp `next/navigation`; tham số động trong tên thư mục (`[classId]`) phải khớp tên màn hình đọc qua `useParams`.
- Dùng token qua biến CSS (`var(--ink)`, `var(--c-primary)`, …) hoặc lớp Tailwind đã ánh xạ (`text-ink`, `bg-c-primary`). Không viết hex. Màu vai trò đổi bằng class `role-*` ở khung.
- Mỗi màn có dữ liệu máy chủ phải có đủ rỗng, đang tải, lỗi (và mất kết nối, đã khoá, không có quyền nếu áp dụng). Dùng `useMockQuery` (`mock/demo.ts`) và `ErrorState`/`EmptyState`/`Skel*`; bảng **Demo** ở góc phải dưới ép được các trạng thái này.
- Copy tiếng Việt theo `DESIGN.md` §8; mã BRD không hiện trong giao diện.
- Kiểu request/response, mã lỗi và hằng số dùng chung với backend import từ `@aquora/contracts` (`libs/shared/contracts`), không định nghĩa lại. Ví dụ: `mock/scoring.ts` lấy `POINTS_PER_CORRECT`. Khi nối API thật, kiểu trả về của các hàm trong `mock/store.ts` chuyển dần sang kiểu ở contracts.
- Dữ liệu mẫu nằm ở localStorage nên `components/Providers.tsx` chỉ dựng giao diện sau khi trình duyệt đã gắn (tránh lệch SSR). Khi có API thật: thay thân các hàm trong `mock/store.ts` bằng lời gọi `fetch` tới NestJS (giữ nguyên tên và kiểu trả về), bỏ cổng này, gỡ `DemoDock`, rồi có thể chuyển các trang đọc dữ liệu sang Server Components.

## Thêm màn hình mới (cho thành viên dùng AI)

Làm theo quy trình "Thêm một màn hình mới" ở `docs/design/README.md` (đặt mã, sinh bằng AI, thêm artboard, cập nhật số liệu, review). Hướng dẫn cho AI: `docs/design/06-ai-screen-guide.md` (prompt mẫu, khuôn màn hình, danh sách kiểm tra) và `DESIGN.md` §10.
