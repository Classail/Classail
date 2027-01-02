# Kiểm thử e2e của API

Bộ e2e ở `apps/api-e2e` gọi API thật qua HTTP, trên một database Postgres tạm có dữ liệu cố định. Bộ này chạy trong CI mỗi khi `api` hoặc `api-e2e` thay đổi, và là bằng chứng tự động cho các tiêu chí nghiệm thu (BRD mục 12.2, 12.3; SCRUM-53).

## 1. Cách hoạt động

| Phần          | Cách làm                                                                                                                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database      | Postgres tạm: service `postgres` của job CI, hoặc container trên máy. Không chạy trên Supabase dev dùng chung hay staging.                                                                                  |
| Dữ liệu       | `prisma migrate deploy`, rồi `prisma db seed` (không có Supabase Auth nên id tài khoản cố định), rồi `src/support/fixtures.ts` thêm bài giao, lượt làm, phiên live, lời mời ở trạng thái cần thử.           |
| Đăng nhập     | API chạy với `AUTH_DEV_BYPASS=true`; test gửi `X-Dev-Account-Id` thay token. Khách live gửi `X-Participant-Token` như frontend.                                                                             |
| Endpoint TODO | Hàm còn `TODO(SCRUM-xx)` trả 501. CI chạy với `E2E_STRICT=true` từ 11/11/2026 (mọi endpoint đã cài xong) nên gặp 501 là đỏ. Chạy trên máy không đặt biến này thì 501 chỉ được ghi là **đang chờ endpoint**. |
| Kết quả       | Cuối mỗi lần chạy, console in số kiểm tra chạy trên endpoint thật và số đang chờ theo task. Chi tiết ở `apps/api-e2e/test-output/e2e-checks.tsv`.                                                           |

`E2E_STRICT=true` coi 501 là lỗi. CI luôn đặt biến này; trên máy thì thêm vào lệnh chạy khi muốn kiểm giống CI.

Fixtures chặn chạy trên database không phải localhost (hay service `postgres` của CI), vì chúng xoá và ghi đè dữ liệu.

## 2. Chạy trên máy

Cần Docker. Dùng cổng 55432 để không đụng Postgres khác trên máy.

```bash
docker run -d --name classail-e2e-pg -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=classail_e2e -p 55432:5432 postgres:17-alpine
```

Mỗi terminal chạy e2e đặt biến môi trường trỏ vào container. Biến môi trường được ưu tiên hơn `apps/api/.env`, nên API và Prisma dùng database tạm thay vì Supabase dev:

```bash
export DATABASE_URL=postgresql://postgres@localhost:55432/classail_e2e DIRECT_URL=postgresql://postgres@localhost:55432/classail_e2e AUTH_DEV_BYPASS=true
```

Bộ LMS (`lti/self-declared-lms.spec.ts`) cần thêm khoá LTI, chỉ dùng cho lần chạy đó:

```bash
pem="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048)"
export LTI_KEY_ID=e2e LTI_TOOL_URL=http://localhost:3333/api/v1/lti/launch LTI_WEB_URL=http://localhost:3000 LTI_PRIVATE_KEY=$pem
```

Lần đầu (và mỗi khi có migration mới):

```bash
pnpm nx run api:db-migrate && pnpm nx run api:db-seed
```

Chạy e2e (Nx tự build và bật API ở cổng 3333; tắt `nx serve api` đang chạy trước):

```bash
pnpm nx run api-e2e:e2e
```

Chạy lại bao nhiêu lần cũng được: fixtures đặt lại trạng thái ban đầu mỗi lần. Dọn container: `docker rm -f classail-e2e-pg`.

## 3. Viết thêm test

- Đặt test theo nhóm nghiệp vụ trong `apps/api-e2e/src/<nhóm>/<tên>.spec.ts`, bọc bằng `describeDb` để tự bỏ qua khi không có database.
- Gọi API bằng `as('ha')`, `participant(token)`, `anon()` trong `src/support/http.ts`; kiểm tra bằng `expectStatus(res, [mã mong đợi], 'mô tả')`. Hàm trả `false` khi endpoint còn 501: bỏ qua các kiểm tra body phía sau.
- Mỗi nhóm kiểm tra từ chối có một **kiểm tra đối chứng**: chủ sở hữu làm được. Không có đối chứng thì "người khác bị từ chối" có thể đúng chỉ vì endpoint từ chối tất cả.
- Bị từ chối vì không có quyền chấp nhận `DENIED` (403 hoặc 404, RB-19). Mã cụ thể hơn khi đặc tả nói rõ, ví dụ 403 cho tài khoản quản trị tổ chức vào lớp (AC-11, RB-43), 410 cho lời mời hết hạn.
- Dữ liệu cần thêm: khai báo id ở `src/support/data.ts` (tiền tố `0e…`), ghi ở `fixtures.ts`, xoá dữ liệu test tạo ra trong `cleanUp()`. Chỉ dùng dữ liệu HCMUS (`@hcmus.edu.vn`, mã môn `CSC…`).
- Kiểm tra trạng thái database sau thao tác (không tạo trùng, không xoá) bằng `count()` trong `src/support/db.ts`.
- Các bộ test chạy lần lượt (`maxWorkers: 1`) vì dùng chung database; test đổi trạng thái đặt sau test chỉ đọc trong cùng tệp.

Một kiểm tra đỏ sau khi endpoint được cài: đọc thông báo (mã mong đợi, mã nhận được, body), so với `docs/backend/rest-api.md` và BRD. Lỗi ở API thì ghi Bug theo `docs/bug-workflow.md`; test hay fixtures sai đặc tả thì sửa test trong cùng PR và ghi lý do.

## 4. Đối chiếu tiêu chí nghiệm thu

Trạng thái ngày 11/11/2026. "Tự động" nghĩa là có kiểm tra trong bộ e2e (có thể đang chờ endpoint); phần còn lại cần thêm test hoặc biên bản thủ công.

Bảng chỉ đối chiếu AC-01 đến AC-18 (Sprint 0). AC-19 trở đi (cập nhật 03/12/2026) chưa có dòng trong bảng và chưa có e2e riêng; trong Sprint 1 bộ e2e thêm vài kiểm tra chạm tới một phần AC-19 và AC-22 nhưng chưa đối chiếu đủ: `live/class-join.spec.ts` (live lớp ghép MSSV, đủ dạng câu trong live, nối lại socket), `live/leave-lobby.spec.ts`, `access/row-level-security.spec.ts`, `public-quizzes/public-quiz-search.spec.ts`.

| AC    | Đã có                                                                                                                                                                                                             | Còn thiếu                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| AC-01 |                                                                                                                                                                                                                   | Chặn xuất bản quiz thiếu nội dung, chỉ rõ lỗi                                            |
| AC-02 | Luồng live một giáo viên, ba khách: tạo phòng, vào phòng, bắt đầu, trả lời, chuyển câu, kết thúc, bảng xếp hạng (`live/live-flow.spec.ts`)                                                                        | Chạy trên trình duyệt với nhiều thiết bị (thủ công)                                      |
| AC-03 | Gửi lặp không tăng điểm, bấm chuyển lặp không bỏ câu (`live/timer-reconnect.spec.ts`); đáp án lần đầu cho câu đã đóng bị chặn (`live/live-flow.spec.ts`)                                                          |                                                                                          |
| AC-04 | Bắt đầu lại ra cùng một lượt, kể cả khi bài đã đóng (`assignments/assignment-flow.spec.ts`)                                                                                                                       | Hai thiết bị gửi đồng thời                                                               |
| AC-05 | Nộp khoá sửa, nộp lặp ra cùng lượt, đóng bài chốt lượt đang làm thành AUTO_CLOSED, không tạo lượt cho người chưa bắt đầu (`assignments/assignment-flow.spec.ts`)                                                  |                                                                                          |
| AC-06 |                                                                                                                                                                                                                   | Lưu, nộp đồng thời với đóng                                                              |
| AC-07 | 100 điểm mỗi câu đúng, câu bỏ trống tính vào mẫu số (2 đúng, 1 sai, 1 trống → 200 điểm, 50%)                                                                                                                      | Đúng ví dụ 5 câu: 300 điểm, 60%; mẫu số báo cáo                                          |
| AC-08 | Đổi ID, PIN, token không đọc được dữ liệu người khác (`access/cross-access.spec.ts`)                                                                                                                              | Sửa quiz không đổi nội dung hoạt động đã mở (RB-04)                                      |
| AC-09 | Không lộ đáp án cho người làm, khách tự chơi, người tham gia live; kết nối lại giữ danh tính                                                                                                                      | Mất mạng thật ([network-and-clock.md](network-and-clock.md)), đo tải (SCRUM-54, staging) |
| AC-10 |                                                                                                                                                                                                                   | Sao lưu và khôi phục (SCRUM-56), tài liệu vận hành và chính sách dữ liệu (SCRUM-57)      |
| AC-11 | Nhập đúng mã thì vào được dù không thuộc tổ chức, chủ lớp và quản trị tổ chức bị chặn; giảng viên khác và người học không xem danh sách lớp                                                                       | Vào lặp không trùng, đổi mã chặn mã cũ                                                   |
| AC-12 | Tỷ lệ hoàn thành 2/5 = 40, người chưa bắt đầu không có lượt (`assignments/assignment-flow.spec.ts`)                                                                                                               | Tỷ lệ 66,67% với 30 người, đổi roster không sửa bài cũ                                   |
| AC-13 | Chặn sau mốc hết giờ kể cả khi máy khách lùi giờ, mốc hết giờ không đổi khi đọc lại, hết giờ không tự chuyển câu                                                                                                  | Refresh trên trình duyệt (thủ công)                                                      |
| AC-14 | Bảng xếp hạng không chứa email; đồng hạng 1, 1, 3; tên trùng có hậu tố (2) (`live/live-flow.spec.ts`), chỉ đánh số theo người còn trong phòng (`live/leave-lobby.spec.ts`)                                        | Hơn 10 người                                                                             |
| AC-15 |                                                                                                                                                                                                                   | Chế độ tự động chuyển câu                                                                |
| AC-16 |                                                                                                                                                                                                                   | Nhân vật (hỗ trợ, không chặn Core)                                                       |
| AC-17 | Chỉ Quản trị quản lý thành viên, tách Quản trị và Giảng viên, không loại quản trị cuối, lời mời hết hạn, từ chối, loại thành viên giữ dữ liệu, mời không trùng (`organizations/organizations.spec.ts`)            | Đăng ký tổ chức, mời email mới (TH2) và kích hoạt                                        |
| AC-18 | Quiz riêng tư không mở qua đường dẫn công khai, không lộ đáp án khi tự chơi                                                                                                                                       | Bật, tắt công khai, nhân bản                                                             |
| AC-59 | Người ngoài tổ chức tạo hai lớp cùng lúc chỉ có một không gian cá nhân, hồ sơ không hiện không gian đó (`classes/personal-class.spec.ts`)                                                                         | Màn hình web không nhắc tới tổ chức                                                      |
| AC-60 | Vào lớp bằng mã, làm bài, thấy điểm sau khi đóng bài; chủ lớp gói Miễn phí bị chặn bảng điểm, nhập danh sách, chống gian lận, môn, trò chơi (`classes/personal-class.spec.ts`)                                    | Màn hình web giải thích cần gói Pro                                                      |
| AC-61 | Lớp thứ 4 bị chặn, gán Pro thì tạo được và lớp cũ có bảng điểm; Pro hết hạn quá 7 ngày thì bảng điểm chỉ xem, xuất, lớp cũ giao bài bình thường; đủ người học trả `CLASS_FULL` (`classes/personal-class.spec.ts`) | Cảnh báo trước hạn 7 ngày trên web                                                       |
| AC-69 | Tài khoản Pro khai báo LMS, người học đăng nhập, xác nhận nối, vào lớp, làm bài (`lti/self-declared-lms.spec.ts`); gửi điểm kiểm với LMS giả Đã xác minh                                                          | Mở từ Moodle công khai thật; màn hình web                                                |
| AC-70 | Gói Miễn phí gọi API khai báo bị từ chối (`lti/self-declared-lms.spec.ts`)                                                                                                                                        | Màn hình web giải thích cần gói Pro                                                      |
| AC-71 | `sub` đã nối tài khoản khác bị từ chối, mã mở không đổi được thành phiên (`lti/self-declared-lms.spec.ts`); email giả không đăng nhập được (unit)                                                                 |                                                                                          |
| AC-72 | `http://`, `localhost`, IP nội bộ bị từ chối khi lưu; dòng trỏ vào máy cục bộ có sẵn trong database không được gọi (`lti/self-declared-lms.spec.ts`); chuyển hướng không được theo (unit)                         |                                                                                          |
| AC-73 | Chủ lớp cũ mất vai trò Giảng viên vẫn mở lớp, danh sách và bảng điểm (`classes/personal-class.spec.ts`)                                                                                                           | Lớp mới nằm trong không gian cá nhân (kiểm ở unit)                                       |
| AC-77 | Admin đổi tên, lưu trữ nhóm, thôi vai trò hay loại Admin khác, đóng bài của Chủ nhóm đều bị từ chối; gói Miễn phí đặt Admin thứ hai bị chặn (`classes/personal-class.spec.ts`)                                    | Màn hình web                                                                             |
| AC-78 | Admin bị loại không mở được nhóm; bài đã giao vẫn nhận bài làm, Chủ nhóm đóng được, bảng điểm giữ cột (`classes/personal-class.spec.ts`)                                                                          | Màn hình web                                                                             |
| AC-79 | Lên Admin thì lượt dở được chốt, xem được báo cáo, không làm bài của nhóm; thôi Admin chỉ làm được bài giao sau đó (`classes/personal-class.spec.ts`)                                                             | Màn hình web                                                                             |

## 5. Kiểm tra hợp đồng, database, bảo mật và realtime

Ngoài các luồng nghiệp vụ, bộ e2e có các nhóm kiểm tra chung dưới đây. Chúng không cần sửa khi thêm endpoint: nhóm hợp đồng và bảo mật lấy danh sách route từ Swagger (`/api/docs-json`) của API đang chạy.

| Nhóm     | Tệp                                  | Kiểm tra gì                                                                                                                                                                                                                                                                                                                                    |
| -------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hợp đồng | `contract/openapi-vs-docs.spec.ts`   | Mọi route trong Swagger có dòng ở `docs/backend/rest-api.md` và ngược lại, không ghi trùng; lỗi 400, 401, 404 đúng dạng `ProblemDetails`, `code` thuộc `ERROR_CODES`                                                                                                                                                                           |
| Database | `database/constraints.spec.ts`       | Database tự chặn dữ liệu sai: email, mã lớp, MSSV trong tổ chức, PIN phiên chưa kết thúc không trùng; một lượt làm mỗi bài giao; khoá ngoại; số sao 1–5                                                                                                                                                                                        |
| Database | `database/auth-user-trigger.spec.ts` | Trigger tạo tài khoản khi Supabase Auth có người dùng mới: tên từ form đăng ký, Google, Microsoft (`full_name`), thiếu tên thì lấy phần đầu email; ngôn ngữ                                                                                                                                                                                    |
| Bảo mật  | `security/unauthenticated.spec.ts`   | Gọi mọi route khi chưa đăng nhập: route không ghi "Mở" ở cột Quyền trả `401`, không route nào trả `5xx`; token người tham gia sai không đọc được phiên                                                                                                                                                                                         |
| Bảo mật  | `security/rate-limit.spec.ts`        | Vượt giới hạn tần suất trả `429 RATE_LIMITED` kèm `Retry-After`, web khác origin đọc được header này                                                                                                                                                                                                                                           |
| Realtime | `realtime/live-socket.spec.ts`       | Bắt tay Socket.IO từ chối người không có quyền (không token, token sai, token phiên khác, giảng viên khác); tín hiệu tới đúng phòng theo ADR-0003 mục 4; tín hiệu chỉ kèm `state` (ba lý do cả phòng) hoặc `answered` (chỉ chủ phiên), không có đáp án (ADR-0016); `PUT` đáp án trả `state`; người bị loại nhận `participant.left` rồi bị ngắt |

Thêm endpoint thì thêm dòng vào bảng của mô-đun ở `rest-api.md`, mỗi dòng một phương thức và một đường dẫn (không gộp `GET, POST` vào một dòng), nếu không bộ hợp đồng đỏ. Route cố ý trả mã khác `401`khi chưa đăng nhập thì ghi vào`KNOWN`trong`unauthenticated.spec.ts` kèm lý do.

Kiểm tra database ngoài Jest: `pnpm nx run api-e2e:db-check` (CI chạy sau `db-migrate` và `db-seed`, trước e2e):

- Áp hết migration rồi so database với `schema.prisma` (`prisma migrate diff --exit-code`). Khác nhau nghĩa là sửa schema mà thiếu migration, hoặc migration viết tay tạo thứ schema không khai báo (lần `migrate dev` sau sẽ sinh migration xoá nó). Index có điều kiện khai báo bằng `where: raw(...)`.
- Chạy seed lần nữa: số dòng mọi bảng phải giữ nguyên.

Lệnh này chạy lại seed nên chỉ nhận database trên máy hoặc service `postgres` của CI. Database Docker dùng chung giữa nhiều worktree có thể đã áp migration của nhánh khác; khi đó tạo database riêng trong cùng container (`docker exec classail-e2e-pg createdb -U postgres classail_e2e_<tên>`) rồi trỏ `DATABASE_URL`, `DIRECT_URL` vào đó.
