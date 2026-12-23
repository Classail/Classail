# @classail/api

Backend NestJS của Classail. Kiến trúc và design pattern: [ADR-0002](../../docs/adr/0002-kien-truc-backend.md). Danh sách endpoint: [docs/backend/rest-api.md](../../docs/backend/rest-api.md). Kết nối database: [docs/backend/supabase.md](../../docs/backend/supabase.md).

**Khung đã dựng sẵn đủ tệp, mọi hàm `TODO(SCRUM-xx)` đã làm xong (09/12/2026), trừ khung các tính năng còn lại `TODO(SCRUM-249)` đến `TODO(SCRUM-252)`.** Task mới sửa thân hàm có sẵn, **không tạo, xoá hay đổi tên tệp** trong `src/`. CI chặn bằng `pnpm nx run api:check-structure`.

Ví dụ task sửa hàm đã làm xong: live lớp sửa `LiveService.join`, dạng câu hỏi mới sửa `QuizzesService` và `common/scoring.ts`, nhật ký thao tác thêm điểm phát sự kiện ở nhiều service, quyền dữ liệu cá nhân sửa guard. Hàm nào được sửa thì ghi rõ trong mô tả hoặc bình luận của task trên Jira (danh sách theo lượt soát ở `docs/testing/soat-nghiep-vu-2026-11-21.md`); sửa luôn JSDoc "Quy tắc" và test của hàm đó. Vẫn không tạo, xoá hay đổi tên tệp.

## Chạy

```bash
pnpm nx serve api                 # http://localhost:3333/api/v1
```

Hoặc `docker compose up` (`docs/docker.md`). Swagger ở http://localhost:3333/api/docs: mọi route đã khai báo; route còn `TODO(SCRUM-249)` đến `TODO(SCRUM-252)` trả `501`, còn lại đã làm.

Chưa có `apps/api/.env` thì API vẫn chạy: `/api/v1/health` báo `database: not_configured`, route cần database trả `503`. Điền `.env` theo `docs/backend/supabase.md`.

**Thử API khi frontend chưa đăng nhập được:** dùng REST Client (mục dưới), hoặc đặt `AUTH_DEV_BYPASS=true` trong `apps/api/.env`, trên Swagger bấm **Authorize** và điền `X-Dev-Account-Id` bằng id một dòng trong bảng `accounts` (xem bằng `pnpm nx run api:db-studio`). Chỉ dùng khi phát triển; ở production API từ chối khởi động nếu bật.

## Gọi thử API bằng REST Client

Request mẫu cho mọi endpoint nằm ở `apps/api/http/`, mỗi mô-đun một tệp (`accounts.http`, `quizzes.http`, `live.http`…). Mở bằng extension **REST Client** (`humao.rest-client`; VS Code gợi ý cài khi mở repo).

1. Chạy API (`pnpm nx serve api` hoặc Docker).
2. Mở một tệp `.http`, chọn môi trường **local** (Ctrl+Alt+E, macOS Cmd+Alt+E). Biến chung (`baseUrl`, `supabaseUrl`, `publishableKey`, `seedPassword`) ở `.vscode/settings.json`.
3. Bấm **Send Request** trên request đăng nhập ở đầu tệp trước. Token Supabase lấy được dùng cho các request sau trong cùng tệp; hết hạn sau 1 giờ thì chạy lại.
4. Request tạo mới (`createQuiz`, `createLive`…) có `# @name`; các request sau lấy id, version, PIN từ phản hồi của nó. Biến của REST Client chỉ có hiệu lực trong một tệp.

Tài khoản mẫu do `db-seed` tạo, mật khẩu là `SEED_PASSWORD` trong `apps/api/.env` (hỏi chủ dự án; Supabase dev và staging dùng chung mật khẩu này, `docs/staging.md`):

| Email                                                                                          | Vai trò                                                               |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `vinh.lq@hcmus.edu.vn`                                                                         | Tài khoản quản trị của HCMUS (RB-43)                                  |
| `ha.nt@hcmus.edu.vn`                                                                           | Giảng viên HCMUS, chủ 4 quiz mẫu và lớp CSC10004 · Nhóm 2 (mã K7M2QX) |
| `huy.pq@hcmus.edu.vn`                                                                          | Giảng viên HCMUS                                                      |
| `yen.lh@csc.hcmus.edu.vn`                                                                      | Giảng viên Trung tâm Tin học                                          |
| `minh.tran@hcmus.edu.vn`                                                                       | Người học HCMUS, trong lớp mẫu, có lời mời chờ từ Trung tâm Tin học   |
| `trang.lt@hcmus.edu.vn`, `linh.vm@hcmus.edu.vn`, `manh.dd@hcmus.edu.vn`, `chi.hl@hcmus.edu.vn` | Người học HCMUS, trong lớp mẫu                                        |

Tài khoản theo vai trò khác (ngoài tổ chức, quản trị nền tảng, nhiều vai trò): bảng ở `docs/backend/supabase.md` mục 5.

Lưu ý:

- **Database dùng chung cả nhóm.** Request ghi dữ liệu (tạo, sửa, xoá, loại thành viên) thay đổi dữ liệu thật của mọi người. Đặt tên dữ liệu thử dễ nhận ra; `pnpm nx run api:db-seed` khôi phục dữ liệu mẫu nhưng không xoá dữ liệu thử đã tạo thêm.
- Thêm hay đổi endpoint thì sửa request trong tệp `.http` của mô-đun trong cùng PR (thư mục `http/` không bị khoá cấu trúc).
- `publishableKey` là khoá công khai, vốn nhúng trong frontend. Không đưa khoá `sb_secret_` hay mật khẩu database vào tệp `.http` hay `settings.json`.

## Cấu trúc

```
apps/api/
  prisma/schema.prisma, migrations/, seed.ts   schema và dữ liệu mẫu (chủ dự án duyệt thay đổi)
  prisma.config.ts                             cấu hình Prisma CLI
  structure.json                               danh sách tệp được phép trong src/
  src/
    main.ts, app.module.ts                     khởi động, đăng ký mô-đun
    config/env.validation.ts                   biến môi trường
    common/                                    auth (guard JWT Supabase, @CurrentUser, @Public, @ParticipantToken),
                                               access (quy tắc quyền RB-43, RB-46), errors (AppError, định dạng lỗi),
                                               http (phân trang, ValidationPipe), state-machine.ts, events.ts
    infrastructure/                            prisma, supabase (Admin API, gửi email kích hoạt), redis (ADR-0008), clock, audit (ghi audit_logs từ EVENTS.auditAction)
    generated/prisma/                          Prisma Client sinh tự động (không commit, không sửa)
    modules/<mô-đun>/                          mỗi mô-đun đúng 9 tệp:
      <m>.controller.ts    route; gọi một hàm service; không nghiệp vụ
      <m>.service.ts       use case và quy tắc BR/RB
      <m>.service.spec.ts  unit test của service
      <m>.repository.ts    interface truy cập dữ liệu + token
      <m>.prisma-repository.ts  cài đặt bằng Prisma
      <m>.policy.ts        quyền
      <m>.mapper.ts        bản ghi database → response ở @classail/contracts
      <m>.dto.ts           request DTO (class-validator)
      <m>.module.ts        nối các phần trên
```

17 mô-đun: `accounts`, `notifications`, `organizations`, `classes`, `subjects`, `quizzes`, `public-quizzes`, `assignments`, `gradebook`, `live`, `reports`, `paper-exams`, `essay-exams`, `exam-rooms`, `games`, `platform-admin`, `health`. Endpoint của từng mô-đun và task tương ứng: `docs/backend/rest-api.md`.

## Làm một task

1. Tìm hàm cần sửa theo mô tả task trên Jira (task thường ghi tên hàm, endpoint hoặc mục trong `docs/testing/soat-nghiep-vu-2026-11-21.md`).
2. Đọc mẫu: `modules/quizzes` có `list()` và `get()` làm trọn từ controller tới repository, kèm test; `modules/health` là mô-đun nhỏ nhất.
3. Đọc JSDoc "Quy tắc" ở service, mục tương ứng trong `docs/backend/rest-api.md` và mã BR/RB trong BRD; xem màn web gọi endpoint đó để biết giao diện dùng kết quả thế nào.
4. Viết test trước trong `<m>.service.spec.ts` (sửa lỗi thì test tái hiện lỗi đỏ trước khi sửa), repository là `jest.fn()`.
5. Sửa theo thứ tự: service (gọi policy, kiểm tra trạng thái, gọi repository) → policy → repository Prisma → mapper. Đổi quy tắc thì sửa JSDoc "Quy tắc" cùng lúc.
6. Kiểm tra trước khi mở PR:

   ```bash
   pnpm nx run-many -t lint test typecheck build -p api
   ```

   ```bash
   pnpm nx run api:check-structure
   ```

   Thử endpoint trên Swagger với database thật (Supabase dev hoặc Supabase chạy trên máy).

## Quy tắc khi viết code

- **Không đổi chữ ký đã khai báo** (route, DTO, kiểu trả về, tên hàm public, interface repository) khi chưa hỏi chủ dự án: frontend dựa vào đó. Thêm hàm private hay hằng trong tệp có sẵn thì được.
- **Lỗi nghiệp vụ** ném `new AppError('<MÃ>', 'thông báo tiếng Việt')`, mã lấy từ `ERROR_CODES` ở `@classail/contracts`; không ném `HttpException` tự chế, không trả `{ error: … }`.
- **Quyền** đi qua policy và các hàm ở `common/access/org-access.ts`; không tự viết lại quy tắc quyền. Lớp, môn, bài giao, live lớp, bảng điểm xét chủ lớp và thành viên lớp (`requireClassAccess`), không xét vai trò trong tổ chức (RB-46, ADR-0015).
- **Thời gian** luôn lấy `this.clock.now()`, không `new Date()` (test cố định được giờ, timer theo giờ máy chủ, NFR-09).
- **Service không import Prisma.** Truy vấn và giao dịch (`this.prisma.db.$transaction`) nằm trong `<m>.prisma-repository.ts`.
- **Không gửi đáp án đúng** cho người làm bài, người chơi trước khi công bố (RB-16): mapper chịu trách nhiệm.
- **Gọi chéo mô-đun** bằng sự kiện ở `common/events.ts` (`EventEmitter2.emit` và `@OnEvent`), không import service của mô-đun khác.
- **Phụ thuộc khai báo `protected readonly`** ở một số service, repository là phần còn lại từ khung: TypeScript của repo báo lỗi khi biến `private` chưa được đọc. Khi thân hàm dùng tới thì đổi lại `private`.
- **Tham số boolean trên query** (`?archived=false`) phải đọc giá trị gốc bằng `@Transform(({ obj, key }) => …)` như `classes.dto.ts`, `notifications.dto.ts`; đổi kiểu tự động biến chuỗi `"false"` thành `true`.
- Chú thích và thông báo lỗi viết tiếng Việt, ngắn.

## Cần thêm tệp, đổi schema hay hợp đồng API

Mở PR riêng, chủ dự án duyệt (CODEOWNERS):

- **Thêm tệp trong `src/`:** thêm tệp, chạy `node apps/api/scripts/check-structure.mjs --update`, commit cả `structure.json`.
- **Đổi schema:** sửa `prisma/schema.prisma`, tạo migration bằng lệnh dưới (cần database dev), cập nhật `docs/backend` nếu ảnh hưởng API.

  ```bash
  pnpm --dir apps/api exec prisma migrate dev --name <ten-thay-doi>
  ```

- **Đổi request/response:** sửa `libs/shared/contracts` và `docs/backend/rest-api.md` trong cùng PR.

## Lệnh database

| Lệnh                          | Việc                                                                     |
| ----------------------------- | ------------------------------------------------------------------------ |
| `pnpm nx run api:db-generate` | Sinh lại Prisma Client (tự chạy sau `pnpm install` và trước build, test) |
| `pnpm nx run api:db-migrate`  | Áp migration lên database ở `DIRECT_URL`                                 |
| `pnpm nx run api:db-seed`     | Thêm dữ liệu mẫu HCMUS (chạy lại được)                                   |
| `pnpm nx run api:db-studio`   | Mở Prisma Studio xem và sửa dữ liệu                                      |
