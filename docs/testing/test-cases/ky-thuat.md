# Test case: Kỹ thuật (hợp đồng API, database, CI/CD)

Mô-đun này kiểm phần nền mà mọi mô-đun nghiệp vụ dựa vào. Hợp đồng API gồm tiền tố `/api/v1`, Swagger, dạng lỗi RFC 9457 kèm `code`, mã lỗi trong `@aquora/contracts`, phân trang và kiểm tra đầu vào DTO. Database gồm migration, seed, RLS, ràng buộc và chỉ mục. CI/CD gồm các workflow trong `.github/workflows`. Tài khoản mẫu lấy từ seed: Nguyễn Thu Hà `ha.nt@hcmus.edu.vn` (giảng viên HCMUS, chủ quiz và lớp mẫu), Lê Quang Vinh `vinh.lq@hcmus.edu.vn` (quản trị tổ chức HCMUS), Trần Minh `minh.tran@hcmus.edu.vn` (người học lớp A), Phạm Quang Huy `huy.pq@hcmus.edu.vn` (giảng viên B), Đội vận hành Aquora `vanhanh@hcmus.edu.vn` (quản trị nền tảng). Kiểm ở mức API e2e dùng Postgres tạm (`postgres:17-alpine`, cổng 55432 trên máy hoặc service của job CI), API chạy với `AUTH_DEV_BYPASS=true` và header `X-Dev-Account-Id` (Hà là `0b000000-0000-4000-8000-000000000001`). Dữ liệu cần có: đã chạy `api:db-migrate`, `api:db-seed` và fixtures của `apps/api-e2e`. Ca CI/CD cần quyền ghi repo trên một nhánh thử, quyền xem environment `staging` và `production`. Không chạy lệnh ghi lên Supabase dev dùng chung.

## Tóm tắt

| Mã         | Tên                                                            | Đối chiếu                           | Ưu tiên | Mức      | Tự động            |
| ---------- | -------------------------------------------------------------- | ----------------------------------- | ------- | -------- | ------------------ |
| TC-TEC-001 | Health dưới tiền tố /api/v1                                    | NFR-11                              | P1      | API e2e  | Đã có              |
| TC-TEC-002 | Swagger mở được và có đủ cách xác thực                         | NFR-08                              | P2      | API e2e  | Ứng viên           |
| TC-TEC-003 | Swagger khớp danh sách endpoint trong rest-api.md              | NFR-08                              | P2      | API e2e  | Đã có              |
| TC-TEC-004 | Lỗi nghiệp vụ trả application/problem+json                     | RB-96, NFR-02                       | P2      | Unit     | Đã có              |
| TC-TEC-005 | 400 VALIDATION_FAILED có lỗi theo trường                       | RB-01, RB-96                        | P2      | Unit     | Đã có              |
| TC-TEC-006 | Trường lạ bị từ chối, không nâng quyền qua body                | RB-98, NFR-02                       | P1      | API e2e  | Gộp vào TC-NFR-024 |
| TC-TEC-007 | Tham số phân trang sai trả 400                                 | NFR-01, NFR-17                      | P2      | API e2e  | Ứng viên           |
| TC-TEC-008 | Phân trang không trùng, không sót, vượt trang                  | BR-GST-06, NFR-01                   | P2      | API e2e  | Đã có              |
| TC-TEC-009 | Route lạ và ID không phải UUID                                 | RB-19, RB-96                        | P2      | API e2e  | Ứng viên           |
| TC-TEC-010 | JSON hỏng, tệp quá cỡ không thành 500                          | NFR-06, AC-40                       | P2      | API e2e  | Ứng viên           |
| TC-TEC-011 | Lưu được quiz ở kích thước tối đa hợp lệ                       | RB-01, RB-103, NFR-03               | P1      | API e2e  | Ứng viên           |
| TC-TEC-012 | Lỗi 500 không lộ thông tin bên trong                           | NFR-06                              | P1      | Unit     | Đã có              |
| TC-TEC-013 | Thiếu hoặc sai token trả 401                                   | NFR-02, RB-19                       | P1      | API e2e  | Đã có              |
| TC-TEC-014 | API không khởi động khi bật bypass ở production                | NFR-02, NFR-06                      | P1      | Unit     | Đã có              |
| TC-TEC-015 | Mã lỗi trong contracts không trùng, đủ ánh xạ                  | RB-96                               | P2      | Unit     | Đã có              |
| TC-TEC-016 | Mã HTTP thành công theo phương thức                            | NFR-08                              | P3      | API e2e  | Ứng viên           |
| TC-TEC-017 | Response khớp kiểu contracts, giờ ISO, serverTime              | NFR-09, RB-16                       | P2      | API e2e  | Ứng viên           |
| TC-TEC-018 | CORS chỉ nhận origin của web                                   | NFR-02, NFR-10                      | P2      | API e2e  | Một phần           |
| TC-TEC-019 | prisma migrate deploy từ database trống                        | AC-10, NFR-08                       | P1      | API e2e  | Đã có              |
| TC-TEC-020 | Migration trên Supabase tạo trigger và thu quyền               | DR-01, NFR-02                       | P2      | Kiểm tay | Kiểm tay           |
| TC-TEC-021 | schema.prisma không lệch migration                             | NFR-08, DR-02                       | P2      | API e2e  | Đã có              |
| TC-TEC-022 | Không sửa migration đã áp                                      | NFR-06, DR-08                       | P2      | CI       | Đã có              |
| TC-TEC-023 | Seed chạy lại được, chỉ dữ liệu HCMUS                          | AC-10, RB-98                        | P2      | API e2e  | Một phần           |
| TC-TEC-024 | Mọi bảng public bật RLS                                        | NFR-02                              | P1      | API e2e  | Gộp vào TC-NFR-020 |
| TC-TEC-025 | Khoá publishable không đọc ghi được bảng                       | NFR-02, NFR-12                      | P1      | Kiểm tay | Gộp vào TC-NFR-021 |
| TC-TEC-026 | Ràng buộc unique chặn bản ghi trùng                            | NFR-03, RB-10, RB-11, RB-102, AC-24 | P1      | API e2e  | Đã có              |
| TC-TEC-027 | Unique có điều kiện cho PIN và tên người tham gia              | RB-06, RB-40                        | P2      | API e2e  | Một phần           |
| TC-TEC-028 | Khoá ngoại giữ quiz đã có hoạt động                            | RB-04, AC-08                        | P1      | API e2e  | Ứng viên           |
| TC-TEC-029 | Xoá quiz chưa có hoạt động xoá dữ liệu con                     | DR-28, DR-29, DR-30                 | P2      | API e2e  | Ứng viên           |
| TC-TEC-030 | Xoá người dùng Auth không xoá dòng accounts                    | RB-64, AC-23, DR-17                 | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-031 | Chỉ mục cho truy vấn nóng                                      | NFR-01, NFR-17                      | P3      | API e2e  | Ứng viên           |
| TC-TEC-032 | Nhật ký thao tác không chứa dữ liệu cá nhân                    | DR-19, RB-69, NFR-07                | P2      | Unit     | Đã có              |
| TC-TEC-033 | Sao lưu và khôi phục database                                  | NFR-06, AC-10, DR-08                | P1      | Kiểm tay | Gộp vào TC-NFR-045 |
| TC-TEC-034 | CI chặn PR đỏ ở lockfile, format, lint, test, typecheck, build | NFR-08                              | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-035 | check-structure chặn tệp mới trong apps/api/src                | NFR-08                              | P2      | Kiểm tay | Kiểm tay           |
| TC-TEC-036 | check-i18n chặn chữ tiếng Việt viết cứng                       | RB-96, AC-37                        | P2      | Kiểm tay | Gộp vào TC-NFR-043 |
| TC-TEC-037 | e2e trên Postgres tạm, chế độ nghiêm                           | NFR-08, AC-10                       | P2      | Kiểm tay | Kiểm tay           |
| TC-TEC-038 | Key Jira theo tiêu đề PR và tự động hoá Jira                   | NFR-08, NFR-11                      | P3      | Kiểm tay | Kiểm tay           |
| TC-TEC-039 | deploy-staging sau CI xanh trên main                           | NFR-08, NFR-11                      | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-040 | deploy-production kiểm tra trước khi duyệt                     | NFR-06, NFR-08                      | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-041 | deploy-production dừng chờ duyệt                               | NFR-06, NFR-07                      | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-042 | Quay về bản cũ dùng lại image                                  | NFR-06, DR-08                       | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-043 | Production không có bypass, đăng nhập nhanh, seed              | NFR-02, NFR-06                      | P1      | Kiểm tay | Kiểm tay           |
| TC-TEC-044 | health-check báo lỗi kéo dài quá 5 phút                        | NFR-11                              | P2      | Kiểm tay | Gộp vào TC-NFR-029 |
| TC-TEC-045 | Hướng dẫn cài đặt và cấu hình mẫu không chứa bí mật            | NFR-08, AC-10                       | P2      | Kiểm tay | Kiểm tay           |
| TC-TEC-046 | actionlint chặn workflow sai                                   | NFR-08                              | P2      | CI       | Đã có              |
| TC-TEC-047 | Smoke sau deploy staging và production                         | NFR-08, NFR-11                      | P1      | CI       | Đã có              |
| TC-TEC-048 | Web e2e chạy trên bản build trong CI                           | NFR-08                              | P2      | CI       | Đã có              |

## TC-TEC-001: Health dưới tiền tố /api/v1

- Đối chiếu: NFR-11
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/api/api.spec.ts` (GET /api/v1/health / trả trạng thái API); `apps/api/src/modules/health/health.service.spec.ts` (HealthService / báo not_configured, up, down)
- Tiền điều kiện: API chạy ở cổng 3333, có `DATABASE_URL` trỏ Postgres tạm.
- Bước:
  1. Gọi `GET /api/v1/health` không kèm token.
  2. Dừng container Postgres rồi gọi lại.
- Kết quả mong đợi: Bước 1 trả 200, body có `status: "ok"`, `database: "up"`. Bước 2 vẫn trả 200 với `database: "down"`, không treo quá 30 giây. Workflow deploy và health-check dựa vào chuỗi `"database":"up"`.

## TC-TEC-002: Swagger mở được và có đủ cách xác thực

- Đối chiếu: NFR-08
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: API chạy ở cổng 3333.
- Bước:
  1. Mở `http://localhost:3333/api/docs`.
  2. Gọi `GET /api/docs-json`.
  3. Đọc `components.securitySchemes` và `servers`, `paths` trong JSON.
- Kết quả mong đợi: Bước 1 trả 200, trang Swagger UI có tiêu đề "Aquora API". Bước 2 trả JSON OpenAPI 3 hợp lệ. Có ba scheme `supabase` (bearer JWT), `participant` (header `X-Participant-Token`), `dev-account` (header `X-Dev-Account-Id`). Mọi đường dẫn bắt đầu bằng `/api/v1/`.

## TC-TEC-003: Swagger khớp danh sách endpoint trong rest-api.md

- Đối chiếu: NFR-08
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/contract/openapi-vs-docs.spec.ts` (mọi route trong Swagger có dòng trong `docs/backend/rest-api.md` và ngược lại, không có dòng trùng)
- Tiền điều kiện: Có `docs/backend/rest-api.md` mục 2 và `/api/docs-json` của cùng commit.
- Bước:
  1. Đọc mọi dòng bảng ở mục 2 của `rest-api.md` thành cặp (phương thức, đường dẫn), thêm tiền tố `/api/v1`.
  2. Đọc mọi cặp (phương thức, đường dẫn) trong `paths` của `/api/docs-json`, đổi `{param}` cho cùng dạng.
  3. So hai tập.
- Kết quả mong đợi: Hai tập bằng nhau. Endpoint có trong code mà thiếu trong tài liệu, hay ngược lại, được liệt kê rõ và làm test đỏ. Không có route nào còn trả `501 NOT_IMPLEMENTED`.

## TC-TEC-004: Lỗi nghiệp vụ trả application/problem+json

- Đối chiếu: RB-96, NFR-02
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/errors/problem-details.filter.spec.ts` (ProblemDetailsFilter / lỗi nghiệp vụ: status theo mã, application/problem+json, thông báo tiếng Việt; không có quyền và không tìm thấy dùng 403, 404 với mã riêng của mô-đun; hết hạn trả 410); `apps/api-e2e/src/contract/openapi-vs-docs.spec.ts` (404, 401, 400 qua HTTP thật trả `application/problem+json` đủ `type`, `title`, `status`, `code`; `code` thuộc `ERROR_CODES`)
- Tiền điều kiện: Không cần database.
- Bước:
  1. Ném `AppError('ASSIGNMENT_CLOSED', 'Bài đã đóng, không lưu thêm được.')` qua `ProblemDetailsFilter`.
  2. Lặp với `NOT_OWNER`, `CLASS_NOT_FOUND`, `INVITATION_EXPIRED`.
- Kết quả mong đợi: Bước 1 trả 409, `Content-Type: application/problem+json`, body đúng `{ type: "https://aquora.vn/errors/assignment-closed", title: "Trạng thái hiện tại không cho phép", status: 409, code: "ASSIGNMENT_CLOSED", detail: "Bài đã đóng, không lưu thêm được." }`. Bước 2 lần lượt trả 403, 404, 410 với `code` tương ứng.

## TC-TEC-005: 400 VALIDATION_FAILED có lỗi theo trường

- Đối chiếu: RB-01, RB-96
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/errors/problem-details.filter.spec.ts` (ProblemDetailsFilter / dữ liệu không hợp lệ: 400 VALIDATION_FAILED kèm lỗi theo từng trường, có đường dẫn mảng lồng nhau)
- Tiền điều kiện: Không cần database.
- Bước:
  1. Cho ValidationPipe toàn cục kiểm body quiz có `title: ""`, `questionDuration: 2`, câu thứ hai có `text: ""` và lựa chọn thứ hai rỗng.
- Kết quả mong đợi: 400, `code: "VALIDATION_FAILED"`, `detail: "Có 4 trường chưa hợp lệ."`, `errors` gồm `title`, `questionDuration`, `questions[1].text`, `questions[1].options[1].text`, mỗi dòng có câu tiếng Việt (ví dụ "Tên quiz không được để trống.").

## TC-TEC-006: Trường lạ bị từ chối, không nâng quyền qua body

- Đối chiếu: RB-98, NFR-02
- Ưu tiên: P1
- Gộp vào: TC-NFR-024. Cùng gửi trường lạ qua `PATCH /me`, mong 400 `VALIDATION_FAILED`. Chạy và ghi kết quả ở TC-NFR-024; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-TEC-007: Tham số phân trang sai trả 400

- Đối chiếu: NFR-01, NFR-17
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Đăng nhập Hà.
- Bước:
  1. Gọi `GET /api/v1/quizzes?pageSize=101`.
  2. Gọi `GET /api/v1/quizzes?page=0`.
  3. Gọi `GET /api/v1/quizzes?pageSize=abc`.
  4. Gọi `GET /api/v1/public-quizzes?q=` với chuỗi 101 ký tự.
  5. Gọi `GET /api/v1/quizzes?pageSize=100`.
- Kết quả mong đợi: Bước 1 đến 4 trả 400 `VALIDATION_FAILED` với `errors` lần lượt `pageSize` "Tối đa 100.", `page` "Tối thiểu 1.", `pageSize` "Phải là số nguyên.", `q` "Tối đa 100 ký tự.". Bước 5 trả 200, `meta.pageSize = 100`.

## TC-TEC-008: Phân trang không trùng, không sót, vượt trang

- Đối chiếu: BR-GST-06, NFR-01
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/public-quizzes/public-quiz-search.spec.ts` (Tìm quiz công khai (SCRUM-213) / phân trang từng quiz một cho đúng danh sách đầy đủ, không trùng, không sót; trang vượt quá tổng thì rỗng nhưng vẫn báo đúng tổng)
- Tiền điều kiện: Seed có ít nhất một quiz công khai có chữ "CSC" trong tên hay mô tả.
- Bước:
  1. Gọi `GET /api/v1/public-quizzes?q=csc&pageSize=100`, ghi `meta.total` và danh sách id.
  2. Gọi lần lượt `page=1..total` với `pageSize=1`.
  3. Gọi `page=total+1&pageSize=1`.
- Kết quả mong đợi: Bước 2 mỗi trang có `meta = { page, pageSize: 1, total }`, ghép lại đúng danh sách bước 1, không trùng id. Bước 3 trả `data: []` và `meta.total` bằng tổng ở bước 1.

## TC-TEC-009: Route lạ và ID không phải UUID

- Đối chiếu: RB-19, RB-96
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Đăng nhập Hà.
- Bước:
  1. Gọi `GET /api/v1/khong-ton-tai`.
  2. Gọi `GET /health` (không có tiền tố).
  3. Gọi `GET /api/v1/quizzes/123`.
  4. Gọi `GET /api/v1/quizzes/<UUID ngẫu nhiên không có trong database>`.
- Kết quả mong đợi: Bước 1 và 2 trả 404 dạng problem+json, `code: "NOT_FOUND"`. Bước 3 trả 400 `VALIDATION_FAILED`, không phải 500. Bước 4 trả 404 `QUIZ_NOT_FOUND`. `detail` hiện cho người dùng là tiếng Việt.
- Ghi chú: code hiện để `ParseUUIDPipe` và lỗi route của Nest đi qua nhánh `HttpException` của filter, nên `detail` là câu tiếng Anh mặc định ("Validation failed (uuid is expected)", "Cannot GET ..."); web tiếng Việt hiện thẳng `detail` (RB-96).

## TC-TEC-010: JSON hỏng, tệp quá cỡ không thành 500

- Đối chiếu: NFR-06, AC-40
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Đăng nhập Hà; Hà có quiz nháp "Cấu trúc dữ liệu" (`<quizId>`); bucket `quiz-covers` đã có trên database thử.
- Bước:
  1. Gọi `POST /api/v1/quizzes`, `Content-Type: application/json`, body `{"title": ` (JSON cắt cụt).
  2. Gọi `PUT /api/v1/quizzes/<quizId>/cover` với tệp PNG 3 MB ở trường `file`.
  3. Gọi lại với tệp PDF đổi đuôi thành `.jpg`, 100 KB.
- Kết quả mong đợi: Bước 1 trả 400 dạng problem+json, `code: "VALIDATION_FAILED"`, không có stack trace hay tên thư viện trong body. Bước 2 và 3 trả 422 `QUIZ_COVER_INVALID` với thông báo tiếng Việt nói rõ giới hạn 2 MB và loại tệp cho phép. Không có bước nào trả 500.
- Ghi chú: code hiện đặt giới hạn multer ở `QUIZ_COVER_MAX_BYTES + 1`, nên tệp 3 MB có thể bị multer chặn trước với 413, và filter gán `code: "VALIDATION_FAILED"`, `title: "Lỗi"`, `detail` tiếng Anh cho mọi `HttpException` 4xx không có trong `CODE_BY_STATUS`. Cần chạy thử để xác nhận.

## TC-TEC-011: Lưu được quiz ở kích thước tối đa hợp lệ

- Đối chiếu: RB-01, RB-103, NFR-03
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Đăng nhập Hà; Hà có quiz nháp `<quizId>`, biết `version` hiện tại.
- Bước:
  1. Dựng body `PUT /api/v1/quizzes/<quizId>` có 100 câu trắc nghiệm một đáp án. Mỗi câu: `text` 500 ký tự tiếng Việt có dấu, 4 lựa chọn mỗi lựa chọn 200 ký tự, giải thích 1000 ký tự (body khoảng 300 đến 450 KB).
  2. Gửi request kèm `version`.
  3. Gọi `GET /api/v1/quizzes/<quizId>`.
  4. Gửi body có 101 câu.
- Kết quả mong đợi: Bước 2 trả 200, `version` tăng 1. Bước 3 trả đủ 100 câu, giải thích giữ nguyên từng ký tự. Bước 4 bị từ chối bằng lỗi theo trường hay `422 QUIZ_INVALID` có câu tiếng Việt nêu giới hạn 100 câu, không phải 413 hay 500.
- Ghi chú: code hiện không cấu hình giới hạn kích thước body JSON trong `apps/api/src/main.ts`; body-parser của Express mặc định 100 KB, nhỏ hơn một quiz tối đa hợp lệ theo RB-01 và RB-103.

## TC-TEC-012: Lỗi 500 không lộ thông tin bên trong

- Đối chiếu: NFR-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/errors/problem-details.filter.spec.ts` (ProblemDetailsFilter / lỗi không lường trước: 500 INTERNAL_ERROR, không lộ thông tin bên trong); `scrubEvent (F37, NFR-06)` (bỏ người dùng, body, cookie, query và header chứa token trước khi gửi Sentry)
- Liên quan: TC-NFR-023 (phần lỗi API không lộ chi tiết)
- Tiền điều kiện: Không cần database.
- Bước:
  1. Ném `new Error('connect ECONNREFUSED 10.0.0.5:6543 password=...')` qua filter.
  2. Cho `scrubEvent` một sự kiện Sentry có email `sv@hcmus.edu.vn`, header `Authorization`, body có đáp án.
- Kết quả mong đợi: Bước 1 trả đúng `{ type: ".../internal-error", title: "Lỗi", status: 500, code: "INTERNAL_ERROR", detail: "Máy chủ gặp lỗi. Thử lại sau." }`, lỗi gốc chỉ vào log máy chủ. Bước 2 không còn email, token, body, cookie, query.

## TC-TEC-013: Thiếu hoặc sai token trả 401

- Đối chiếu: NFR-02, RB-19
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/security/unauthenticated.spec.ts` (gọi mọi route trong Swagger không token: route không ghi "Mở" trả 401, không route nào 5xx). Token sai chữ ký cần Supabase thật, còn kiểm tay trên staging
- Tiền điều kiện: API chạy với `AUTH_DEV_BYPASS=true` trên Postgres tạm.
- Bước:
  1. Gọi `GET /api/v1/me` không có header xác thực.
  2. Gọi `GET /api/v1/quizzes` với `Authorization: Bearer abc.def.ghi`.
  3. Gọi `GET /api/v1/me` với `X-Dev-Account-Id: 00000000-0000-4000-8000-000000000999` (không có trong `accounts`).
  4. Gọi `GET /api/v1/public-quizzes` không có header (route Mở).
- Kết quả mong đợi: Bước 1 đến 3 trả 401 dạng problem+json, `code: "UNAUTHENTICATED"`, không lộ lý do kỹ thuật của JWT. Bước 4 trả 200 dạng `{ data, meta }`.

## TC-TEC-014: API không khởi động khi bật bypass ở production

- Đối chiếu: NFR-02, NFR-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (validateEnv (DoD F12) / API từ chối khởi động khi AUTH_DEV_BYPASS bật cùng NODE_ENV=production)
- Liên quan: TC-NFR-019 (chặn bypass ở production)
- Tiền điều kiện: Không cần database.
- Bước:
  1. Gọi `validateEnv` với `NODE_ENV=production`, `AUTH_DEV_BYPASS=true` và đủ biến bắt buộc.
  2. Lặp với `AUTH_DEV_BYPASS=false`.
  3. Lặp với `NODE_ENV=production` mà thiếu `TRUST_PROXY`.
- Kết quả mong đợi: Bước 1 ném lỗi có dòng "AUTH_DEV_BYPASS: không được bật ở production". Bước 2 không lỗi. Bước 3 ném lỗi có dòng "TRUST_PROXY: bắt buộc ở production".

## TC-TEC-015: Mã lỗi trong contracts không trùng, đủ ánh xạ

- Đối chiếu: RB-96
- Ưu tiên: P2
- Loại: Ngôn ngữ
- Mức: Unit
- Tự động: Đã có: `libs/shared/contracts/src/lib/statuses.spec.ts` (error codes / has no duplicates)
- Tiền điều kiện: Không cần database.
- Bước:
  1. Chạy test của `@aquora/contracts`.
  2. Chạy typecheck của `api` và `@aquora/web-core`.
  3. So các mã ở bảng "Lỗi" mục 1 của `docs/backend/rest-api.md` với `ERROR_CODES`.
- Kết quả mong đợi: `ERROR_CODES` không có mã trùng. Thêm một mã vào `ERROR_CODES` mà không thêm vào `ERROR_HTTP_STATUS` (`apps/api/src/common/errors/app-error.ts`) hay `ERROR_MESSAGES_EN` (`libs/shared/web-core/src/i18n/errors.ts`) thì typecheck đỏ. Mọi mã trong bảng tài liệu có trong `ERROR_CODES`.

## TC-TEC-016: Mã HTTP thành công theo phương thức

- Đối chiếu: NFR-08
- Ưu tiên: P3
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Đăng nhập Hà; lớp mẫu CSC10004 của Hà có mã lớp; Trần Minh là người học HCMUS.
- Bước:
  1. Gọi `POST /api/v1/quizzes` tạo quiz nháp.
  2. Gọi `DELETE /api/v1/quizzes/<id vừa tạo>`.
  3. Đăng nhập Trần Minh, gọi `POST /api/v1/class-enrollments` với mã lớp hai lần.
  4. Gọi `POST /api/v1/public-quizzes/<quizId công khai>/plays`.
  5. Gọi `DELETE /api/v1/quizzes/<quizId>/cover`.
- Kết quả mong đợi: Bước 1 trả 201 kèm `QuizDetail` và header `Location` trỏ tới `/api/v1/quizzes/<id>`. Bước 2 trả 204, body rỗng. Bước 3 cả hai lần trả 200, lần hai `alreadyMember: true`. Bước 4 trả 204. Bước 5 trả 200 kèm `QuizDetail` (ngoại lệ đã ghi trong tài liệu).
- Ghi chú: code hiện không đặt header `Location` ở bất kỳ route `POST` tạo mới nào (không có trong `apps/api/src`), lệch quy ước ở `docs/backend/rest-api.md` mục 1.

## TC-TEC-017: Response khớp kiểu contracts, giờ ISO, serverTime

- Đối chiếu: NFR-09, RB-16
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Fixtures e2e có bài giao A đang mở và một phiên live đang chạy của Hà.
- Bước:
  1. Sinh JSON Schema từ kiểu `MeResponse`, `Paginated<QuizSummary>`, `PublicQuizDetail`, `AttemptView`, `LiveHostView`, `ParticipantStateView` trong `@aquora/contracts`.
  2. Gọi `GET /api/v1/me`, `GET /api/v1/quizzes`, `GET /api/v1/public-quizzes/<id>`, `GET /api/v1/attempts/<id>` (Trần Minh), trạng thái live của khách.
  3. Kiểm từng response với schema.
- Kết quả mong đợi: Mọi response khớp schema, khoá viết camelCase, ID là UUID, thời gian dạng ISO 8601 UTC kết thúc bằng `Z`. Response của lượt làm và live có `serverTime`. Response của người làm và khách không có `correctIndex`, đáp án đúng hay giải thích trước khi công bố.

## TC-TEC-018: CORS chỉ nhận origin của web

- Đối chiếu: NFR-02, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Một phần: `apps/api-e2e/src/security/rate-limit.spec.ts` (CORS cho đọc `Retry-After`); `tools/scripts/smoke-after-deploy.mjs` (preflight từ origin của web được nhận, chạy sau deploy). Origin lạ bị từ chối: Ứng viên: API e2e
- Tiền điều kiện: API chạy với `WEB_ORIGIN=http://localhost:3000,http://localhost:3001`.
- Bước:
  1. Gửi preflight `OPTIONS /api/v1/quizzes` với `Origin: http://localhost:3000`.
  2. Lặp với `Origin: https://evil.example`.
  3. Gửi request thật từ `http://localhost:3000` tới một route bị giới hạn tần suất cho tới khi nhận 429.
- Kết quả mong đợi: Bước 1 có `Access-Control-Allow-Origin: http://localhost:3000`. Bước 2 không có header này. Bước 3 trả 429 `RATE_LIMITED`, có `Retry-After` và `Access-Control-Expose-Headers` chứa `Retry-After`.

## TC-TEC-019: prisma migrate deploy từ database trống

- Đối chiếu: AC-10, NFR-08
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `.github/workflows/ci.yml` (job main, bước e2e: `api:db-generate`, `api:db-migrate`, `api:db-seed` trên service `postgres:17-alpine` mới)
- Tiền điều kiện: Container `postgres:17-alpine` mới, database `aquora_e2e` rỗng, không có schema `auth`.
- Bước:
  1. Đặt `DATABASE_URL` và `DIRECT_URL` trỏ container.
  2. Chạy `pnpm nx run api:db-migrate`.
  3. Đọc `_prisma_migrations`.
  4. Chạy lại bước 2.
- Kết quả mong đợi: Bước 2 áp đủ 27 migration theo thứ tự tên thư mục, không lỗi dù không có schema `auth` hay role `anon`. Bước 3 có 27 dòng, `finished_at` khác null, `rolled_back_at` null. Bước 4 báo không còn migration nào cần áp.

## TC-TEC-020: Migration trên Supabase tạo trigger và thu quyền

- Đối chiếu: DR-01, NFR-02
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Supabase chạy trên máy (`docs/backend/supabase.md` mục 7) hoặc dự án staging, đã áp migration.
- Bước:
  1. Tạo người dùng Auth `thu.nghiem@hcmus.edu.vn` có metadata `name: "Ngô Thử Nghiệm"`.
  2. Đọc `public.accounts` theo id người dùng.
  3. Gọi `POST /rest/v1/rpc/handle_new_auth_user` bằng khoá publishable.
- Kết quả mong đợi: Bước 2 có đúng một dòng cùng id, email và tên. Bước 3 bị từ chối (không có quyền EXECUTE), không tạo dòng nào.

## TC-TEC-021: schema.prisma không lệch migration

- Đối chiếu: NFR-08, DR-02
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `pnpm nx run api-e2e:db-check` trong CI (`prisma migrate diff` từ database đã migrate tới `schema.prisma`, lệch thì đỏ)
- Tiền điều kiện: Database tạm đã migrate như TC-TEC-019.
- Bước:
  1. Chạy `prisma migrate diff --from-url <database tạm> --to-schema-datamodel apps/api/prisma/schema.prisma --exit-code` (hoặc so từ thư mục migration với shadow database).
  2. Thêm thử một trường vào `schema.prisma` mà không thêm migration, chạy lại.
- Kết quả mong đợi: Bước 1 thoát mã 0, không có câu SQL nào. Bước 2 thoát mã 2 và in câu `ALTER TABLE` còn thiếu.
- Ghi chú: CI hiện chưa có bước so `schema.prisma` với migration; lệch chỉ lộ khi API chạy truy vấn vào cột chưa có.

## TC-TEC-022: Không sửa migration đã áp

- Đối chiếu: NFR-06, DR-08
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: CI
- Tự động: Đã có: bước "Không sửa migration đã có" trong `.github/workflows/ci.yml` (PR có tệp migration cũ bị sửa, xoá, đổi tên thì đỏ)
- Tiền điều kiện: Nhánh thử từ `main`; quyền đọc database staging.
- Bước:
  1. Sửa một dòng chú thích trong `apps/api/prisma/migrations/20261107000000_init/migration.sql`, mở PR thử.
  2. Trên database staging chạy `prisma migrate status`.
- Kết quả mong đợi: PR bị người review chặn theo `AGENTS.md` và `docs/git-workflow.md` mục 5 (thay đổi DB ghi rõ, có cách rollback). Bước 2 không báo migration nào "modified after applied".
- Ghi chú: CI hiện không có bước tự chặn PR sửa thư mục migration đã có trên `main`; `prisma migrate deploy` không kiểm checksum của migration đã áp.

## TC-TEC-023: Seed chạy lại được, chỉ dữ liệu HCMUS

- Đối chiếu: AC-10, RB-98
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Một phần: `pnpm nx run api-e2e:db-check` (chạy seed lần hai, số dòng mọi bảng không đổi). Kiểm chỉ có dữ liệu HCMUS: Kiểm tay
- Tiền điều kiện: Database tạm đã migrate, không có `SUPABASE_URL` (seed chèn thẳng `accounts` với id cố định).
- Bước:
  1. Chạy `pnpm nx run api:db-seed`, đếm dòng `accounts`, `organizations`, `org_members`, `quizzes`, `questions`, `classes`, `class_members`, `assignments`.
  2. Chạy lại bước 1.
  3. Truy vấn email trong `accounts` và `org_members`, tên miền trong `organizations`.
  4. Truy vấn `is_platform_admin` của `vanhanh@hcmus.edu.vn`.
- Kết quả mong đợi: Hai lần chạy đều thành công, số dòng mọi bảng bằng nhau; `accounts` có 38 dòng, id dạng `0b000000-0000-4000-8000-0000000000NN`. Mọi email kết thúc bằng `@hcmus.edu.vn` hoặc `@csc.hcmus.edu.vn`; hai tổ chức có tên miền `hcmus.edu.vn` và `csc.hcmus.edu.vn`. Chỉ `vanhanh@hcmus.edu.vn` có `is_platform_admin = true`.

## TC-TEC-024: Mọi bảng public bật RLS

- Đối chiếu: NFR-02
- Ưu tiên: P1
- Gộp vào: TC-NFR-020. Cùng câu truy vấn `pg_tables` và cùng kết quả. Chạy và ghi kết quả ở TC-NFR-020; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-TEC-025: Khoá publishable không đọc ghi được bảng

- Đối chiếu: NFR-02, NFR-12
- Ưu tiên: P1
- Gộp vào: TC-NFR-021. Cùng gọi `/rest/v1/accounts` bằng publishable key. Chạy và ghi kết quả ở TC-NFR-021; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-TEC-026: Ràng buộc unique chặn bản ghi trùng

- Đối chiếu: NFR-03, RB-10, RB-11, RB-102, AC-24
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/database/constraints.spec.ts` (email tài khoản, mã lớp, email và MSSV trong tổ chức, một lượt mỗi bài giao, một đáp án mỗi câu live; mỗi ca chạy trong giao dịch rồi rollback)
- Tiền điều kiện: Database tạm có seed và fixtures (lượt làm đang dở của Trần Minh ở bài giao A, phiên live có người tham gia đã trả lời câu 0).
- Bước:
  1. Trong một transaction, chèn dòng `attempts` thứ hai cho cùng `(assignment_id, account_id)` của Trần Minh.
  2. Chèn dòng `live_answers` thứ hai cùng `(participant_id, question_index = 0)`.
  3. Chèn dòng trùng `(quiz_id, account_id)` vào `quiz_ratings` và `quiz_plays`, trùng `(quiz_id, reporter_id)` vào `quiz_reports`.
  4. Chèn `org_members` trùng `(org_id, email)` và `classes` trùng `code`.
  5. Rollback transaction.
- Kết quả mong đợi: Mỗi lệnh chèn lỗi `23505 unique_violation`. Số dòng các bảng không đổi sau rollback. API dựa vào các ràng buộc này nên gửi lặp không tạo lượt, đáp án, đánh giá hay báo cáo thứ hai.

## TC-TEC-027: Unique có điều kiện cho PIN và tên người tham gia

- Đối chiếu: RB-06, RB-40
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Một phần: `apps/api-e2e/src/database/constraints.spec.ts` (PIN trùng với phiên đang mở bị chặn, phiên ENDED dùng lại được PIN). Tên người tham gia trùng trong phiên: Ứng viên: API e2e
- Tiền điều kiện: Database tạm có một phiên live `WAITING` của Hà, PIN `482915`.
- Bước:
  1. Chèn phiên live thứ hai trạng thái `RUNNING` cùng PIN `482915`.
  2. Đổi phiên đầu sang `ENDED`, chèn lại bước 1.
  3. Trong phiên đang mở, chèn hai người tham gia cùng tên "Minh Anh", `kicked_at` null.
  4. Đặt `kicked_at` cho người đầu, chèn lại người thứ hai.
- Kết quả mong đợi: Bước 1 lỗi `23505` trên chỉ mục `live_sessions_active_pin_key`. Bước 2 thành công. Bước 3 lỗi `23505` trên `live_participants_active_name_key`. Bước 4 thành công.

## TC-TEC-028: Khoá ngoại giữ quiz đã có hoạt động

- Đối chiếu: RB-04, AC-08
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Fixtures có quiz 1 của Hà đã dùng cho bài giao A và một phiên live.
- Bước:
  1. Trong transaction, `DELETE FROM quizzes WHERE id = <quiz 1>`.
  2. Gọi `DELETE /api/v1/quizzes/<quiz 1>` bằng tài khoản Hà.
  3. Đếm `assignments`, `attempts`, `live_sessions`, `live_answers` của quiz 1.
- Kết quả mong đợi: Bước 1 lỗi `23503 foreign_key_violation` (khoá `assignments.quiz_id` và `live_sessions.quiz_id` là `Restrict`). Bước 2 trả 409 `QUIZ_HAS_ACTIVITIES` với câu tiếng Việt. Bước 3 không đổi so với trước.

## TC-TEC-029: Xoá quiz chưa có hoạt động xoá dữ liệu con

- Đối chiếu: DR-28, DR-29, DR-30
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Quiz nháp của Hà chưa có hoạt động, có 3 câu, một dòng `quiz_ratings`, một dòng `quiz_plays`, một dòng `quiz_reports`, một dòng `quiz_moderations` (chèn thẳng cho test).
- Bước:
  1. Gọi `DELETE /api/v1/quizzes/<quizId>` bằng tài khoản Hà.
  2. Đếm dòng theo `quiz_id` ở `questions`, `quiz_ratings`, `quiz_plays`, `quiz_reports`, `quiz_moderations`, `subject_quizzes`.
- Kết quả mong đợi: Bước 1 trả 204. Bước 2 mọi bảng còn 0 dòng của quiz đó. Tài khoản Hà và các quiz khác không đổi.

## TC-TEC-030: Xoá người dùng Auth không xoá dòng accounts

- Đối chiếu: RB-64, AC-23, DR-17
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Supabase chạy trên máy, đã seed; `learner05@hcmus.edu.vn` (Phạm Gia Hân) có lượt đã nộp ở bài giao mẫu.
- Bước:
  1. Đếm `attempts`, `attempt_answers`, `class_members` của Hân.
  2. Đăng nhập Hân, gọi `DELETE /api/v1/me` với `confirmEmail` đúng.
  3. Kiểm `auth.users` và `public.accounts` theo id của Hân.
  4. Đếm lại như bước 1.
- Kết quả mong đợi: Bước 3: không còn dòng trong `auth.users`; dòng `accounts` vẫn còn, `deleted_at` khác null, email và tên đã ẩn danh. Bước 4 bằng bước 1. Không có khoá ngoại từ `public.accounts` sang `auth.users` gây xoá dây chuyền.

## TC-TEC-031: Chỉ mục cho truy vấn nóng

- Đối chiếu: NFR-01, NFR-17
- Ưu tiên: P3
- Loại: Hiệu năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Database tạm đã migrate và seed; `ANALYZE` đã chạy.
- Bước:
  1. Truy vấn `pg_indexes` của `live_sessions`, `live_participants`, `quizzes`, `notifications`, `audit_logs`, `quiz_moderations`.
  2. Chạy `EXPLAIN` cho tìm phiên theo PIN đang mở, danh sách quiz công khai theo `(visibility, status)`, thông báo chưa đọc theo `(account_id, read_at)`.
- Kết quả mong đợi: Có các chỉ mục `live_sessions(pin, status)`, `live_participants(session_id)`, `quizzes(visibility, status)`, `notifications(account_id, read_at)`, `audit_logs(at)`, `quiz_moderations(status, created_at)`. Kế hoạch truy vấn dùng chỉ mục, không quét tuần tự khi bảng có từ 10 000 dòng.

## TC-TEC-032: Nhật ký thao tác không chứa dữ liệu cá nhân

- Đối chiếu: DR-19, RB-69, NFR-07
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/infrastructure/audit/audit.listener.spec.ts` (AuditListener / chỉ lấy trường cho phép, kể cả khi payload có email/token/đáp án)
- Liên quan: TC-NFR-025 (trường được ghi trong nhật ký)
- Tiền điều kiện: Không cần database.
- Bước:
  1. Phát sự kiện `auditAction` có thêm `email`, `token`, `answer` trong payload.
  2. Đọc cột của bảng `audit_logs` trong `schema.prisma`.
- Kết quả mong đợi: Bước 1 chỉ ghi `actorId`, `action`, `targetId`, `orgId`. Bước 2 bảng chỉ có `id`, `actor_id`, `action`, `target_id`, `org_id`, `at`; không có cột chữ tự do chứa email, tên hay đáp án.

## TC-TEC-033: Sao lưu và khôi phục database

- Đối chiếu: NFR-06, AC-10, DR-08
- Ưu tiên: P1
- Gộp vào: TC-NFR-045. Cùng khôi phục vào dự án tạm, đếm dòng và gọi `/health`. Chạy và ghi kết quả ở TC-NFR-045; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-TEC-034: CI chặn PR đỏ ở lockfile, format, lint, test, typecheck, build

- Đối chiếu: NFR-08
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Nhánh thử `chore/thu-ci` từ `main`, PR dạng Draft không có key Jira.
- Bước:
  1. Thêm một dependency vào `apps/web/package.json` mà không cập nhật `pnpm-lock.yaml`, push.
  2. Khôi phục, thêm tệp `.ts` sai định dạng Prettier, push.
  3. Khôi phục, thêm một test Jest luôn sai trong `libs/shared/contracts`, push.
  4. Khôi phục, thêm lỗi kiểu trong `apps/api/src`, push.
  5. Khôi phục toàn bộ, push.
- Kết quả mong đợi: Bước 1 đỏ ở `pnpm install --frozen-lockfile`. Bước 2 đỏ ở `pnpm nx format:check`. Bước 3 đỏ ở `nx affected -t lint test build typecheck` (target test). Bước 4 đỏ ở typecheck hoặc build. Ruleset `main-quality` chặn nút merge khi CI đỏ. Bước 5 xanh.

## TC-TEC-035: check-structure chặn tệp mới trong apps/api/src

- Đối chiếu: NFR-08
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Nhánh thử như TC-TEC-034.
- Bước:
  1. Thêm `apps/api/src/modules/quizzes/quizzes.helper.ts`, chạy `pnpm nx run api:check-structure`.
  2. Xoá tệp đó, đổi tên `quizzes.mapper.ts`, chạy lại.
  3. Khôi phục, chạy lại.
- Kết quả mong đợi: Bước 1 thoát mã 1, in "Tệp mới không có trong danh sách: + modules/quizzes/quizzes.helper.ts". Bước 2 in "Tệp trong danh sách bị xoá hoặc đổi tên". Bước 3 in "Cấu trúc apps/api/src khớp structure.json". Trên PR, bước tương ứng của CI đỏ.

## TC-TEC-036: check-i18n chặn chữ tiếng Việt viết cứng

- Đối chiếu: RB-96, AC-37
- Ưu tiên: P2
- Gộp vào: TC-NFR-043. Cùng chạy `check-i18n` với chuỗi viết cứng. Chạy và ghi kết quả ở TC-NFR-043; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-TEC-037: e2e trên Postgres tạm, chế độ nghiêm

- Đối chiếu: NFR-08, AC-10
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Docker trên máy; container `aquora-e2e-pg` ở cổng 55432.
- Bước:
  1. Chạy `pnpm nx run api-e2e:e2e` với `E2E_STRICT=true`, `DATABASE_URL=postgresql://postgres@localhost:55432/aquora_e2e`.
  2. Tạm đổi thân một hàm service thành `throw new NotImplementedException('TODO(SCRUM-xx)')`, chạy lại.
  3. Chạy với `E2E_DATABASE_URL` trỏ một host không phải localhost và không đặt `E2E_ALLOW_REMOTE_DB`.
  4. Chạy bước 1 hai lần liên tiếp.
- Kết quả mong đợi: Bước 1 xanh, cuối lần chạy in số kiểm tra chạy trên endpoint thật, `apps/api-e2e/test-output/e2e-checks.tsv` không có dòng 501. Bước 2 đỏ với "mong đợi HTTP ..., nhận 501". Bước 3 dừng ngay ở global-setup với lỗi "e2e không chạy trên database <host>", không ghi dữ liệu. Bước 4 lần hai vẫn xanh (fixtures đặt lại trạng thái).

## TC-TEC-038: Key Jira theo tiêu đề PR và tự động hoá Jira

- Đối chiếu: NFR-08, NFR-11
- Ưu tiên: P3
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Nhánh thử `chore/SCRUM-999-thu-key` trỏ một task thử ở trạng thái In Progress; secret `JIRA_USER_EMAIL`, `JIRA_API_TOKEN` đã cấu hình.
- Bước:
  1. Mở PR tiêu đề "chore: thử key" (thiếu key của tên nhánh).
  2. Sửa tiêu đề thành "chore: thử key [SCRUM-999]", thêm "liên quan SCRUM-998" vào mô tả.
  3. Bỏ dòng đó khỏi mô tả.
  4. Merge PR (chủ repo, Squash and merge).
  5. Trên một nhánh thử khác, làm `main` đỏ bằng commit có test sai (chỉ khi được chủ dự án cho phép), rồi sửa lại.
- Kết quả mong đợi: Bước 1 đỏ: "Tên nhánh có SCRUM-999 nhưng tiêu đề PR không có". Bước 2 CI tự chạy lại (sự kiện `edited`) và đỏ: "Mô tả PR hoặc commit nhắc key không có trong tiêu đề: SCRUM-998". Bước 3 xanh. Bước 4 workflow Jira chuyển SCRUM-999 sang Testing và thêm bình luận có link PR; task đã Testing hay Done giữ nguyên. Bước 5 job `notify-jira` tạo Bug nhãn `ci-main` hoặc bình luận vào Bug `ci-main` đang mở. Thiếu secret thì hai workflow bỏ qua kèm thông báo, không đỏ.

## TC-TEC-039: deploy-staging sau CI xanh trên main

- Đối chiếu: NFR-08, NFR-11
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Environment `staging` có `STAGING_DIRECT_URL`, `RENDER_DEPLOY_HOOK_URL`, `STAGING_API_URL`; một PR có migration mới vừa merge vào `main`.
- Bước:
  1. Theo dõi CI trên `main` rồi workflow `deploy-staging`.
  2. Kiểm GHCR có image `ghcr.io/<owner>/aquora-api:<sha>`.
  3. Kiểm `_prisma_migrations` trên database staging.
  4. Gọi `GET <STAGING_API_URL>/api/v1/health`.
  5. Chạy image trên máy: `docker run` với biến môi trường tối thiểu, đọc `whoami` trong container và liệt kê `/app`.
  6. Lặp khi CI của `main` đỏ.
- Kết quả mong đợi: Bước 1 deploy chỉ chạy sau khi CI kết thúc `success`; hai lần deploy không chạy chồng. Bước 2 có image đúng SHA. Bước 3 có migration mới. Bước 4 trả `database: "up"` trong khoảng 11 phút, quá thì job đỏ. Bước 5 tiến trình chạy bằng user `node`, image không chứa `.env` hay mã nguồn ngoài `dist`. Bước 6 job `deploy` bị bỏ qua. Thiếu secret thì bước tương ứng bỏ qua kèm thông báo.

## TC-TEC-040: deploy-production kiểm tra trước khi duyệt

- Đối chiếu: NFR-06, NFR-08
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Chủ dự án chạy; có một commit trên `main` đã deploy staging thành công, một commit chỉ có trên nhánh khác, một commit trên `main` chưa deploy staging.
- Bước:
  1. Actions, `deploy-production`, Run workflow với commit chỉ có trên nhánh khác.
  2. Lặp với commit trên `main` chưa deploy staging.
  3. Lặp với commit hợp lệ nhưng xoá image GHCR của commit đó trên repo thử.
  4. Lặp với commit hợp lệ có migration mới so với tag trước.
- Kết quả mong đợi: Bước 1 job `check` đỏ: "Commit ... không nằm trên main". Bước 2 đỏ: "Chưa có lần deploy-staging thành công". Bước 3 đỏ: "Không có image ... production chỉ dùng lại image đó". Bước 4 job `check` xanh, tóm tắt liệt kê tên migration mới và nhắc kiểm bản sao lưu. Không bước nào chạm database production trước khi duyệt.

## TC-TEC-041: deploy-production dừng chờ duyệt

- Đối chiếu: NFR-06, NFR-07
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Environment `production` có Required reviewers là chủ dự án; commit hợp lệ như TC-TEC-040 bước 4.
- Bước:
  1. Actions, `deploy-production`, Run workflow với commit hợp lệ (hoặc chủ dự án gắn tag dạng `v*.*.*`).
  2. Tại "Review deployments", bấm Reject.
  3. Chạy lại, Approve.
  4. Tạm xoá `PRODUCTION_API_URL` trên repo thử, chạy lại và Approve.
- Kết quả mong đợi: Bước 1 job `deploy` dừng chờ duyệt. Bước 2 không có migration, deploy hay thay đổi nhánh `release`. Bước 3 lần lượt migrate, deploy API, chờ `/api/v1/health` có `"database":"up"`, đẩy nhánh `release` về đúng SHA. Bước 4 đỏ ngay ở "Kiểm tra cấu hình" với "Environment production còn thiếu: PRODUCTION_API_URL", trước bước migrate. Người không phải reviewer không thấy nút Approve.

## TC-TEC-042: Quay về bản cũ dùng lại image

- Đối chiếu: NFR-06, DR-08
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging và production đang chạy bản B; bản A cũ hơn đã từng deploy cả hai nơi; không có phiên live đang chạy.
- Bước:
  1. `deploy-staging`, Run workflow với `sha` của A.
  2. `deploy-production`, Run workflow với tag của A, Approve.
  3. Đọc tên image đang chạy trên Render, nhánh `release`, `_prisma_migrations` của hai database.
- Kết quả mong đợi: Bước 1 bỏ qua build (image đã có), bước migrate không áp gì, API staging trả health ổn. Bước 2 deploy lại image `aquora-api:<sha A>`, nhánh `release` lùi về A, Vercel build lại web từ A. Bước 3 database không bị hoàn tác migration; dữ liệu ghi bởi bản B còn nguyên.
- Ghi chú: code hiện cho `deploy-staging` chạy tay với bất kỳ SHA nào, không kiểm commit nằm trên `main` như `deploy-production`.

## TC-TEC-043: Production không có bypass, đăng nhập nhanh, seed

- Đối chiếu: NFR-02, NFR-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Liên quan: TC-NFR-019 (production không có bypass hay đăng nhập nhanh)
- Tiền điều kiện: Production đã phát hành; người trực có tài khoản thật.
- Bước:
  1. Gọi `GET <PRODUCTION_API_URL>/api/v1/me` với `X-Dev-Account-Id: 0b000000-0000-4000-8000-000000000001`.
  2. Mở trang đăng nhập web production.
  3. Tìm giá trị `SEED_PASSWORD` (trong `apps/api/.env`) và chuỗi `NEXT_PUBLIC_DEV_LOGIN_PASSWORD` trong bundle JS tải về.
  4. Truy vấn `accounts` trên database production theo email `ha.nt@hcmus.edu.vn`.
  5. Đọc `deploy-production.yml`.
- Kết quả mong đợi: Bước 1 trả 401 `UNAUTHENTICATED`. Bước 2 không có khung "Đăng nhập nhanh". Bước 3 không thấy chuỗi nào. Bước 4 không có dòng (production chưa từng seed). Bước 5 chỉ có `prisma migrate deploy`, không có bước seed.

## TC-TEC-044: health-check báo lỗi kéo dài quá 5 phút

- Đối chiếu: NFR-11
- Ưu tiên: P2
- Gộp vào: TC-NFR-029. Cùng thêm URL hỏng vào `HEALTH_CHECK_URLS` và chờ email. Chạy và ghi kết quả ở TC-NFR-029; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-TEC-045: Hướng dẫn cài đặt và cấu hình mẫu không chứa bí mật

- Đối chiếu: NFR-08, AC-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Liên quan: TC-NFR-047 (tài liệu bàn giao)
- Tiền điều kiện: Máy mới có Node 24, pnpm 10, Docker; bản clone sạch của repo.
- Bước:
  1. Làm theo `docs/onboarding.md` và `docs/testing/e2e.md` mục 2: cài, dựng Postgres tạm, migrate, seed, chạy API và web.
  2. Đăng nhập nhanh bằng Hà khi bật `NEXT_PUBLIC_AUTH_DEV_BYPASS=true` trên máy.
  3. Tìm `sb_secret_`, `postgresql://postgres:` có mật khẩu, `eyJ` (JWT) trong `apps/api/.env.example`, `apps/web/.env.example` và toàn repo.
  4. Mở PR chỉ sửa `docs/` có một chuỗi giống khoá secret giả.
- Kết quả mong đợi: Bước 1 xong trong dưới 60 phút, không cần hỏi ai thêm bước. Bước 2 vào được trang giảng viên. Bước 3 không có khoá thật nào; tệp mẫu chỉ có chỗ trống hay giá trị giả. Bước 4 workflow `Docs` và `Confluence` đỏ ở bước quét secret.

## TC-TEC-046: actionlint chặn workflow sai

- Đối chiếu: NFR-08
- Ưu tiên: P2
- Loại: CI/CD
- Mức: CI
- Tự động: Đã có: `.github/workflows/actionlint.yml` (chạy khi PR đổi `.github/workflows/`)
- Tiền điều kiện: nhánh thử, không mở PR thật vào `main` nếu chỉ để thử.
- Bước:
  1. Trong một workflow, sửa `${{ needs.main.outputs.x }}` thành tên job không có, và thêm một bước `run` có `if [ $A = b ]`.
  2. Đẩy nhánh, mở PR nháp.
- Kết quả mong đợi:
  1. Job `actionlint` đỏ, chỉ đúng dòng tham chiếu job không có và lỗi shellcheck.
  2. Sửa lại thì job xanh. Đóng PR nháp sau khi thử.

## TC-TEC-047: Smoke sau deploy staging và production

- Đối chiếu: NFR-08, NFR-11
- Ưu tiên: P1
- Loại: CI/CD
- Mức: CI
- Tự động: Đã có: `tools/scripts/smoke-after-deploy.mjs` trong `deploy-staging.yml` và `deploy-production.yml`
- Tiền điều kiện: không cần tài khoản; script chỉ gọi `GET` và `OPTIONS`.
- Bước:
  1. Chạy tay `API_URL=<staging> WEB_URL=<web staging> node tools/scripts/smoke-after-deploy.mjs`.
  2. Chạy lại với `API_URL` trỏ tới máy không có API (ví dụ `http://localhost:9`).
  3. Xem tóm tắt của lần chạy `deploy-staging` gần nhất.
- Kết quả mong đợi:
  1. Đủ 7 kiểm tra đạt: health, quiz công khai, nhân vật live, `/me` 401 ProblemDetails, PIN không có 404, CORS từ origin của web, trang `/login` 200.
  2. Thoát mã khác 0, liệt kê từng kiểm tra lỗi.
  3. Tóm tắt có bảng kết quả từng kiểm tra. Ở production, smoke lỗi thì nhánh `release` chưa được đẩy.

## TC-TEC-048: Web e2e chạy trên bản build trong CI

- Đối chiếu: NFR-08
- Ưu tiên: P2
- Loại: CI/CD
- Mức: CI
- Tự động: Đã có: job `web-e2e` trong `.github/workflows/ci.yml` (Postgres tạm, `api:build`, `next build`, `pnpm nx run web-e2e:e2e`)
- Tiền điều kiện: PR đổi `apps/web`, `apps/api` hoặc `libs/shared/contracts`.
- Bước:
  1. Mở PR làm hỏng một nhãn nút mà spec web e2e dùng (ví dụ đổi "Vào phòng").
  2. Xem job `web-e2e` và artifact `playwright-report`.
- Kết quả mong đợi:
  1. Job đỏ ở spec live, thử lại một lần rồi mới báo lỗi.
  2. Artifact có trace và ảnh chụp của ca lỗi. PR không đổi phần web hay API thì job bỏ qua.

## Ngoài phạm vi

- Quy tắc nghiệp vụ của từng endpoint (quiz, lớp, bài giao, live, báo cáo, bảng điểm, tổ chức, quản trị nền tảng, tài khoản): thuộc mô-đun tương ứng. Ở đây chỉ kiểm khung chung (dạng lỗi, xác thực, phân trang, DTO) và ràng buộc ở database.
- Giới hạn tần suất theo route, CAPTCHA, Sentry nhận lỗi cố ý, nội dung nhật ký thao tác theo từng hành động (AC-25): thuộc mô-đun vận hành và bảo mật.
- Đo tải 1000 người và 120 người mỗi phòng (AC-39, NFR-17), mất mạng và lệch đồng hồ (NFR-04, NFR-09): thuộc mô-đun live và hiệu năng.
- Web e2e trên trình duyệt (Playwright), trợ năng, giao diện Sáng/Tối: thuộc các mô-đun giao diện.
- Bảng và endpoint của bài kiểm tra giấy, AI chấm tự luận, trò chơi lớp học, phòng thi, đồng hồ phòng thi và app di động Expo (EAS build): v1.1, ẩn sau cờ `NEXT_PUBLIC_PAPER_EXAMS`, `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS`. Các migration của chúng vẫn được kiểm gián tiếp ở TC-TEC-019 và TC-TEC-024.
- Đồng bộ tài liệu sang Confluence và site tài liệu GitHub Pages ngoài bước quét secret.
