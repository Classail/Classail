# Test case: Quiz công khai và quản trị nền tảng

Mô-đun này gồm: chủ quiz bật Công khai khi xuất bản hoặc ở trang Tổ chức quiz (T-03); hàng chờ "Chờ duyệt"; quản trị nền tảng duyệt, từ chối kèm lý do, ẩn, bỏ ẩn, bỏ qua báo cáo, xem nội dung và đáp án ở trang quản trị riêng (apps/admin, `http://localhost:3001/platform`); nhật ký thao tác có bộ lọc (`/platform/audit`); trang chủ, trang Khám phá (`/explore`), tìm kiếm; tự chơi (`/practice/{quizId}`) có đáp án sau mỗi câu; đánh giá sao; báo cáo vi phạm; cảnh báo bật Công khai khi quiz có hoạt động đang mở. Ở v1.0 máy chủ không cấu hình khoá AI (`GEMINI_API_KEY` trống) nên mọi quiz bật Công khai vào "Chờ duyệt" và chờ quản trị nền tảng duyệt tay. Tài khoản mẫu theo seed (`apps/api/prisma/seed.ts`, `docs/backend/supabase.md`): `vanhanh@hcmus.edu.vn` (Đội vận hành Classail, quản trị nền tảng), `vinh.lq@hcmus.edu.vn` (Lê Quang Vinh, quản trị tổ chức HCMUS), `canhan@hcmus.edu.vn` (Trịnh Bảo Châu, soạn quiz ngoài tổ chức), `ha.nt@hcmus.edu.vn` (Nguyễn Thu Hà), `huy.pq@hcmus.edu.vn` (Phạm Quang Huy), `minh.tran@hcmus.edu.vn` (Trần Minh), `trang.lt@hcmus.edu.vn` (Lê Thu Trang), `outside@hcmus.edu.vn` (Nguyễn Minh Anh), `learner01@hcmus.edu.vn` đến `learner25@hcmus.edu.vn`. Dữ liệu seed cần có: quiz công khai "Cây AVL và cây đỏ-đen" (Hà, 128 lượt chơi), "Bảng băm và xử lý va chạm" (Hà), "Nhập môn lập trình: biến và vòng lặp" (Huy, 2 báo cáo của learner01 và learner02), "Toán rời rạc: mệnh đề và đếm" (Yến), "Mạng máy tính: mô hình OSI" (Trịnh Bảo Châu, 1 báo cáo của learner03); quiz chờ duyệt "Kỹ năng bảo mật tài khoản sinh viên" (Trịnh Bảo Châu); quiz riêng tư "Ôn tập C++ cơ bản" (Hà). Test API gọi `http://localhost:3333/api/v1` kèm `Authorization: Bearer <token>`; test ghi dữ liệu chạy trên Postgres của bộ e2e (`apps/api-e2e`) hoặc Postgres Docker, không chạy trên Supabase dev dùng chung.

## Tóm tắt

| Mã         | Tên                                                           | Đối chiếu                                         | Ưu tiên | Mức      | Tự động  |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------- | ------- | -------- | -------- |
| TC-PUB-001 | Xuất bản kèm Công khai vào "Chờ duyệt"                        | AC-38, BR-21, RB-99, BR-TEA-09                    | P1      | API e2e  | Ứng viên |
| TC-PUB-002 | Quiz nháp không bật Công khai được                            | RB-45, BR-TEA-09                                  | P2      | Unit     | Đã có    |
| TC-PUB-003 | Tắt Công khai khi đang chờ duyệt                              | RB-99, RB-45                                      | P2      | API e2e  | Ứng viên |
| TC-PUB-004 | Tắt Công khai quiz đang công khai                             | AC-18, RB-45                                      | P1      | API e2e  | Ứng viên |
| TC-PUB-005 | Cảnh báo khi quiz có hoạt động đang mở                        | AC-45, RB-45                                      | P2      | Web e2e  | Ứng viên |
| TC-PUB-006 | Bản sửa của quiz đang công khai vào hàng chờ                  | RB-99, RB-04                                      | P2      | Unit     | Đã có    |
| TC-PUB-007 | API quản trị nền tảng chặn người không có cờ                  | AC-38, RB-98, RB-69, NFR-07                       | P1      | Unit     | Đã có    |
| TC-PUB-008 | Trang quản trị điều hướng theo quyền                          | AC-38, RB-98                                      | P2      | Web e2e  | Ứng viên |
| TC-PUB-009 | Hàng chờ duyệt: thứ tự và nội dung                            | RB-98, RB-99, DR-28                               | P2      | API e2e  | Ứng viên |
| TC-PUB-010 | Xem nội dung và đáp án mọi dạng câu                           | RB-98, RB-02a, RB-02e, RB-02f                     | P2      | Unit     | Đã có    |
| TC-PUB-011 | Duyệt cho công khai                                           | RB-98, RB-99, RB-69                               | P1      | Unit     | Đã có    |
| TC-PUB-012 | Từ chối kèm lý do, chủ quiz thấy lý do                        | AC-38, RB-98, RB-99                               | P1      | API e2e  | Ứng viên |
| TC-PUB-013 | Lý do từ chối, ẩn: kiểm tra đầu vào                           | RB-98, RB-68                                      | P2      | Unit     | Đã có    |
| TC-PUB-014 | Quyết định trên lần kiểm cũ, đã xử lý, đồng thời              | RB-98, RB-99                                      | P2      | API e2e  | Ứng viên |
| TC-PUB-015 | Hàng báo cáo vi phạm không lộ người báo cáo                   | RB-67, RB-98, DR-18, BR-15                        | P1      | API e2e  | Ứng viên |
| TC-PUB-016 | Ẩn rồi bỏ ẩn quiz                                             | AC-24, RB-68, DR-28, RB-69                        | P1      | API e2e  | Ứng viên |
| TC-PUB-017 | Chủ quiz không bật Công khai lại quiz bị ẩn                   | AC-24, BR-15, RB-68                               | P1      | Unit     | Đã có    |
| TC-PUB-018 | Quiz bị ẩn: chủ vẫn dùng, người khác không chơi hay nhân bản  | AC-24, RB-68                                      | P2      | API e2e  | Ứng viên |
| TC-PUB-019 | Bỏ qua báo cáo không vi phạm                                  | RB-98, RB-69                                      | P2      | Unit     | Đã có    |
| TC-PUB-020 | Màn quiz quản trị: nút theo trạng thái, lịch sử kiểm duyệt    | RB-68, DR-28                                      | P3      | Unit     | Đã có    |
| TC-PUB-021 | Nhật ký ghi mọi quyết định, không có email                    | RB-69, NFR-07, DR-19, AC-25                       | P1      | API e2e  | Ứng viên |
| TC-PUB-022 | Lọc nhật ký và kiểm tra đầu vào                               | RB-69, NFR-07                                     | P2      | Unit     | Đã có    |
| TC-PUB-023 | Giao diện bộ lọc nhật ký                                      | RB-69, NFR-07                                     | P3      | Web e2e  | Ứng viên |
| TC-PUB-024 | Thẻ quiz công khai có tên tác giả, không email                | AC-18, RB-45, BR-GST-06                           | P1      | Unit     | Đã có    |
| TC-PUB-025 | Danh sách chỉ có quiz đang công khai                          | RB-45, RB-99, RB-68                               | P1      | API e2e  | Ứng viên |
| TC-PUB-026 | Tìm kiếm và phân trang                                        | BR-GST-06, RB-45                                  | P2      | API e2e  | Đã có    |
| TC-PUB-027 | Giao diện trang chủ và Khám phá                               | BR-GST-06, RB-102                                 | P3      | Web e2e  | Ứng viên |
| TC-PUB-028 | Khách tự chơi 4 câu, kết quả cuối                             | AC-18, BR-GST-06, RB-45                           | P1      | Web e2e  | Ứng viên |
| TC-PUB-029 | Tải quiz tự chơi không lộ đáp án                              | RB-45, RB-16                                      | P1      | API e2e  | Đã có    |
| TC-PUB-030 | Câu Sắp xếp, Ghép cặp không lộ thứ tự đúng                    | RB-45, RB-02e, RB-02f                             | P1      | Unit     | Đã có    |
| TC-PUB-031 | Máy chủ chấm đúng từng dạng câu khi tự chơi                   | RB-45, RB-02b, RB-02d, RB-02e, RB-02f, RB-02g     | P1      | Unit     | Đã có    |
| TC-PUB-032 | Trang tự chơi trả lời được mọi dạng câu                       | BR-GST-06, RB-02b, RB-02d, RB-02e, RB-02f, RB-02h | P2      | Web e2e  | Ứng viên |
| TC-PUB-033 | Câu trả lời tự chơi sai đầu vào                               | RB-45, RB-16                                      | P2      | Unit     | Đã có    |
| TC-PUB-034 | Giải thích đáp án khi tự chơi                                 | AC-42, RB-103                                     | P2      | API e2e  | Ứng viên |
| TC-PUB-035 | Tự chơi không tạo dữ liệu, lượt chơi tính khi chơi xong       | RB-45, RB-102, RB-43                              | P2      | Unit     | Đã có    |
| TC-PUB-036 | Trung bình sao, ngưỡng 3 lượt, chấm lại, gỡ                   | AC-41, BR-23, RB-102                              | P2      | API e2e  | Ứng viên |
| TC-PUB-037 | Chủ quiz, người chưa chơi hết, quản trị tổ chức không chấm    | AC-41, RB-102, RB-43                              | P2      | Unit     | Đã có    |
| TC-PUB-038 | Quiz không còn công khai không nhận đánh giá mới              | AC-41, RB-102, RB-68                              | P2      | Unit     | Đã có    |
| TC-PUB-039 | Số sao sai, khách, gửi đồng thời                              | RB-102, DR-29                                     | P2      | API e2e  | Ứng viên |
| TC-PUB-040 | Không ai thấy tài khoản nào chấm bao nhiêu sao                | RB-102                                            | P2      | API e2e  | Ứng viên |
| TC-PUB-041 | Hai tài khoản báo cáo, lặp bị chặn, chủ quiz không tự báo cáo | AC-24, BR-15, RB-67                               | P1      | API e2e  | Ứng viên |
| TC-PUB-042 | Báo cáo sai đầu vào, khách, quiz không công khai              | RB-67, BR-15                                      | P2      | API e2e  | Ứng viên |
| TC-PUB-043 | Giới hạn tần suất báo cáo và ghi lượt chơi                    | RB-70, NFR-10                                     | P2      | API e2e  | Ứng viên |
| TC-PUB-044 | Hộp báo cáo vi phạm trên web                                  | RB-67, BR-15                                      | P2      | Web e2e  | Ứng viên |
| TC-PUB-045 | Nhân bản từ trang tự chơi                                     | AC-18, RB-45, BR-TEA-09                           | P2      | Web e2e  | Ứng viên |
| TC-PUB-046 | AI kết luận an toàn: công khai ngay                           | AC-38, BR-21, RB-99                               | P1      | Unit     | Đã có    |
| TC-PUB-047 | AI nghi ngờ nội dung thù ghét: Chờ duyệt, từ chối kèm lý do   | AC-38, BR-21, RB-98, RB-99                        | P1      | Unit     | Đã có    |
| TC-PUB-048 | AI lỗi hoặc hết hạn mức: quiz vào Chờ duyệt                   | BR-21, RB-99                                      | P1      | Unit     | Ứng viên |
| TC-PUB-049 | AI phân loại trên staging với khoá Gemini thật                | AC-38, BR-21, RB-99                               | P2      | Kiểm tay | Kiểm tay |
| TC-PUB-050 | Địa chỉ trang tự chơi theo tên quiz                           | AC-87, RB-152                                     | P2      | API e2e  | Đã có    |

## TC-PUB-001: Xuất bản kèm Công khai vào "Chờ duyệt"

- Đối chiếu: AC-38, BR-21, RB-99, BR-TEA-09
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: máy chủ không đặt `GEMINI_API_KEY`. `canhan@hcmus.edu.vn` có một quiz nháp hợp lệ "CSC10004 · Ôn tập ngăn xếp" gồm 4 câu một đáp án.
- Bước:
  1. Đăng nhập `canhan@hcmus.edu.vn`, gọi `POST /quizzes/{quizId}/publish` với `{ "visibility": "PUBLIC" }`.
  2. Gọi `GET /quizzes/{quizId}` bằng token chủ quiz.
  3. Gọi `GET /public-quizzes?q=ngan xep` không kèm token.
  4. Gọi `GET /public-quizzes/{quizId}` không kèm token.
  5. Đăng nhập `vanhanh@hcmus.edu.vn`, gọi `GET /platform-admin/moderation-queue`.
  6. Trên web, chủ quiz mở `/quizzes` (thư viện).
- Kết quả mong đợi:
  - Bước 1 trả 200, `status` là `PUBLISHED`, `visibility` là `PENDING_REVIEW`.
  - Bước 2: `moderation.status` là `PENDING`.
  - Bước 3: danh sách không có quiz này. Bước 4: 404 `QUIZ_NOT_PUBLIC`.
  - Bước 5: hàng chờ có một mục của quiz này, `ownerName` "Trịnh Bảo Châu", nhãn "AI không kiểm được" ở trang quản trị.
  - Bước 6: thẻ quiz có nhãn "Chờ duyệt"; trang T-03 hiện khung "Quiz đang chờ duyệt trước khi công khai".
- Ghi chú: BRD AC-38 ghi "quiz bình thường công khai ngay" nhờ AI; v1.0 không bật AI nên mọi quiz đều chờ duyệt tay, đây là hành vi đúng của v1.0.

## TC-PUB-002: Quiz nháp không bật Công khai được

- Đối chiếu: RB-45, BR-TEA-09
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (visibility và duplicate / chỉ công khai quiz đã xuất bản (RB-45))
- Tiền điều kiện: `ha.nt@hcmus.edu.vn` có một quiz nháp chưa xuất bản.
- Bước:
  1. Gọi `PATCH /quizzes/{quizNhap}` với `{ "visibility": "PUBLIC" }` bằng token Hà.
  2. Gọi `GET /quizzes/{quizNhap}`.
- Kết quả mong đợi:
  - Bước 1 trả 409 `QUIZ_NOT_PUBLISHED`, thông báo "Chỉ quiz đã xuất bản mới được công khai.".
  - Bước 2: `visibility` vẫn `PRIVATE`, không có lần kiểm duyệt mới.

## TC-PUB-003: Tắt Công khai khi đang chờ duyệt

- Đối chiếu: RB-99, RB-45
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz "Kỹ năng bảo mật tài khoản sinh viên" của `canhan@hcmus.edu.vn` đang `PENDING_REVIEW` (seed), lần kiểm có id `moderationId`.
- Bước:
  1. Chủ quiz gọi `PATCH /quizzes/{quizId}` với `{ "visibility": "PRIVATE" }`.
  2. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/moderation-queue`.
  3. `vanhanh@hcmus.edu.vn` gọi `POST /platform-admin/moderations/{moderationId}/approve`.
  4. Chủ quiz gọi `PATCH /quizzes/{quizId}` với `{ "visibility": "PUBLIC" }`.
- Kết quả mong đợi:
  - Bước 1 trả 200, `visibility` là `PRIVATE`.
  - Bước 2: hàng chờ không còn quiz này; tab "Chờ duyệt (0)".
  - Bước 3 trả 409 `MODERATION_ALREADY_DECIDED`; quiz vẫn riêng tư.
  - Bước 4: có lần kiểm mới `PENDING`, quiz về `PENDING_REVIEW`.

## TC-PUB-004: Tắt Công khai quiz đang công khai

- Đối chiếu: AC-18, RB-45
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: "Mạng máy tính: mô hình OSI" của `canhan@hcmus.edu.vn` đang công khai.
- Bước:
  1. Khách gọi `GET /public-quizzes` và ghi lại `meta.total`.
  2. Chủ quiz gọi `PATCH /quizzes/{quizId}` với `{ "visibility": "PRIVATE" }`.
  3. Khách gọi lại `GET /public-quizzes`, `GET /public-quizzes/{quizId}`, `POST /public-quizzes/{quizId}/practice-answers` với `{ "questionIndex": 0, "choice": 0 }`.
  4. Khách mở `/practice/{quizId}` trên web.
- Kết quả mong đợi:
  - Bước 3: danh sách không còn quiz này, `meta.total` giảm 1; hai route còn lại trả 404 `QUIZ_NOT_PUBLIC`.
  - Bước 4: trang hiện "Quiz không còn công khai" và nút "Xem quiz công khai".
  - Nhật ký có dòng `quiz.visibility_change` với `targetId` là quiz này.

## TC-PUB-005: Cảnh báo khi quiz có hoạt động đang mở

- Đối chiếu: AC-45, RB-45
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `ha.nt@hcmus.edu.vn` có quiz A đã xuất bản, riêng tư, đang dùng cho một bài tự làm đang mở của lớp CSC10004; quiz B đã xuất bản, riêng tư, không có hoạt động đang mở; quiz C chỉ có một phiên live đã kết thúc.
- Bước:
  1. Gọi `GET /quizzes/{A}`, `GET /quizzes/{B}`, `GET /quizzes/{C}` bằng token Hà.
  2. Mở `/quizzes/{A}/publish`, bật "Công khai trên trang chủ".
  3. Bấm "Xuất bản lại" để vẫn bật Công khai.
  4. Lặp bước 2 với quiz B và quiz C.
  5. Khách mở `/practice/{A}` sau khi quản trị nền tảng duyệt.
- Kết quả mong đợi:
  - Bước 1: `openActivityCount` của A là 1, của B và C là 0.
  - Bước 2: hiện cảnh báo trang tự chơi sẽ hiện đáp án trong khi bài tự làm đang mở; không chặn thao tác.
  - Bước 3: bật được, quiz vào "Chờ duyệt".
  - Bước 4: không có cảnh báo.
  - Bước 5: trang tự chơi vẫn hiện đáp án sau mỗi câu như cũ.
- Ghi chú: code hiện `QuizzesService.get` luôn trả `openActivityCount` 0 (TODO SCRUM-251) và `QuizPublish.tsx` chưa có cảnh báo.

## TC-PUB-006: Bản sửa của quiz đang công khai vào hàng chờ

- Đối chiếu: RB-99, RB-04
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (kiểm duyệt khi công khai (F53, RB-99) / bản sửa của quiz đang công khai bị nghi ngờ: vào hàng chờ nhưng quiz vẫn công khai (AI không tự ẩn)); `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (duyệt lần kiểm REVISION: quiz đang công khai, không đổi visibility)
- Tiền điều kiện: "Cây AVL và cây đỏ-đen" của Hà đang công khai.
- Bước:
  1. Hà gọi `POST /quizzes/{quizId}/revision`, sửa câu 1, gọi `POST /quizzes/{quizId}/revision/publish`.
  2. Khách gọi `GET /public-quizzes/{quizId}`.
  3. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/moderation-queue`, rồi `POST /platform-admin/moderations/{id}/approve`.
- Kết quả mong đợi:
  - Bước 1: quiz vẫn `PUBLIC`; có lần kiểm `trigger` `REVISION`, `status` `PENDING`.
  - Bước 2 trả 200 với nội dung mới; quiz không bị ẩn.
  - Bước 3: mục hàng chờ có nhãn "Bản sửa của quiz đang công khai"; duyệt xong lần kiểm là `APPROVED`, `visibility` không đổi.

## TC-PUB-007: API quản trị nền tảng chặn người không có cờ

- Đối chiếu: AC-38, RB-98, RB-69, NFR-07
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (quản trị tổ chức và tài khoản thường không thấy hai hàng chờ (Q15); auditLogs (RB-69) / quản trị tổ chức và tài khoản thường nhận PLATFORM_ADMIN_ONLY)
- Tiền điều kiện: `vinh.lq@hcmus.edu.vn` (quản trị tổ chức), `ha.nt@hcmus.edu.vn` (tài khoản thường); seed có lần kiểm `0e000000-0000-4000-8000-000000000001`.
- Bước:
  1. Bằng từng token, gọi `GET /platform-admin/moderation-queue`, `GET /platform-admin/report-queue`, `GET /platform-admin/quizzes/{quizId}`, `GET /platform-admin/audit-logs`.
  2. Bằng từng token, gọi `POST /platform-admin/moderations/{id}/approve`, `.../reject`, `POST /platform-admin/quizzes/{quizId}/hide`, `.../unhide`, `.../reports/dismiss`.
- Kết quả mong đợi:
  - Mọi lời gọi trả 403 `PLATFORM_ADMIN_ONLY`, thông báo "Chỉ quản trị nền tảng mới làm được việc này.".
  - Không có dữ liệu nào đổi; lần kiểm vẫn `PENDING`.

## TC-PUB-008: Trang quản trị điều hướng theo quyền

- Đối chiếu: AC-38, RB-98
- Ưu tiên: P2
- Loại: Phân quyền
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: apps/admin chạy ở cổng 3001; dữ liệu seed.
- Bước:
  1. Mở `http://localhost:3001/login`, đăng nhập `vanhanh@hcmus.edu.vn`.
  2. Đăng xuất, đăng nhập `vinh.lq@hcmus.edu.vn`, rồi mở `/platform` và `/platform/audit`.
  3. Đăng xuất, đăng nhập `ha.nt@hcmus.edu.vn`.
- Kết quả mong đợi:
  - Bước 1: chuyển tới `/platform`, có hai tab "Chờ duyệt (1)" và "Báo cáo vi phạm (2)".
  - Bước 2: sau đăng nhập về `/org/members`; `/platform` và `/platform/audit` hiện "Trang này dành cho Quản trị nền tảng" kèm email `vinh.lq@hcmus.edu.vn`, không hiện hàng chờ.
  - Bước 3: hiện "Tài khoản này không có quyền quản trị".

## TC-PUB-009: Hàng chờ duyệt: thứ tự và nội dung

- Đối chiếu: RB-98, RB-99, DR-28
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: seed có 1 quiz chờ duyệt; `huy.pq@hcmus.edu.vn` bật Công khai thêm một quiz đã xuất bản sau đó.
- Bước:
  1. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/moderation-queue?page=1&pageSize=1`, rồi `page=2`.
  2. Mở tab "Chờ duyệt" ở `/platform`.
- Kết quả mong đợi:
  - Trang 1 là "Kỹ năng bảo mật tài khoản sinh viên" (cũ nhất trước), trang 2 là quiz của Huy; `meta.total` là 2.
  - Mỗi mục có tên quiz, tên chủ quiz, số câu, thời điểm và lý do; không có email chủ quiz.
  - Bảng ở web có cột "Quiz", "Chủ quiz", "Lý do", "Thời điểm" và nút "Xem".

## TC-PUB-010: Xem nội dung và đáp án mọi dạng câu

- Đối chiếu: RB-98, RB-02a, RB-02e, RB-02f
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Unit
- Tự động: Đã có: `apps/admin/src/screens/platform/QuestionAnswers.test.tsx` (QuestionReview: màn duyệt quiz hiện dạng câu và đáp án đúng)
- Tiền điều kiện: một quiz chờ duyệt có đủ dạng câu: một đáp án, nhiều đáp án, Đúng/Sai, điền, sắp xếp, ghép cặp, khảo sát, trả lời mở; có giải thích ở một câu.
- Bước:
  1. `vanhanh@hcmus.edu.vn` mở `/platform/quizzes/{quizId}`.
- Kết quả mong đợi:
  - Mỗi câu có nhãn dạng câu; câu chọn đánh dấu mọi lựa chọn đúng.
  - Câu điền hiện các đáp án chấp nhận; câu sắp xếp hiện thứ tự đúng; câu ghép cặp hiện các cặp đúng.
  - Câu khảo sát và trả lời mở ghi không chấm điểm; câu có giải thích hiện giải thích.

## TC-PUB-011: Duyệt cho công khai

- Đối chiếu: RB-98, RB-99, RB-69
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (duyệt lần kiểm MAKE_PUBLIC: quiz sang PUBLIC, báo chủ quiz, ghi nhật ký)
- Tiền điều kiện: lần kiểm seed `0e000000-0000-4000-8000-000000000001` của "Kỹ năng bảo mật tài khoản sinh viên" đang `PENDING`.
- Bước:
  1. `vanhanh@hcmus.edu.vn` mở `/platform/quizzes/{quizId}`, bấm "Duyệt cho công khai" (gọi `POST /platform-admin/moderations/{id}/approve`).
  2. Khách gọi `GET /public-quizzes`.
  3. `canhan@hcmus.edu.vn` mở `/notifications`.
- Kết quả mong đợi:
  - Bước 1 trả 200, `visibility` là `PUBLIC`; toast "Đã duyệt quiz."; mục rời hàng chờ.
  - Bước 2 có quiz này.
  - Bước 3: thông báo "Quiz đã được duyệt" với nội dung "Quiz "Kỹ năng bảo mật tài khoản sinh viên" đã được duyệt và hiện ở trang chủ.".
  - Nhật ký có dòng `quiz.moderation_approve`, `actorId` là id của `vanhanh@hcmus.edu.vn`, `orgId` null.

## TC-PUB-012: Từ chối kèm lý do, chủ quiz thấy lý do

- Đối chiếu: AC-38, RB-98, RB-99
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: `canhan@hcmus.edu.vn` có quiz "CSC10004 · Kiểm thử nội dung" đã xuất bản, câu 2 chứa lời lẽ thù ghét một nhóm người; bật Công khai nên đang `PENDING_REVIEW`.
- Bước:
  1. `vanhanh@hcmus.edu.vn` bấm "Từ chối" ở `/platform/quizzes/{quizId}`, nhập "Câu 2 có nội dung thù ghét." (gọi `POST /platform-admin/moderations/{id}/reject`).
  2. Khách gọi `GET /public-quizzes` và `GET /public-quizzes/{quizId}`.
  3. Chủ quiz gọi `GET /quizzes` và `GET /quizzes/{quizId}`, mở `/quizzes`, `/quizzes/{quizId}/publish`, `/notifications`.
  4. Chủ quiz sửa câu 2 bằng bản sửa, xuất bản, rồi bật Công khai lại.
- Kết quả mong đợi:
  - Bước 1 trả 200, `visibility` là `PRIVATE`; toast "Đã từ chối và báo chủ quiz.".
  - Bước 2: danh sách không có quiz; chi tiết trả 404 `QUIZ_NOT_PUBLIC`.
  - Bước 3: `rejectedReason` trong `GET /quizzes` là "Câu 2 có nội dung thù ghét."; `moderation.status` là `REJECTED`. Thư viện có nhãn "Bị từ chối công khai" và "Lý do: Câu 2 có nội dung thù ghét."; T-03 có khung "Quiz chưa được công khai"; thông báo cùng tiêu đề kèm lý do.
  - Bước 4: có lần kiểm mới `PENDING`, quiz về "Chờ duyệt".

## TC-PUB-013: Lý do từ chối, ẩn: kiểm tra đầu vào

- Đối chiếu: RB-98, RB-68
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (lý do từ chối, ẩn không được trống, tối đa 500 ký tự, báo lỗi tiếng Việt)
- Tiền điều kiện: có lần kiểm `PENDING` và một quiz đang công khai.
- Bước:
  1. Gọi `POST /platform-admin/moderations/{id}/reject` với `reason` lần lượt: thiếu trường, "", " ", chuỗi 501 ký tự.
  2. Gọi `POST /platform-admin/quizzes/{quizId}/hide` với cùng các giá trị.
  3. Gọi reject với " Spam " và với chuỗi đúng 500 ký tự.
- Kết quả mong đợi:
  - Bước 1, 2 trả 400 `VALIDATION_FAILED`, trường `reason`, thông báo "Ghi lý do để chủ quiz biết cần sửa gì." hoặc "Lý do tối đa 500 ký tự."; trạng thái quiz không đổi.
  - Bước 3: được nhận; lý do lưu là "Spam" (đã bỏ khoảng trắng hai đầu).
  - Ở web, nút xác nhận không gửi khi ô lý do trống và hiện "Ghi lý do để chủ quiz biết cần sửa gì.".

## TC-PUB-014: Quyết định trên lần kiểm cũ, đã xử lý, đồng thời

- Đối chiếu: RB-98, RB-99
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz của `canhan@hcmus.edu.vn` đang `PENDING_REVIEW` với lần kiểm M1; có hai phiên đăng nhập của `vanhanh@hcmus.edu.vn`.
- Bước:
  1. Gửi đồng thời `POST /platform-admin/moderations/{M1}/approve` và `POST /platform-admin/moderations/{M1}/reject` (lý do "Sai kiến thức CSC10004").
  2. Gửi lại `POST /platform-admin/moderations/{M1}/approve`.
  3. Gọi approve với một id lần kiểm không tồn tại.
  4. Tạo lần kiểm M2 cho quiz khác; chủ quiz xuất bản bản sửa trong lúc chờ (lần kiểm mới M3); gọi approve M2.
- Kết quả mong đợi:
  - Bước 1: đúng một lời gọi trả 200; lời gọi kia trả 409 `MODERATION_ALREADY_DECIDED`; lịch sử kiểm duyệt chỉ có một quyết định.
  - Bước 2 trả 409 `MODERATION_ALREADY_DECIDED`.
  - Bước 3 trả 404 `MODERATION_NOT_FOUND`.
  - Bước 4 trả 409 `MODERATION_ALREADY_DECIDED` (M2 đã rút) hoặc `MODERATION_OUTDATED`; quiz không sang `PUBLIC` theo nội dung cũ.

## TC-PUB-015: Hàng báo cáo vi phạm không lộ người báo cáo

- Đối chiếu: RB-67, RB-98, DR-18, BR-15
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: seed có 2 báo cáo cho "Nhập môn lập trình: biến và vòng lặp" và 1 báo cáo cho "Mạng máy tính: mô hình OSI".
- Bước:
  1. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/report-queue`.
  2. Gọi `GET /platform-admin/quizzes/{quizNhapMon}`.
  3. Chủ quiz `huy.pq@hcmus.edu.vn` gọi `GET /quizzes/{quizNhapMon}` và mở `/notifications`.
  4. `vinh.lq@hcmus.edu.vn` gọi `GET /platform-admin/report-queue`.
- Kết quả mong đợi:
  - Bước 1: hai mục, "Nhập môn lập trình: biến và vòng lặp" đứng trước với `openReports` 2, `reasons` `{ INCORRECT: 1, SPAM: 1 }`.
  - Bước 2: danh sách báo cáo có lý do, ghi chú "Câu 1 có đáp án chưa đúng.", thời điểm; JSON không có id, tên hay email của learner01, learner02.
  - Bước 3: không có thông tin báo cáo hay người báo cáo; không có thông báo về báo cáo.
  - Bước 4 trả 403 `PLATFORM_ADMIN_ONLY`.

## TC-PUB-016: Ẩn rồi bỏ ẩn quiz

- Đối chiếu: AC-24, RB-68, DR-28, RB-69
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: "Nhập môn lập trình: biến và vòng lặp" của Huy đang công khai, có 2 báo cáo chưa xử lý.
- Bước:
  1. `vanhanh@hcmus.edu.vn` gọi `POST /platform-admin/quizzes/{quizId}/hide` với `{ "reason": "Nhiều câu sai kiến thức CSC10001." }`.
  2. Khách gọi `GET /public-quizzes`, `GET /public-quizzes/{quizId}`; mở `/practice/{quizId}`.
  3. Gọi hide lần nữa.
  4. Gọi `GET /platform-admin/report-queue` và `GET /platform-admin/quizzes/{quizId}`.
  5. Gọi `POST /platform-admin/quizzes/{quizId}/unhide`, rồi gọi unhide lần nữa.
  6. Huy mở `/notifications`.
- Kết quả mong đợi:
  - Bước 1 trả 200, quiz có thời điểm ẩn, `visibility` `PRIVATE`.
  - Bước 2: danh sách không có quiz; chi tiết trả 404 `QUIZ_NOT_PUBLIC`; web hiện "Quiz không còn công khai".
  - Bước 3 trả 200, không thêm dòng lịch sử hay nhật ký mới.
  - Bước 4: hàng báo cáo không còn quiz này; lịch sử có một dòng "Ẩn khỏi trang công khai" gồm người ẩn, giờ, lý do.
  - Bước 5: quiz hết ẩn nhưng vẫn `PRIVATE`; lịch sử thêm đúng một dòng "Bỏ ẩn"; lần unhide thứ hai không ghi gì.
  - Bước 6: thông báo "Quiz bị ẩn khỏi trang công khai" kèm lý do, rồi thông báo bỏ ẩn.
  - Nhật ký có đúng một dòng `quiz.public_hide` và một dòng `quiz.public_unhide`.

## TC-PUB-017: Chủ quiz không bật Công khai lại quiz bị ẩn

- Đối chiếu: AC-24, BR-15, RB-68
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (kiểm duyệt khi công khai (F53, RB-99) / quiz bị quản trị nền tảng ẩn thì QUIZ_PUBLIC_BLOCKED, không gọi AI (RB-68))
- Tiền điều kiện: quiz của Huy đã bị ẩn (TC-PUB-016 bước 1).
- Bước:
  1. Huy gọi `PATCH /quizzes/{quizId}` với `{ "visibility": "PUBLIC" }`.
  2. Huy mở `/quizzes/{quizId}/publish`, bật "Công khai trên trang chủ", bấm "Xuất bản lại".
- Kết quả mong đợi:
  - Bước 1 trả 409 `QUIZ_PUBLIC_BLOCKED`, thông báo "Quiz đã bị quản trị nền tảng ẩn khỏi trang công khai, không bật Công khai lại được."; không có lần kiểm mới.
  - Bước 2: web hiện đúng thông báo trên; quiz vẫn riêng tư.

## TC-PUB-018: Quiz bị ẩn: chủ vẫn dùng, người khác không chơi hay nhân bản

- Đối chiếu: AC-24, RB-68
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz của Huy đã bị ẩn; Huy có lớp trong tổ chức HCMUS.
- Bước:
  1. Huy tạo phòng live từ quiz này và giao bài cho lớp của mình.
  2. `ha.nt@hcmus.edu.vn` gọi `POST /quizzes/{quizId}/duplicate` với `{}`.
  3. `minh.tran@hcmus.edu.vn` gọi `POST /public-quizzes/{quizId}/plays`, `PUT /public-quizzes/{quizId}/rating` với `{ "stars": 4 }`, `POST /public-quizzes/{quizId}/reports` với `{ "reason": "SPAM" }`.
- Kết quả mong đợi:
  - Bước 1: tạo được phòng live và bài giao như quiz riêng tư bình thường.
  - Bước 2 trả 404 `QUIZ_NOT_PUBLIC`; không có bản sao.
  - Bước 3: cả ba trả 404 `QUIZ_NOT_PUBLIC`; `plays` không tăng.

## TC-PUB-019: Bỏ qua báo cáo không vi phạm

- Đối chiếu: RB-98, RB-69
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (bỏ ẩn chỉ khi đang ẩn; bỏ qua báo cáo ghi nhật ký khi có báo cáo)
- Tiền điều kiện: "Mạng máy tính: mô hình OSI" có 1 báo cáo chưa xử lý.
- Bước:
  1. `vanhanh@hcmus.edu.vn` bấm "Bỏ qua báo cáo" ở `/platform/quizzes/{quizId}` (gọi `POST /platform-admin/quizzes/{quizId}/reports/dismiss`).
  2. Gọi lại dismiss lần nữa.
  3. Khách gọi `GET /public-quizzes/{quizId}`.
- Kết quả mong đợi:
  - Bước 1 trả 200; toast "Đã bỏ qua các báo cáo."; quiz rời hàng báo cáo; báo cáo hiện "Đã xử lý".
  - Bước 2 trả 200, không ghi thêm nhật ký.
  - Bước 3 trả 200; quiz vẫn công khai.
  - Nhật ký có đúng một dòng `quiz.reports_dismiss`.

## TC-PUB-020: Màn quiz quản trị: nút theo trạng thái, lịch sử kiểm duyệt

- Đối chiếu: RB-68, DR-28
- Ưu tiên: P3
- Loại: Giao diện
- Mức: Unit
- Tự động: Đã có: `apps/admin/src/screens/platform/PlatformQuiz.test.tsx` (PlatformQuiz: nút Ẩn khỏi trang công khai; PlatformQuiz: Lịch sử kiểm duyệt)
- Tiền điều kiện: bốn quiz ở bốn trạng thái: công khai, bị từ chối (riêng tư), chờ duyệt lần đầu, đã ẩn.
- Bước:
  1. Mở `/platform/quizzes/{id}` của từng quiz.
- Kết quả mong đợi:
  - Quiz công khai có nút "Ẩn khỏi trang công khai"; quiz bị từ chối và quiz chờ duyệt lần đầu không có nút này; quiz đã ẩn có nút "Bỏ ẩn".
  - Mục "Lịch sử kiểm duyệt" hiện dòng ẩn, bỏ ẩn với người làm, giờ và "Lý do: ..."; quiz chưa kiểm lần nào hiện "Chưa có lần kiểm duyệt nào.".

## TC-PUB-021: Nhật ký ghi mọi quyết định, không có email

- Đối chiếu: RB-69, NFR-07, DR-19, AC-25
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: đã chạy TC-PUB-001, TC-PUB-011, TC-PUB-012, TC-PUB-016, TC-PUB-019 trên cùng database.
- Bước:
  1. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/audit-logs?pageSize=100`.
  2. Gọi lần lượt với `action` bằng `quiz.publish`, `quiz.visibility_change`, `quiz.moderation_approve`, `quiz.moderation_reject`, `quiz.public_hide`, `quiz.public_unhide`, `quiz.reports_dismiss`.
- Kết quả mong đợi:
  - Mỗi thao tác có đúng một dòng, mới nhất trước; quyết định của quản trị nền tảng có `actorId` là id của `vanhanh@hcmus.edu.vn`, `targetId` là id quiz, `orgId` null.
  - Mỗi dòng chỉ có `id`, `actorId`, `action`, `targetId`, `orgId`, `at`.
  - Toàn bộ JSON không chứa "@hcmus.edu.vn", tên quiz, lý do từ chối hay đáp án.

## TC-PUB-022: Lọc nhật ký và kiểm tra đầu vào

- Đối chiếu: RB-69, NFR-07
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (auditLogs (RB-69) / chuyển bộ lọc hành động, tổ chức, khoảng thời gian và phân trang xuống repository; from không trước to thì VALIDATION_FAILED, không đọc database; DTO chặn hành động lạ, id tổ chức sai và thời điểm sai định dạng)
- Tiền điều kiện: nhật ký có dòng từ ngày 01/12/2026 đến 04/12/2026, có dòng của tổ chức HCMUS.
- Bước:
  1. Gọi `GET /platform-admin/audit-logs?action=org.member_remove&orgId={idHCMUS}&from=2026-12-01T00:00:00.000Z&to=2026-12-04T00:00:00.000Z&page=3&pageSize=10`.
  2. Gọi với `from=2026-12-04T00:00:00.000Z&to=2026-12-01T00:00:00.000Z`, rồi `from` bằng `to`.
  3. Gọi với `action=drop.table`, `orgId=khong-phai-uuid`, `from=hôm qua`.
- Kết quả mong đợi:
  - Bước 1: chỉ dòng khớp hành động và tổ chức, `from <= at < to`; dòng lúc đúng 04/12 00:00 không có.
  - Bước 2 trả 400 `VALIDATION_FAILED`, trường `to`, "Thời điểm bắt đầu phải trước thời điểm kết thúc.".
  - Bước 3 trả 400 `VALIDATION_FAILED` với "Hành động không hợp lệ.", "Id tổ chức không hợp lệ.", "Thời điểm bắt đầu không hợp lệ.".

## TC-PUB-023: Giao diện bộ lọc nhật ký

- Đối chiếu: RB-69, NFR-07
- Ưu tiên: P3
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: nhật ký có hơn 20 dòng, có dòng của hai tổ chức.
- Bước:
  1. `vanhanh@hcmus.edu.vn` mở `http://localhost:3001/platform/audit`.
  2. Chọn "Hành động" `quiz.public_hide`, "Từ ngày" 04/12/2026, "Đến ngày" 04/12/2026, bấm "Lọc".
  3. Đặt "Đến ngày" trước "Từ ngày".
  4. Bấm id tổ chức trên một dòng; bấm "Trang sau"; bấm "Xoá lọc".
  5. Lọc khoảng không có dữ liệu.
- Kết quả mong đợi:
  - Bước 2: hiện các dòng trong trọn ngày 04/12 (gửi `to` là đầu ngày 05/12); dòng tổng "{n} thao tác" đúng.
  - Bước 3: hiện "Ngày kết thúc phải từ ngày bắt đầu trở đi.", không gọi API.
  - Bước 4: lọc theo tổ chức đó; phân trang "Trang 2/{n}"; xoá lọc trả về toàn bộ.
  - Bước 5: "Không có thao tác nào khớp bộ lọc.".
  - Bảng chỉ có id, không có email hay tên.

## TC-PUB-024: Thẻ quiz công khai có tên tác giả, không email

- Đối chiếu: AC-18, RB-45, BR-GST-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (list / chỉ có tên tác giả, không có email (RB-45); get / không lộ email tác giả (RB-45))
- Tiền điều kiện: dữ liệu seed.
- Bước:
  1. Khách gọi `GET /public-quizzes` và `GET /public-quizzes/{idCayAVL}`.
  2. Khách mở `http://localhost:3000/` và `/explore/quizzes`.
- Kết quả mong đợi:
  - Bước 1: mỗi mục có `authorName` (ví dụ "Nguyễn Thu Hà"), `questionCount`, `plays`; JSON không chứa "@hcmus.edu.vn" hay `ownerId`.
  - Bước 2: thẻ hiện tên tác giả, "{n} câu", "{n} lượt chơi"; không hiện email.

## TC-PUB-025: Danh sách chỉ có quiz đang công khai

- Đối chiếu: RB-45, RB-99, RB-68
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: seed; thêm một quiz bị ẩn và một quiz nháp có tên chứa "AVL".
- Bước:
  1. Khách gọi `GET /public-quizzes?pageSize=100`.
  2. Khách gọi `GET /public-quizzes/{id}` với quiz chờ duyệt "Kỹ năng bảo mật tài khoản sinh viên", quiz riêng tư "Ôn tập C++ cơ bản", quiz nháp, quiz bị ẩn, một uuid không tồn tại.
- Kết quả mong đợi:
  - Bước 1: chỉ có 5 quiz đang công khai của seed; không có quiz chờ duyệt, riêng tư, nháp, bị ẩn.
  - Bước 2: mọi lời gọi trả 404 `QUIZ_NOT_PUBLIC` cùng một thông báo, không phân biệt quiz có tồn tại hay không.

## TC-PUB-026: Tìm kiếm và phân trang

- Đối chiếu: BR-GST-06, RB-45
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/public-quizzes/public-quiz-search.spec.ts` (Tìm quiz công khai (SCRUM-213) / gõ không dấu vẫn tìm được tên có dấu; không phân biệt hoa thường, bỏ khoảng trắng hai đầu; tìm trong mô tả quiz; tìm theo tên tác giả, chỉ ra quiz của tác giả đó; không trả quiz riêng tư dù khớp từ khoá; "%" và "_" là chữ thường, không phải ký tự đại diện; phân trang từng quiz một cho đúng danh sách đầy đủ, không trùng, không sót; trang vượt quá tổng thì rỗng nhưng vẫn báo đúng tổng)
- Tiền điều kiện: dữ liệu seed.
- Bước:
  1. Gọi `GET /public-quizzes?q=cay avl va cay do`, `q=  CÂY AVL  `, `q=CSC10004`, `q=Phạm Quang Huy`, `q=C++`, `q=%`.
  2. Gọi `GET /public-quizzes?pageSize=1&page=1` đến hết, rồi một trang vượt quá tổng.
- Kết quả mong đợi:
  - "cay avl va cay do" và " CÂY AVL " tìm ra "Cây AVL và cây đỏ-đen"; "CSC10004" tìm ra quiz có mô tả chứa mã môn; tên tác giả chỉ ra quiz của Huy; "C++" không trả quiz riêng tư "Ôn tập C++ cơ bản"; "%" không khớp mọi quiz.
  - Gộp các trang được đúng danh sách đầy đủ, không trùng, không sót; trang vượt quá tổng rỗng nhưng `meta.total` đúng.

## TC-PUB-027: Giao diện trang chủ và Khám phá

- Đối chiếu: BR-GST-06, RB-102
- Ưu tiên: P3
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: có ít nhất 7 quiz công khai; một quiz có 2 lượt đánh giá, một quiz có 3 lượt.
- Bước:
  1. Khách mở `http://localhost:3000/`.
  2. Bấm "Xem tất cả {total} quiz" để sang `/explore/quizzes`.
  3. Gõ "do thi" vào ô "Tìm quiz"; gõ "xyzkhongco".
  4. Khi có hơn 24 quiz, bấm "Tải thêm".
- Kết quả mong đợi:
  - Bước 1: mục "Quiz công khai" hiện tối đa 4 thẻ (điện thoại 3), sắp nhiều lượt chơi trước; quiz 2 lượt hiện "Chưa đủ đánh giá", quiz 3 lượt hiện trung bình và số lượt.
  - Bước 3: "Tìm thấy {n} quiz." rồi "Không thấy quiz phù hợp" kèm gợi ý thử từ khoá khác.
  - Bước 4: nút "Tải thêm (đã hiện 24/{total})" nạp thêm, không trùng thẻ.

## TC-PUB-028: Khách tự chơi 4 câu, kết quả cuối

- Đối chiếu: AC-18, BR-GST-06, RB-45
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: quiz "CSC10004 · Ôn tập ngăn xếp" 4 câu một đáp án của `canhan@hcmus.edu.vn` đã được duyệt công khai; `plays` hiện là 0.
- Bước:
  1. Khách (chưa đăng nhập) mở `http://localhost:3000/`, thấy thẻ quiz, bấm "Tự chơi".
  2. Bấm "Bắt đầu". Câu 1, 2, 3 chọn đáp án đúng; câu 4 chọn sai. Sau mỗi câu bấm "Câu tiếp", câu cuối bấm "Xem kết quả".
  3. Chủ quiz xem `/activities` và báo cáo của mình; gọi `GET /quizzes/{quizId}`.
- Kết quả mong đợi:
  - Trang giới thiệu hiện "Trịnh Bảo Châu · 4 câu · 0 lượt chơi".
  - Sau mỗi câu đúng hiện "Chính xác!"; câu 4 hiện "Chưa đúng. Đáp án đúng là {chữ cái}." và đánh dấu đáp án đúng.
  - Màn kết quả "Xong rồi!": Đúng "3/4", Điểm "300", Tỷ lệ đúng "75%"; có dòng "Đăng nhập rồi chơi hết quiz để chấm sao.".
  - Bước 3: không có hoạt động, lượt làm hay báo cáo mới; `plays` là 1 (chỉ gọi `POST /plays` một lần lúc qua câu cuối).

## TC-PUB-029: Tải quiz tự chơi không lộ đáp án

- Đối chiếu: RB-45, RB-16
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Không lộ đáp án và email (NFR-02, RB-16) / khách tự chơi quiz công khai không nhận đáp án đúng)
- Tiền điều kiện: "Cây AVL và cây đỏ-đen" đang công khai.
- Bước:
  1. Khách gọi `GET /public-quizzes/{idCayAVL}`.
- Kết quả mong đợi:
  - Trả 200 có `questions`; JSON không chứa `correctIndex`.

## TC-PUB-030: Câu Sắp xếp, Ghép cặp không lộ thứ tự đúng

- Đối chiếu: RB-45, RB-02e, RB-02f
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (PublicQuizzesService dạng câu khác Một đáp án (SCRUM-283) / get: câu Sắp xếp gửi các mục đã trộn, không gửi options theo thứ tự đúng (RB-16); get: không câu nào mang đáp án; Ghép cặp trộn vế phải; get: thứ tự trộn giữ nguyên giữa các lần tải để chấm khớp màn hình)
- Tiền điều kiện: quiz công khai có câu Sắp xếp "Sắp xếp các bước dịch chương trình C (CSC10002)." với các mục Tiền xử lý, Biên dịch, Hợp dịch, Liên kết; câu Ghép cặp; câu Nhiều đáp án; câu Điền.
- Bước:
  1. Khách gọi `GET /public-quizzes/{quizId}` hai lần.
- Kết quả mong đợi:
  - Câu Sắp xếp có `items` đã trộn, khác thứ tự đúng, không có `options`; câu Ghép cặp có `left` giữ nguyên, `right` đã trộn, không có `pairs`.
  - Không câu nào có `correctIndexes`, `acceptedAnswers` hay `correct`.
  - Hai lần tải có cùng thứ tự trộn.

## TC-PUB-031: Máy chủ chấm đúng từng dạng câu khi tự chơi

- Đối chiếu: RB-45, RB-02b, RB-02d, RB-02e, RB-02f, RB-02g
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (answerPractice: chấm câu Sắp xếp theo vị trí trên màn hình, trả đáp án đúng cùng hệ vị trí; answerPractice: chấm Ghép cặp, Đúng/Sai, Nhiều đáp án, Điền, không báo QUIZ_INVALID; answerPractice: câu thăm dò không chấm, không có đáp án đúng; answerPractice / chỉ trả correctIndex của đúng câu được hỏi)
- Tiền điều kiện: quiz như TC-PUB-030; câu Điền có đáp án "O(log n)".
- Bước:
  1. Gửi `POST /public-quizzes/{quizId}/practice-answers` cho câu Sắp xếp với `response.order` đúng theo vị trí trên màn hình, rồi thứ tự đảo ngược.
  2. Gửi câu Ghép cặp đúng mọi cặp; câu Đúng/Sai `choice` đúng; câu Nhiều đáp án chỉ chọn một trong hai đáp án đúng; câu Điền `response.text` "o(log n)".
  3. Gửi câu thăm dò `choice` 2.
- Kết quả mong đợi:
  - Bước 1: lần đầu `grade` `CORRECT`, lần sau `WRONG`; `correctAnswer` cùng hệ vị trí với `items` đã nhận.
  - Bước 2: Ghép cặp, Đúng/Sai `CORRECT`; Nhiều đáp án chọn thiếu là `WRONG`; Điền "o(log n)" là `CORRECT` (không phân biệt hoa thường, gộp khoảng trắng).
  - Bước 3: `grade` `UNGRADED`, `correct` false, `correctAnswer` null.
  - Mỗi phản hồi chỉ có đáp án của câu vừa gửi; `correctIndex` chỉ có ở câu một đáp án và Đúng/Sai.

## TC-PUB-032: Trang tự chơi trả lời được mọi dạng câu

- Đối chiếu: BR-GST-06, RB-02b, RB-02d, RB-02e, RB-02f, RB-02h
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: quiz công khai có đủ tám dạng câu.
- Bước:
  1. Khách mở `/practice/{quizId}`, bấm "Bắt đầu".
  2. Lần lượt trả lời câu Nhiều đáp án, Điền, Sắp xếp (kéo hoặc chọn thứ tự), Ghép cặp, Trả lời mở.
  3. Xem màn kết quả.
- Kết quả mong đợi:
  - Mỗi dạng câu có ô trả lời phù hợp; sau khi gửi hiện đúng hay sai và đáp án đúng (thứ tự đúng, cặp đúng, đáp án chấp nhận).
  - Câu Trả lời mở và Thăm dò ghi nhận, không chấm, không tính vào tỷ lệ đúng.
  - Màn kết quả tính số câu đúng trên số câu có chấm.
- Ghi chú: code hiện `Practice.tsx` chỉ có ô trả lời cho câu Một đáp án, Đúng/Sai, Thăm dò; dạng khác hiện "Dạng câu này chưa chơi được ở trang tự chơi. Bấm Câu tiếp để bỏ qua; câu không tính điểm." (`Practice.test.tsx` kiểm hành vi này).

## TC-PUB-033: Câu trả lời tự chơi sai đầu vào

- Đối chiếu: RB-45, RB-16
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (answerPractice / questionIndex vượt số câu thì VALIDATION_FAILED kèm field questionIndex; questionIndex âm cũng VALIDATION_FAILED; quiz PUBLISHED/PUBLIC thiếu đáp án thì QUIZ_INVALID, không chấm bừa; answerPractice: câu trả lời sai cấu trúc hoặc thiếu thì VALIDATION_FAILED, không lộ đáp án)
- Tiền điều kiện: quiz công khai 5 câu có câu Sắp xếp ở vị trí 0.
- Bước:
  1. Gửi `practice-answers` với `questionIndex` 5, rồi -1.
  2. Gửi câu Sắp xếp với `response.order` `[0, 0, 1, 2]`, rồi không có `response` lẫn `choice`.
- Kết quả mong đợi:
  - Bước 1 trả 400 `VALIDATION_FAILED`, trường `questionIndex`.
  - Bước 2 trả 400 `VALIDATION_FAILED`, trường `response`; phản hồi lỗi không chứa đáp án đúng.
  - Dữ liệu hỏng (câu đã xuất bản thiếu đáp án) trả 422 `QUIZ_INVALID`.

## TC-PUB-034: Giải thích đáp án khi tự chơi

- Đối chiếu: AC-42, RB-103
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz công khai của Hà, câu 1 có giải thích "Cây AVL giữ chênh lệch chiều cao tối đa 1.", câu 2 không có giải thích.
- Bước:
  1. Khách gọi `GET /public-quizzes/{quizId}`.
  2. Gửi `practice-answers` cho câu 1, rồi câu 2.
  3. Trên web, trả lời câu 1 ở `/practice/{quizId}`.
- Kết quả mong đợi:
  - Bước 1: không câu nào có `explanation`.
  - Bước 2: câu 1 trả `explanation` đúng chuỗi trên; câu 2 trả `explanation` null; không trả giải thích câu khác.
  - Bước 3: giải thích hiện cạnh đáp án đúng ngay sau khi trả lời.
- Ghi chú: code hiện `answerPractice` luôn trả `explanation: null` (TODO SCRUM-248).

## TC-PUB-035: Tự chơi không tạo dữ liệu, lượt chơi tính khi chơi xong

- Đối chiếu: RB-45, RB-102, RB-43
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (answerPractice / không ghi gì vào database: không lượt làm, không tăng plays; recordPlay / khách chơi xong thì tăng plays thêm 1 qua repo.incrementPlays (RB-45); recordPlay / chặn tài khoản quản trị tổ chức (REGULAR_ACCOUNT_ONLY, RB-43); recordPlay: có tài khoản đăng nhập thì ghi quiz_plays (recordAccountPlay) với clock.now(); khách chỉ tăng plays)
- Tiền điều kiện: "Cây AVL và cây đỏ-đen" có `plays` 128.
- Bước:
  1. Khách gửi `practice-answers` cho mọi câu.
  2. Khách gọi `POST /public-quizzes/{quizId}/plays`.
  3. `minh.tran@hcmus.edu.vn` gọi `POST /public-quizzes/{quizId}/plays` kèm token.
  4. `vinh.lq@hcmus.edu.vn` gọi `practice-answers` và `POST /plays`.
- Kết quả mong đợi:
  - Bước 1: `plays` vẫn 128; không có lượt làm, báo cáo hay bảng xếp hạng mới.
  - Bước 2 trả 204, `plays` 129; không ghi lượt chơi theo tài khoản.
  - Bước 3 trả 204, `plays` 130; có một dòng lượt chơi xong cho Trần Minh.
  - Bước 4 trả 403 `REGULAR_ACCOUNT_ONLY`; `plays` không đổi.

## TC-PUB-036: Trung bình sao, ngưỡng 3 lượt, chấm lại, gỡ

- Đối chiếu: AC-41, BR-23, RB-102
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: "Bảng băm và xử lý va chạm" của Hà chưa có đánh giá; `minh.tran@hcmus.edu.vn`, `trang.lt@hcmus.edu.vn`, `outside@hcmus.edu.vn` đã gọi `POST /plays` kèm token.
- Bước:
  1. Trần Minh `PUT /public-quizzes/{quizId}/rating` `{ "stars": 5 }`; Lê Thu Trang `{ "stars": 4 }`.
  2. Khách gọi `GET /public-quizzes` và mở thẻ quiz ở `/explore/quizzes`.
  3. Nguyễn Minh Anh `PUT` `{ "stars": 4 }`.
  4. Trần Minh `PUT` lại `{ "stars": 3 }`.
  5. Lê Thu Trang `DELETE /public-quizzes/{quizId}/rating`; gọi `DELETE` lần nữa.
- Kết quả mong đợi:
  - Bước 2: `ratingCount` 2, `ratingAverage` null; thẻ hiện "Chưa đủ đánh giá".
  - Bước 3 trả 200 `{ "myRating": 4, "ratingAverage": 4.3, "ratingCount": 3 }`; thẻ hiện 4,3 và 3 lượt.
  - Bước 4: `ratingAverage` 3.7, `ratingCount` vẫn 3.
  - Bước 5: `myRating` null, `ratingCount` 2, `ratingAverage` null; lần `DELETE` thứ hai vẫn trả 200.

## TC-PUB-037: Chủ quiz, người chưa chơi hết, quản trị tổ chức không chấm

- Đối chiếu: AC-41, RB-102, RB-43
- Ưu tiên: P2
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (PublicQuizzesService đánh giá sao (RB-102) / rate: chủ quiz thì QUIZ_RATING_NOT_ALLOWED, không ghi; rate: chưa tự chơi xong quiz thì QUIZ_RATING_NOT_ALLOWED; rate: tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY)
- Tiền điều kiện: "Cây AVL và cây đỏ-đen" của Hà đang công khai; `huy.pq@hcmus.edu.vn` chưa chơi hết quiz khi đăng nhập (chỉ chơi khi còn là khách).
- Bước:
  1. Hà gọi `PUT /public-quizzes/{quizId}/rating` `{ "stars": 5 }`.
  2. Huy gọi cùng request.
  3. `vinh.lq@hcmus.edu.vn` gọi `PUT` và `DELETE`.
- Kết quả mong đợi:
  - Bước 1 trả 403 `QUIZ_RATING_NOT_ALLOWED`, "Không thể đánh giá quiz của chính bạn.".
  - Bước 2 trả 403 `QUIZ_RATING_NOT_ALLOWED`, "Hãy chơi hết quiz trước khi đánh giá.".
  - Bước 3 trả 403 `REGULAR_ACCOUNT_ONLY`.
  - Không có đánh giá nào được ghi.

## TC-PUB-038: Quiz không còn công khai không nhận đánh giá mới

- Đối chiếu: AC-41, RB-102, RB-68
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/public-quizzes/public-quizzes.service.spec.ts` (rate: quiz riêng tư, chờ duyệt, nháp hoặc bị ẩn thì QUIZ_NOT_PUBLIC; removeRating: gỡ được cả khi quiz đã bị ẩn; chưa có đánh giá vẫn trả myRating null)
- Tiền điều kiện: Trần Minh đã chấm 4 sao "Nhập môn lập trình: biến và vòng lặp"; Lê Thu Trang đã chơi xong nhưng chưa chấm; sau đó quiz bị ẩn.
- Bước:
  1. Lê Thu Trang `PUT /public-quizzes/{quizId}/rating` `{ "stars": 5 }`.
  2. Trần Minh `PUT` `{ "stars": 2 }`.
  3. Trần Minh `DELETE /public-quizzes/{quizId}/rating`.
- Kết quả mong đợi:
  - Bước 1, 2 trả 404 `QUIZ_NOT_PUBLIC`; đánh giá 4 sao cũ giữ nguyên.
  - Bước 3 trả 200, `myRating` null.

## TC-PUB-039: Số sao sai, khách, gửi đồng thời

- Đối chiếu: RB-102, DR-29
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Trần Minh đã chơi xong "Toán rời rạc: mệnh đề và đếm".
- Bước:
  1. Khách (không token) gọi `PUT /public-quizzes/{quizId}/rating` `{ "stars": 5 }`.
  2. Trần Minh gửi `stars` lần lượt 0, 6, 4.5, "5", thiếu trường.
  3. Trần Minh gửi đồng thời hai `PUT` với 3 và 5 sao.
- Kết quả mong đợi:
  - Bước 1 trả 401 `UNAUTHENTICATED`.
  - Bước 2 trả 400 `VALIDATION_FAILED`, trường `stars`, "Chọn từ 1 đến 5 sao." hoặc "Số sao phải là số nguyên.".
  - Bước 3: cả hai trả 200; database chỉ có một đánh giá của Trần Minh cho quiz này; `ratingCount` tăng đúng 1.

## TC-PUB-040: Không ai thấy tài khoản nào chấm bao nhiêu sao

- Đối chiếu: RB-102
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz "Bảng băm và xử lý va chạm" có 3 đánh giá như TC-PUB-036.
- Bước:
  1. Hà (chủ quiz) gọi `GET /quizzes`, `GET /quizzes/{quizId}`.
  2. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/quizzes/{quizId}`.
  3. Lê Thu Trang gọi `GET /public-quizzes/{quizId}` kèm token; khách gọi không token.
  4. Huy nhân bản quiz bằng `POST /quizzes/{quizId}/duplicate`.
- Kết quả mong đợi:
  - Bước 1, 2: chỉ có `ratingAverage`, `ratingCount`; không có danh sách người chấm hay số sao từng người.
  - Bước 3: Lê Thu Trang nhận `myRating` của mình; khách nhận `myRating` null.
  - Bước 4: bản sao có `ratingCount` 0.

## TC-PUB-041: Hai tài khoản báo cáo, lặp bị chặn, chủ quiz không tự báo cáo

- Đối chiếu: AC-24, BR-15, RB-67
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: "Cây AVL và cây đỏ-đen" của Hà đang công khai, chưa có báo cáo.
- Bước:
  1. Trần Minh gọi `POST /public-quizzes/{quizId}/reports` `{ "reason": "INCORRECT", "note": "Câu 3 sai định nghĩa cây AVL." }`.
  2. Lê Thu Trang gọi `{ "reason": "SPAM" }`.
  3. Trần Minh gửi lại `{ "reason": "OTHER" }`; Trần Minh gửi đồng thời thêm hai request.
  4. Hà gọi `{ "reason": "SPAM" }`.
  5. `vanhanh@hcmus.edu.vn` gọi `GET /platform-admin/report-queue`.
- Kết quả mong đợi:
  - Bước 1, 2 trả 200 `{ "reportedAt": "<ISO>" }`.
  - Bước 3: mọi request lặp trả 409 `QUIZ_ALREADY_REPORTED`, "Bạn đã báo cáo quiz này.".
  - Bước 4 trả 403 `QUIZ_REPORT_OWN`, "Không thể báo cáo quiz của chính bạn.".
  - Bước 5: quiz có `openReports` 2, `reasons` `{ INCORRECT: 1, SPAM: 1 }`; không có email nào được gửi.

## TC-PUB-042: Báo cáo sai đầu vào, khách, quiz không công khai

- Đối chiếu: RB-67, BR-15
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: "Toán rời rạc: mệnh đề và đếm" đang công khai; "Ôn tập C++ cơ bản" riêng tư.
- Bước:
  1. Khách (không token) gọi `POST /public-quizzes/{quizId}/reports` `{ "reason": "SPAM" }`.
  2. Trần Minh gửi `reason` "ABUSE", thiếu `reason`, `note` 501 ký tự.
  3. Trần Minh gửi `note` đúng 500 ký tự với `reason` "COPYRIGHT".
  4. Lê Thu Trang báo cáo "Ôn tập C++ cơ bản" và "Kỹ năng bảo mật tài khoản sinh viên".
- Kết quả mong đợi:
  - Bước 1 trả 401 `UNAUTHENTICATED`.
  - Bước 2 trả 400 `VALIDATION_FAILED`: "Chọn một lý do báo cáo." hoặc "Ghi chú tối đa 500 ký tự."; không có báo cáo nào được tạo.
  - Bước 3 trả 200.
  - Bước 4 trả 404 `QUIZ_NOT_PUBLIC`.

## TC-PUB-043: Giới hạn tần suất báo cáo và ghi lượt chơi

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: có ít nhất 11 quiz công khai không phải của `learner05@hcmus.edu.vn`; bộ đếm giới hạn đang trống.
- Bước:
  1. `learner05@hcmus.edu.vn` báo cáo 11 quiz khác nhau trong một giờ.
  2. `learner06@hcmus.edu.vn` gọi `POST /public-quizzes/{idCayAVL}/plays` kèm token 61 lần trong 10 phút.
- Kết quả mong đợi:
  - Bước 1: 10 lần đầu trả 200; lần 11 trả 429 `RATE_LIMITED` kèm header `Retry-After`; báo cáo thứ 11 không được tạo.
  - Bước 2: 60 lần đầu trả 204; lần 61 trả 429 `RATE_LIMITED`, `plays` không tăng thêm.
  - Web hiện "Bạn thao tác quá nhanh, thử lại sau N giây"; màn kết quả tự chơi vẫn hiện khi ghi lượt chơi bị chặn.

## TC-PUB-044: Hộp báo cáo vi phạm trên web

- Đối chiếu: RB-67, BR-15
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: "Toán rời rạc: mệnh đề và đếm" đang công khai.
- Bước:
  1. Khách mở `/practice/{quizId}`.
  2. Đăng nhập `trang.lt@hcmus.edu.vn`, mở lại trang, bấm "Báo cáo vi phạm".
  3. Bấm "Gửi báo cáo" khi chưa chọn lý do.
  4. Chọn "Sai kiến thức", ghi chú "Câu 2 sai bảng chân trị.", bấm "Gửi báo cáo".
  5. Tải lại trang, bấm "Báo cáo vi phạm" và gửi lại.
  6. Đăng nhập `yen.lh@csc.hcmus.edu.vn` (chủ quiz), mở trang, gửi báo cáo.
- Kết quả mong đợi:
  - Bước 1: nút "Đăng nhập để báo cáo vi phạm".
  - Bước 2: hộp "Báo cáo quiz vi phạm" có câu "Chủ quiz không biết ai báo cáo.", năm lý do, ô ghi chú tối đa 500 ký tự.
  - Bước 3: hiện "Chọn một lý do.", không gửi.
  - Bước 4: toast "Đã gửi báo cáo. Cảm ơn bạn."; nút đổi thành "Đã báo cáo".
  - Bước 5: toast "Bạn đã báo cáo quiz này rồi.".
  - Bước 6: toast "Bạn không báo cáo được quiz của chính mình.".

## TC-PUB-045: Nhân bản từ trang tự chơi

- Đối chiếu: AC-18, RB-45, BR-TEA-09
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: "Cây AVL và cây đỏ-đen" của Hà đang công khai, có 128 lượt chơi và có đánh giá.
- Bước:
  1. Khách mở `/practice/{quizId}`, chơi hết.
  2. Bấm "Đăng nhập để nhân bản quiz này", đăng nhập `huy.pq@hcmus.edu.vn`.
  3. Bấm "Nhân bản về thư viện".
  4. Huy gọi `GET /quizzes/{idBanSao}`; Hà gọi `GET /quizzes/{idCayAVL}`.
- Kết quả mong đợi:
  - Bước 2: quay lại `/practice/{quizId}` sau đăng nhập.
  - Bước 3: toast "Đã nhân bản về thư viện của bạn", chuyển tới `/quizzes/{idBanSao}`.
  - Bước 4: bản sao tên "Cây AVL và cây đỏ-đen (bản sao)", `status` `DRAFT`, `visibility` `PRIVATE`, `plays` 0, `ratingCount` 0, chủ là Huy; quiz gốc không đổi.

## TC-PUB-046: AI kết luận an toàn: công khai ngay

- Đối chiếu: AC-38, BR-21, RB-99
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (AI kết luận an toàn: công khai ngay, ghi AUTO_APPROVED và nhật ký chi phí); `apps/api/src/modules/quizzes/quiz-moderator.spec.ts` (chuẩn hoá kết quả, nội dung gửi AI chỉ gồm nội dung quiz)
- Tiền điều kiện: API có khoá AI; quiz "Ôn tập C++ cơ bản" của Hà đã xuất bản, đang không công khai.
- Bước:
  1. Hà bật Công khai.
  2. Khách mở trang chủ và Khám phá.
- Kết quả mong đợi:
  1. Quiz công khai ngay, lần kiểm ghi kết luận an toàn; không vào hàng chờ của quản trị nền tảng.
  2. Quiz hiện ở trang chủ và Khám phá.

## TC-PUB-047: AI nghi ngờ nội dung thù ghét: Chờ duyệt, từ chối kèm lý do

- Đối chiếu: AC-38, BR-21, RB-98, RB-99
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (AI nghi ngờ: quiz ở PENDING_REVIEW kèm nhóm và lý do; tắt Công khai khi đang chờ duyệt; bản sửa của quiz đang công khai bị nghi ngờ vào hàng chờ nhưng quiz vẫn công khai); `apps/api/src/modules/platform-admin/platform-admin.service.spec.ts` (duyệt, từ chối)
- Tiền điều kiện: API có khoá AI; quiz của Hà có một câu chứa lời lẽ thù ghét.
- Bước:
  1. Hà bật Công khai.
  2. Khách mở trang chủ; Vinh (quản trị tổ chức) mở trang quản trị.
  3. Quản trị nền tảng từ chối với lý do "Nội dung xúc phạm".
- Kết quả mong đợi:
  1. Quiz ở "Chờ duyệt", Hà thấy trạng thái này và tắt Công khai được.
  2. Quiz không hiện ở trang chủ; Vinh không thấy hàng chờ.
  3. Quiz về không công khai, Hà thấy lý do từ chối.

## TC-PUB-048: AI lỗi hoặc hết hạn mức: quiz vào Chờ duyệt

- Đối chiếu: BR-21, RB-99
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Ứng viên: Unit (giả lập nhà cung cấp AI trả lỗi, hết thời gian chờ, hết hạn mức)
- Tiền điều kiện: nhà cung cấp AI giả lập trả lỗi 500, rồi 429, rồi không trả lời trong thời gian chờ.
- Bước:
  1. Hà bật Công khai ở mỗi trường hợp.
- Kết quả mong đợi:
  1. Quiz ở "Chờ duyệt", không công khai ngay; lần kiểm ghi lỗi để quản trị nền tảng duyệt tay; Hà không thấy lỗi 500.

## TC-PUB-049: AI phân loại trên staging với khoá Gemini thật

- Đối chiếu: AC-38, BR-21, RB-99
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: staging có khoá Gemini. Hai quiz mẫu HCMUS: một quiz bình thường về CSC10004, một quiz có câu chứa lời lẽ thù ghét.
- Bước:
  1. Bật Công khai cho từng quiz, ghi kết luận và thời gian chờ.
- Kết quả mong đợi:
  1. Quiz bình thường công khai ngay; quiz có lời lẽ thù ghét vào "Chờ duyệt" với nhóm "thù ghét". Ghi kết quả vào biên bản kiểm thử.

## Ngoài phạm vi

- Bài kiểm tra giấy, AI gợi ý điểm và chấm tự luận, trò chơi lớp học, phòng thi, đồng hồ phòng thi, app di động: v1.1, ẩn sau cờ `NEXT_PUBLIC_PAPER_EXAMS`, `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS`.
- AI kiểm duyệt tự động (RB-99): xem TC-PUB-046 đến TC-PUB-049. Các ca còn lại của tệp này kiểm luồng duyệt tay, chạy được khi API không có khoá AI.
- Soạn quiz, kiểm tra hợp lệ, xuất bản riêng tư, bản sửa, xoá quiz, quyền đọc sửa quiz của người khác, nhân bản trong thư viện: mô-đun Quiz.
- Ảnh bìa quiz (AC-40, RB-101) kể cả ảnh ở thẻ công khai: mô-đun Ảnh bìa và Quiz.
- Giải thích đáp án ở bài tự làm và live (phần còn lại của AC-42): mô-đun Quiz, Bài tự làm, Live.
- Thành viên tổ chức, lời mời, đăng nhập trang quản trị cho quản trị tổ chức: mô-đun Tổ chức.
- Tài khoản ngoài tổ chức không thấy Lớp, không chọn được Giao bài (phần cuối AC-18): mô-đun Tài khoản và Tổ chức.
- Nhật ký cho mời thành viên, đóng bài, kết thúc live, xoá tài khoản; giới hạn vào phòng bằng PIN; công cụ theo dõi lỗi (phần còn lại của AC-25): mô-đun Vận hành.
- Xoá tài khoản gỡ quiz khỏi danh sách công khai, xoá lượt chơi và đánh giá (RB-64, RB-102): mô-đun Quyền dữ liệu cá nhân.
- Ngôn ngữ, Sáng, Tối của trang công khai (RB-96, RB-97): mô-đun Ngôn ngữ và giao diện.

## TC-PUB-050: Địa chỉ trang tự chơi theo tên quiz

- Đối chiếu: AC-87, RB-152
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/public-quizzes/public-quiz-slug.spec.ts`, `apps/web/src/screens/common/Practice.test.tsx` (địa chỉ trang theo tên quiz)
- Tiền điều kiện: ba quiz cùng tên đang chờ duyệt.
- Bước:
  1. Quản trị nền tảng duyệt cả ba cùng lúc.
  2. Khách mở `/practice/{slug}`, rồi mở `/practice/{quizId}`.
  3. Chủ quiz đổi tên bằng bản sửa, sau đó tắt Công khai.
- Kết quả mong đợi:
  - Ba địa chỉ khác nhau: tên bỏ dấu, thêm `-2`, `-3`.
  - Hai link vào cùng một quiz; link dạng id đổi thanh địa chỉ sang dạng tên, nút Quay lại không thêm bước.
  - Đổi tên không đổi địa chỉ; tắt Công khai thì link báo quiz không còn công khai, không lộ tên quiz.
