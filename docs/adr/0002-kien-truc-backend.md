# ADR-0002: Kiến trúc phần mềm và design pattern cho NestJS, Next.js

- Ngày: 07/11/2026
- Trạng thái: **đã chốt** (chủ dự án duyệt 07/11/2026, gồm các lựa chọn ở mục 6: Prisma, Auth ở frontend, class-validator, `participantToken`). Khung `apps/api` đã dựng theo ADR này; hướng dẫn làm việc ở `apps/api/README.md`.
- Căn cứ: ADR-0001, BRD v0.5 (NFR-01 đến NFR-04, NFR-09; RB-04, RB-09 đến RB-20, RB-26, RB-38, RB-43 đến RB-46), `apps/web/src/mock/store.ts`
- Tài liệu đi kèm: `docs/backend/rest-api.md` (quy ước REST và danh sách endpoint), `docs/backend/supabase.md` (kết nối Supabase)
- Task Jira: SCRUM-14, SCRUM-15, SCRUM-21, SCRUM-89 đến SCRUM-96

## Bối cảnh

Chủ dự án làm toàn bộ frontend; các thành viên còn lại làm backend. Để nhiều người cùng viết mà không lệch cấu trúc, khung `apps/api` được dựng sẵn đủ thư mục, tệp, lớp và chữ ký hàm. Thành viên chỉ điền phần thân hàm (đánh dấu `TODO(SCRUM-xx)`), không tạo tệp mới. Database là Supabase (Postgres và Auth), hiện chưa kết nối.

## 1. Kiến trúc tổng thể

```
Trình duyệt
 └─ Next.js (apps/web) — chỉ là lớp giao diện
     ├─ Supabase Auth (thư viện @supabase/supabase-js): đăng ký, đăng nhập, xác minh email, đặt lại mật khẩu
     │    → nhận access token (JWT)
     └─ API client (src/api) → gọi REST  /api/v1/...  kèm  Authorization: Bearer <JWT>
                                     │
NestJS (apps/api) — nơi duy nhất chứa quy tắc nghiệp vụ và kiểm tra quyền
 ├─ AuthGuard: xác thực JWT của Supabase (JWKS) → req.user
 ├─ Mô-đun nghiệp vụ: accounts, organizations, quizzes, public-quizzes, classes,
 │                    assignments, live, reports, notifications, health
 ├─ Prisma → Supabase Postgres (qua pooler)
 └─ Supabase Admin API (secret key): tạo tài khoản khi mời người chưa có tài khoản (TH2)
                                     │
Supabase: Postgres + Auth (Realtime, Storage chưa dùng ở MVP)

libs/shared/contracts (@classail/contracts): enum, kiểu request/response, mã lỗi — frontend và backend cùng import
```

Nguyên tắc:

- **Một nguồn sự thật:** máy chủ quyết định quyền, điểm, timer, trạng thái. Frontend không chứa quy tắc nào mà máy chủ không kiểm tra lại (NFR-02).
- **Next.js không gọi database.** Không dùng Route Handlers, Server Actions hay Supabase client để đọc ghi bảng nghiệp vụ; Supabase client ở frontend chỉ dùng cho Auth.
- **REST trước, realtime sau.** Mọi thao tác live có endpoint REST để khôi phục trạng thái sau refresh. Gateway Socket.IO (ADR-0003, SCRUM-99) chỉ báo có thay đổi để máy khách gọi lại REST, thêm sau khi REST chạy.

## 2. Kiến trúc NestJS: modular monolith theo lớp

Một ứng dụng NestJS chia mô-đun theo năng lực nghiệp vụ (trùng epic Jira). Trong mỗi mô-đun, mã chia ba lớp, phụ thuộc một chiều:

```
Controller (HTTP) → Service (use case, quy tắc BR/RB) → Repository (interface) ← PrismaRepository (Supabase)
       ↑ DTO + ValidationPipe          ↑ Policy (quyền)            ↑ Mapper (entity ↔ response)
```

| Lớp        | Được làm                                                                                       | Không được làm                                |
| ---------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Controller | Khai báo route, nhận DTO đã kiểm tra, lấy `CurrentUser`, gọi một hàm service, trả response DTO | Viết nghiệp vụ, gọi Prisma, tự kiểm tra quyền |
| Service    | Thực hiện use case, kiểm tra quyền qua policy, chuyển trạng thái, gọi repository, phát sự kiện | Import Prisma hay Express, đọc `req`          |
| Repository | Truy vấn và ghi dữ liệu, giao dịch                                                             | Quyết định nghiệp vụ                          |
| Mapper     | Đổi entity sang response DTO, ẩn trường nhạy cảm (đáp án đúng trước công bố, RB-16)            | Truy vấn                                      |

### Cấu trúc thư mục `apps/api` (cố định)

```
apps/api/
  prisma/
    schema.prisma            # schema đầy đủ cho MVP (SCRUM-15), dựng sẵn
    seed.ts                  # dữ liệu mẫu HCMUS, giống apps/web/src/mock/seed.ts
  .env.example
  structure.json             # danh sách tệp được phép trong src/ (xem mục 5)
  src/
    main.ts                  # tiền tố /api, version v1, ValidationPipe, Swagger /api/docs, CORS
    app.module.ts
    config/
      env.validation.ts      # kiểm tra biến môi trường khi khởi động
    common/
      auth/                  # supabase-jwt.guard.ts, current-user.decorator.ts, public.decorator.ts, auth-user.ts
      access/                # org-access.ts: canTeachClasses, isAdminAccount, modesFor (RB-43, RB-46)
      errors/                # app-error.ts (mã lỗi), problem-details.filter.ts
      http/                  # pagination.dto.ts, paginated.ts
      state-machine.ts       # hàm chuyển trạng thái dùng chung
    infrastructure/
      prisma/                # prisma.module.ts, prisma.service.ts
      supabase/              # supabase-admin.module.ts, supabase-admin.service.ts
      mail/                  # mail.module.ts, mail.service.ts (interface), console-mail.service.ts
      clock/                 # clock.service.ts (giờ máy chủ, thay được trong test)
    modules/
      <tên-mô-đun>/          # mỗi mô-đun đúng bộ tệp dưới đây
        <m>.module.ts
        <m>.controller.ts
        <m>.service.ts
        <m>.service.spec.ts
        <m>.repository.ts          # interface + injection token
        <m>.prisma-repository.ts   # cài đặt bằng Prisma
        <m>.policy.ts              # quyền: chủ sở hữu, thành viên lớp, loại tài khoản
        <m>.mapper.ts
        <m>.dto.ts                 # mọi request DTO (class-validator) của mô-đun
```

Danh sách mô-đun:

| Mô-đun           | Phạm vi                                                            | Epic, task hợp đồng |
| ---------------- | ------------------------------------------------------------------ | ------------------- |
| `health`         | Kiểm tra API và kết nối database                                   | E1                  |
| `accounts`       | Hồ sơ của tôi, tổ chức đang làm việc, lời mời gửi tới tôi          | E2, SCRUM-90        |
| `notifications`  | Thông báo trong ứng dụng                                           | E2, SCRUM-90        |
| `organizations`  | Đăng ký tổ chức, thành viên, lời mời, kích hoạt                    | E9, SCRUM-96        |
| `quizzes`        | Thư viện, soạn, nhân bản, bản sửa, xuất bản, công khai             | E3, SCRUM-91        |
| `public-quizzes` | Danh sách công khai, tự chơi, lượt chơi                            | E3                  |
| `classes`        | Lớp, roster, mã vào lớp, lớp của tôi                               | E4, SCRUM-92        |
| `assignments`    | Giao bài, lượt làm, lưu đáp án, nộp, đóng                          | E5, SCRUM-93        |
| `live`           | Phiên live, người tham gia, điều khiển, trả lời, Gateway Socket.IO | E6, SCRUM-94        |
| `reports`        | Báo cáo hoạt động, leaderboard, lịch sử, xuất CSV                  | E7, SCRUM-95        |

## 3. Design pattern ở backend

| #   | Pattern                                                    | Dùng ở đâu                                                                                                                                 | Vì sao                                                                                                                    |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Modular monolith**                                       | Chia `modules/` theo năng lực nghiệp vụ                                                                                                    | Một lần deploy, ranh giới rõ, mỗi người nhận một mô-đun                                                                   |
| 2   | **Layered architecture** (Controller, Service, Repository) | Mọi mô-đun                                                                                                                                 | Tách HTTP, nghiệp vụ, dữ liệu; dễ review và test                                                                          |
| 3   | **Dependency Injection** + **Repository**                  | `<m>.repository.ts` là interface kèm token; service nhận qua constructor                                                                   | Viết và unit test service khi chưa kết nối Supabase (mock repository); đổi Prisma sang cách khác không sửa service        |
| 4   | **DTO** + **Validation Pipe** + **Mapper**                 | `<m>.dto.ts`, `<m>.mapper.ts`                                                                                                              | Chặn dữ liệu sai ngay cửa vào; không trả bản ghi database ra ngoài; ẩn đáp án đúng trước công bố (RB-16)                  |
| 5   | **Guard** (xác thực) + **Policy** (phân quyền)             | `SupabaseJwtGuard` toàn cục, `@Public()` cho route mở; `<m>.policy.ts`                                                                     | Tách "bạn là ai" khỏi "bạn được làm gì": chủ sở hữu (RB-19), quản trị riêng (RB-43, RB-44), vai trò trong tổ chức (RB-46) |
| 6   | **State machine**                                          | Phiên live (CHỜ → ĐANG CHẠY → KẾT THÚC, RB-05), bài giao (MỞ → ĐÓNG), lượt làm, lời mời                                                    | Mọi chuyển trạng thái đi qua một bảng cho phép; chuyển sai trả 409 thay vì hỏng dữ liệu                                   |
| 7   | **Strategy**                                               | Cách chuyển câu live: giáo viên bấm hoặc tự động theo từng người (RB-38); cách chấm điểm (`Scorer`, 100 điểm mỗi câu đúng, RB-17)          | Thêm chế độ hoặc cách chấm mới không sửa luồng chính                                                                      |
| 8   | **Domain event** (Observer) qua `@nestjs/event-emitter`    | Tạo lời mời → nhờ Supabase gửi email kích hoạt, tạo thông báo; đóng bài → thông báo kết quả; nhận đáp án live → (sau) Gateway phát sự kiện | Mô-đun không gọi chéo nhau trực tiếp; thêm Gateway sau không sửa service                                                  |
| 9   | **Adapter**                                                | `SupabaseAdminService` (tài khoản, email kích hoạt qua Supabase Auth, Storage), `ClockService`, cổng AI                                    | Bọc dịch vụ ngoài sau interface của mình; test không cần mạng; giờ máy chủ cố định được trong test timer (NFR-09)         |
| 10  | **Unit of Work** (giao dịch) và **idempotency**            | Đóng bài chốt mọi lượt đang làm (RB-15, RB-20); chấp nhận lời mời; trả lời live và lưu đáp án dùng khoá duy nhất                           | Lưu, nộp trùng lúc đóng vẫn ra một trạng thái cuối; gửi lặp không cộng điểm (RB-09, RB-10)                                |
| 11  | **Snapshot**                                               | Mở live hoặc giao bài thì chụp nội dung quiz (RB-04)                                                                                       | Sửa quiz sau đó không đổi hoạt động đang mở                                                                               |
| 12  | **Exception filter**                                       | `ProblemDetailsFilter` toàn cục                                                                                                            | Mọi lỗi có cùng định dạng (RFC 9457) kèm `code` và lỗi theo trường (SCRUM-89)                                             |

Không dùng: CQRS, event sourcing, microservice. Quá nặng so với quy mô đồ án.

## 4. Kiến trúc Next.js khi nối API

Giữ nguyên tầng giao diện đã dựng; chỉ thay nguồn dữ liệu.

```
apps/web/src/
  app/          route (page.tsx chỉ import màn hình)
  screens/      màn hình, không gọi fetch trực tiếp
  shells/, ui/  trình bày
  api/          [mới] http.ts (fetch, gắn Bearer, đọc Problem Details → ApiError) và một tệp mỗi mô-đun: quizzes.ts, classes.ts…
  data/         [mới] hook dữ liệu theo tài nguyên (TanStack Query): useQuizzes, usePublishQuiz… thay cho useMockQuery và hành động store
  lib/          router.tsx, supabase.ts [mới, chỉ Auth]
  mock/         giữ cho chế độ demo (NEXT_PUBLIC_USE_MOCK=true)
```

| Pattern                        | Dùng ở đâu                                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Container / Presentational** | `screens/` lấy dữ liệu qua hook; `ui/`, `shells/` chỉ nhận props                                                                                     |
| **Adapter**                    | `data/` có cùng tên hook cho bản mock và bản API, chọn theo biến môi trường; màn hình không biết nguồn dữ liệu                                       |
| **Server state tách UI state** | Dữ liệu máy chủ ở TanStack Query (cache, tải lại, trạng thái đang tải và lỗi); Zustand chỉ giữ trạng thái giao diện (giao diện đang dùng, bảng Demo) |
| **API client có kiểu**         | Kiểu request/response import từ `@classail/contracts`; lỗi `ApiError` mang `code` để màn hình hiện đúng thông báo                                    |

Phần này thuộc frontend, làm sau khi các mô-đun backend có endpoint chạy được.

## 5. Giữ cấu trúc cố định: thành viên chỉ điền code

1. **Khung dựng sẵn đủ tệp:** mỗi endpoint đã có route trong controller, hàm trong service với chữ ký, kiểu trả về, chú thích mã BR/RB, và thân `throw new NotImplementedException('TODO(SCRUM-xx)')`. Repository có đủ chữ ký hàm. Thành viên thay thân hàm và viết test trong `<m>.service.spec.ts`.
2. **`apps/api/structure.json`** liệt kê mọi tệp được phép trong `apps/api/src`. Lệnh `pnpm nx run api:check-structure` so sánh cây thư mục với danh sách; thêm hay xoá tệp là lỗi. Lệnh chạy trong CI (`.github/workflows/ci.yml`).
3. **CODEOWNERS:** `apps/api/structure.json`, `apps/api/prisma/schema.prisma`, `libs/shared/contracts/**`, `docs/backend/**` cần chủ dự án duyệt. Muốn thêm tệp hay đổi schema thì mở PR sửa các tệp này trước.
4. **Swagger** (`/api/docs`) sinh từ controller đã khai báo sẵn, nên hợp đồng API cố định ngay cả khi thân hàm chưa viết.

## 6. Lựa chọn đã duyệt (07/11/2026)

| Chủ đề               | Đề xuất                                                                                            | Phương án khác                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Truy cập dữ liệu     | **Prisma** nối Supabase Postgres qua pooler (schema, migration, kiểu TypeScript sinh tự động)      | Drizzle (nhẹ hơn, ít tài liệu tiếng Việt hơn); `supabase-js` gọi PostgREST (nghiệp vụ dễ bị kéo sang RLS, khó giao dịch) |
| Đăng nhập            | **Frontend gọi Supabase Auth trực tiếp**; NestJS chỉ xác thực JWT bằng JWKS và đọc bảng `accounts` | NestJS bọc mọi endpoint đăng ký, đăng nhập (thêm việc, trùng chức năng Supabase)                                         |
| Kiểm tra dữ liệu vào | **class-validator** trong `<m>.dto.ts`, lớp DTO `implements` kiểu ở `@classail/contracts`          | zod dùng chung FE/BE (`nestjs-zod`): ít trùng lặp hơn, thêm thư viện                                                     |
| Khách live           | Vào phòng nhận `participantToken` (ký bởi máy chủ), gửi kèm header `X-Participant-Token`           | Bắt khách tạo phiên ẩn danh trên Supabase                                                                                |

## 7. Rủi ro đã thấy

- **Lộ đáp án qua quiz công khai.** Tự chơi phải cho biết đáp án đúng sau mỗi câu (RB-45). Nếu giáo viên vừa công khai vừa giao bài cùng một quiz, người học có thể tự chơi để biết đáp án. Đề xuất: máy chủ chấm từng câu khi tự chơi thay vì gửi cả bộ đáp án, và trang xuất bản cảnh báo khi quiz đang có hoạt động mở. Cần chủ dự án quyết thêm có ẩn quiz khỏi danh sách công khai khi đang có hoạt động mở hay không.
- **Email mặc định của Supabase bị giới hạn số lượng mỗi giờ**, chỉ đủ khi phát triển. Trước pilot cần SMTP riêng (xem `docs/backend/supabase.md`).
- `USER_ROLES = ['TEACHER', 'LEARNER']` cũ trong `@classail/contracts` đã thay bằng `ORG_ROLES` (Quản trị, Giảng viên, Người học trong tổ chức) khi dựng khung.
