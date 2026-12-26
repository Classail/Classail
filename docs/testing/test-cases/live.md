# Test case: Quiz trực tiếp (live)

Phạm vi: mở phiên live mở và live lớp, PIN, link và mã QR, khách vào phòng không cần tài khoản, tên hiển thị và tên ngẫu nhiên, nhân vật, sảnh chờ và loại người, bắt đầu, chuyển câu, timer khoá đúng hạn theo giờ máy chủ, gửi đáp án lặp và đồng thời, chế độ tự động chuyển câu, refresh và kết nối lại, lệch đồng hồ, giới hạn 120 người mỗi phòng, giới hạn tần suất vào phòng bằng PIN, live lớp nhập MSSV và ghép tay, kết thúc, bảng xếp hạng cuối phiên (đồng hạng, top 10, ẩn trên màn chiếu) và mở báo cáo phiên. Tài khoản mẫu theo seed: `ha.nt@hcmus.edu.vn` (Nguyễn Thu Hà, chủ phiên, chủ lớp "CSC10004 · Nhóm 2"), `huy.pq@hcmus.edu.vn` (Phạm Quang Huy, giảng viên khác), `vinh.lq@hcmus.edu.vn` (Lê Quang Vinh, quản trị tổ chức), `minh.tran@hcmus.edu.vn` (Trần Minh), `trang.lt@hcmus.edu.vn` (Lê Thu Trang), `chi.hl@hcmus.edu.vn` (Hoàng Lan Chi) và khách không đăng nhập (cửa sổ ẩn danh hoặc gọi API không có Bearer). Dữ liệu: quiz "Ôn tập C++ cơ bản" của Hà (đã xuất bản, 4 câu, đáp án đúng lần lượt là lựa chọn 0, 1, 3, 0), quiz nháp "Đồ thị: BFS và DFS" của Hà; với live lớp, lớp của Hà phải có danh sách MSSV nhập qua mô-đun Lớp học, ví dụ 22120001 Trần Minh, 22120002 Lê Thu Trang, 22120003 Hoàng Lan Chi (seed không có sẵn MSSV). API có tiền tố `/api/v1`; khách gửi header `X-Participant-Token`. Chạy trên Postgres Docker cục bộ hoặc staging, không ghi lên database Supabase dev dùng chung.

## Tóm tắt

| Mã         | Tên                                                                 | Đối chiếu                                                                    | Ưu tiên | Mức      | Tự động  |
| ---------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------- | -------- | -------- |
| TC-LIV-001 | Tạo phiên live mở bằng PIN                                          | BR-03, BR-TEA-05, RB-06, RB-25, RB-37                                        | P1      | API e2e  | Đã có    |
| TC-LIV-002 | Chặn tạo phiên sai điều kiện                                        | RB-03, RB-19, RB-25, RB-43                                                   | P2      | API e2e  | Ứng viên |
| TC-LIV-003 | Tạo live lớp đúng quyền                                             | BR-TEA-05, RB-22, RB-24, RB-46                                               | P2      | Unit     | Đã có    |
| TC-LIV-004 | Chia sẻ link và mã QR vào thẳng phòng                               | BR-TEA-05, BR-LRN-08, RB-22                                                  | P2      | Web e2e  | Ứng viên |
| TC-LIV-005 | Tra PIN và trạng thái phòng                                         | BR-GST-01, RB-06, RB-07                                                      | P1      | API e2e  | Đã có    |
| TC-LIV-006 | Khách vào phòng không cần tài khoản                                 | AC-02, BR-GST-01, BR-01                                                      | P1      | API e2e  | Đã có    |
| TC-LIV-007 | Tên hiển thị ở biên độ dài                                          | RB-40, BR-GST-01                                                             | P2      | API e2e  | Đã có    |
| TC-LIV-008 | Tên trùng được đánh số, tên được trả lại                            | AC-14, RB-29, RB-40                                                          | P2      | API e2e  | Đã có    |
| TC-LIV-009 | Nút Tên ngẫu nhiên                                                  | BR-GST-01, RB-40                                                             | P3      | Unit     | Đã có    |
| TC-LIV-010 | Chọn, gán và sửa nhân vật                                           | AC-16, BR-GST-05, RB-35, RB-36                                               | P2      | Unit     | Đã có    |
| TC-LIV-011 | Giới hạn 120 người mỗi phòng                                        | AC-39, RB-100                                                                | P2      | Unit     | Đã có    |
| TC-LIV-012 | 121 người vào cùng lúc                                              | AC-39, RB-100, NFR-03                                                        | P2      | API e2e  | Ứng viên |
| TC-LIV-013 | Giới hạn tần suất vào phòng bằng PIN                                | AC-25, RB-70, NFR-10                                                         | P2      | Unit     | Đã có    |
| TC-LIV-014 | Sảnh chờ của khách và chuyển màn khi bắt đầu                        | AC-02, BR-GST-01, BR-GST-02                                                  | P1      | Web e2e  | Đã có    |
| TC-LIV-015 | Bắt đầu phiên và đóng cửa phòng                                     | AC-02, RB-05, RB-07, RB-08                                                   | P1      | API e2e  | Đã có    |
| TC-LIV-016 | Loại người ở sảnh chờ và chặn sau khi loại                          | BR-TEA-05, RB-41                                                             | P2      | API e2e  | Đã có    |
| TC-LIV-017 | Người bị loại ở live lớp vào lại                                    | RB-41, RB-58                                                                 | P3      | API e2e  | Ứng viên |
| TC-LIV-018 | Trả lời câu đang mở                                                 | AC-02, BR-GST-02, RB-09, RB-26                                               | P1      | API e2e  | Đã có    |
| TC-LIV-019 | Không lộ đáp án khi phiên còn chạy                                  | AC-09, RB-16, RB-103, NFR-02                                                 | P1      | API e2e  | Đã có    |
| TC-LIV-020 | Gửi lặp, đổi lựa chọn, gửi sau khi khoá                             | AC-03, RB-09, RB-10, RB-27                                                   | P1      | API e2e  | Đã có    |
| TC-LIV-021 | Gửi đáp án đồng thời                                                | AC-03, RB-10, NFR-03                                                         | P1      | API e2e  | Ứng viên |
| TC-LIV-022 | Chuyển câu đồng bộ cả phòng                                         | AC-02, BR-TEA-06, RB-08, NFR-01                                              | P1      | API e2e  | Đã có    |
| TC-LIV-023 | Bấm chuyển câu lặp không bỏ câu                                     | AC-03, RB-08                                                                 | P1      | API e2e  | Đã có    |
| TC-LIV-024 | Màn host: đếm ngược, chuyển sớm và kết thúc có xác nhận             | BR-TEA-05, RB-27, BR-LIV-01                                                  | P2      | Web e2e  | Ứng viên |
| TC-LIV-025 | Timer khoá đúng hạn theo giờ máy chủ                                | AC-13, BR-LIV-01, RB-25, RB-26, NFR-09                                       | P1      | API e2e  | Đã có    |
| TC-LIV-026 | Refresh và mất mạng 30 giây giữ danh tính, timer                    | AC-09, AC-13, BR-GST-03, BR-08, NFR-04                                       | P1      | API e2e  | Đã có    |
| TC-LIV-027 | Mất mạng, lệch giờ, refresh trên thiết bị thật                      | AC-09, AC-13, NFR-04, NFR-09                                                 | P2      | Kiểm tay | Kiểm tay |
| TC-LIV-028 | Không khôi phục bằng tên hay token phiên khác                       | AC-08, BR-GST-03, RB-19                                                      | P1      | API e2e  | Đã có    |
| TC-LIV-029 | Chế độ tự động: luồng chính                                         | AC-15, BR-LIV-03, RB-38, RB-39                                               | P1      | API e2e  | Đã có    |
| TC-LIV-030 | Chế độ tự động: hết giờ tự sang câu                                 | AC-15, RB-38, RB-39                                                          | P1      | Unit     | Đã có    |
| TC-LIV-031 | Chế độ tự động: màn host, kết thúc sớm, không đổi chế độ            | AC-15, BR-TEA-06, RB-37, RB-39                                               | P2      | Web e2e  | Ứng viên |
| TC-LIV-032 | Live lớp: vào bằng biểu mẫu, gắn theo MSSV                          | AC-22, BR-LRN-08, RB-22, RB-24, RB-58                                        | P1      | API e2e  | Đã có    |
| TC-LIV-033 | Live lớp: một MSSV một lần, cho vào lại                             | AC-22, RB-58, NFR-04                                                         | P1      | API e2e  | Đã có    |
| TC-LIV-034 | Live lớp: ghép tay sau phiên                                        | AC-22, BR-TEA-05, RB-58                                                      | P1      | API e2e  | Đã có    |
| TC-LIV-035 | Kết thúc phiên                                                      | AC-02, BR-03, RB-05, RB-18, RB-20                                            | P1      | API e2e  | Đã có    |
| TC-LIV-036 | Bảng xếp hạng chỉ có sau khi kết thúc                               | AC-14, BR-GST-04, RB-16, RB-28                                               | P1      | API e2e  | Đã có    |
| TC-LIV-037 | Đồng điểm đồng hạng 1, 1, 3                                         | AC-14, BR-11, RB-17, RB-28                                                   | P1      | API e2e  | Đã có    |
| TC-LIV-038 | Hơn 10 người: top 10 và hạng của tôi                                | AC-14, BR-LIV-02, RB-29                                                      | P2      | Unit     | Đã có    |
| TC-LIV-039 | Chặn người ngoài phiên xem bảng xếp hạng                            | AC-14, RB-29, NFR-02                                                         | P1      | Unit     | Đã có    |
| TC-LIV-040 | Công tắc màn chiếu: nhân vật và bảng xếp hạng                       | AC-16, RB-42                                                                 | P2      | Web e2e  | Ứng viên |
| TC-LIV-041 | Kết quả cá nhân của người chơi sau live                             | BR-GST-04, RB-16, RB-103                                                     | P2      | API e2e  | Ứng viên |
| TC-LIV-042 | Mở báo cáo phiên sau khi kết thúc                                   | AC-02, BR-TEA-08, RB-18, RB-19                                               | P2      | Unit     | Đã có    |
| TC-LIV-043 | Phân quyền điều khiển phiên                                         | AC-08, RB-19, NFR-02                                                         | P1      | API e2e  | Đã có    |
| TC-LIV-044 | Nhật ký thao tác của phiên live                                     | AC-25, RB-69, NFR-07                                                         | P2      | API e2e  | Ứng viên |
| TC-LIV-045 | Trợ năng màn người tham gia                                         | NFR-05, BR-GST-02                                                            | P2      | Kiểm tay | Kiểm tay |
| TC-LIV-046 | Chơi live với đủ 8 dạng câu                                         | AC-19, BR-02, RB-02a, RB-02b, RB-02c, RB-02d, RB-02e, RB-02f, RB-02g, RB-02h | P1      | API e2e  | Ứng viên |
| TC-LIV-047 | Khảo sát và trả lời mở trong live: không chấm, xem được câu trả lời | AC-19, RB-17a, RB-02g, RB-02h                                                | P2      | API e2e  | Ứng viên |
| TC-LIV-048 | Thêm đáp án chấp nhận cho live đã kết thúc                          | AC-43, BR-25, RB-104                                                         | P2      | API e2e  | Ứng viên |
| TC-LIV-049 | Báo cáo live: thống kê từng câu, trung bình, CSV, chế độ chuyển câu | BR-TEA-08, AC-07                                                             | P1      | API e2e  | Ứng viên |
| TC-LIV-050 | Đổi chủ đề phòng ở sảnh chờ, người tham gia thấy cùng chủ đề        | AC-74, BR-45, RB-139                                                         | P2      | API e2e  | Đã có    |
| TC-LIV-051 | Chủ đề tự động theo mùa và ngày lễ, chốt lúc bắt đầu                | AC-75, RB-140                                                                | P2      | Unit     | Đã có    |
| TC-LIV-052 | Màu và icon nền của từng chủ đề                                     | AC-76, RB-141, NFR-05                                                        | P2      | Unit     | Đã có    |

## TC-LIV-001: Tạo phiên live mở bằng PIN

- Đối chiếu: BR-03, BR-TEA-05, RB-06, RB-25, RB-37
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (Hà tạo phòng: PIN 6 chữ số, phòng chờ và mở cho khách (T-04, RB-06)); mặc định chế độ và thời lượng ở `apps/api/src/modules/live/live.service.spec.ts` (dùng chế độ giáo viên và 30 giây khi không gửi cấu hình (RB-25))
- Tiền điều kiện: Hà đăng nhập; quiz "Ôn tập C++ cơ bản" đã xuất bản.
- Bước:
  1. Mở `/quizzes/{quizId}/host`, chọn "Quiz trực tiếp", Đối tượng "Mở bằng mã PIN", giữ mặc định "Chủ phiên chuyển câu" và thời gian mỗi câu, bấm "Tạo phiên".
  2. Gọi `GET /live-sessions/{id}` bằng token của Hà.
  3. Gọi `GET /live-rooms/{pin}` không đăng nhập.
- Kết quả mong đợi:
  1. `POST /live-sessions` trả 201 với `id` và `pin` khớp `^\d{6}$`; web chuyển sang `/host/{id}` hiện PIN và nhãn "Live mở · Vào bằng PIN".
  2. 200, `status` = `WAITING`, `advanceMode` = `TEACHER`, `questionDuration` = 30, `questionCount` = 4, `participantCount` = 0.
  3. 200, `status` = `WAITING`, `kind` = `OPEN`, `joinable` = true.

## TC-LIV-002: Chặn tạo phiên sai điều kiện

- Đối chiếu: RB-03, RB-19, RB-25, RB-43
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e (unit đã có một phần ở `apps/api/src/modules/live/live.service.spec.ts`: chỉ cho quiz đã xuất bản và không phải bản sửa (RB-03); phân biệt quiz không có và quiz không thuộc người gọi; tài khoản chỉ có vai trò quản trị không mở được live (RB-43); chưa có kiểm biên thời lượng qua HTTP)
- Tiền điều kiện: Hà, Huy, Vinh đăng nhập; quiz nháp "Đồ thị: BFS và DFS" của Hà.
- Bước:
  1. Hà gọi `POST /live-sessions` với quiz nháp, `kind` = `OPEN`.
  2. Huy gọi `POST /live-sessions` với `quizId` của "Ôn tập C++ cơ bản" (quiz của Hà).
  3. Hà gọi với `quizId` không tồn tại (UUID ngẫu nhiên).
  4. Hà gọi với `questionDuration` lần lượt 9, 10, 300, 301.
  5. Vinh (quản trị tổ chức) gọi `POST /live-sessions` với bất kỳ quiz nào.
  6. Trên web, Hà nhập 5 vào ô "Thời gian mỗi câu (giây)".
- Kết quả mong đợi:
  1. 409 `QUIZ_NOT_PUBLISHED`; web hiện "Quiz chưa xuất bản".
  2. 403 `NOT_OWNER`.
  3. 404 `QUIZ_NOT_FOUND`.
  4. 9 và 301: 400 `VALIDATION_FAILED` "Thời lượng mỗi câu từ 10 đến 300 giây."; 10 và 300: 201.
  5. 403, không có dòng mới trong `live_sessions`.
  6. Ô báo "Nhập số từ 10 đến 300 giây.", không gửi yêu cầu.

## TC-LIV-003: Tạo live lớp đúng quyền

- Đối chiếu: BR-TEA-05, RB-22, RB-24, RB-46
- Ưu tiên: P2
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.service.spec.ts` (live lớp: chỉ chủ lớp, chỗ chứa không bị khoá (RB-46, RB-116); live lớp báo lỗi khi lớp %s; live mở bỏ qua classId)
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" của Hà; một lớp đã lưu trữ của Hà.
- Bước:
  1. Hà gọi `POST /live-sessions` với `kind` = `CLASS`, `classId` lớp của mình, không gửi `form`.
  2. Huy gọi như bước 1 với lớp của Hà và quiz của Huy.
  3. Hà gọi với lớp đã lưu trữ.
  4. Hà gọi với `classId` không tồn tại.
  5. Hà gọi `kind` = `OPEN` kèm `classId`.
- Kết quả mong đợi:
  1. 201; `GET /live-rooms/{pin}` trả `kind` = `CLASS` và `form` là biểu mẫu của lớp hoặc mẫu "MSSV + Họ tên".
  2. 403 `NOT_OWNER`.
  3. 409 `CLASS_ARCHIVED`.
  4. 404 `CLASS_NOT_FOUND`.
  5. 201, phiên là live mở, `classId` bị bỏ qua.

## TC-LIV-004: Chia sẻ link và mã QR vào thẳng phòng

- Đối chiếu: BR-TEA-05, BR-LRN-08, RB-22
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (đọc giá trị mã QR trong DOM; quét bằng điện thoại thật làm thêm ở TC-LIV-027)
- Tiền điều kiện: một phiên live mở và một phiên live lớp của Hà ở `WAITING`.
- Bước:
  1. Ở `/host/{id}` của live mở, bấm "Sao chép link", dán vào tab ẩn danh.
  2. Bấm "Chiếu mã QR", đọc giá trị mã, mở trên điện thoại.
  3. Lặp bước 1, 2 với phiên live lớp.
- Kết quả mong đợi:
  1. Thông báo "Đã sao chép link"; link có dạng `{origin}/join?pin={PIN}`; trang `/join` có PIN điền sẵn và dòng "Mã PIN đã điền sẵn từ link của giáo viên.".
  2. Hộp "Quét mã để vào phòng" hiện QR có cùng link; dòng gợi ý live mở "Không cần tài khoản. Nhập tên để tham gia.".
  3. Live lớp mở thẳng màn "Phòng của lớp" với biểu mẫu; gợi ý cho biết không cần tài khoản, MSSV dùng để gắn điểm.
- Ghi chú: code hiện ghi "Live lớp · Cần tài khoản thuộc lớp" ở màn host và "Đăng nhập tài khoản thuộc lớp để tham gia." ở hộp QR, trái RB-22, RB-58 (live lớp không cần tài khoản).

## TC-LIV-005: Tra PIN và trạng thái phòng

- Đối chiếu: BR-GST-01, RB-06, RB-07
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (Hà bắt đầu: mở câu 0, đóng cửa phòng (RB-05, RB-07); sau khi kết thúc: không chuyển câu, không nhận đáp án mới, không vào phòng (RB-05, RB-06)); `apps/api/src/modules/live/live.service.spec.ts` (trả ROOM_NOT_FOUND khi không có phòng với PIN; phòng %s có trạng thái joinable đúng (RB-06, RB-07))
- Tiền điều kiện: ba phiên của Hà ở `WAITING`, `RUNNING`, `ENDED`.
- Bước:
  1. Khách gọi `GET /live-rooms/000000` (không có phòng).
  2. Khách gọi `GET /live-rooms/12345` (5 chữ số).
  3. Khách gọi `GET /live-rooms/{pin}` với ba phiên.
  4. Trên `/join`, nhập lần lượt PIN không có, PIN phiên đang chạy, PIN phiên đã kết thúc.
- Kết quả mong đợi:
  1. 404 `ROOM_NOT_FOUND`.
  2. 400 `VALIDATION_FAILED` "PIN gồm 6 chữ số.".
  3. `WAITING`: `joinable` true; `RUNNING`, `ENDED`: `joinable` false.
  4. Web hiện "Chưa tìm được phòng. Kiểm tra mã PIN và thử lại." cho PIN không có; chuyển `/room-unavailable?reason=started` ("Phòng đang chạy") và `?reason=ended` ("Phòng đã kết thúc") cho hai phiên còn lại.

## TC-LIV-006: Khách vào phòng không cần tài khoản

- Đối chiếu: AC-02, BR-GST-01, BR-01
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (khách vào phòng: tên trùng có hậu tố, tên không hợp lệ bị chặn (G-01, RB-29, RB-40))
- Tiền điều kiện: phiên live mở của Hà ở `WAITING`.
- Bước:
  1. Khách không đăng nhập gọi `POST /live-sessions/{id}/participants` với `{ "name": "Bảo Ngọc" }`.
  2. Hà gọi `GET /live-sessions/{id}/participants`.
  3. Khách gọi `GET /live-sessions/{id}/participants/me` với `X-Participant-Token` vừa nhận.
- Kết quả mong đợi:
  1. 201, có `participant.id`, `participant.name` = "Bảo Ngọc", `participantToken` là chuỗi; database chỉ lưu hash của token.
  2. Danh sách có "Bảo Ngọc" theo thứ tự vào phòng, không có email.
  3. 200, `status` = `WAITING`, `participant.id` khớp bước 1, `question` = null.

## TC-LIV-007: Tên hiển thị ở biên độ dài

- Đối chiếu: RB-40, BR-GST-01
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (khách vào phòng: tên trùng có hậu tố, tên không hợp lệ bị chặn (G-01, RB-29, RB-40)); `apps/api/src/modules/live/live.service.spec.ts` (tên %p không hợp lệ (RB-40); live lớp nhận tên ở biên độ dài: %p; trim tên, thêm hậu tố để phân biệt trùng và chỉ lưu hash token (RB-29, DR-04))
- Tiền điều kiện: phiên live mở ở `WAITING`.
- Bước:
  1. Khách vào với tên "A" (1 ký tự).
  2. Khách vào với tên đúng 16 ký tự "Trần Gia Bảo Anh".
  3. Khách vào với tên 17 ký tự "Nguyễn Thị Minh K".
  4. Khách vào với tên " " (toàn khoảng trắng) và tên rỗng.
  5. Khách vào với tên " Minh Khoa ".
  6. Trên `/join`, để trống ô "Tên hiển thị" rồi bấm "Vào phòng"; nhập 17 ký tự.
- Kết quả mong đợi:
  1. và 2. 201.
  2. 400, không tạo người tham gia.
  3. 400 `NAME_INVALID` hoặc `VALIDATION_FAILED`, không tạo người tham gia.
  4. 201, tên lưu là "Minh Khoa" (đã cắt khoảng trắng hai đầu).
  5. Web báo "Nhập tên hiển thị để vào phòng." và "Tên tối đa 16 ký tự." ngay dưới ô, không gọi API.
- Ghi chú: code hiện trả `VALIDATION_FAILED` cho tên quá 16 ký tự ở live mở (DTO chặn trước) và `NAME_INVALID` ở live lớp, trong khi JSDoc LiveService.join ghi `NAME_INVALID` cho cả hai.

## TC-LIV-008: Tên trùng được đánh số, tên được trả lại

- Đối chiếu: AC-14, RB-29, RB-40
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (khách vào phòng: tên trùng có hậu tố, tên không hợp lệ bị chặn (G-01, RB-29, RB-40)); `apps/api-e2e/src/live/leave-lobby.spec.ts` (khách 1, 2 tên "test" vào rồi rời; khách 3 vào phòng trống vẫn là "test"; người bị loại không giữ tên: người sau đặt cùng tên không bị đánh số (RB-41))
- Tiền điều kiện: phiên live mở ở `WAITING`.
- Bước:
  1. Hai khách cùng vào với tên "Minh Anh".
  2. Khách thứ hai bấm "Về trang đầu" ở sảnh (gọi `DELETE /live-sessions/{id}/participants/me`).
  3. Khách thứ ba vào với tên "Minh Anh".
  4. Hà loại khách "Minh Anh" đầu tiên, rồi khách thứ tư vào với tên "Minh Anh".
- Kết quả mong đợi:
  1. Tên lần lượt "Minh Anh" và "Minh Anh (2)", hai `participant.id` khác nhau.
  2. 204; người này biến khỏi danh sách và số người của Hà.
  3. Tên "Minh Anh (2)" (tên của người đã rời được trả lại).
  4. Người thứ tư nhận tên chưa có người dùng trong phòng; người bị loại không giữ tên.

## TC-LIV-009: Nút Tên ngẫu nhiên

- Đối chiếu: BR-GST-01, RB-40
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Unit
- Tự động: Đã có: `apps/web/src/screens/live/randomName.test.ts` (mọi tên ghép (%s) không rỗng, không thừa khoảng trắng, tối đa 16 ký tự; lấy từ theo ngôn ngữ giao diện; bấm lại ra tên khác tên đang có)
- Tiền điều kiện: trang `/join?pin={PIN}` của phiên live mở.
- Bước:
  1. Bấm "Tên ngẫu nhiên".
  2. Bấm lại lần nữa.
  3. Mở lại trang bằng trình duyệt đặt tiếng Anh (hoặc đăng nhập tài khoản chọn tiếng Anh), bấm lại.
  4. Sửa tên vừa điền rồi vào phòng.
- Kết quả mong đợi:
  1. Ô tên có tên từ 1 đến 16 ký tự; vùng thông báo đọc "Đã điền tên {tên}. Bạn vẫn sửa được.".
  2. Tên mới khác tên trước.
  3. Tên ghép theo từ tiếng Anh, tính từ đứng trước.
  4. Vào phòng với tên đã sửa.

## TC-LIV-010: Chọn, gán và sửa nhân vật

- Đối chiếu: AC-16, BR-GST-05, RB-35, RB-36
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.service.spec.ts` (trả đủ lựa chọn có mã duy nhất và tên chữ cho màn chọn (RB-35); gán nhân vật ngẫu nhiên khi không chọn và không lưu vào hồ sơ (RB-35, RB-36); từ chối nhân vật ngoài danh mục (RB-35); đổi nhân vật trong phòng CHỜ và phát participant.updated (RB-36); khóa đổi nhân vật khi phiên %s)
- Tiền điều kiện: phiên live mở ở `WAITING`; Trần Minh đăng nhập ở một trình duyệt.
- Bước:
  1. Gọi `GET /live-avatars`.
  2. Khách A vào phòng không gửi `avatar`; khách B gửi `{ "skin": "fox", "color": "#B58CFF", "accessory": "crown" }`; khách C gửi `skin` = "dragon".
  3. Khách A gọi `PATCH /live-sessions/{id}/participants/me` với nhân vật khác; gọi lại không gửi `avatar`.
  4. Trần Minh vào phòng có chọn nhân vật, sau đó mở hồ sơ tài khoản.
  5. Hà bắt đầu phiên; khách A gọi lại `PATCH .../participants/me`.
- Kết quả mong đợi:
  1. 5 con vật, 6 màu, 6 phụ kiện, mỗi mục có tên chữ (ví dụ "Cáo", "Tím", "Vương miện").
  2. A được gán nhân vật thuộc danh mục; B giữ đúng lựa chọn; C nhận 400 `AVATAR_INVALID`.
  3. 200, sảnh của Hà cập nhật nhân vật; gọi không gửi `avatar` ra nhân vật ngẫu nhiên khác nhân vật hiện tại.
  4. Hồ sơ tài khoản không có trường nhân vật.
  5. 409 `LIVE_ALREADY_STARTED`, nhân vật giữ nguyên tới hết phiên.

## TC-LIV-011: Giới hạn 120 người mỗi phòng

- Đối chiếu: AC-39, RB-100
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.service.spec.ts` (người thứ 121 bị chặn LIVE_ROOM_FULL, đếm trong giao dịch đang khoá phiên (RB-100))
- Tiền điều kiện: phiên live mở ở `WAITING`; script tạo 120 khách.
- Bước:
  1. Cho 120 khách vào lần lượt.
  2. Khách thứ 121 vào.
  3. Hà loại một người, khách thứ 121 vào lại.
  4. Một khách đã vào gọi lại `GET .../participants/me` (nối lại).
- Kết quả mong đợi:
  1. 120 lần 201; `participantCount` = 120.
  2. 409 `LIVE_ROOM_FULL`, thông báo chứa "Phòng đã đủ 120 người".
  3. 201; người bị loại nhường chỗ, số người chưa bị loại vẫn là 120.
  4. 200, không tính thêm người.

## TC-LIV-012: 121 người vào cùng lúc

- Đối chiếu: AC-39, RB-100, NFR-03
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: phiên live mở ở `WAITING`, phòng trống; IP gửi yêu cầu không bị giới hạn tần suất (yêu cầu thành công không bị đếm).
- Bước:
  1. Gửi song song 121 yêu cầu `POST /live-sessions/{id}/participants` với tên khác nhau.
  2. Đếm dòng `live_participants` của phiên có `kicked_at` null.
- Kết quả mong đợi:
  1. Đúng 120 yêu cầu 201 và 1 yêu cầu 409 `LIVE_ROOM_FULL`.
  2. Đúng 120 dòng; không tên nào trùng.

## TC-LIV-013: Giới hạn tần suất vào phòng bằng PIN

- Đối chiếu: AC-25, RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/http/rate-limit.spec.ts` (joinRoom chỉ đếm lần gọi lỗi 4xx: cả lớp chung IP vào phòng thành công không bị chặn); thêm Ứng viên: API e2e cho thông báo qua HTTP
- Tiền điều kiện: một phiên live mở ở `WAITING`; một máy gửi yêu cầu từ cùng IP.
- Bước:
  1. Từ một IP gọi `GET /live-rooms/{pin}` với 20 PIN không tồn tại trong 60 giây.
  2. Gọi lần thứ 21 với PIN đúng.
  3. Từ IP khác gọi `GET /live-rooms/{pin}` với PIN đúng.
  4. Từ một IP, 30 khách vào phòng thành công liên tiếp.
  5. Trên `/join` của máy bị chặn, nhập PIN đúng.
- Kết quả mong đợi:
  1. 20 lần 404 `ROOM_NOT_FOUND`.
  2. 429 `RATE_LIMITED`, header `Retry-After` > 0, thông báo "Bạn thao tác quá nhanh, thử lại sau N giây."; không tiết lộ phòng có tồn tại hay không.
  3. 200.
  4. Cả 30 lần 201 (lần thành công không bị đếm).
  5. Web hiện đúng thông báo của máy chủ có số giây chờ.
- Ghi chú: code hiện chỉ đếm lần lỗi theo IP (20 lần mỗi 60 giây), không đếm theo tài khoản như NFR-10 nêu.

## TC-LIV-014: Sảnh chờ của khách và chuyển màn khi bắt đầu

- Đối chiếu: AC-02, BR-GST-01, BR-GST-02
- Ưu tiên: P1
- Loại: Realtime
- Mức: Web e2e
- Tự động: Đã có: `apps/web-e2e/src/live.spec.ts` (khách vào bằng PIN tới sảnh "Đã vào phòng", chủ phiên thấy tên, bấm "Bắt đầu phiên", khách chuyển sang "Câu 1 / 4" có đồng hồ; PIN sai hiện thông báo)
- Tiền điều kiện: phiên live mở của Hà ở `WAITING`; hai trình duyệt ẩn danh.
- Bước:
  1. Khách 1 vào `/join?pin={PIN}`, nhập "Bảo Ngọc", bấm "Vào phòng".
  2. Khách 2 vào với tên "Minh Khoa".
  3. Hà xem `/host/{id}`.
  4. Hà bấm "Bắt đầu phiên".
- Kết quả mong đợi:
  1. Khách 1 sang `/room/{id}`, thấy "Đã vào phòng", "Chờ giáo viên bắt đầu. Giữ màn hình này mở." và nhân vật của mình.
  2. Mục "Trong phòng:" ở khách 1 tự cập nhật số người mà không cần tải lại.
  3. Màn host hiện "Có 2 người đã vào. Cần ít nhất một người để bắt đầu." và hai tên kèm nhân vật.
  4. Trong 3 giây cả hai khách tự chuyển sang "Câu 1 / 4" với đồng hồ "Còn ... giây", không cần tải lại.

## TC-LIV-015: Bắt đầu phiên và đóng cửa phòng

- Đối chiếu: AC-02, RB-05, RB-07, RB-08
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (chưa có ai thì chưa bắt đầu được (RB-08); Hà bắt đầu: mở câu 0, đóng cửa phòng (RB-05, RB-07)); `apps/api/src/modules/live/live.service.spec.ts` (gửi bắt đầu đồng thời chỉ một lần thành công; không bắt đầu phòng nếu người cuối bị loại trước khi lấy khoá (RB-08))
- Tiền điều kiện: phiên live mở ở `WAITING`, chưa có ai.
- Bước:
  1. Hà gọi `POST /live-sessions/{id}/start`; trên web nút "Bắt đầu phiên" ở trạng thái nào.
  2. Ba khách vào phòng; Hà loại cả ba rồi gọi start.
  3. Một khách mới vào; Hà gọi start.
  4. Hà gọi start lần nữa.
  5. Khách mới gọi `POST .../participants` với tên "Đến muộn".
- Kết quả mong đợi:
  1. 422 `LIVE_NO_PARTICIPANTS`; nút bị vô hiệu khi chưa có ai.
  2. 422 `LIVE_NO_PARTICIPANTS` (người bị loại không tính).
  3. 200, `status` = `RUNNING`, `currentIndex` = 0, `answeredCount` = 0.
  4. 409 `LIVE_ALREADY_STARTED`.
  5. 409 `LIVE_ALREADY_STARTED`; `GET /live-rooms/{pin}` trả `joinable` false.

## TC-LIV-016: Loại người ở sảnh chờ và chặn sau khi loại

- Đối chiếu: BR-TEA-05, RB-41
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/leave-lobby.spec.ts` (người bị loại không giữ tên: người sau đặt cùng tên không bị đánh số (RB-41)); `apps/api/src/modules/live/live.service.spec.ts` (loại đúng một lần theo giờ máy chủ và báo participant.left (RB-41); không loại người khi phiên %s (RB-41); người bị loại không gửi được đáp án (RB-41); người bị loại vẫn thấy trạng thái kicked (RB-41))
- Tiền điều kiện: phiên live mở ở `WAITING`, khách "Tên Không Hợp" đã vào.
- Bước:
  1. Ở `/host/{id}` bấm "Loại" cạnh "Tên Không Hợp"; hộp "Loại người tham gia?" hiện; bấm "Loại khỏi phòng".
  2. Hà gọi lại `DELETE /live-sessions/{id}/participants/{participantId}`.
  3. Màn của khách bị loại; khách gọi `GET .../participants/me`, `PATCH .../participants/me`.
  4. Khách đó vào lại bằng tên "Minh Khoa".
  5. Hà bắt đầu phiên rồi thử loại một người.
- Kết quả mong đợi:
  1. 204; người đó biến khỏi sảnh; kết nối socket của người đó bị ngắt.
  2. 204 (gọi lặp không lỗi).
  3. Màn khách hiện "Bạn đã được mời ra khỏi phòng"; GET trả 200 với `kicked` = true; PATCH trả 403 `PARTICIPANT_KICKED`.
  4. 201, người mới có `participant.id` mới.
  5. 409 `LIVE_ALREADY_STARTED`; trên web không còn nút "Loại".

## TC-LIV-017: Người bị loại ở live lớp vào lại

- Đối chiếu: RB-41, RB-58
- Ưu tiên: P3
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: phiên live lớp ở `WAITING`; người dùng MSSV 22120001 đã vào với tên hiển thị không phù hợp.
- Bước:
  1. Hà loại người này.
  2. Cùng thiết bị, người đó vào lại với MSSV 22120001 và họ tên "Trần Minh".
- Kết quả mong đợi:
  1. 204.
  2. Theo RB-41: vào lại được với tên khác, 201, sảnh hiện "Trần Minh" được gắn MSSV 22120001.
- Ghi chú: code hiện trả 403 `PARTICIPANT_KICKED` vì MSSV là duy nhất trong phiên và dòng cũ bị loại vẫn giữ MSSV; sinh viên không vào lại được bằng MSSV của mình.

## TC-LIV-018: Trả lời câu đang mở

- Đối chiếu: AC-02, BR-GST-02, RB-09, RB-26
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (trước khi bắt đầu: chưa trả lời được, chưa có bảng xếp hạng (RB-16, RB-28); câu 0: trả lời câu đang mở, câu chưa mở bị khoá (RB-26))
- Tiền điều kiện: phiên live mở chế độ giáo viên, 120 giây mỗi câu, ba khách "Minh Anh", "Minh Anh (2)", "Bảo Ngọc".
- Bước:
  1. Trước khi bắt đầu, "Minh Anh" gọi `PUT /live-sessions/{id}/participants/me/answers/0` với `{ "choice": 0 }`.
  2. Hà bắt đầu; "Minh Anh" và "Minh Anh (2)" gửi `choice` 0 cho câu 0.
  3. "Bảo Ngọc" gửi cho câu 1 (chưa mở).
  4. "Bảo Ngọc" gửi `choice` 7 cho câu 0.
  5. Hà gọi `GET /live-sessions/{id}`.
- Kết quả mong đợi:
  1. 409 `LIVE_NOT_RUNNING`.
  2. 200, `outcome` = `ACCEPTED`, `choice` = 0, có `answeredAt`; web hiện "Đã ghi nhận đáp án. Đang chờ câu tiếp theo…".
  3. 409 `ANSWER_LOCKED`.
  4. 400 `VALIDATION_FAILED`, không ghi dòng nào.
  5. `currentIndex` = 0, `answeredCount` = 2; web host hiện "2/3 đã trả lời".

## TC-LIV-019: Không lộ đáp án khi phiên còn chạy

- Đối chiếu: AC-09, RB-16, RB-103, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (Hà bắt đầu: mở câu 0, đóng cửa phòng (RB-05, RB-07); câu 0: trả lời câu đang mở, câu chưa mở bị khoá (RB-26)); `apps/api-e2e/src/access/cross-access.spec.ts` (người tham gia live không nhận đáp án của câu đang mở); `apps/api/src/modules/live/live.service.spec.ts` (chỉ hiện correctIndex khi câu đã khoá (RB-16))
- Liên quan: TC-NFR-008 (không lộ đáp án)
- Tiền điều kiện: quiz có giải thích đáp án ở câu 1; phiên chế độ giáo viên đang chạy ở câu 0, còn giờ.
- Bước:
  1. Khách gọi `GET .../participants/me`, `PUT .../answers/0` (đáp án sai) và xem tab Network của trình duyệt.
  2. Hà gọi `GET /live-sessions/{id}` và `GET /live-sessions/{id}/participants`.
  3. Đợi câu 0 hết giờ, Hà gọi lại `GET /live-sessions/{id}`.
- Kết quả mong đợi:
  1. Không có `correctIndex`, `correct`, `points`, `score` hay giải thích trong mọi phản hồi và tín hiệu socket; màn khách không đổi màu đúng sai.
  2. `currentQuestion.correctIndex` = null khi câu còn giờ; danh sách người tham gia không có đúng sai hay điểm.
  3. `currentQuestion.correctIndex` có giá trị (câu đã khoá); phía khách vẫn không có.

## TC-LIV-020: Gửi lặp, đổi lựa chọn, gửi sau khi khoá

- Đối chiếu: AC-03, RB-09, RB-10, RB-27
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/timer-reconnect.spec.ts` (lần đầu ghi nhận, lần sau trả lại đáp án đầu tiên); `apps/api-e2e/src/live/live-flow.spec.ts` (chuyển câu khoá câu cũ ngay, kể cả khi còn giờ (RB-27, AC-03); sau khi kết thúc: không chuyển câu, không nhận đáp án mới, không vào phòng (RB-05, RB-06))
- Tiền điều kiện: phiên chế độ giáo viên đang chạy ở câu 0; khách A và B.
- Bước:
  1. A gửi `choice` 0 cho câu 0 (đúng).
  2. A gửi lại `choice` 0, rồi gửi `choice` 2.
  3. Hà chuyển sang câu 1; A gửi lại `choice` 0 cho câu 0; B gửi lần đầu cho câu 0.
  4. Hà kết thúc phiên; A gửi lại câu 0; B gửi lần đầu câu 1.
  5. Truy vấn `live_answers` của A, câu 0.
- Kết quả mong đợi:
  1. 200 `ACCEPTED`.
  2. Cả hai 200 `DUPLICATE` với `choice` = 0.
  3. A: 200 `DUPLICATE`, `choice` 0; B: 409 `ANSWER_LOCKED`, không có dòng của B cho câu 0.
  4. A: 200 `DUPLICATE`; B: 409 `LIVE_ENDED`.
  5. Đúng một dòng, `choice` = 0, `points` = 100.

## TC-LIV-021: Gửi đáp án đồng thời

- Đối chiếu: AC-03, RB-10, NFR-03
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e (unit đã kiểm logic ở `apps/api/src/modules/live/live.service.spec.ts` (gửi đồng thời trả DUPLICATE với đáp án đã lưu, không phát tín hiệu) nhưng chưa có trên database thật)
- Tiền điều kiện: phiên chế độ giáo viên đang chạy ở câu 0; một khách.
- Bước:
  1. Gửi song song 5 yêu cầu `PUT .../answers/0`, ba yêu cầu `choice` 0, hai yêu cầu `choice` 1.
  2. Truy vấn `live_answers` của khách cho câu 0; xem bảng xếp hạng sau khi kết thúc.
- Kết quả mong đợi:
  1. Đúng một phản hồi `ACCEPTED`, bốn phản hồi `DUPLICATE` cùng `choice` với bản đã lưu.
  2. Đúng một dòng; điểm câu 0 tính một lần (100 hoặc 0 theo lựa chọn đã lưu).

## TC-LIV-022: Chuyển câu đồng bộ cả phòng

- Đối chiếu: AC-02, BR-TEA-06, RB-08, NFR-01
- Ưu tiên: P1
- Loại: Realtime
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/class-join.spec.ts` (F34: socket nối lại sau mất mạng 30 giây đồng bộ bằng REST và không tạo người mới, đo từ lúc chuyển câu tới lúc REST có câu mới); `apps/api-e2e/src/live/live-flow.spec.ts` (các câu còn lại và câu cuối kết thúc phiên (T-06))
- Tiền điều kiện: phiên chế độ giáo viên đang chạy ở câu 0, hai khách đã kết nối socket.
- Bước:
  1. Hà gọi `POST /live-sessions/{id}/next-question` với `{ "fromIndex": 0 }`.
  2. Mỗi khách nhận tín hiệu `question.opened` rồi gọi `GET .../participants/me`.
  3. Một khách trả lời câu 1; Hà xem `GET /live-sessions/{id}`.
- Kết quả mong đợi:
  1. 200, `currentIndex` = 1, `questionEndsAt` tính từ lúc máy chủ mở câu 1.
  2. Mỗi khách thấy `question.index` = 1 trong 3 giây (NFR-01); tín hiệu `question.opened` chỉ thêm `state` (câu vừa mở ở dạng người chơi, không có đáp án, và mốc khoá câu; ADR-0016).
  3. `answeredCount` = 1; hết giờ không tự chuyển câu.

## TC-LIV-023: Bấm chuyển câu lặp không bỏ câu

- Đối chiếu: AC-03, RB-08
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/timer-reconnect.spec.ts` (chỉ chuyển khi fromIndex khớp câu đang mở); `apps/api/src/modules/live/live.service.spec.ts` (fromIndex cũ không chuyển thêm câu (AC-03))
- Tiền điều kiện: phiên chế độ giáo viên đang chạy ở câu 0; Hà mở màn host ở hai tab.
- Bước:
  1. Gọi `next-question` với `fromIndex` 1.
  2. Gọi với `fromIndex` 0, rồi gọi lại `fromIndex` 0.
  3. Ở hai tab cùng bấm "Chuyển câu" gần như đồng thời khi đang ở câu 1.
- Kết quả mong đợi:
  1. 200, `currentIndex` vẫn 0.
  2. Lần đầu `currentIndex` = 1; lần lặp vẫn 1.
  3. Phiên chỉ sang câu 2, không nhảy câu 3; `live_sessions.current_index` = 2.

## TC-LIV-024: Màn host: đếm ngược, chuyển sớm và kết thúc có xác nhận

- Đối chiếu: BR-TEA-05, RB-27, BR-LIV-01
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: phiên chế độ giáo viên 30 giây mỗi câu đang chạy ở câu 1, 3 người, 1 người đã trả lời.
- Bước:
  1. Quan sát màn `/host/{id}` trong 30 giây.
  2. Ở câu 2 còn giờ, bấm "Chuyển câu"; bấm "Hủy"; bấm lại và xác nhận.
  3. Bấm "Kết thúc phiên" và xác nhận.
- Kết quả mong đợi:
  1. Hiện "Câu 1 / 4", "Còn N giây" giảm dần khớp `questionEndsAt`; hết giờ hiện "Hết giờ, đã khóa nhận đáp án"; không tự sang câu 2.
  2. Hộp "Chuyển câu sớm?" với "Còn 2 người chưa trả lời. Chuyển câu sẽ khóa ngay câu hiện tại và không hoàn lại thời gian."; Hủy thì không gọi API; xác nhận thì sang câu 3 và câu 2 bị khoá.
  3. Hộp "Kết thúc phiên?" với "Phiên sẽ kết thúc và không thể mở lại. Câu chưa làm được tính là chưa trả lời."; sau xác nhận màn host hiện "Phiên đã kết thúc" và nút "Xem báo cáo".

## TC-LIV-025: Timer khoá đúng hạn theo giờ máy chủ

- Đối chiếu: AC-13, BR-LIV-01, RB-25, RB-26, NFR-09
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/timer-reconnect.spec.ts` (gửi đáp án sau mốc hết giờ bị chặn; máy khách lùi đồng hồ 5 phút vẫn bị chặn; hết giờ chỉ khoá nhận, không tự chuyển câu ở chế độ giáo viên chuyển); `apps/api/src/modules/live/live.service.spec.ts` (biên hết giờ lệch %s ms: chỉ nhận trước hạn (AC-13))
- Tiền điều kiện: phiên chế độ giáo viên 30 giây mỗi câu, ba khách.
- Bước:
  1. Hà bắt đầu; khách 1 trả lời ở giây 29 theo giờ máy chủ.
  2. Khách 2 trả lời đúng mốc `questionEndsAt`; khách 3 trả lời 1 giây sau mốc.
  3. Khách 3 gửi kèm header `Date` lùi 5 phút.
  4. Đợi thêm 30 giây; Hà gọi `GET /live-sessions/{id}`.
- Kết quả mong đợi:
  1. 200 `ACCEPTED`.
  2. Cả hai 409 `ANSWER_LOCKED`.
  3. 409 `ANSWER_LOCKED`, không có dòng `live_answers` của khách 3.
  4. `currentIndex` vẫn 0; phiên chỉ khoá nhận, không tự chuyển.

## TC-LIV-026: Refresh và mất mạng 30 giây giữ danh tính, timer

- Đối chiếu: AC-09, AC-13, BR-GST-03, BR-08, NFR-04
- Ưu tiên: P1
- Loại: Realtime
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/timer-reconnect.spec.ts` (đọc lại trạng thái nhiều lần: cùng người, cùng mốc hết giờ, không thêm người); `apps/api-e2e/src/live/class-join.spec.ts` (F34: socket nối lại sau mất mạng 30 giây đồng bộ bằng REST và không tạo người mới)
- Liên quan: TC-NFR-032 (cùng ca F34 trong `class-join.spec.ts`)
- Tiền điều kiện: phiên chế độ giáo viên đang chạy, khách đã trả lời câu hiện tại.
- Bước:
  1. Khách gọi `GET .../participants/me` hai lần, lần hai gửi header `Date` nhanh 5 phút.
  2. Ngắt socket của khách 30 giây; trong lúc đó Hà chuyển câu; nối lại rồi gọi `GET .../participants/me`.
  3. Đếm `live_participants` của phiên trước và sau.
- Kết quả mong đợi:
  1. Cùng `participant.id`, cùng `questionEndsAt` (bằng mốc mở câu cộng thời lượng, sai lệch dưới 1 giây), `myChoice` giữ lựa chọn đã gửi; `serverTime` là giờ máy chủ.
  2. Trong 15 giây sau khi nối lại thấy câu mới; đồng hồ câu mới tính từ lúc Hà chuyển, không đặt lại.
  3. Số người không đổi, không có người trùng.

## TC-LIV-027: Mất mạng, lệch giờ, refresh trên thiết bị thật

- Đối chiếu: AC-09, AC-13, NFR-04, NFR-09
- Ưu tiên: P2
- Loại: Realtime
- Mức: Kiểm tay
- Tự động: Kiểm tay (theo kịch bản NC-01 đến NC-12 ở `docs/testing/network-and-clock.md`)
- Tiền điều kiện: máy host và hai thiết bị khách (Chrome trên máy tính và một điện thoại); phiên 30 giây mỗi câu trên staging.
- Bước:
  1. Điện thoại quét mã QR ở màn host để vào phòng.
  2. Máy khách lùi giờ 5 phút, vào phòng, trả lời sau khi host báo hết giờ.
  3. Máy khách tiến giờ 5 phút, vào khi câu còn 20 giây.
  4. Khi câu còn 15 giây, refresh trang khách.
  5. Khi câu còn 20 giây, bật chế độ máy bay 30 giây rồi tắt.
  6. Host kết thúc phiên khi một khách đang mất mạng; khách có mạng lại.
- Kết quả mong đợi:
  1. Vào thẳng `/join` có PIN điền sẵn.
  2. Bị chặn, giao diện báo hết giờ; đồng hồ khớp host.
  3. Đồng hồ còn khoảng 20 giây, trả lời được.
  4. Cùng tên, nhân vật, lựa chọn đã gửi; đồng hồ còn khoảng 15 giây; host không thấy người trùng.
  5. Trong 15 giây sau khi có mạng thấy đúng trạng thái hiện tại; không trả lời bù câu đã hết giờ; trong lúc mất mạng có dòng "Mất kết nối với phòng. Đang thử lại…".
  6. Khách thấy "Phiên đã kết thúc" và kết quả của mình, không vào lại câu nào.

## TC-LIV-028: Không khôi phục bằng tên hay token phiên khác

- Đối chiếu: AC-08, BR-GST-03, RB-19
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (token người tham gia của phiên này không dùng được cho phiên khác); `apps/api/src/modules/live/live.service.spec.ts` (token sai hoặc phiên khác trả PARTICIPANT_NOT_FOUND (AC-08); không cho token phòng khác dùng để nối lại; không dùng tài khoản đăng nhập để tự chiếm lại phiên trên thiết bị khác)
- Liên quan: TC-NFR-004 (token người tham gia không dùng chéo phiên)
- Tiền điều kiện: hai phiên của Hà đang chạy; khách "Bảo Ngọc" ở phiên 1.
- Bước:
  1. Dùng token của "Bảo Ngọc" gọi `GET /live-sessions/{phiên 2}/participants/me` và `PUT .../answers/0` ở phiên 2.
  2. Gọi `GET /live-sessions/{phiên 1}/participants/me` với token ngẫu nhiên.
  3. Trình duyệt khác (không có token) vào phiên 1 bằng tên "Bảo Ngọc".
- Kết quả mong đợi:
  1. 404 `PARTICIPANT_NOT_FOUND`, không ghi đáp án.
  2. 404 `PARTICIPANT_NOT_FOUND`.
  3. 409 `LIVE_ALREADY_STARTED`; không có cách lấy lại danh tính "Bảo Ngọc" bằng tên; web hiện "Phòng đang chạy".

## TC-LIV-029: Chế độ tự động: luồng chính

- Đối chiếu: AC-15, BR-LIV-03, RB-38, RB-39
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/auto-advance.spec.ts` (người nhanh hoàn tất trước, không đẩy câu của người chậm; retry không nhảy thêm câu)
- Tiền điều kiện: phiên `advanceMode` = `AUTO`, 120 giây mỗi câu, khách "Minh Anh" (nhanh) và "Minh An" (chậm).
- Bước:
  1. Hà bắt đầu; "Minh Anh" trả lời câu 0 rồi gọi `GET .../participants/me` hai lần.
  2. "Minh An" gọi `GET .../participants/me`.
  3. "Minh Anh" gửi lại câu 0 với lựa chọn khác.
  4. "Minh Anh" trả lời hết 4 câu; "Minh An" trả lời hết 4 câu.
  5. Hà gọi `GET /live-sessions/{id}`.
- Kết quả mong đợi:
  1. Sang ngay câu 1; hai lần đọc cùng `questionEndsAt`; phản hồi không có `correctIndex`, `correct`, `points`, `score`.
  2. Vẫn ở câu 0.
  3. 200 `DUPLICATE` với lựa chọn đầu, không nhảy thêm câu.
  4. Sau câu cuối "Minh Anh" thấy `question` = null, `participant.finished` = true, phiên vẫn `RUNNING`; màn khách hiện "Đã hoàn thành 4 câu".
  5. `status` = `ENDED` khi cả phòng xong (`endedEarly` false).

## TC-LIV-030: Chế độ tự động: hết giờ tự sang câu

- Đối chiếu: AC-15, RB-38, RB-39
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.service.spec.ts` (refresh giữ timer máy chủ; chế độ tự động sang câu sau khi hết giờ (RB-26, RB-38); hết giờ chỉ bù người chậm, giữ timer người vừa nhận câu mới và chưa kết thúc phòng; autoAdvance tính câu và mốc giờ riêng, hết câu thì null (RB-38); chế độ tự động kết thúc khi mọi người đã xong (RB-39))
- Tiền điều kiện: phiên `AUTO`, 10 giây mỗi câu, hai khách.
- Bước:
  1. Hà bắt đầu; khách A không trả lời trong 10 giây rồi gọi `GET .../participants/me`.
  2. A gửi đáp án cho câu 0.
  3. A refresh ở giây thứ 4 của câu 1.
  4. Cả hai không trả lời tới hết câu cuối.
- Kết quả mong đợi:
  1. `question.index` = 1, `questionEndsAt` = mốc giao câu 0 cộng 20 giây; câu 0 tính chưa trả lời.
  2. 409 `ANSWER_LOCKED`.
  3. Đồng hồ còn khoảng 6 giây, không đặt lại 10 giây.
  4. Phiên tự sang `ENDED`; báo cáo ghi mọi câu là chưa trả lời, điểm 0.

## TC-LIV-031: Chế độ tự động: màn host, kết thúc sớm, không đổi chế độ

- Đối chiếu: AC-15, BR-TEA-06, RB-37, RB-39
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (phần API đã có ở `apps/api/src/modules/live/live.service.spec.ts`: chỉ chuyển câu khi giáo viên điều khiển phiên đang chạy: %p; chế độ tự động tính endedEarly từ người chưa hoàn tất)
- Tiền điều kiện: phiên `AUTO`, 60 giây mỗi câu, ba khách đang làm ở các câu khác nhau.
- Bước:
  1. Ở `/quizzes/{quizId}/host` chọn "Tự động theo người tham gia", tạo phiên; ở sảnh, xem thông tin chế độ.
  2. Gọi `PATCH /live-sessions/{id}` với `{ "advanceMode": "TEACHER" }`.
  3. Sau khi bắt đầu, xem `/host/{id}` và danh sách người tham gia.
  4. Gọi `POST /live-sessions/{id}/next-question`.
  5. Bấm "Kết thúc phiên" khi còn hai người chưa xong.
- Kết quả mong đợi:
  1. Màn tạo hiện "Không đổi chế độ sau khi phiên bắt đầu."; host hiện "Tự động theo từng người".
  2. 400 `VALIDATION_FAILED` (trường không được phép), chế độ giữ `AUTO`.
  3. Mỗi người hiện "Câu n/4" hoặc "Đã hoàn tất"; hiện "{done}/3 người đã hoàn tất"; không có đúng sai hay điểm; không có nút "Chuyển câu".
  4. 409 `LIVE_MODE_MISMATCH`.
  5. Phiên `ENDED` với `endedEarly` true; câu chưa làm tính chưa trả lời.

## TC-LIV-032: Live lớp: vào bằng biểu mẫu, gắn theo MSSV

- Đối chiếu: AC-22, BR-LRN-08, RB-22, RB-24, RB-58
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/class-join.spec.ts` (biểu mẫu ba trường chặn câu trả lời sai qua HTTP và nhận câu trả lời hợp lệ; khách ghép MSSV, chặn trùng, host cho vào lại và ghép tay sau phiên); `apps/api-e2e/src/access/cross-access.spec.ts` (live lớp cho người ngoài danh sách vào và không tự gắn kết quả (F14)); `apps/api/src/modules/live/live.service.spec.ts` (khách được gắn theo MSSV đúng trong lớp, giữ số 0 đầu; tài khoản đăng nhập không thay thế MSSV đã nhập; khách ngoài danh sách vẫn vào được và không bị gắn sang tài khoản khác)
- Tiền điều kiện: live lớp của Hà ở `WAITING`, biểu mẫu "MSSV + Họ tên"; danh sách lớp có 22120001 Trần Minh, 22120002 Lê Thu Trang.
- Bước:
  1. Khách không đăng nhập gửi `formAnswers` MSSV 22120001, họ tên "Trần Minh".
  2. Khách gửi MSSV 22120099, họ tên "Lê Thu Trang" (trùng tên sinh viên nhưng sai MSSV).
  3. Khách gửi MSSV "2212000A" hoặc bỏ trống họ tên.
  4. Lê Thu Trang đăng nhập, mở `/join?pin={PIN}`.
  5. Hà gọi `GET /live-sessions/{id}/participants` và `GET /live-sessions/{id}/roster`.
- Kết quả mong đợi:
  1. 201; `studentLink.status` = `MATCHED`, `studentId` = 22120001; phản hồi cho khách không có `studentLink`.
  2. 201 nhưng `UNMATCHED`, nhãn "Ngoài danh sách"; không gắn sang Lê Thu Trang theo tên.
  3. 400 `VALIDATION_FAILED` kèm lỗi từng trường.
  4. Màn "Phòng của lớp" điền sẵn họ tên và MSSV 22120002 (`GET /live-sessions/{id}/join-profile`), hiện "Đang dùng: trang.lt@hcmus.edu.vn".
  5. `roster.linked` có 22120001, `outsideRoster` có người MSSV 22120099, `absent` có sinh viên chưa vào.

## TC-LIV-033: Live lớp: một MSSV một lần, cho vào lại

- Đối chiếu: AC-22, RB-58, NFR-04
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/class-join.spec.ts` (khách ghép MSSV, chặn trùng, host cho vào lại và ghép tay sau phiên); `apps/api/src/modules/live/live.service.spec.ts` (chặn thiết bị khác khi MSSV đã có và host chưa cho phép; xử lý trùng MSSV do hai thiết bị ghi đồng thời; host cho vào lại thì giữ nguyên người chơi và tiến độ khi đang chạy)
- Tiền điều kiện: live lớp của Hà ở `WAITING`, biểu mẫu "MSSV + Họ tên"; ba thiết bị khách.
- Bước:
  1. Thiết bị 2 và 3 gửi cùng lúc MSSV 22120003, họ tên "Hoàng Lan Chi".
  2. Thiết bị 1 vào với MSSV 22120001; Hà bắt đầu; thiết bị 1 trả lời câu 0.
  3. Thiết bị 2 gửi MSSV 22120001.
  4. Thiết bị 1 gửi lại `POST .../participants` kèm `participantToken` cũ.
  5. Huy gọi `POST /live-sessions/{id}/participants/{participantId}/allow-rejoin`; Hà gọi cùng endpoint.
  6. Thiết bị 2 gửi lại MSSV 22120001; thiết bị 1 gọi `GET .../participants/me` bằng token cũ.
- Kết quả mong đợi:
  1. Một 201, một 409 `STUDENT_ALREADY_JOINED`.
  2. 201 rồi 200 `ACCEPTED`.
  3. 409 `STUDENT_ALREADY_JOINED` "MSSV này đã vào phòng, nếu bạn bị mất kết nối hãy báo giảng viên".
  4. 201, cùng `participant.id`, cùng token (cùng thiết bị nối lại khi phiên đang chạy).
  5. Huy 403; Hà 204, sảnh hiện "Đã cho phép vào lại".
  6. Thiết bị 2: 201, cùng `participant.id`, token mới, `myChoice` câu 0 giữ nguyên; token cũ trả 404.

## TC-LIV-034: Live lớp: ghép tay sau phiên

- Đối chiếu: AC-22, BR-TEA-05, RB-58
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/class-join.spec.ts` (khách ghép MSSV, chặn trùng, host cho vào lại và ghép tay sau phiên); `apps/api/src/modules/live/live.service.spec.ts` (ghép tay sau phiên vào đúng sinh viên trong lớp; không ghép sang người ngoài lớp; không ghi đè kết quả đã gắn của sinh viên khác; chưa kết thúc thì chưa được ghép tay)
- Tiền điều kiện: live lớp 30 người; người "Ngoài danh sách" MSSV 22120099; 22120001 đã gắn; Lê Thu Trang (22120002) chưa có kết quả.
- Bước:
  1. Khi phiên còn chạy, Hà gọi `PATCH /live-sessions/{id}/participants/{p}/link` với `accountId` của Lê Thu Trang.
  2. Kết thúc phiên; Huy gọi cùng yêu cầu.
  3. Hà ghép với Trần Minh (đã gắn).
  4. Hà ghép với sinh viên không thuộc lớp.
  5. Hà ghép với Lê Thu Trang; mở báo cáo phiên.
  6. Hà gọi lại với `accountId` = null (Bỏ qua).
- Kết quả mong đợi:
  1. 409 `LIVE_NOT_ENDED`.
  2. 403.
  3. 409 `STUDENT_ALREADY_LINKED`.
  4. 403 `NOT_IN_CLASS_ROSTER`.
  5. 200, `studentLink` = `MATCHED`, `studentId` 22120002, `manual` true; báo cáo có `denominator` = 30 và dòng gắn Lê Thu Trang.
  6. 200, trạng thái `IGNORED`, nhãn "Đã bỏ qua"; không gắn điểm cho ai.

## TC-LIV-035: Kết thúc phiên

- Đối chiếu: AC-02, BR-03, RB-05, RB-18, RB-20
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (các câu còn lại và câu cuối kết thúc phiên (T-06); sau khi kết thúc: không chuyển câu, không nhận đáp án mới, không vào phòng (RB-05, RB-06)); `apps/api/src/modules/live/live.service.spec.ts` (kết thúc phiên %s đúng một lần và phát session.ended; gọi kết thúc lặp trả phiên đã kết thúc và không phát thêm tín hiệu; không bắt đầu phiên đã %s (RB-05))
- Tiền điều kiện: hai phiên chế độ giáo viên: phiên 1 ở câu cuối, phiên 2 ở câu 1 (còn 2 câu).
- Bước:
  1. Phiên 1: Hà gọi `next-question` với `fromIndex` 3.
  2. Phiên 2: Hà gọi `POST /live-sessions/{id}/end` khi câu 1 còn giờ; một khách gửi đáp án câu 1 ngay sau đó.
  3. Hà gọi `end` lặp, `start`, `next-question`.
  4. Khách mới gọi `POST .../participants`.
- Kết quả mong đợi:
  1. 200, `status` = `ENDED`, `endedEarly` false.
  2. 200, `ENDED`, `endedAt` có giá trị, `endedEarly` true; đáp án đến sau thời điểm kết thúc nhận 409 `LIVE_ENDED`.
  3. `end` lặp: 200 trạng thái cũ, không phát tín hiệu mới; `start`: 409 `LIVE_ENDED`; `next-question`: 409 `LIVE_ENDED`.
  4. 409 `LIVE_ENDED`; phòng không mở lại.

## TC-LIV-036: Bảng xếp hạng chỉ có sau khi kết thúc

- Đối chiếu: AC-14, BR-GST-04, RB-16, RB-28
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (trước khi bắt đầu: chưa trả lời được, chưa có bảng xếp hạng (RB-16, RB-28)); `apps/api/src/modules/reports/reports.service.spec.ts` (phiên chưa ENDED thì LIVE_NOT_ENDED (RB-16, RB-28))
- Tiền điều kiện: phiên chế độ giáo viên có ba khách.
- Bước:
  1. Ở `WAITING` và `RUNNING`, Hà và khách gọi `GET /live-sessions/{id}/leaderboard`.
  2. Ở `RUNNING`, khách xem màn `/room/{id}`.
  3. Hà kết thúc phiên; cả hai gọi lại.
- Kết quả mong đợi:
  1. 409 `LIVE_NOT_ENDED` cho cả hai.
  2. Không có điểm, hạng; chỉ có câu hỏi và trạng thái đã gửi.
  3. 200; khách thấy "Hạng của bạn", "Điểm", "Câu đúng" và "Bảng xếp hạng top 10".

## TC-LIV-037: Đồng điểm đồng hạng 1, 1, 3

- Đối chiếu: AC-14, BR-11, RB-17, RB-28
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` (bảng xếp hạng: 100 điểm mỗi câu đúng, đồng điểm đồng hạng 1, 1, 3 (RB-17, RB-28, AC-14)); `apps/api/src/modules/reports/reports.service.spec.ts` (thời điểm vào, trả lời và hoàn tất khác nhau không phá hòa)
- Tiền điều kiện: quiz "Ôn tập C++ cơ bản"; ba khách "Minh Anh", "Minh Anh (2)", "Bảo Ngọc".
- Bước:
  1. "Minh Anh" trả lời 0, 1, 0, 0 (đúng câu 0, 1, 3); "Minh Anh (2)" trả lời 0, 1, 3, 2 (đúng câu 0, 1, 2), trả lời chậm hơn; "Bảo Ngọc" bỏ câu 0, trả lời 1, 0, 0.
  2. Kết thúc phiên; Hà gọi `GET /live-sessions/{id}/leaderboard`.
  3. "Bảo Ngọc" gọi bằng token của mình.
- Kết quả mong đợi:
  1. Mỗi lần gửi trả `ACCEPTED`.
  2. `total` = 3; "Minh Anh" hạng 1, 300 điểm; "Minh Anh (2)" hạng 1, 300 điểm; "Bảo Ngọc" hạng 3, 200 điểm; thời gian trả lời không phá hoà; không có ký tự "@" trong phản hồi; `me` = null.
  3. `me` = hạng 3, 200 điểm, `correctCount` 2.

## TC-LIV-038: Hơn 10 người: top 10 và hạng của tôi

- Đối chiếu: AC-14, BR-LIV-02, RB-29
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/reports/reports.service.spec.ts` (người chơi gửi X-Participant-Token thấy top 10 và dòng của mình dù ngoài top 10 (RB-29, AC-14); chủ phiên thấy toàn bộ bảng, me null (RB-29); chủ phiên không thấy email; giữ tên trùng và ẩn avatar khi bật cờ (RB-29, RB-42))
- Tiền điều kiện: phiên kết thúc có 12 khách với điểm khác nhau, hai khách cùng tên "Minh Anh"; Trần Minh vào bằng tài khoản.
- Bước:
  1. Khách xếp hạng 12 gọi `GET /live-sessions/{id}/leaderboard` và xem màn `/room/{id}`.
  2. Hà gọi cùng endpoint và xem màn host.
  3. Trần Minh gọi bằng Bearer (không gửi token người chơi).
- Kết quả mong đợi:
  1. `rows` có 10 dòng, `me` là dòng hạng 12, `total` = 12; màn hiện "Bạn xếp hạng 12 với {điểm} điểm, ngoài top 10."; mỗi dòng có nhân vật.
  2. 12 dòng, có "Minh Anh" và "Minh Anh (2)" tách riêng; không email.
  3. 200, `me` là dòng của Trần Minh; không có email `minh.tran@hcmus.edu.vn`.

## TC-LIV-039: Chặn người ngoài phiên xem bảng xếp hạng

- Đối chiếu: AC-14, RB-29, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/reports/reports.service.spec.ts` (không token, không đăng nhập: UNAUTHENTICATED; token sai hoặc người ngoài phiên: PARTICIPANT_NOT_FOUND (RB-29); người bị mời ra: PARTICIPANT_KICKED, không có trong bảng; token phiên khác không được thay bằng tài khoản hay tên trùng)
- Tiền điều kiện: phiên 1 đã kết thúc; khách của phiên 2; Huy không tham gia phiên 1.
- Bước:
  1. Gọi `GET /live-sessions/{phiên 1}/leaderboard` không token, không đăng nhập.
  2. Gọi bằng token của khách phiên 2.
  3. Huy gọi bằng Bearer.
  4. Người bị loại ở sảnh phiên 1 gọi bằng token của mình.
- Kết quả mong đợi:
  1. 401 `UNAUTHENTICATED`.
  2. 404 `PARTICIPANT_NOT_FOUND`.
  3. 404 `PARTICIPANT_NOT_FOUND`.
  4. 403 `PARTICIPANT_KICKED`; người bị loại không có dòng trong bảng.

## TC-LIV-040: Công tắc màn chiếu: nhân vật và bảng xếp hạng

- Đối chiếu: AC-16, RB-42
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (phần API đã có ở `apps/api/src/modules/reports/reports.service.spec.ts`: người chơi dùng token vẫn thấy nhân vật khi host bật ẩn (RB-42); và `apps/api/src/modules/live/live.service.spec.ts`: đổi hideAvatars ở trạng thái %s và phát tín hiệu (RB-42))
- Tiền điều kiện: phiên live mở của Hà có ba khách đã chọn nhân vật.
- Bước:
  1. Ở sảnh `/host/{id}`, bỏ chọn "Hiện nhân vật trên màn chiếu".
  2. Mở màn host ở tab thứ hai.
  3. Chạy phiên tới khi kết thúc; bỏ chọn "Hiện bảng xếp hạng trên màn chiếu"; tải lại trang host.
  4. Khách mở màn kết quả; Hà bấm "Xem báo cáo".
  5. Chọn lại cả hai công tắc.
- Kết quả mong đợi:
  1. Sảnh host không còn nhân vật, chỉ có tên; điện thoại khách vẫn thấy nhân vật của mình; dữ liệu nhân vật không đổi.
  2. Tab thứ hai cũng ẩn nhân vật (cờ lưu ở máy chủ).
  3. Màn host hiện "Bảng xếp hạng đang ẩn trên màn chiếu. Bạn vẫn xem đầy đủ trong báo cáo."; sau khi tải lại vẫn ẩn trên trình duyệt này.
  4. Khách vẫn thấy bảng xếp hạng và hạng mình kèm nhân vật; báo cáo đủ mọi người.
  5. Nhân vật và bảng xếp hạng hiện lại.

## TC-LIV-041: Kết quả cá nhân của người chơi sau live

- Đối chiếu: BR-GST-04, RB-16, RB-103
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (unit đang là `it.todo` ở `apps/api/src/modules/live/live.service.spec.ts`, describe "LiveService.getMyResult kết quả từng câu sau khi kết thúc (RB-16, RB-103)")
- Tiền điều kiện: quiz có giải thích ở câu 1; phiên có khách "Bảo Ngọc" bỏ câu 0, đúng câu 1, sai câu 2.
- Bước:
  1. Khi phiên còn chạy, "Bảo Ngọc" gọi `GET /live-sessions/{id}/participants/me/result`.
  2. Hà kết thúc phiên; "Bảo Ngọc" gọi lại.
  3. Dùng token của phiên khác gọi endpoint này.
- Kết quả mong đợi:
  1. 409 `LIVE_NOT_ENDED` "Kết quả chỉ có sau khi phiên kết thúc.", không có đáp án hay giải thích.
  2. 200; câu 0 chưa trả lời, câu 1 đúng, câu 2 sai; mỗi câu có đáp án đúng và giải thích (null nếu không có); `score`, `correctCount` khớp dòng của "Bảo Ngọc" trong bảng xếp hạng.
  3. 404 `PARTICIPANT_NOT_FOUND`.
- Ghi chú: code hiện chưa làm `getMyResult` (TODO SCRUM-248), endpoint trả lỗi chưa triển khai; người chơi chỉ có điểm và hạng qua bảng xếp hạng.

## TC-LIV-042: Mở báo cáo phiên sau khi kết thúc

- Đối chiếu: AC-02, BR-TEA-08, RB-18, RB-19
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/reports/reports.service.spec.ts` (phiên chưa ENDED thì LIVE_NOT_ENDED (BR-TEA-08); chặn người không phải chủ phiên (NOT_OWNER, RB-19); kết thúc sớm vẫn chia cho tổng số câu bản chụp; sai và trống tách riêng (RB-18); báo cáo có advanceMode của phiên (BR-TEA-08)); qua HTTP có ở `apps/api-e2e/src/access/cross-access.spec.ts` (chủ phiên đọc được phiên và báo cáo (đối chứng))
- Tiền điều kiện: phiên 4 câu kết thúc sớm sau câu 2, ba khách.
- Bước:
  1. Khi phiên còn chạy, Hà gọi `GET /live-sessions/{id}/report`.
  2. Kết thúc phiên; ở màn host bấm "Xem báo cáo".
  3. Huy gọi `GET /live-sessions/{id}/report`.
- Kết quả mong đợi:
  1. 409 `LIVE_NOT_ENDED`.
  2. Báo cáo có từng người, từng câu, chế độ "Chủ phiên chuyển câu"; người đúng 2 câu có độ chính xác 50% (chia cho 4 câu); câu 3, 4 tính chưa trả lời, tách riêng với sai.
  3. 403 `NOT_OWNER`.

## TC-LIV-043: Phân quyền điều khiển phiên

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (giảng viên B không điều khiển hay xem báo cáo phiên của A); `apps/api/src/modules/live/live.gateway.spec.ts` (session.started, question.opened tới cả phòng; người ở phiên khác không nhận (RB-19))
- Liên quan: TC-NFR-002 (phân quyền điều khiển phiên)
- Tiền điều kiện: phiên của Hà ở `WAITING` có một khách; phiên khác đang chạy.
- Bước:
  1. Huy gọi `GET /live-sessions/{id}`, `PATCH /live-sessions/{id}`, `POST .../start`, `POST .../next-question`, `POST .../end`, `GET .../participants`, `DELETE .../participants/{participantId}`.
  2. Hà gọi `GET /live-sessions/{UUID không tồn tại}`.
  3. Huy mở `/host/{id}` trên web.
  4. Khách của phiên khác kết nối socket rồi Hà bắt đầu phiên này.
- Kết quả mong đợi:
  1. Mọi yêu cầu 403 `NOT_OWNER`; phiên không đổi trạng thái.
  2. 404 `LIVE_NOT_FOUND`.
  3. Màn hiện "Bạn không có quyền điều khiển phòng này".
  4. Khách phiên khác không nhận tín hiệu nào của phiên này.

## TC-LIV-044: Nhật ký thao tác của phiên live

- Đối chiếu: AC-25, RB-69, NFR-07
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e (unit chỉ kiểm tổ chức gắn với nhật ký ở `apps/api/src/modules/live/live.service.spec.ts`: lấy org của lớp trong session, độc lập tổ chức đang chọn của host)
- Tiền điều kiện: Hà tạo một live lớp, có khách "Tên Không Hợp" và "Bảo Ngọc".
- Bước:
  1. Hà loại "Tên Không Hợp", bắt đầu, chuyển một câu, kết thúc phiên.
  2. Tạo một phiên tự động và để cả phòng làm xong.
  3. Truy vấn bảng nhật ký thao tác theo `target_id` là id phiên và id người bị loại; quản trị nền tảng mở trang nhật ký ở apps/admin.
- Kết quả mong đợi:
  1. Có dòng `live.create`, `live.participant_kick`, `live.start`, `live.end` với chủ thể là Hà, tổ chức của lớp, thời điểm.
  2. Có dòng `live.end` do hệ thống (chủ thể trống) khi phiên tự kết thúc.
  3. Không dòng nào chứa email, tên hiển thị, đáp án hay token.

## TC-LIV-045: Trợ năng màn người tham gia

- Đối chiếu: NFR-05, BR-GST-02
- Ưu tiên: P2
- Loại: Trợ năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: điện thoại hoặc trình duyệt đặt bề ngang 360px; bật VoiceOver hoặc NVDA; phiên 30 giây mỗi câu.
- Bước:
  1. Từ `/join`, chỉ dùng bàn phím: nhập PIN, tên, chọn nhân vật, vào phòng.
  2. Trả lời một câu trắc nghiệm, một câu sắp xếp thứ tự bằng bàn phím.
  3. Để câu tiếp theo trôi tới 10 giây cuối và hết giờ.
  4. Gửi đáp án khi đang mất mạng.
- Kết quả mong đợi:
  1. Mọi ô và nút có nhãn đọc được ("Mã PIN", "Tên hiển thị", "Tên ngẫu nhiên: điền một tên an toàn vào ô tên"); không cuộn ngang ở 360px.
  2. Chọn và gửi được bằng Tab, Enter; câu sắp xếp đọc "{mục} ở vị trí {n} / {tổng}.".
  3. Trình đọc màn hình báo "Còn 10 giây." và "Hết giờ, đã khóa nhận đáp án"; trạng thái khoá có chữ, không chỉ đổi màu.
  4. Hiện "Chưa xác nhận được đáp án. Hãy kết nối lại để kiểm tra trước khi gửi tiếp." bằng chữ.

## TC-LIV-046: Chơi live với đủ 8 dạng câu

- Đối chiếu: AC-19, BR-02, RB-02a, RB-02b, RB-02c, RB-02d, RB-02e, RB-02f, RB-02g, RB-02h
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (chấm từng dạng đã có unit ở `apps/api/src/modules/live`)
- Tiền điều kiện: Hà có quiz đã xuất bản "CSC10004 · Đủ dạng câu" gồm 8 câu theo thứ tự: trắc nghiệm một đáp án, nhiều đáp án (đúng A và C), Đúng/Sai, điền (đáp án "Hà Nội", bỏ dấu, không phân biệt hoa thường), sắp xếp 4 mục, ghép cặp 3 cặp, khảo sát 3 lựa chọn, trả lời mở. Phiên live mở, chế độ giáo viên, hai khách "Minh" và "Trang".
- Bước:
  1. Lần lượt mở 8 câu. Ở mỗi câu Minh gửi đáp án đúng, Trang gửi đáp án sai: nhiều đáp án chỉ chọn A; điền "ha noi" (Minh) và "Hải Phòng" (Trang); sắp xếp và ghép cặp đổi chỗ đúng một vị trí (Trang).
  2. Kiểm phản hồi `GET .../participants/me` khi câu đang mở và sau khi câu khoá.
  3. Kết thúc phiên, xem bảng xếp hạng và báo cáo.
- Kết quả mong đợi:
  1. Mọi lần gửi trả 200; câu đang mở không lộ đúng sai.
  2. Sau khi khoá: Minh đúng ở 6 câu chấm điểm, Trang sai cả 6; "ha noi" khớp "Hà Nội"; chọn thiếu một đáp án đúng là sai; sắp xếp, ghép cặp sai một vị trí là sai. Vế phải của ghép cặp và thứ tự sắp xếp hiện giống nhau với hai khách (RB-17a).
  3. Tổng số câu tính điểm là 6, khảo sát và trả lời mở không vào điểm hay độ chính xác.

## TC-LIV-047: Khảo sát và trả lời mở trong live: không chấm, xem được câu trả lời

- Đối chiếu: AC-19, RB-17a, RB-02g, RB-02h
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: phiên live như TC-LIV-046, ba khách đã trả lời câu khảo sát (2 chọn lựa chọn 1, 1 chọn lựa chọn 2) và câu trả lời mở ("Con trỏ", "Tham chiếu", để trống).
- Bước:
  1. Hà mở màn host ở câu khảo sát và câu trả lời mở sau khi câu khoá.
  2. Kết thúc phiên, Hà mở báo cáo, xem hai câu này.
  3. Khách xem kết quả cá nhân.
- Kết quả mong đợi:
  1. Màn host hiện tỷ lệ chọn 2/3 và 1/3 ở khảo sát; danh sách hai câu trả lời mở, không có nhãn đúng sai.
  2. Báo cáo hiện tỷ lệ chọn và danh sách câu trả lời mở; độ chính xác của phiên không tính hai câu này.
  3. Kết quả cá nhân ghi hai câu là "Không chấm", không cộng điểm.

## TC-LIV-048: Thêm đáp án chấp nhận cho live đã kết thúc

- Đối chiếu: AC-43, BR-25, RB-104
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (phần live của thao tác này còn TODO ở backend; viết test khi code xong)
- Tiền điều kiện: quiz có câu điền đáp án "Hà Nội" (bỏ dấu, không phân biệt hoa thường). Phiên A đã kết thúc, ba khách trả lời "Thủ đô Hà Nội" bị chấm sai. Phiên B cùng quiz đang chạy.
- Bước:
  1. Hà thêm đáp án "Thủ đô Hà Nội" cho câu điền của phiên A.
  2. Hà thêm "ha noi" cho cùng câu của phiên A.
  3. Hà thêm đáp án cho phiên B (chưa kết thúc) và cho một câu trắc nghiệm của phiên A.
  4. Mở quiz gốc.
- Kết quả mong đợi:
  1. 200; ba khách được tính đúng, điểm, bảng xếp hạng và báo cáo phiên A cập nhật.
  2. Bị từ chối vì trùng đáp án đã có theo cách so của câu.
  3. Cả hai bị từ chối, dữ liệu không đổi.
  4. Quiz gốc vẫn một đáp án "Hà Nội"; không có thao tác xoá đáp án.

## TC-LIV-049: Báo cáo live: thống kê từng câu, trung bình, CSV, chế độ chuyển câu

- Đối chiếu: BR-TEA-08, AC-07
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (khung báo cáo đã có unit ở `apps/api/src/modules/reports`)
- Tiền điều kiện: phiên live chế độ tự động của Hà đã kết thúc với quiz "Ôn tập C++ cơ bản", ba khách: Minh đúng 4/4, Trang đúng 2/4, Chi không trả lời câu 4.
- Bước:
  1. Hà mở báo cáo phiên và danh sách hoạt động.
  2. Xem thống kê từng câu.
  3. Tải CSV.
  4. Huy (giảng viên khác) gọi API báo cáo của phiên này.
- Kết quả mong đợi:
  1. Báo cáo và danh sách hoạt động ghi chế độ "Tự động chuyển câu"; điểm trung bình đúng theo ba người.
  2. Mỗi câu có số đúng, sai, chưa trả lời và tỷ lệ từng lựa chọn khớp dữ liệu.
  3. CSV có một dòng mỗi người, mở bằng Excel không lỗi dấu tiếng Việt, số liệu khớp màn hình.
  4. 403 hoặc 404, không lộ dữ liệu.

## TC-LIV-050: Đổi chủ đề phòng ở sảnh chờ, người tham gia thấy cùng chủ đề

- Đối chiếu: AC-74, BR-45, RB-139
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/live-flow.spec.ts` ("Hà đổi chủ đề phòng: người tham gia nhận cùng chủ đề; mã lạ, người khác bị chặn", "Hà bắt đầu: mở câu 0, đóng cửa phòng"); `apps/api/src/modules/live/live.service.spec.ts` (update); `apps/api/src/modules/live/live.gateway.spec.ts` (signalRooms); `apps/web-e2e/src/live-theme.spec.ts`
- Tiền điều kiện: Hà vừa mở phòng live, phòng còn CHỜ, có khách Minh Anh trong phòng.
- Bước:
  1. Hà và Minh Anh đọc trạng thái phòng.
  2. Hà gọi `PATCH /live-sessions/{id}` với `themeChoice` là `DEEP_SEA`.
  3. Hà gửi một mã không có trong danh sách; Minh (giảng viên khác) đổi chủ đề phòng của Hà.
  4. Hà bắt đầu phiên rồi đổi chủ đề.
- Kết quả mong đợi:
  1. `themeChoice` là `AUTO`; `theme` của hai người giống nhau.
  2. 200, `theme` là `DEEP_SEA` ở cả hai người; cả phòng nhận tín hiệu `session.theme_changed`.
  3. 400 `VALIDATION_FAILED`; 403 hoặc 404. Chủ đề vẫn là `DEEP_SEA`.
  4. 409 `LIVE_ALREADY_STARTED`.

## TC-LIV-051: Chủ đề tự động theo mùa và ngày lễ, chốt lúc bắt đầu

- Đối chiếu: AC-75, RB-140
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.theme.spec.ts`
- Tiền điều kiện: phiên để `themeChoice` là `AUTO`.
- Bước:
  1. Tính chủ đề ở ngày trước, ngày đầu, ngày cuối và ngày sau của từng dịp lễ, theo giờ Việt Nam.
  2. Tính chủ đề ở ngày có hai dịp trùng nhau: 28/4/2034, 29/4/2034.
  3. Tính chủ đề ở ngày thường và ở năm chưa có trong bảng âm lịch.
  4. Bắt đầu phiên lúc 23:50 ngày cuối của dịp Năm mới, xem lại sau nửa đêm.
- Kết quả mong đợi:
  1. Đúng bảng ngày ở BRD mục 7.11.
  2. Giỗ Tổ Hùng Vương, rồi Mừng đại lễ: dịp bắt đầu trước giữ tới khi hết.
  3. Chủ đề của mùa; lễ dương lịch vẫn áp dụng.
  4. Vẫn là Năm mới.

## TC-LIV-052: Màu và icon nền của từng chủ đề

- Đối chiếu: AC-76, RB-141, NFR-05
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Unit
- Tự động: Đã có: `libs/shared/ui/src/liveThemes.test.ts` (tương phản, màu đáp án); `apps/web/src/lib/liveTheme/liveTheme.test.tsx` (đủ màu, icon, tên; hộp chọn). Kiểm bằng mắt phần thanh thời gian và giảm chuyển động.
- Tiền điều kiện: Hà mở phòng live quiz "Ôn tập C++ cơ bản", Minh Anh vào phòng bằng điện thoại 360px.
- Bước:
  1. Hà đổi lần lượt từng chủ đề trong hộp chọn, xem sảnh chờ ở hai màn.
  2. Bắt đầu phiên, xem màn câu hỏi của Hà và của Minh Anh, theo dõi thanh thời gian hết một câu.
  3. Bật giảm chuyển động trên thiết bị rồi tải lại.
- Kết quả mong đợi:
  1. Nền, thẻ, chữ và icon đổi theo chủ đề; chữ đạt 4,5:1; icon nền không chặn thao tác.
  2. Bốn màu đáp án A–D như nhau ở mọi chủ đề; thanh thời gian chạy đều.
  3. Icon nền vẫn hiện và đứng yên.

## Ngoài phạm vi

- Thêm đáp án chấp nhận cho live đã kết thúc (AC-43): xem TC-LIV-048; phần bài tự làm ở TC-ASG-031 đến TC-ASG-034.
- Báo cáo live: xem TC-LIV-049. Báo cáo bài tự làm ở mô-đun Bài tự làm.
- Bảng điểm lớp và "Điểm của tôi" lấy kết quả live lớp đã gắn (AC-22 phần bảng điểm, RB-60): mô-đun Bảng điểm.
- Giải thích đáp án trong kết quả bài tự làm và trang tự chơi (AC-42 ngoài phần live): mô-đun Bài tự làm và Quiz công khai.
- Đủ 8 dạng câu khi chơi live, khảo sát và trả lời mở (AC-19): xem TC-LIV-046, TC-LIV-047; soạn 8 dạng ở TC-QZ-014.
- Đo tải 9 phòng × 112 người, p95 thấy câu mới và gửi đáp án (AC-39 phần đo, NFR-01, NFR-17): mô-đun Phi chức năng.
- Lỗi gửi vào công cụ theo dõi và nhật ký của mời thành viên, xuất bản, đóng bài, xoá tài khoản (AC-25 ngoài phần live, NFR-11): mô-đun Phi chức năng và Tổ chức.
- Chặn xoá tài khoản khi đang chủ trì live chưa kết thúc (RB-65): mô-đun Tài khoản.
- Đổi ngôn ngữ và giao diện cho màn live (AC-37, RB-96, RB-97): mô-đun Ngôn ngữ và giao diện.
- Tài khoản quản trị tổ chức mở trang soạn quiz hay tổ chức live nhận trang không có quyền (AC-17, RB-43): mô-đun Tổ chức và phân quyền.
- Trò chơi qua PIN, trò chơi lớp học, phòng thi, đồng hồ phòng thi, bài kiểm tra giấy, AI chấm tự luận, app di động (v1.1, mục 7.7, AC-20, AC-26 đến AC-34).
