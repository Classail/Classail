# Test case: Bài tự làm (giao bài)

Mô-đun gồm giao bài cho lớp hoặc bằng link, vòng đời MỞ → ĐÓNG và mở lại, người học vào bài, lưu tự động, một lượt duy nhất qua nhiều thiết bị, nộp, đóng bài chốt lượt, chấm điểm và công bố, giải thích đáp án ở bài tự làm, thêm đáp án chấp nhận rồi chấm lại, đổi tên và mở lại bài đã giao, trang theo dõi T-08, kết quả S-06/S-07, Trang chính S-01, Lịch sử S-09, Hoạt động T-10 và báo cáo bài giao T-09. Tài khoản mẫu theo seed (`apps/api/prisma/seed.ts`, `libs/shared/web-core/src/dev-accounts.ts`): giảng viên Nguyễn Thu Hà (ha.nt@hcmus.edu.vn, chủ lớp "CSC10004 · Nhóm 2", mã K7M2QX, 30 người học), giảng viên Phạm Quang Huy (huy.pq@hcmus.edu.vn, chủ lớp "CSC10001 · Nhóm 1"), người học Trần Minh (minh.tran@hcmus.edu.vn), Lê Thu Trang (trang.lt@hcmus.edu.vn), Vũ Mai Linh (linh.vm@hcmus.edu.vn), Đỗ Đức Mạnh (manh.dd@hcmus.edu.vn), Hoàng Lan Chi (chi.hl@hcmus.edu.vn), Nguyễn Minh Anh (outside@hcmus.edu.vn, Người học HCMUS không thuộc lớp nào), quản trị tổ chức Lê Quang Vinh (vinh.lq@hcmus.edu.vn), tài khoản ngoài tổ chức Trịnh Bảo Châu (canhan@hcmus.edu.vn). Dữ liệu seed cần có: bài "Bài kiểm tra CSC10004 · 10 câu" của Hà (OPEN, 30 người được giao, 20 lượt SUBMITTED), bài "Bài kiểm tra CSC10001 · 5 câu" của Huy (CLOSED; Trần Minh SUBMITTED với 3 đúng, 1 sai, 1 trống; Lê Thu Trang AUTO_CLOSED), quiz đã xuất bản "Ôn tập C++ cơ bản" (4 câu, đáp án đúng 0, 1, 3, 0) và quiz nháp "Đồ thị: BFS và DFS" của Hà. Bộ API e2e (`apps/api-e2e`) dùng cùng định danh qua `support/data.ts`. Mọi endpoint có tiền tố `/api/v1`; lỗi trả `application/problem+json` có `code`.

## Tóm tắt

| Mã         | Tên                                                                | Đối chiếu                                        | Ưu tiên | Mức      | Tự động  |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------ | ------- | -------- | -------- |
| TC-ASG-001 | Giao bài cho lớp chụp danh sách được giao                          | BR-TEA-07, RB-22, RB-30, BR-04, BR-10, BR-CLS-03 | P1      | API e2e  | Đã có    |
| TC-ASG-002 | Giao bằng link, người bắt đầu được thêm vào danh sách              | BR-TEA-07, RB-11, RB-46                          | P2      | API e2e  | Đã có    |
| TC-ASG-003 | Giao bài bị từ chối khi quiz hoặc lớp không hợp lệ                 | RB-03, RB-19, RB-21, RB-24, BR-CLS-03            | P1      | API e2e  | Ứng viên |
| TC-ASG-004 | Quyền giao bài, làm bài của tài khoản thường và tài khoản quản trị | RB-46, RB-43, BR-TEA-07                          | P1      | API e2e  | Ứng viên |
| TC-ASG-005 | Giao lại cùng quiz tạo hoạt động độc lập                           | RB-11                                            | P2      | API e2e  | Ứng viên |
| TC-ASG-006 | Danh sách được giao chốt lúc giao, đổi lớp không đổi bài cũ        | AC-12, RB-22, RB-23                              | P1      | API e2e  | Ứng viên |
| TC-ASG-007 | Sửa và xuất bản lại quiz không đổi bài đã giao                     | AC-08, BR-07, RB-04                              | P1      | API e2e  | Ứng viên |
| TC-ASG-008 | Vào link khi chưa đăng nhập, đăng nhập rồi quay lại đúng bài       | AC-04, BR-LRN-02                                 | P1      | Web e2e  | Ứng viên |
| TC-ASG-009 | Bắt đầu lặp vẫn ra một lượt, không có đáp án đúng                  | AC-04, RB-11, BR-LRN-03                          | P1      | API e2e  | Đã có    |
| TC-ASG-010 | Hai thiết bị bắt đầu và nộp cùng lúc vẫn một lượt                  | AC-04, RB-11, RB-14, NFR-03                      | P1      | API e2e  | Ứng viên |
| TC-ASG-011 | Lưu theo version, bỏ chọn, mở lại ở thiết bị khác                  | AC-04, RB-13, BR-LRN-04                          | P1      | API e2e  | Đã có    |
| TC-ASG-012 | Lưu câu trả lời sai định dạng bị từ chối, không ghi                | RB-02, RB-13                                     | P2      | API e2e  | Ứng viên |
| TC-ASG-013 | Màn làm bài: trạng thái lưu, xung đột thiết bị, mất mạng           | BR-LRN-04, RB-13, NFR-03                         | P2      | Web e2e  | Một phần |
| TC-ASG-014 | Người ngoài danh sách bài lớp không bắt đầu được                   | RB-22, RB-19                                     | P1      | API e2e  | Đã có    |
| TC-ASG-015 | Sinh viên chưa kích hoạt được giao, kích hoạt rồi làm được         | RB-59, RB-15                                     | P2      | API e2e  | Ứng viên |
| TC-ASG-016 | Xác nhận nộp và cảnh báo câu trống                                 | BR-LRN-05, RB-14                                 | P2      | Web e2e  | Một phần |
| TC-ASG-017 | Nộp khoá sửa, nộp lặp trả cùng lượt                                | AC-05, RB-14, BR-LRN-05, BR-04                   | P1      | API e2e  | Đã có    |
| TC-ASG-018 | Đã nộp thì chờ công bố, chưa thấy điểm                             | AC-05, RB-16, BR-LRN-06                          | P1      | Unit     | Đã có    |
| TC-ASG-019 | Đóng bài chốt lượt đang làm, không tạo điểm 0                      | AC-05, RB-12, RB-15, RB-30                       | P1      | API e2e  | Đã có    |
| TC-ASG-020 | Sau khi đóng không nhận đáp án, lượt cũ vẫn mở được                | AC-06, RB-20, RB-11                              | P1      | API e2e  | Đã có    |
| TC-ASG-021 | Đóng trùng lúc lưu, nộp hoặc đóng khác                             | AC-06, RB-20, NFR-03                             | P1      | API e2e  | Ứng viên |
| TC-ASG-022 | Giảng viên đóng bài trên trang theo dõi                            | BR-TEA-07, RB-15                                 | P2      | Web e2e  | Ứng viên |
| TC-ASG-023 | Màn người học khi bài đã đóng                                      | BR-LRN-06, RB-15                                 | P2      | Web e2e  | Ứng viên |
| TC-ASG-024 | Quiz 5 câu 3 đúng, 1 sai, 1 trống cho 300 điểm, 60%                | AC-07, BR-05, RB-17, RB-18                       | P1      | Unit     | Đã có    |
| TC-ASG-025 | Kết quả sau công bố phân biệt tự nộp và bị chốt                    | RB-15, RB-16, BR-LRN-07                          | P1      | API e2e  | Đã có    |
| TC-ASG-026 | Chấm các dạng câu khác ở bài tự làm                                | AC-19, RB-02b, RB-02d, RB-17a                    | P1      | API e2e  | Ứng viên |
| TC-ASG-027 | Không lộ đáp án trong phản hồi người học trước công bố             | NFR-02, RB-16                                    | P1      | API e2e  | Đã có    |
| TC-ASG-028 | Giải thích đáp án không có khi đang làm bài                        | AC-42, RB-103, RB-16                             | P1      | API e2e  | Ứng viên |
| TC-ASG-029 | Giải thích hiện cạnh đáp án đúng sau khi đóng bài                  | AC-42, BR-24, RB-103, RB-04                      | P2      | API e2e  | Ứng viên |
| TC-ASG-030 | Đổi ID không đọc hay sửa được lượt và bài của người khác           | AC-08, RB-19, NFR-02                             | P1      | API e2e  | Đã có    |
| TC-ASG-031 | Thêm đáp án chấp nhận cho bài đã đóng rồi chấm lại                 | AC-43, BR-25, RB-104                             | P1      | API e2e  | Ứng viên |
| TC-ASG-032 | Đáp án trùng theo cách so của câu bị từ chối                       | AC-43, RB-104, RB-02d                            | P2      | API e2e  | Ứng viên |
| TC-ASG-033 | Thêm đáp án: sai dạng câu, sai đầu vào, sai quyền                  | AC-43, RB-104, RB-19                             | P2      | API e2e  | Ứng viên |
| TC-ASG-034 | Chấm lại: báo người tăng điểm, bài còn mở không báo, ghi nhật ký   | AC-43, RB-104, RB-16, RB-69                      | P2      | API e2e  | Ứng viên |
| TC-ASG-035 | Đổi tên bài đã giao                                                | AC-44, BR-26, RB-105                             | P2      | API e2e  | Ứng viên |
| TC-ASG-036 | Sửa bài đã giao: đầu vào sai, lớp lưu trữ, gọi lặp                 | RB-105, RB-24, RB-19                             | P2      | API e2e  | Ứng viên |
| TC-ASG-037 | Mở lại bài đã đóng                                                 | AC-44, RB-105, RB-16, RB-11                      | P1      | API e2e  | Ứng viên |
| TC-ASG-038 | Đóng lại sau khi mở lại thì công bố lại                            | AC-44, RB-105, RB-16                             | P2      | API e2e  | Ứng viên |
| TC-ASG-039 | Nhật ký giao, sửa, mở lại, đóng bài                                | RB-69, NFR-07                                    | P2      | API e2e  | Ứng viên |
| TC-ASG-040 | Trang theo dõi: trạng thái từng người và tỷ lệ hoàn tất            | AC-12, RB-30, BR-TEA-07, BR-10, BR-CLS-04        | P1      | Unit     | Đã có    |
| TC-ASG-041 | Bài được giao và Lịch sử của người học                             | BR-LRN-06, BR-LRN-07, RB-16, RB-30               | P2      | Unit     | Đã có    |
| TC-ASG-042 | Hoạt động và danh sách bài đã giao                                 | BR-TEA-08, BR-TEA-07, RB-30                      | P2      | Unit     | Đã có    |
| TC-ASG-043 | Báo cáo và CSV bài giao chỉ sau khi đóng                           | BR-TEA-08, BR-06, RB-30, AC-12                   | P1      | API e2e  | Đã có    |
| TC-ASG-044 | Thời gian lưu và nộp dưới tải                                      | NFR-01, NFR-17                                   | P2      | Kiểm tay | Kiểm tay |
| TC-ASG-045 | Làm bài ở màn 360px và bằng bàn phím                               | NFR-05, BR-LRN-04                                | P2      | Kiểm tay | Kiểm tay |
| TC-ASG-046 | Sắp xếp và ghép cặp sai một vị trí là sai                          | AC-19, RB-02e, RB-02f, RB-17a                    | P1      | API e2e  | Ứng viên |
| TC-ASG-047 | Hoạt động mở trước v0.7 vẫn xem được báo cáo                       | AC-19, RB-02, BR-TEA-08                          | P2      | API e2e  | Ứng viên |

## TC-ASG-001: Giao bài cho lớp chụp danh sách được giao

- Đối chiếu: BR-TEA-07, RB-22, RB-30, RB-04, BR-04, BR-10, BR-CLS-03
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (Hà giao quiz cho lớp A: cả 5 thành viên được giao, chưa ai bắt đầu (RB-22, RB-30))
- Tiền điều kiện: Hà đăng nhập; quiz "Ôn tập C++ cơ bản" đã xuất bản; lớp "CSC10004 · Nhóm 2" chưa lưu trữ.
- Bước:
  1. Hà gọi `POST /assignments` với `{ "quizId": "<id Ôn tập C++ cơ bản>", "classId": "<id CSC10004 · Nhóm 2>" }`.
  2. Hà gọi `GET /assignments/{id}`.
  3. Trên web, Hà mở `/quizzes/<id>/host`, chọn "Giao bài", chọn "Lớp CSC10004 · Nhóm 2", bấm "Giao bài".
- Kết quả mong đợi:
  - Bước 1 trả 201, `status` "OPEN", `questionCount` 4, `recipientCount` bằng số thành viên lớp lúc giao, `submittedCount` 0, `completionRate` 0, `closedAt` null, `title` bằng tên quiz.
  - Mọi phần tử `recipients` có `status` "NOT_STARTED", `answeredCount` 0, không có điểm.
  - Bước 3 hiện toast "Đã giao bài" và chuyển sang trang theo dõi `/teacher/assignments/<id>`.

## TC-ASG-002: Giao bằng link, người bắt đầu được thêm vào danh sách

- Đối chiếu: BR-TEA-07, RB-11, RB-46
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (giao bằng link: danh sách rỗng, ai bắt đầu thì được thêm vào (T-04, RB-46))
- Tiền điều kiện: Hà đăng nhập; Nguyễn Minh Anh (outside@hcmus.edu.vn) là Người học HCMUS, không thuộc lớp nào.
- Bước:
  1. Hà gọi `POST /assignments` với `{ "quizId": "<id Ôn tập C++ cơ bản>", "classId": null }`.
  2. Minh Anh mở link `/learn/assignments/<id>` và bấm "Bắt đầu làm bài" (`POST /assignments/{id}/attempts`).
  3. Hà gọi `GET /assignments/{id}`; Minh Anh gọi `GET /me/assignments`.
- Kết quả mong đợi:
  - Bước 1 trả 201 với `classId` null, `className` null, `recipientCount` 0, `recipients` rỗng.
  - Bước 2 trả 200, lượt có `status` "IN_PROGRESS".
  - Bước 3: `recipientCount` 1, một dòng của Minh Anh ở trạng thái "IN_PROGRESS"; danh sách bài của Minh Anh có bài này.

## TC-ASG-003: Giao bài bị từ chối khi quiz hoặc lớp không hợp lệ

- Đối chiếu: RB-03, RB-19, RB-21, RB-24, BR-CLS-03
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà đăng nhập; quiz nháp "Đồ thị: BFS và DFS" của Hà; một quiz đã xuất bản của Huy; lớp "CSC10001 · Nhóm 1" của Huy; một lớp của Hà đã lưu trữ (tạo trong bước chuẩn bị).
- Bước:
  1. `POST /assignments` với `quizId` không tồn tại (UUID ngẫu nhiên), `classId` null.
  2. `POST /assignments` với quiz nháp "Đồ thị: BFS và DFS", `classId` null.
  3. `POST /assignments` với quiz đã xuất bản của Huy, `classId` null.
  4. `POST /assignments` với quiz "Ôn tập C++ cơ bản", `classId` là lớp "CSC10001 · Nhóm 1" của Huy.
  5. `POST /assignments` với quiz "Ôn tập C++ cơ bản", `classId` không tồn tại.
  6. `POST /assignments` với quiz "Ôn tập C++ cơ bản", `classId` là lớp đã lưu trữ của Hà.
  7. `POST /assignments` với `quizId` không phải UUID.
- Kết quả mong đợi:
  - Bước 1: 404 `QUIZ_NOT_FOUND`. Bước 2: 409 `QUIZ_NOT_PUBLISHED`. Bước 3: 403 `NOT_OWNER`. Bước 4: 403 `NOT_OWNER` (lớp cùng tổ chức HCMUS nhưng của Huy). Bước 5: 404 `CLASS_NOT_FOUND`. Bước 6: 409 `CLASS_ARCHIVED`. Bước 7: 400 `VALIDATION_FAILED`.
  - Không bước nào tạo dòng mới trong bảng `assignments` hay `assignment_recipients`.

## TC-ASG-004: Quyền giao bài, làm bài của tài khoản thường và tài khoản quản trị

- Đối chiếu: RB-46, RB-43, BR-TEA-07
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" đang mở; Trịnh Bảo Châu (canhan@hcmus.edu.vn, ngoài tổ chức) có quiz đã xuất bản; Vinh là quản trị HCMUS; Trần Minh là Người học.
- Bước:
  1. Châu gọi `POST /assignments` với quiz của mình, `classId` null.
  2. Trần Minh gọi `POST /assignments` và `GET /assignments`.
  3. Vinh gọi `POST /assignments/{id bài CSC10004}/attempts`.
  4. Châu gọi `GET /me/assignments`.
  5. Trên web, Châu mở `/quizzes/<id>/host`; Vinh mở `/learn/assignments/<id bài CSC10004>`.
- Kết quả mong đợi:
  - Bước 1: 201, giao được bằng link (RB-46). Bước 2: quiz không phải của Minh trả 403 `NOT_OWNER`; `GET /assignments` trả 200, danh sách rỗng. Bước 3: 403 `REGULAR_ACCOUNT_ONLY`, không tạo lượt. Bước 4: 200, danh sách rỗng.
  - Bước 5: Châu chọn được Giao bài; Vinh được chuyển tới `/forbidden?type=org&need=learner` có lời giải thích.

## TC-ASG-005: Giao lại cùng quiz tạo hoạt động độc lập

- Đối chiếu: RB-11
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà đã giao "Ôn tập C++ cơ bản" cho lớp "CSC10004 · Nhóm 2" (bài A); Vũ Mai Linh đã nộp bài A.
- Bước:
  1. Hà giao lại cùng quiz cho cùng lớp (bài B).
  2. Linh gọi `POST /assignments/{B}/attempts`, lưu câu 0, nộp.
  3. Hà đóng bài A, rồi gọi `GET /assignments/{A}` và `GET /assignments/{B}`.
- Kết quả mong đợi:
  - Bài B có id khác bài A, `status` "OPEN", danh sách được giao riêng.
  - Bước 2 tạo lượt mới (id khác lượt bài A), không trả lượt của bài A.
  - Đóng bài A không đổi trạng thái bài B; `submittedCount` mỗi bài chỉ đếm lượt của bài đó.

## TC-ASG-006: Danh sách được giao chốt lúc giao, đổi lớp không đổi bài cũ

- Đối chiếu: AC-12, RB-22, RB-23
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà giao "Ôn tập C++ cơ bản" cho lớp "CSC10004 · Nhóm 2" (bài A); Nguyễn Minh Anh (outside@hcmus.edu.vn) chưa ở lớp.
- Bước:
  1. Hà thêm Minh Anh vào lớp sau khi giao (thêm một sinh viên hoặc Minh Anh vào bằng mã K7M2QX).
  2. Minh Anh gọi `POST /assignments/{A}/attempts`.
  3. Hà loại Hoàng Lan Chi khỏi lớp.
  4. Hà gọi `GET /assignments/{A}`; Chi gọi `POST /assignments/{A}/attempts`.
  5. Chi tự đổi tên hiển thị ở hộp Cài đặt; Hà gọi lại `GET /assignments/{A}`.
- Kết quả mong đợi:
  - Bước 2 trả 403 `NOT_A_RECIPIENT`; Minh Anh không có trong `recipients`, `recipientCount` không đổi.
  - Bước 4: Chi vẫn có trong `recipients` và bắt đầu được (200) vì đã được chốt lúc giao.
  - Bước 5: tên trong `recipients` là tên chụp lúc giao, không đổi theo tên mới.

## TC-ASG-007: Sửa và xuất bản lại quiz không đổi bài đã giao

- Đối chiếu: AC-08, BR-07, RB-04
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Liên quan: TC-QZ-018 (xuất bản lại không đổi hoạt động đã mở)
- Tiền điều kiện: Hà giao "Ôn tập C++ cơ bản" cho lớp (bài A); Trần Minh đã bắt đầu và lưu câu 0.
- Bước:
  1. Hà tạo bản sửa của quiz, đổi tên quiz, sửa nội dung câu 1, đổi đáp án đúng câu 2, thêm câu 5, rồi xuất bản lại.
  2. Minh gọi `GET /attempts/{id}`.
  3. Hà gọi `GET /assignments/{A}`; Hà đóng bài A; Minh gọi `GET /attempts/{id}/result`.
  4. Hà giao quiz đã sửa thành bài B và gọi `GET /assignments/{B}`.
- Kết quả mong đợi:
  - Bước 2: vẫn 4 câu, nội dung như lúc giao, đáp án đã lưu ở câu 0 giữ nguyên.
  - Bước 3: `title` và `questionCount` 4 như lúc giao; kết quả chấm theo đáp án đúng cũ của câu 2.
  - Bước 4: bài B có 5 câu và nội dung mới.

## TC-ASG-008: Vào link khi chưa đăng nhập, đăng nhập rồi quay lại đúng bài

- Đối chiếu: AC-04, BR-LRN-02, BR-LRN-03
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" đang mở; Hoàng Lan Chi (chi.hl@hcmus.edu.vn) trong danh sách được giao, chưa bắt đầu; trình duyệt chưa đăng nhập.
- Bước:
  1. Mở `/learn/assignments/<id>`.
  2. Đăng nhập bằng chi.hl@hcmus.edu.vn.
  3. Bấm "Bắt đầu làm bài", chọn đáp án câu 1.
  4. Đăng xuất, mở lại link, đăng nhập lại.
- Kết quả mong đợi:
  - Bước 1 chuyển tới `/login?returnTo=%2Flearn%2Fassignments%2F<id>` và có thông báo sẽ quay lại trang trước.
  - Bước 2 quay về đúng `/learn/assignments/<id>` (S-03) với tên bài, số câu, trạng thái "Chưa bắt đầu".
  - Bước 3 mở `/learn/assignments/<id>/attempt`.
  - Bước 4: S-03 hiện "Tiếp tục làm bài" và "Đã trả lời 1 / 10"; không tạo lượt thứ hai.
  - `returnTo` trỏ ra ngoài miền (ví dụ `https://evil.example`) bị bỏ qua, về trang mặc định.

## TC-ASG-009: Bắt đầu lặp vẫn ra một lượt, không có đáp án đúng

- Đối chiếu: AC-04, RB-11, BR-LRN-03, RB-16
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (Linh bắt đầu hai lần vẫn ra một lượt, không có đáp án đúng (RB-11, RB-16, AC-04))
- Tiền điều kiện: Hà vừa giao "Ôn tập C++ cơ bản" cho lớp; Vũ Mai Linh chưa bắt đầu.
- Bước:
  1. Linh gọi `POST /assignments/{id}/attempts`.
  2. Linh gọi lại `POST /assignments/{id}/attempts` (giả lập thiết bị thứ hai).
- Kết quả mong đợi:
  - Cả hai trả 200 cùng `id` lượt; `status` "IN_PROGRESS", `assignmentStatus` "OPEN", `currentIndex` 0, `answers` [null, null, null, null].
  - Phản hồi không chứa `correctIndex`.
  - Bảng `attempts` có đúng 1 dòng cho (bài, Linh).

## TC-ASG-010: Hai thiết bị bắt đầu và nộp cùng lúc vẫn một lượt

- Đối chiếu: AC-04, RB-11, RB-14, NFR-03
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài đang mở; Đỗ Đức Mạnh trong danh sách, chưa bắt đầu.
- Bước:
  1. Gửi đồng thời 5 yêu cầu `POST /assignments/{id}/attempts` bằng token của Mạnh.
  2. Mạnh lưu câu 0, rồi gửi đồng thời 2 yêu cầu `POST /attempts/{id}/submit`.
- Kết quả mong đợi:
  - Bước 1: cả 5 trả 200 cùng một `id`; bảng `attempts` có 1 dòng; không có 500 do vi phạm khoá duy nhất.
  - Bước 2: cả hai trả 200 với `status` "SUBMITTED", cùng `submittedAt` và `version`; không có lượt thứ hai.

## TC-ASG-011: Lưu theo version, bỏ chọn, mở lại ở thiết bị khác

- Đối chiếu: AC-04, RB-13, BR-LRN-04, NFR-03
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (lưu đáp án theo version: khớp thì version + 1, version cũ bị chặn (RB-13, S-08); nhớ câu đang xem không đổi version (RB-13))
- Tiền điều kiện: Linh có lượt IN_PROGRESS của bài "Ôn tập C++ cơ bản", `version` v.
- Bước:
  1. Linh gọi `PUT /attempts/{id}/answers/0` với `{ "choice": 0, "version": v }`, rồi câu 1 = 1, câu 2 = 0, câu 3 = 0, mỗi lần dùng `version` vừa nhận.
  2. Linh bỏ chọn câu 3: `{ "choice": null, "version": <hiện tại> }`.
  3. Linh lưu câu 2 với `version` v (cũ).
  4. Linh gọi `PATCH /attempts/{id}` với `{ "currentIndex": 2 }`.
  5. Ở "thiết bị khác", Linh gọi `GET /attempts/{id}`.
- Kết quả mong đợi:
  - Mỗi lần lưu ở bước 1, 2 trả 200, `version` tăng 1, có `savedAt`.
  - Bước 3 trả 409 `VERSION_CONFLICT`; câu 2 không bị ghi đè.
  - Bước 4 trả 204, không đổi `version`.
  - Bước 5: `answers` [0, 1, 0, null], `currentIndex` 2, `version` bằng version sau bước 2.

## TC-ASG-012: Lưu câu trả lời sai định dạng bị từ chối, không ghi

- Đối chiếu: RB-02, RB-13
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà giao một quiz đủ dạng câu (câu 0 một đáp án 4 lựa chọn, câu 1 nhiều đáp án, câu 2 điền đáp án, câu 3 sắp xếp 3 mục, câu 4 khảo sát 6 lựa chọn); Trần Minh có lượt IN_PROGRESS.
- Bước:
  1. `PUT /attempts/{id}/answers/5` (ngoài số câu) và `/answers/-1`.
  2. Câu 0 với `choice` 4; câu 0 với `choice` 1.5.
  3. Câu 1 với `choice` 0 (dạng không nhận choice).
  4. Câu 1 với `{ "response": { "text": "A" } }` (sai khoá); câu 3 với `{ "response": { "order": [0, 1] } }` (thiếu mục).
  5. Câu 4 với `choice` 5.
  6. Câu 0 không gửi `version`.
  7. Câu 2 với `{ "response": { "text": "" } }`.
- Kết quả mong đợi:
  - Bước 1 đến 4 và 6 trả 400 `VALIDATION_FAILED`; `version` của lượt không đổi; `GET /attempts/{id}` không thấy dữ liệu sai.
  - Bước 5 trả 200 (lựa chọn F của câu khảo sát hợp lệ).
  - Bước 7 trả 200 (câu đang làm dở được nhận), không lỗi 500.

## TC-ASG-013: Màn làm bài: trạng thái lưu, xung đột thiết bị, mất mạng

- Đối chiếu: BR-LRN-04, RB-13, NFR-03
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Một phần: `apps/web-e2e/src/assignment.spec.ts` (đáp án đã lưu vẫn còn sau khi tải lại trang). Xung đột thiết bị, mất mạng: Ứng viên: Web e2e
- Tiền điều kiện: Lê Thu Trang có lượt IN_PROGRESS ở bài "Bài kiểm tra CSC10004 · 10 câu"; mở `/learn/assignments/<id>/attempt` ở hai tab A và B.
- Bước:
  1. Ở tab A chọn đáp án câu 1.
  2. Tải lại tab A.
  3. Ở tab B (chưa tải lại) chọn đáp án khác cho câu 1.
  4. Ở tab A bật chế độ ngoại tuyến của trình duyệt, chọn đáp án câu 2, rồi bật mạng và bấm "Thử lại".
  5. Dùng "Câu tiếp", "Câu trước" và thanh điều hướng câu để nhảy tới câu 7 rồi về câu 3.
- Kết quả mong đợi:
  - Bước 1: hiện "Đang lưu…" rồi "Đã lưu HH:MM"; ô câu 1 ở thanh điều hướng thành đã trả lời.
  - Bước 2: đáp án câu 1 còn nguyên, mở đúng câu đang xem trước đó.
  - Bước 3: hiện hộp "Bài đã được cập nhật ở thiết bị khác" kèm câu bị trùng và nút "Tải lại"; bấm "Tải lại" thấy đáp án của tab A; không câu nào bị ghi đè im lặng.
  - Bước 4: khi mất mạng hiện "Chưa lưu được câu 2. Kiểm tra mạng rồi bấm Thử lại." và "Các câu đã lưu trước đó vẫn an toàn."; sau "Thử lại" lưu thành công.
  - Bước 5: chọn câu theo thứ tự tuỳ ý, đáp án đã chọn giữ nguyên.

## TC-ASG-014: Người ngoài danh sách bài lớp không bắt đầu được

- Đối chiếu: RB-22, RB-19
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (người không được giao không bắt đầu được lượt làm (RB-22))
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" đang mở; Nguyễn Minh Anh (outside@hcmus.edu.vn) là Người học HCMUS nhưng không trong danh sách được giao.
- Bước:
  1. Minh Anh gọi `POST /assignments/{id}/attempts`.
  2. Minh Anh mở `/learn/assignments/<id>` trên web và bấm "Bắt đầu làm bài".
- Kết quả mong đợi:
  - Bước 1 trả 403 `NOT_A_RECIPIENT`; không tạo lượt, không thêm vào danh sách.
  - Bước 2 hiện "Bài này được giao cho lớp khác" kèm hướng dẫn hỏi giáo viên, không có nút làm bài.

## TC-ASG-015: Sinh viên chưa kích hoạt được giao, kích hoạt rồi làm được

- Đối chiếu: RB-59, RB-15
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà thêm sinh viên mới MSSV 22120001, "Phan Minh Khôi", khoi.pm@hcmus.edu.vn vào lớp "CSC10004 · Nhóm 2" (tài khoản chờ kích hoạt); sau đó Hà giao bài cho lớp (bài A) và một bài khác (bài B).
- Bước:
  1. Hà gọi `GET /assignments/{A}` và mở `/teacher/assignments/<A>`.
  2. Hà đóng bài B.
  3. Khôi kích hoạt tài khoản qua link mời, đăng nhập, gọi `GET /me/assignments`.
  4. Khôi bắt đầu và nộp bài A; thử `POST /assignments/{B}/attempts`.
- Kết quả mong đợi:
  - Bước 1: dòng của Khôi có `activated` false, `status` "NOT_STARTED", không có lượt; trang theo dõi hiện nhãn "Chưa kích hoạt".
  - Bước 3: thấy bài A (đang mở) và bài B (đã đóng, không có lượt).
  - Bước 4: bài A làm và nộp được (200); bài B trả 409 `ASSIGNMENT_CLOSED`, không có lượt, không có điểm 0.

## TC-ASG-016: Xác nhận nộp và cảnh báo câu trống

- Đối chiếu: BR-LRN-05, RB-14
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Một phần: `apps/web-e2e/src/assignment.spec.ts` (bấm "Nộp bài", xác nhận trong hộp thoại, trang hiện "Đã nộp"). Cảnh báo câu trống: Ứng viên: Web e2e
- Tiền điều kiện: Trần Minh có lượt IN_PROGRESS ở bài 4 câu, đã trả lời câu 1, 2, 3.
- Bước:
  1. Bấm "Nộp bài".
  2. Bấm "Xem lại", trả lời câu 4, bấm "Nộp bài" lần nữa.
  3. Bấm "Nộp bài" trong hộp xác nhận.
- Kết quả mong đợi:
  - Bước 1: hộp "Nộp bài?" hiện "Còn 1 câu chưa trả lời: câu 4." và "Sau khi nộp không sửa được."; chưa gọi `POST /attempts/{id}/submit`.
  - Bước 2: hộp hiện "Bạn đã trả lời đủ 4 câu."
  - Bước 3: toast "Đã nộp bài"; chuyển tới `/learn/assignments/<id>/result` với "Đã nộp bài" và "Chờ giáo viên đóng bài để xem điểm và đáp án."

## TC-ASG-017: Nộp khoá sửa, nộp lặp trả cùng lượt

- Đối chiếu: AC-05, RB-14, BR-LRN-05, BR-04
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (nộp hai lần ra cùng một lượt, nộp xong thì khoá sửa (RB-14, AC-05))
- Tiền điều kiện: Linh có lượt IN_PROGRESS đã lưu 3 câu.
- Bước:
  1. Linh gọi `POST /attempts/{id}/submit` hai lần.
  2. Linh gọi `PUT /attempts/{id}/answers/3` với `version` mới nhất.
  3. Linh gọi `PATCH /attempts/{id}` với `{ "currentIndex": 0 }`.
- Kết quả mong đợi:
  - Bước 1: cả hai 200, cùng `id`, `status` "SUBMITTED", cùng `submittedAt` và `version`; phản hồi không có `correctIndex` hay `score`.
  - Bước 2, 3: 409 `ATTEMPT_SUBMITTED`.

## TC-ASG-018: Đã nộp thì chờ công bố, chưa thấy điểm

- Đối chiếu: AC-05, RB-16, BR-LRN-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/assignments/assignments.service.spec.ts` (kết quả cá nhân và thời điểm công bố > lượt %s chưa được xem kết quả khi bài còn OPEN)
- Tiền điều kiện: bài còn OPEN; Linh đã nộp; Mạnh đang làm.
- Bước:
  1. Linh gọi `GET /attempts/{id}/result`.
  2. Mạnh gọi `GET /attempts/{id}/result`.
  3. Linh gọi `GET /me/assignments` và mở Bài được giao `/learn`.
- Kết quả mong đợi:
  - Bước 1, 2: 409 `RESULT_NOT_PUBLISHED`.
  - Bước 3: thẻ bài có `attemptStatus` "SUBMITTED", `correctCount` null; thẻ hiện "Chờ công bố", không có số câu đúng.

## TC-ASG-019: Đóng bài chốt lượt đang làm, không tạo điểm 0

- Đối chiếu: AC-05, RB-12, RB-15, RB-30
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (đóng bài chốt lượt đang làm, không tạo lượt cho người chưa bắt đầu (RB-12, RB-15, AC-05))
- Tiền điều kiện: bài 5 người được giao: Linh SUBMITTED, Mạnh IN_PROGRESS (đã lưu 1 câu), Minh, Trang, Chi chưa bắt đầu.
- Bước:
  1. Hà gọi `POST /assignments/{id}/close`.
  2. Hà gọi lại `POST /assignments/{id}/close`.
- Kết quả mong đợi:
  - Bước 1: 200, `status` "CLOSED", `closedAt` khác null, `submittedCount` 2, `completionRate` 40; Linh "SUBMITTED", Mạnh "AUTO_CLOSED", ba người còn lại "NOT_STARTED".
  - Bảng `attempts` của bài có đúng 2 dòng; lượt của Mạnh giữ đáp án đã lưu.
  - Bước 2: 409 `ASSIGNMENT_CLOSED`.

## TC-ASG-020: Sau khi đóng không nhận đáp án, lượt cũ vẫn mở được

- Đối chiếu: AC-06, RB-20, RB-11, BR-LRN-06
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (sau khi đóng: không lưu, không nộp, người chưa bắt đầu không vào được (RB-15, RB-20))
- Tiền điều kiện: bài vừa đóng như TC-ASG-019.
- Bước:
  1. Mạnh gọi `PUT /attempts/{id}/answers/1` và `POST /attempts/{id}/submit`.
  2. Chi gọi `POST /assignments/{id}/attempts`.
  3. Linh gọi `POST /assignments/{id}/attempts`.
- Kết quả mong đợi:
  - Bước 1: 409 `ASSIGNMENT_CLOSED`.
  - Bước 2: 409 `ASSIGNMENT_CLOSED`; không có lượt nào của Chi.
  - Bước 3: 200, trả lượt cũ với `status` "SUBMITTED", `assignmentStatus` "CLOSED".

## TC-ASG-021: Đóng trùng lúc lưu, nộp hoặc đóng khác

- Đối chiếu: AC-06, RB-20, NFR-03
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà giao bài cho lớp; 10 người học có lượt IN_PROGRESS.
- Bước:
  1. Cùng lúc: Hà gọi `POST /assignments/{id}/close`; 5 người gọi `PUT /attempts/{id}/answers/{i}`; 5 người gọi `POST /attempts/{id}/submit`.
  2. Cùng lúc gửi hai yêu cầu `POST /assignments/{id}/close` (với một bài khác đang mở).
  3. Đọc bảng `attempts`, `attempt_answers` và `GET /assignments/{id}`.
- Kết quả mong đợi:
  - Bước 1: mỗi yêu cầu lưu hoặc nộp nhận 200 (thắng trước đóng) hoặc 409 `ASSIGNMENT_CLOSED`; không có 500.
  - Mọi lượt kết thúc ở "SUBMITTED" hoặc "AUTO_CLOSED", không lượt nào còn "IN_PROGRESS".
  - Không có câu trả lời nào có `updated_at` sau `closed_at` của bài; lượt nộp được 200 thì trạng thái cuối là "SUBMITTED".
  - Bước 2: một yêu cầu 200, yêu cầu còn lại 409 `ASSIGNMENT_CLOSED`; chỉ một thông báo "Bài đã đóng" cho mỗi người.

## TC-ASG-022: Giảng viên đóng bài trên trang theo dõi

- Đối chiếu: BR-TEA-07, RB-15
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà đăng nhập; bài "Bài kiểm tra CSC10004 · 10 câu" đang mở, có lượt đang làm và người chưa bắt đầu.
- Bước:
  1. Mở `/teacher/assignments/<id>`, bấm "Đóng bài".
  2. Bấm nút xác nhận trong hộp "Đóng bài?".
- Kết quả mong đợi:
  - Bước 1: hộp hiện số lượt đang làm sẽ bị chốt và số người chưa bắt đầu sẽ không có lượt.
  - Bước 2: toast "Đã đóng bài"; đầu trang hiện "Đã đóng lúc HH:MM"; thẻ "Bị chốt khi đóng" tăng đúng số lượt đang làm; nút "Xem báo cáo" mở `/activities/<id>/report`.
- Ghi chú: code hiện ghi trong hộp xác nhận "không mở lại được", lệch RB-105 (mở lại được bài đã đóng).

## TC-ASG-023: Màn người học khi bài đã đóng

- Đối chiếu: BR-LRN-06, RB-15, RB-16
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Mạnh đang mở `/learn/assignments/<id>/attempt` (đã trả lời 3/10 câu); Chi chưa bắt đầu; Trang đã nộp.
- Bước:
  1. Hà đóng bài.
  2. Mạnh chọn đáp án một câu khác.
  3. Mạnh bấm "Xem kết quả".
  4. Chi mở `/learn/assignments/<id>`.
  5. Trang mở `/learn/assignments/<id>/result`.
- Kết quả mong đợi:
  - Bước 2: hiện hộp "Bài đã đóng" với "Lượt của bạn được chốt với 3/10 câu đã trả lời."; đáp án mới không được lưu.
  - Bước 3: trang kết quả có "Lượt của bạn bị chốt khi đóng bài".
  - Bước 4: chuyển tới trang kết quả với "Bạn chưa làm bài này" và "Bài đã đóng khi bạn chưa bắt đầu nên không có lượt làm hay điểm."
  - Bước 5: thấy điểm, độ chính xác, số đúng, sai, chưa trả lời.

## TC-ASG-024: Quiz 5 câu 3 đúng, 1 sai, 1 trống cho 300 điểm, 60%

- Đối chiếu: AC-07, BR-05, RB-17, RB-18
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/assignments/assignments.service.spec.ts` (Adapter chấm bài tự làm (SCRUM-47) > AC-07 giữ hợp đồng kết quả cũ: 300 điểm, 60%)
- Tiền điều kiện: seed có bài "Bài kiểm tra CSC10001 · 5 câu" (CLOSED) của Huy; lượt SUBMITTED của Trần Minh.
- Bước:
  1. Trần Minh gọi `GET /attempts/{id}/result` (id 0f000000-0000-4000-8000-000000000021).
  2. Trần Minh mở `/learn/assignments/<id>/result`.
- Kết quả mong đợi:
  - `correctCount` 3, `questionCount` 5, `score` 300, `accuracy` 60.
  - Trang hiện "300 điểm", "60" độ chính xác, "3 đúng", "1 sai", "1 chưa trả lời" (sai và chưa trả lời tách riêng).

## TC-ASG-025: Kết quả sau công bố phân biệt tự nộp và bị chốt

- Đối chiếu: RB-15, RB-16, BR-LRN-07, RB-17
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (kết quả công bố sau khi đóng, phân biệt đã nộp với bị chốt (RB-16, RB-17, RB-18))
- Tiền điều kiện: bài "Ôn tập C++ cơ bản" đã đóng; Linh SUBMITTED với lựa chọn [0, 1, 0, null]; Mạnh AUTO_CLOSED với 1 câu đúng.
- Bước:
  1. Linh gọi `GET /attempts/{id}/result`.
  2. Mạnh gọi `GET /attempts/{id}/result`.
- Kết quả mong đợi:
  - Bước 1: `status` "SUBMITTED", `correctCount` 2, `score` 200, `accuracy` 50; `items` có lựa chọn [0, 1, 0, null] và đáp án đúng [0, 1, 3, 0].
  - Bước 2: `status` "AUTO_CLOSED", `correctCount` 1, `score` 100, `accuracy` 25.

## TC-ASG-026: Chấm các dạng câu khác ở bài tự làm

- Đối chiếu: AC-19, RB-02b, RB-02d, RB-02e, RB-17a
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà giao quiz 6 câu: nhiều đáp án (đúng A, C), điền đáp án "Hà Nội" (bật bỏ dấu), sắp xếp 3 mục, Đúng/Sai, khảo sát, trả lời mở; Trần Minh có lượt.
- Bước:
  1. Minh lưu: nhiều đáp án chỉ chọn A; điền "ha noi"; sắp xếp sai một vị trí; Đúng/Sai đúng; khảo sát chọn B; trả lời mở "Dùng cây AVL".
  2. Minh nộp; Hà đóng bài; Minh gọi `GET /attempts/{id}/result`.
- Kết quả mong đợi:
  - Câu nhiều đáp án `grade` sai (thiếu một đáp án đúng); câu điền đúng; câu sắp xếp sai; Đúng/Sai đúng.
  - `gradedQuestionCount` 4 (khảo sát và trả lời mở không chấm), `correctCount` 2, `score` 200, `accuracy` 50.
  - Câu khảo sát và trả lời mở hiện "Không chấm" trên trang kết quả.

## TC-ASG-027: Không lộ đáp án trong phản hồi người học trước công bố

- Đối chiếu: NFR-02, RB-16
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (người làm bài không nhận đáp án đúng trước khi công bố); `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (Linh bắt đầu hai lần vẫn ra một lượt...; nộp hai lần ra cùng một lượt...); `apps/api/src/modules/assignments/assignments.service.spec.ts` (thẻ của tôi %s/%s chỉ có số câu đúng sau công bố và có lượt)
- Tiền điều kiện: bài đang mở; Trần Minh có lượt.
- Bước:
  1. Minh gọi `POST /assignments/{id}/attempts`, `GET /attempts/{id}`, `PUT /attempts/{id}/answers/0`, `POST /attempts/{id}/submit`, `GET /me/assignments`.
  2. Tìm trong mọi body các chuỗi `correctIndex`, `"correct"`, `correctAnswer`, `score`, `points`.
- Kết quả mong đợi:
  - Không body nào chứa các chuỗi trên; `correctCount` ở `/me/assignments` là null.

## TC-ASG-028: Giải thích đáp án không có khi đang làm bài

- Đối chiếu: AC-42, RB-103, RB-16
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà ghi giải thích cho câu 1 và câu 3 của quiz "Ôn tập C++ cơ bản" (ví dụ "Con trỏ lưu địa chỉ của biến."), xuất bản, giao cho lớp; Linh có lượt.
- Bước:
  1. Linh gọi `POST /assignments/{id}/attempts`, `GET /attempts/{id}`, `POST /attempts/{id}/submit`, `GET /me/assignments`, `GET /me/history`.
  2. Linh gọi `GET /attempts/{id}/result` khi bài còn mở.
- Kết quả mong đợi:
  - Bước 1: không body nào có khoá `explanation` hay nội dung giải thích.
  - Bước 2: 409 `RESULT_NOT_PUBLISHED`, không có giải thích.

## TC-ASG-029: Giải thích hiện cạnh đáp án đúng sau khi đóng bài

- Đối chiếu: AC-42, BR-24, RB-103, RB-04
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: như TC-ASG-028; Linh đã nộp.
- Bước:
  1. Sau khi giao, Hà tạo bản sửa của quiz, đổi giải thích câu 1 thành "Nội dung mới", xuất bản lại.
  2. Hà đóng bài.
  3. Linh gọi `GET /attempts/{id}/result` và mở `/learn/assignments/<id>/result`, phần "Xem lại từng câu".
- Kết quả mong đợi:
  - `items[0].explanation` là giải thích lúc giao ("Con trỏ lưu địa chỉ của biến."), không phải "Nội dung mới"; câu không có giải thích trả `explanation` null.
  - Trang kết quả hiện giải thích cạnh đáp án đúng của câu 1 và câu 3.
- Ghi chú: `toAttemptResult` trả `explanation` từ bản chụp sau khi công bố; bản chụp cũ không có trường này thì trả `null`.

## TC-ASG-030: Đổi ID không đọc hay sửa được lượt và bài của người khác

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (người học không đọc, lưu, nộp hay xem kết quả lượt làm của người khác; giảng viên B không theo dõi, đóng hay xem báo cáo bài của A; người học được giao không mở được màn theo dõi hay báo cáo của giáo viên)
- Liên quan: TC-NFR-003 (đổi ID không đọc được lượt của người khác)
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" của Hà; Trần Minh có lượt; Lê Thu Trang có lượt khác.
- Bước:
  1. Trang thay id lượt của mình bằng id lượt của Minh ở `GET /attempts/{id}`, `PUT /attempts/{id}/answers/1`, `PATCH /attempts/{id}`, `POST /attempts/{id}/submit`, `GET /attempts/{id}/result`.
  2. Huy gọi `GET /attempts/{id lượt của Minh}`, `GET /assignments/{id}`, `POST /assignments/{id}/close`, `GET /assignments/{id}/report`, `GET /assignments/{id}/report.csv`.
  3. Minh gọi `GET /assignments/{id}` và `GET /assignments/{id}/report`.
- Kết quả mong đợi:
  - Mọi yêu cầu trả 403 (`NOT_OWNER`); không đổi dữ liệu của Minh; bài không bị đóng.
  - Trên web, Trang mở `/learn/assignments/<id>/result` của bài không phải của mình thấy "Bạn không xem được kết quả này".

## TC-ASG-031: Thêm đáp án chấp nhận cho bài đã đóng rồi chấm lại

- Đối chiếu: AC-43, BR-25, RB-104, RB-04
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà soạn quiz "CSC10004 · Kiểm tra nhanh" có câu 2 dạng điền, đáp án chấp nhận "Hà Nội" (mặc định: không phân biệt hoa thường, không bỏ dấu); giao cho lớp; Minh, Trang, Linh trả lời câu 2 là "Thủ đô Hà Nội" rồi nộp; Mạnh trả lời "Hà Nội"; Hà đóng bài.
- Bước:
  1. Ghi lại điểm của ba người qua `GET /attempts/{id}/result`, báo cáo `GET /assignments/{id}/report`, bảng điểm `GET /classes/{classId}/gradebook`.
  2. Hà gọi `POST /assignments/{id}/questions/2/accepted-answers` với `{ "answer": "Thủ đô Hà Nội" }`.
  3. Đọc lại kết quả, báo cáo, bảng điểm; gọi `GET /quizzes/{quizId}`.
- Kết quả mong đợi:
  - Bước 2: 200, `acceptedAnswers` ["Hà Nội", "Thủ đô Hà Nội"], `changedCount` 3.
  - Bước 3: điểm của Minh, Trang, Linh tăng 100, câu 2 thành đúng; điểm của Mạnh không đổi; tỷ lệ đúng câu 2 trong báo cáo và ô của ba người trong bảng điểm lớp tăng tương ứng.
  - Quiz gốc vẫn chỉ có đáp án "Hà Nội".
- Ghi chú: code hiện `addAcceptedAnswer` chưa làm (TODO(SCRUM-249)), endpoint trả 501.

## TC-ASG-032: Đáp án trùng theo cách so của câu bị từ chối

- Đối chiếu: AC-43, RB-104, RB-02d
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài đã giao có câu 0 điền "Hà Nội" bật bỏ dấu và không phân biệt hoa thường; câu 1 điền "Hà Nội" phân biệt hoa thường, không bỏ dấu; câu 2 điền số "3.5".
- Bước:
  1. Thêm "ha noi" cho câu 0.
  2. Thêm " HÀ NỘI " cho câu 0.
  3. Thêm "hà nội" cho câu 1.
  4. Thêm "3,5" cho câu 2; thêm "3,50" cho câu 2.
- Kết quả mong đợi:
  - Bước 1, 2: 409 `ACCEPTED_ANSWER_EXISTS` "Đáp án này đã được chấp nhận."; bản chụp không đổi.
  - Bước 3: 200 (khác chữ hoa khi câu phân biệt hoa thường), `acceptedAnswers` có 2 phần tử.
  - Bước 4: 409 `ACCEPTED_ANSWER_EXISTS` (số so theo giá trị).

## TC-ASG-033: Thêm đáp án: sai dạng câu, sai đầu vào, sai quyền

- Đối chiếu: AC-43, RB-104, RB-19, RB-02d
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài của Hà có câu 0 trắc nghiệm, câu 1 điền đã có 10 đáp án, câu 2 điền số, câu 3 điền thường.
- Bước:
  1. Hà thêm đáp án cho câu 0.
  2. Hà thêm cho câu 1.
  3. Hà thêm "ba phẩy năm" cho câu 2.
  4. Hà thêm "" và chuỗi 101 ký tự cho câu 3; thêm cho câu 99.
  5. Huy thêm đáp án cho câu 3; Trần Minh thêm đáp án cho câu 3.
  6. Hà gọi `DELETE /assignments/{id}/questions/3/accepted-answers`.
- Kết quả mong đợi:
  - Bước 1: 422 `QUESTION_NOT_FILL_IN` "Chỉ thêm được đáp án cho câu điền.".
  - Bước 2, 3, 4: 400 `VALIDATION_FAILED`.
  - Bước 5: 403 `NOT_OWNER` với cả hai.
  - Bước 6: không có route xoá (404); đáp án cũ còn nguyên.

## TC-ASG-034: Chấm lại: báo người tăng điểm, bài còn mở không báo, ghi nhật ký

- Đối chiếu: AC-43, RB-104, RB-16, RB-69
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: như TC-ASG-031 (bài đóng); thêm bài thứ hai còn mở có câu điền tương tự, Chi đã nộp với câu trả lời sai.
- Bước:
  1. Sau bước 2 của TC-ASG-031, Minh, Trang, Linh, Mạnh gọi `GET /me/notifications`.
  2. Hà thêm đáp án cho bài còn mở; Chi gọi `GET /me/notifications`.
  3. Đọc nhật ký thao tác (`audit_logs`) của hai lần thêm.
- Kết quả mong đợi:
  - Bước 1: Minh, Trang, Linh mỗi người có một thông báo "Điểm đã được cập nhật: CSC10004 · Kiểm tra nhanh"; Mạnh không có.
  - Bước 2: `changedCount` 1 nhưng Chi không nhận thông báo; kết quả vẫn 409 `RESULT_NOT_PUBLISHED`.
  - Bước 3: mỗi lần thêm có một dòng `assignment.regrade` gồm chủ thể, bài, tổ chức, thời điểm; không có chuỗi đáp án, tên hay email.

## TC-ASG-035: Đổi tên bài đã giao

- Đối chiếu: AC-44, BR-26, RB-105, RB-04
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" đang mở; một bài khác đã đóng.
- Bước:
  1. Hà gọi `PATCH /assignments/{id}` với `{ "title": "  CSC10004 · Kiểm tra tuần 3  " }`.
  2. Hà gọi `GET /assignments`, `GET /assignments/{id}`, `GET /activities`; Trần Minh gọi `GET /me/assignments` và `GET /attempts/{id}`.
  3. Hà đổi tên bài đã đóng; Minh mở trang kết quả của bài đó.
  4. Gọi `GET /quizzes/{quizId}`.
- Kết quả mong đợi:
  - Bước 1: 200 `AssignmentDetail` với `title` "CSC10004 · Kiểm tra tuần 3" (đã trim); `questionCount`, `classId`, `recipients` không đổi.
  - Bước 2: mọi màn hiện tên mới.
  - Bước 3: 200; trang kết quả hiện tên mới.
  - Bước 4: quiz gốc giữ tên cũ.
- Ghi chú: code hiện `update` chưa làm (TODO(SCRUM-250)), endpoint trả 501; trang theo dõi web chưa có thao tác đổi tên.

## TC-ASG-036: Sửa bài đã giao: đầu vào sai, lớp lưu trữ, gọi lặp

- Đối chiếu: RB-105, RB-24, RB-19, RB-12
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài A của Hà đang mở; bài B của Hà đã đóng, thuộc lớp đã lưu trữ.
- Bước:
  1. `PATCH /assignments/{A}` với `{}`.
  2. Với `{ "title": "   " }` và `title` 121 ký tự.
  3. Với `{ "status": "CLOSED" }`.
  4. Với `{ "quizId": "<quiz khác>" }` và `{ "classId": "<lớp khác>" }`.
  5. Với `{ "status": "OPEN" }` khi A đang mở.
  6. `PATCH /assignments/{B}` với `{ "status": "OPEN" }`.
  7. Huy gọi `PATCH /assignments/{A}` với `{ "title": "X" }`; gọi với id không tồn tại.
- Kết quả mong đợi:
  - Bước 1: 400 `VALIDATION_FAILED` "Cần gửi ít nhất một thay đổi.".
  - Bước 2, 3, 4: 400 `VALIDATION_FAILED`; câu hỏi, lớp, danh sách được giao không đổi.
  - Bước 5: 200, trạng thái giữ "OPEN", không ghi nhật ký mở lại.
  - Bước 6: 409 `CLASS_ARCHIVED`; B vẫn "CLOSED".
  - Bước 7: 403 `NOT_OWNER`; 404 `ASSIGNMENT_NOT_FOUND`.

## TC-ASG-037: Mở lại bài đã đóng

- Đối chiếu: AC-44, RB-105, RB-12, RB-16, RB-11
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài đã đóng: Linh SUBMITTED, Mạnh AUTO_CLOSED, Chi chưa bắt đầu; bài đã thành cột trong bảng điểm lớp.
- Bước:
  1. Hà gọi `PATCH /assignments/{id}` với `{ "status": "OPEN" }`.
  2. Linh gọi `GET /attempts/{id}/result`, `PUT /attempts/{id}/answers/0`, `POST /assignments/{id}/attempts`; Linh gọi `GET /me/assignments`.
  3. Mạnh gọi `PUT /attempts/{id}/answers/0`.
  4. Chi gọi `POST /assignments/{id}/attempts` và lưu câu 0.
  5. Hà gọi `GET /classes/{classId}/gradebook` và `GET /assignments/{id}/report`.
- Kết quả mong đợi:
  - Bước 1: 200, `status` "OPEN", `closedAt` null; Linh vẫn "SUBMITTED", Mạnh vẫn "AUTO_CLOSED".
  - Bước 2: kết quả 409 `RESULT_NOT_PUBLISHED`; lưu 409 `ATTEMPT_SUBMITTED`; bắt đầu trả lượt cũ (không tạo lượt mới); thẻ bài có `correctCount` null.
  - Bước 3: 409 `ASSIGNMENT_CLOSED` (lượt bị chốt không mở cho làm tiếp).
  - Bước 4: 200, Chi có lượt "IN_PROGRESS", lưu được.
  - Bước 5: bảng điểm không còn cột của bài; báo cáo trả 409 `RESULT_NOT_PUBLISHED`.
  - Trang kết quả của Linh trên web hiện "Chờ giáo viên đóng bài để xem điểm và đáp án."
- Ghi chú: code hiện `update` chưa làm (TODO(SCRUM-250)) và `ASSIGNMENT_TRANSITIONS` chưa cho CLOSED → OPEN.

## TC-ASG-038: Đóng lại sau khi mở lại thì công bố lại

- Đối chiếu: AC-44, RB-105, RB-16, RB-15
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài sau TC-ASG-037 (Chi đang làm).
- Bước:
  1. Hà gọi `POST /assignments/{id}/close`.
  2. Linh, Mạnh, Chi gọi `GET /attempts/{id}/result` và `GET /me/notifications`.
  3. Hà gọi `GET /classes/{classId}/gradebook`.
- Kết quả mong đợi:
  - Bước 1: 200, `status` "CLOSED"; lượt của Chi thành "AUTO_CLOSED"; lượt của Linh, Mạnh giữ nguyên trạng thái và điểm cũ.
  - Bước 2: kết quả trả 200 như trước khi mở lại; mỗi người có thông báo "Bài đã đóng: <tên bài>" của lần đóng này.
  - Bước 3: cột của bài hiện lại, có thêm ô của Chi.

## TC-ASG-039: Nhật ký giao, sửa, mở lại, đóng bài

- Đối chiếu: RB-69, NFR-07, NFR-06
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà có quyền giao bài; tài khoản quản trị nền tảng vanhanh@hcmus.edu.vn xem được nhật ký ở trang quản trị.
- Bước:
  1. Hà giao bài, đổi tên, đóng, mở lại, đóng lần nữa.
  2. Đọc `audit_logs` theo `target_id` là id bài; mở nhật ký thao tác ở trang quản trị (`/platform/audit` của apps/admin).
- Kết quả mong đợi:
  - Có lần lượt các dòng `assignment.create`, `assignment.update`, `assignment.close`, `assignment.reopen`, `assignment.close`, mỗi dòng có chủ thể (id Hà), đối tượng, tổ chức HCMUS, thời điểm.
  - Không dòng nào chứa tên bài, tên hay email người học, đáp án.
  - Thao tác bị từ chối (403, 409) không tạo dòng nhật ký.

## TC-ASG-040: Trang theo dõi: trạng thái từng người và tỷ lệ hoàn tất

- Đối chiếu: AC-12, RB-30, BR-TEA-07, RB-15, BR-10, BR-CLS-04
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/assignments/assignments.service.spec.ts` (SCRUM-50: tiến độ lớp theo danh sách đã giao > AC-12: 15 nộp/5 đang làm/10 chưa bắt đầu → đóng bài có 20/30 = 66.67%); `apps/api-e2e/src/assignments/assignment-flow.spec.ts` (Hà thấy tiến độ từng người trước khi đóng (T-08, RB-30))
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" 30 người được giao; 15 người nộp, 5 đang làm, 10 chưa bắt đầu.
- Bước:
  1. Hà gọi `GET /assignments/{id}` và mở `/teacher/assignments/<id>`.
  2. Hà đóng bài, gọi lại `GET /assignments/{id}`.
- Kết quả mong đợi:
  - Bước 1: `submittedCount` 15, `completionRate` 50; mỗi dòng có trạng thái, `answeredCount`, `submittedAt`; người chưa bắt đầu `answeredCount` 0, không có điểm. Trang hiện các thẻ "Đã nộp", "Đang làm", "Chưa bắt đầu" và "Tỷ lệ hoàn tất 50%".
  - Bước 2: 15 "SUBMITTED", 5 "AUTO_CLOSED", 10 "NOT_STARTED"; `submittedCount` 20, `completionRate` 66.67; trang hiện "Tỷ lệ hoàn tất 66,67%".
  - Bài giao bằng link chưa ai bắt đầu có `completionRate` 0, trang hiện "Chưa có ai bắt đầu làm bài".

## TC-ASG-041: Bài được giao và Lịch sử của người học

- Đối chiếu: BR-LRN-06, BR-LRN-07, RB-16, RB-30
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/assignments/assignments.service.spec.ts` (listMine sắp lượt đang làm trước lượt chờ và bài đã đóng); `apps/api/src/modules/reports/reports.service.spec.ts` (listHistory (S-09) > chỉ lượt làm của người gọi và live ENDED đã tham gia bằng tài khoản này; bài giao chưa CLOSED: score và correctCount null (RB-16))
- Tiền điều kiện: Trần Minh có bốn bài: một đang làm, một chưa làm, một đã nộp chờ công bố, một đã đóng ("Bài kiểm tra CSC10001 · 5 câu").
- Bước:
  1. Minh gọi `GET /me/assignments` và mở `/learn`.
  2. Lọc theo lớp "CSC10001 · Nhóm 1" và trạng thái "Đã đóng".
  3. Minh gọi `GET /me/history` và mở `/activities?tab=joined`.
- Kết quả mong đợi:
  - Bước 1: thứ tự đang làm, chưa làm, chờ công bố, đã đóng; chỉ bài đã đóng có `correctCount` (3); thẻ hiện "Tiếp tục làm bài", "Bắt đầu làm bài", "Chờ công bố", "Đã chốt · 3/5 đúng".
  - Bước 2: chỉ còn bài của lớp đó; không khớp thì hiện "Không có bài phù hợp với bộ lọc."
  - Bước 3: chỉ lượt của Minh; bài chưa đóng có `score` và `correctCount` null; bài chưa bắt đầu không có dòng; dòng hiện "Giao bài · CSC10001 · Nhóm 1".

## TC-ASG-042: Hoạt động và danh sách bài đã giao

- Đối chiếu: BR-TEA-08, BR-TEA-07, RB-30, RB-19
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/reports/reports.service.spec.ts` (listActivities (T-10) > live kèm advanceMode, bài giao advanceMode null (BR-TEA-08); participantCount: live đếm người chưa bị mời ra, bài giao đếm lượt đã chốt (RB-30)); `apps/api/src/modules/assignments/assignments.service.spec.ts` (list truyền owner, phân trang và sort mặc định)
- Tiền điều kiện: Hà có bài "Bài kiểm tra CSC10004 · 10 câu" và các phiên live; Huy có bài riêng.
- Bước:
  1. Hà gọi `GET /activities?type=ASSIGNMENT` và mở `/activities`, chọn bộ lọc "Giao bài".
  2. Hà gọi `GET /assignments?classId=<lớp>&status=OPEN&q=CSC10004&sort=title&page=1&pageSize=5`.
  3. Hà gọi `GET /assignments?sort=email` và `GET /assignments?status=ARCHIVED`.
- Kết quả mong đợi:
  - Bước 1: chỉ hoạt động của Hà, không có bài của Huy; dòng bài giao có `advanceMode` null, `participantCount` 20 (lượt đã chốt), trang hiện "Giao bài" và "20/30 đã nộp".
  - Bước 2: chỉ bài khớp bộ lọc, có `recipientCount`, `submittedCount`, phân trang đúng `total`.
  - Bước 3: `sort=email` không được phép nên trả 200 theo thứ tự mặc định `openedAt` giảm dần; `status=ARCHIVED` trả 400 `VALIDATION_FAILED`.

## TC-ASG-043: Báo cáo và CSV bài giao chỉ sau khi đóng

- Đối chiếu: BR-TEA-08, BR-06, RB-30, AC-12, AC-07
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (chủ bài theo dõi OPEN nhưng chỉ đọc report/CSV sau CLOSED (đối chứng)); `apps/api/src/modules/reports/reports.service.spec.ts` (AC-12: 30 người được giao, 20 lượt chốt → denominator 20; 10 người chưa bắt đầu không có dòng điểm 0 (RB-30); CSV bài giao: chỉ lượt đã chốt, cùng quyền như báo cáo)
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" (OPEN, 30 giao, 20 SUBMITTED); bài "Bài kiểm tra CSC10001 · 5 câu" (CLOSED).
- Bước:
  1. Hà gọi `GET /assignments/{id CSC10004}/report` và `/report.csv` khi bài còn mở.
  2. Hà đóng bài, gọi lại hai endpoint; mở `/activities/<id>/report`.
  3. Huy gọi `GET /assignments/{id CSC10001}/report` và `/report.csv`.
- Kết quả mong đợi:
  - Bước 1: 409 `RESULT_NOT_PUBLISHED`.
  - Bước 2: `denominator` 20, `recipientCount` 30, 20 dòng `participants`, không có dòng điểm 0 cho 10 người chưa bắt đầu; tỷ lệ đúng từng câu chia cho 20. CSV có BOM UTF-8, dòng đầu "Người tham gia, Điểm, Đúng, Sai, Trống, Độ chính xác (%)", không có email.
  - Bước 3: dòng của Trần Minh có 300 điểm, 3 đúng, 1 sai, 1 trống, 60.

## TC-ASG-044: Thời gian lưu và nộp dưới tải

- Đối chiếu: NFR-01, NFR-17
- Ưu tiên: P2
- Loại: Hiệu năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: môi trường release; một bài giao bằng link cho 300 tài khoản Người học mẫu @hcmus.edu.vn; mạng ổn định; chạy song song với tải live theo `docs/testing/load-test.md`.
- Bước:
  1. Dùng công cụ tải cho 300 người cùng bắt đầu, mỗi người lưu 10 câu cách nhau 2 đến 5 giây rồi nộp.
  2. Ghi thời gian phản hồi của `PUT /attempts/{id}/answers/{i}` và `POST /attempts/{id}/submit`.
- Kết quả mong đợi:
  - p95 lưu và nộp không quá 2 giây; không có 5xx.
  - Mỗi tài khoản đúng một lượt, số câu đã lưu khớp số yêu cầu 200.

## TC-ASG-045: Làm bài ở màn 360px và bằng bàn phím

- Đối chiếu: NFR-05, BR-LRN-04
- Ưu tiên: P2
- Loại: Trợ năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Lê Thu Trang có lượt ở bài "Bài kiểm tra CSC10004 · 10 câu"; điện thoại thật hoặc khung 360px; trình đọc màn hình (VoiceOver hoặc NVDA).
- Bước:
  1. Mở `/learn/assignments/<id>/attempt` ở bề ngang 360px và 1024px.
  2. Chỉ dùng phím Tab, Enter, Space để chọn đáp án, chuyển câu, nộp bài.
  3. Nghe trình đọc màn hình đọc thanh điều hướng câu và nút sắp xếp.
- Kết quả mong đợi:
  - Không cuộn ngang ở 360px; nút "Nộp bài", "Câu trước", "Câu tiếp" luôn thấy được.
  - Mọi thao tác làm được bằng bàn phím, có viền focus.
  - Trình đọc đọc "Câu 1, đã trả lời", "Đưa <mục> lên"; trạng thái đã trả lời và lỗi lưu có chữ, không chỉ bằng màu.

## TC-ASG-046: Sắp xếp và ghép cặp sai một vị trí là sai

- Đối chiếu: AC-19, RB-02e, RB-02f, RB-17a
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (chấm từng dạng đã có unit)
- Tiền điều kiện: bài giao bằng link của Hà với quiz có một câu sắp xếp 4 mục và một câu ghép cặp 3 cặp, đã công bố kết quả sau khi đóng. Minh, Trang, Chi đã làm.
- Bước:
  1. Minh trả lời đúng cả hai câu. Trang đổi chỗ hai mục kề nhau ở câu sắp xếp và hai vế phải ở câu ghép cặp. Chi đảo ngược toàn bộ.
  2. Ba người mở bài lần đầu và sau khi tải lại.
  3. Hà đóng bài, công bố, ba người xem kết quả.
- Kết quả mong đợi:
  1. Lưu được cả ba bài.
  2. Thứ tự mục đã trộn và vế phải đã trộn giống nhau giữa ba người và không đổi khi tải lại (RB-17a).
  3. Minh đúng 2/2; Trang và Chi sai cả hai câu, không có điểm từng phần.

## TC-ASG-047: Hoạt động mở trước v0.7 vẫn xem được báo cáo

- Đối chiếu: AC-19, RB-02, BR-TEA-08
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: trên database tạm, chèn một bài giao và một phiên live đã kết thúc có bản chụp câu hỏi theo dạng cũ (không có trường dạng câu, chỉ có lựa chọn và chỉ số đáp án đúng), kèm lượt làm và đáp án.
- Bước:
  1. Hà mở báo cáo của hai hoạt động.
  2. Tải CSV của hai hoạt động.
  3. Người học xem kết quả bài giao.
- Kết quả mong đợi:
  1. 200; câu cũ hiện là trắc nghiệm một đáp án (RB-02), thống kê đúng số liệu đã chèn.
  2. CSV tải được, đủ dòng.
  3. Kết quả hiện, không lỗi 500.

## Ngoài phạm vi

- Bài kiểm tra giấy, bài tự luận trên giấy, AI gợi ý điểm, trò chơi lớp học, phòng thi, đồng hồ phòng thi, app di động (v1.1, ẩn sau cờ).
- Thêm đáp án chấp nhận cho live đã kết thúc, giải thích đáp án ở live và ở trang tự chơi quiz công khai (mô-đun Live, Quiz công khai).
- Soạn, kiểm tra, xuất bản quiz và giới hạn 1000 ký tự của giải thích khi soạn (mô-đun Quiz).
- Tạo lớp, mã lớp, nhập danh sách lớp, thêm một sinh viên, kích hoạt tài khoản qua email (mô-đun Lớp học, Tài khoản).
- Cách tính và hiển thị bảng điểm lớp, Điểm của tôi, xuất Excel (mô-đun Bảng điểm); ở đây chỉ kiểm cột của bài giao xuất hiện, ẩn và hiện lại.
- Nội dung, đọc và đánh dấu thông báo trong ứng dụng (mô-đun Thông báo); ở đây chỉ kiểm thông báo có được tạo.
- Báo cáo live, bảng xếp hạng, CSV live (mô-đun Live).
- Chuyển ngôn ngữ Việt/Anh và giao diện Sáng/Tối của màn làm bài (mô-đun Ngôn ngữ và giao diện).
- Xem nhật ký thao tác ở trang quản trị và phân quyền người xem (mô-đun Quản trị).
