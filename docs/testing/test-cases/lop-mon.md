# Test case: Lớp, môn và bảng điểm

Mô-đun gồm: tạo lớp, đổi tên, lưu trữ và mở lại lớp; mã lớp, đổi mã, mã QR; vào lớp bằng mã; roster; thêm một sinh viên; nhập danh sách từ tệp; kích hoạt tài khoản sinh viên do giảng viên nhập; loại khỏi lớp; môn học theo học kỳ và kho quiz của môn; bảng điểm lớp, tỷ lệ hoàn tất theo roster, Điểm của tôi; công cụ Chọn người, chia nhóm. Tài khoản mẫu (seed `apps/api/prisma/seed.ts`): giảng viên HCMUS `ha.nt@hcmus.edu.vn` (Nguyễn Thu Hà) và `huy.pq@hcmus.edu.vn` (Phạm Quang Huy); quản trị tổ chức `vinh.lq@hcmus.edu.vn` (Lê Quang Vinh); giảng viên Trung tâm Tin học `yen.lh@csc.hcmus.edu.vn` (Lương Hải Yến); người học HCMUS `minh.tran@hcmus.edu.vn` (Trần Minh), `trang.lt@hcmus.edu.vn` (Lê Thu Trang), `learner01@hcmus.edu.vn` đến `learner25@hcmus.edu.vn`; người học ngoài lớp `outside@hcmus.edu.vn` (Nguyễn Minh Anh); tài khoản ngoài tổ chức `canhan@hcmus.edu.vn` (Trịnh Bảo Châu); quản trị nền tảng `vanhanh@hcmus.edu.vn`. Dữ liệu cần có: lớp "CSC10004 · Nhóm 2" của Hà (mã `K7M2QX`, 30 người học: Minh, Trang, Linh, Mạnh, Chi và learner01 đến learner25) có bài "Bài kiểm tra CSC10004 · 10 câu" đang mở, 20 lượt đã nộp; lớp "CSC10001 · Nhóm 1" của Huy (mã `M4R7TX`, 10 người học) có bài 5 câu đã đóng. Supabase Auth phải được cấu hình cho các ca tạo tài khoản sinh viên mới. Chạy ca có ghi dữ liệu trên Postgres e2e tạm (`apps/api-e2e`) hoặc Postgres Docker, không chạy trên Supabase dev dùng chung khi chưa hỏi nhóm.

## Tóm tắt

| Mã         | Tên                                                                         | Đối chiếu                                        | Ưu tiên | Mức      | Tự động  |
| ---------- | --------------------------------------------------------------------------- | ------------------------------------------------ | ------- | -------- | -------- |
| TC-CLS-001 | Tạo lớp sinh mã tham gia                                                    | BR-09, BR-CLS-01, RB-21                          | P1      | Unit     | Đã có    |
| TC-CLS-002 | Tên lớp rỗng hoặc quá dài bị từ chối                                        | BR-CLS-01                                        | P3      | API e2e  | Ứng viên |
| TC-CLS-003 | Ai cũng tạo được lớp, trừ tài khoản quản trị tổ chức                        | AC-17, AC-18, RB-43, RB-46                       | P1      | API e2e  | Đã có    |
| TC-CLS-004 | Đổi tên lớp                                                                 | BR-CLS-01                                        | P2      | Unit     | Đã có    |
| TC-CLS-005 | Lưu trữ lớp, lưu trữ lặp, không nhận người mới                              | BR-CLS-01, RB-21, RB-24                          | P1      | Unit     | Đã có    |
| TC-CLS-006 | Lớp lưu trữ giữ lịch sử, chặn thay đổi; mở lại thì nhận lại                 | AC-12, RB-24, BR-CLS-01                          | P1      | API e2e  | Ứng viên |
| TC-CLS-007 | Mở lại lớp đã lưu trữ                                                       | BR-CLS-01, RB-24, RB-69                          | P2      | Unit     | Đã có    |
| TC-CLS-008 | Đổi mã lớp, mã cũ bị chặn                                                   | AC-11, BR-CLS-02, RB-21                          | P1      | Unit     | Đã có    |
| TC-CLS-009 | Tra cứu và nhập mã: chuẩn hóa, mã sai, không lộ dữ liệu                     | RB-19, RB-21, NFR-02                             | P1      | Unit     | Đã có    |
| TC-CLS-010 | Giới hạn dò mã lớp                                                          | RB-70, NFR-10                                    | P2      | API e2e  | Ứng viên |
| TC-CLS-011 | Chiếu mã QR, link vào lớp điền sẵn mã                                       | BR-CLS-02, BR-LRN-02                             | P2      | Web e2e  | Ứng viên |
| TC-CLS-012 | Người học vào lớp bằng mã, không thấy roster                                | AC-11, BR-CLS-02, BR-CLS-05                      | P1      | Web e2e  | Ứng viên |
| TC-CLS-013 | Vào lớp lặp không tạo trùng                                                 | AC-11, RB-21                                     | P1      | Unit     | Đã có    |
| TC-CLS-014 | Hai yêu cầu vào lớp cùng lúc                                                | RB-21, NFR-03                                    | P2      | API e2e  | Ứng viên |
| TC-CLS-015 | Ngoài tổ chức, giảng viên nhập mã đều vào được; chủ lớp, quản trị thì không | AC-11, RB-43, RB-46                              | P1      | API e2e  | Đã có    |
| TC-CLS-016 | Giảng viên khác, người học không đọc hay sửa lớp và roster                  | AC-11, RB-19, BR-CLS-05, NFR-02                  | P1      | API e2e  | Đã có    |
| TC-CLS-017 | Thêm một sinh viên chưa có tài khoản                                        | AC-46, BR-27, RB-56, RB-106                      | P1      | API e2e  | Ứng viên |
| TC-CLS-018 | Thêm một sinh viên đã có tài khoản                                          | AC-46, RB-95, RB-106                             | P2      | API e2e  | Ứng viên |
| TC-CLS-019 | Từ chối thêm sinh viên sai hoặc trùng                                       | AC-46, RB-106                                    | P1      | API e2e  | Ứng viên |
| TC-CLS-020 | Thêm lại người đã bị loại, bài đã giao không đổi                            | RB-106, RB-23                                    | P2      | API e2e  | Ứng viên |
| TC-CLS-021 | Xem trước nhập danh sách báo lỗi từng dòng                                  | BR-TEA-12, RB-56                                 | P2      | Unit     | Đã có    |
| TC-CLS-022 | MSSV không đủ 8 chữ số trong tệp bị báo lỗi                                 | RB-56, BR-TEA-12                                 | P1      | API e2e  | Ứng viên |
| TC-CLS-023 | Nhập lại cùng tệp không tạo trùng                                           | AC-21, RB-21, RB-56                              | P1      | Unit     | Đã có    |
| TC-CLS-024 | Tệp sai định dạng, quá 500 dòng, tệp .xlsx                                  | BR-TEA-12                                        | P2      | Web e2e  | Ứng viên |
| TC-CLS-025 | Kịch bản môn CSC10004, hai lớp, nhập 100 sinh viên, kích hoạt               | AC-21, BR-TEA-11, BR-TEA-12, RB-54, RB-56, RB-57 | P1      | API e2e  | Ứng viên |
| TC-CLS-026 | Email kích hoạt thật của Supabase, vào thẳng lớp                            | AC-35, RB-57, RB-62, RB-95                       | P1      | Kiểm tay | Kiểm tay |
| TC-CLS-027 | Gửi lại email kích hoạt một người, mọi người                                | BR-TEA-12, RB-57                                 | P2      | Unit     | Đã có    |
| TC-CLS-028 | Giới hạn gửi lại kích hoạt 5 lần mỗi giờ mỗi người                          | RB-57, RB-70                                     | P2      | API e2e  | Ứng viên |
| TC-CLS-029 | Loại sinh viên khỏi lớp                                                     | BR-TEA-12, BR-CLS-02, RB-23, RB-69               | P1      | Unit     | Đã có    |
| TC-CLS-030 | Đổi roster sau khi giao không sửa bài cũ                                    | AC-12, RB-23                                     | P1      | API e2e  | Ứng viên |
| TC-CLS-031 | Tỷ lệ hoàn tất 66,67% với lớp 30 người                                      | AC-12, RB-30, BR-CLS-04                          | P1      | API e2e  | Ứng viên |
| TC-CLS-032 | Bảng điểm giữ dòng "Đã rời lớp"                                             | AC-36, RB-60                                     | P1      | Unit     | Đã có    |
| TC-CLS-033 | Tạo môn học, mã môn trùng                                                   | BR-TEA-11, RB-54                                 | P2      | Unit     | Đã có    |
| TC-CLS-034 | Đầu vào môn, học kỳ, năm học sai; mã môn trùng của giảng viên khác          | RB-54, RB-55                                     | P3      | API e2e  | Ứng viên |
| TC-CLS-035 | Lớp của môn theo học kỳ, chép form live, xếp lớp chưa phân loại             | BR-TEA-11, RB-54, RB-55                          | P2      | Unit     | Đã có    |
| TC-CLS-036 | Kho quiz của môn                                                            | BR-TEA-11, RB-55                                 | P2      | Unit     | Đã có    |
| TC-CLS-037 | Lưu trữ môn không xoá lớp hay quiz                                          | RB-54                                            | P2      | Unit     | Đã có    |
| TC-CLS-038 | Phân quyền môn học                                                          | AC-21, RB-19, RB-46                              | P1      | Unit     | Đã có    |
| TC-CLS-039 | Bảng điểm tính đúng thang 10 và trung bình                                  | BR-TEA-13, RB-60, RB-17a                         | P1      | Unit     | Đã có    |
| TC-CLS-040 | Phân quyền bảng điểm và tệp Excel                                           | BR-TEA-13, RB-19, RB-46, NFR-02                  | P1      | Unit     | Đã có    |
| TC-CLS-041 | Xuất Excel bảng điểm                                                        | AC-22, BR-TEA-13                                 | P2      | Unit     | Đã có    |
| TC-CLS-042 | Bảng điểm khớp kết quả từng hoạt động đã công bố                            | AC-22, BR-TEA-13, RB-60                          | P1      | API e2e  | Ứng viên |
| TC-CLS-043 | Điểm của tôi                                                                | AC-22, BR-LRN-09, RB-60                          | P1      | Unit     | Đã có    |
| TC-CLS-044 | Người học không xem được điểm người khác                                    | AC-22, BR-LRN-09, RB-19, NFR-02                  | P1      | API e2e  | Ứng viên |
| TC-CLS-045 | Chọn người không lặp, chia nhóm đều                                         | AC-34, BR-TEA-23, RB-94                          | P3      | Unit     | Đã có    |
| TC-CLS-046 | Màn Chọn người, chia nhóm trên web                                          | BR-TEA-23, RB-94, NFR-05                         | P3      | Web e2e  | Ứng viên |
| TC-CLS-047 | Nhật ký thao tác của lớp                                                    | RB-69, NFR-07                                    | P2      | API e2e  | Ứng viên |
| TC-CLS-048 | Trang lớp và bảng điểm ở màn hẹp, bằng bàn phím                             | NFR-05                                           | P3      | Kiểm tay | Kiểm tay |
| TC-CLS-049 | Gói Miễn phí: chặn tính năng Pro, lớp thứ 4 và người học vượt hạn mức       | AC-60, AC-61, RB-125, RB-134                     | P1      | API e2e  | Đã có    |
| TC-CLS-050 | Gán Cá nhân Pro, rồi Pro hết hạn quá 7 ngày                                 | AC-61, RB-125, RB-126                            | P1      | API e2e  | Đã có    |

## TC-CLS-001: Tạo lớp sinh mã tham gia

- Đối chiếu: BR-09, BR-CLS-01, RB-21
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (create › "tạo lớp trong activeOrgId, chủ lớp là người gọi (BR-09)"; create › "sinh lại mã khi trùng, tối đa 5 lần (RB-21)"; newClassCode › "sinh đúng 6 ký tự, chỉ trong ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (RB-21)")
- Tiền điều kiện: đăng nhập `ha.nt@hcmus.edu.vn`, tổ chức đang làm việc là HCMUS.
- Bước:
  1. Mở `/groups`, bấm "Tạo nhóm".
  2. Giữ loại Lớp học, nhập Tên nhóm "CSC10004 · Nhóm 3", bấm "Tạo nhóm" (gọi `POST /api/v1/classes` với `{ "name": "CSC10004 · Nhóm 3", "kind": "CLASS" }`).
  3. Xem trang chi tiết lớp vừa mở, rồi quay lại `/groups`.
- Kết quả mong đợi:
  - API trả `201` với chi tiết lớp; chủ lớp là Hà, tổ chức là HCMUS.
  - Mã tham gia gồm đúng 6 ký tự trong bảng `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (không có 0, O, 1, I).
  - Toast "Đã tạo nhóm"; nhóm hiện ở phần Bạn quản lý với 0 thành viên.
  - Nhật ký có dòng `class.create`.

## TC-CLS-002: Tên lớp rỗng hoặc quá dài bị từ chối

- Đối chiếu: BR-CLS-01
- Ưu tiên: P3
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: đăng nhập `ha.nt@hcmus.edu.vn`.
- Bước:
  1. `POST /api/v1/classes` với `{ "name": "   " }`.
  2. `POST /api/v1/classes` với tên 81 ký tự.
  3. `POST /api/v1/classes` với `{ "name": "  CSC10004 · Nhóm 4  " }`.
  4. Trên web, mở hộp "Tạo lớp", để trống Tên lớp và xác nhận.
- Kết quả mong đợi:
  - Bước 1: `400 VALIDATION_FAILED`, lỗi trường `name` "Nhập tên lớp.".
  - Bước 2: `400 VALIDATION_FAILED`, "Tên lớp tối đa 80 ký tự.".
  - Bước 3: `201`, tên lưu là "CSC10004 · Nhóm 4" (đã bỏ khoảng trắng hai đầu).
  - Bước 4: dưới ô hiện "Nhập tên lớp, ví dụ CSC10004 · Nhóm 2.", không có yêu cầu nào gửi lên máy chủ.

## TC-CLS-003: Ai cũng tạo được lớp, trừ tài khoản quản trị tổ chức

- Đối chiếu: AC-17, AC-18, RB-43, RB-46
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` ("tài khoản quản trị không soạn quiz, không mở lớp"); `apps/api/src/modules/classes/classes.service.spec.ts` (create › "tài khoản ngoài tổ chức tạo lớp được; tài khoản quản trị thì không (RB-43, RB-46)"); `apps/api-e2e/src/classes/personal-class.spec.ts` ("người ngoài tổ chức tạo lớp đầu tiên"); `apps/web/src/screens/common/ForbiddenPage.test.tsx` ("Người học trong tổ chức mở /teacher/classes: báo cần vai trò Giảng viên, không báo \"chỉ có trong tổ chức\""; "Tài khoản chưa thuộc tổ chức nào mở /teacher/classes: vẫn báo trang chỉ có trong tổ chức")
- Tiền điều kiện: tài khoản `vinh.lq@hcmus.edu.vn`, `canhan@hcmus.edu.vn`, `minh.tran@hcmus.edu.vn`.
- Bước:
  1. Với từng tài khoản, gọi `GET /api/v1/classes` và `POST /api/v1/classes` với `{ "name": "CSC10004 · Nhóm 9", "kind": "CLASS" }`.
  2. Đăng nhập web bằng `canhan@hcmus.edu.vn`, xem đầu trang, rồi mở thẳng `/teacher/classes`.
  3. Đăng nhập web bằng `minh.tran@hcmus.edu.vn`, mở `/teacher/classes`.
- Kết quả mong đợi:
  - Bước 1: Vinh nhận `403 REGULAR_ACCOUNT_ONLY`, không có lớp nào được tạo. Tài khoản cá nhân và Minh nhận `200` rồi `201`; lớp có `kind: "CLASS"`, `orgName: null`.
  - Bước 2, 3: đầu trang có tab Nhóm; địa chỉ cũ chuyển về `/groups` và hiện nhóm của người đó.
  - Trang quản trị `vinh.lq@hcmus.edu.vn` không có lối vào lớp.

## TC-CLS-004: Đổi tên lớp

- Đối chiếu: BR-CLS-01
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/web/src/screens/teacher/ClassDetail.manage.test.tsx` ("đổi tên lớp qua hộp thoại, tiêu đề và thanh bên cập nhật"; "tên trống thì báo ngay dưới ô, không gọi máy chủ"); `apps/api/src/modules/classes/classes.service.spec.ts` (rename, archive › "đổi tên lớp lưu trữ thì CLASS_ARCHIVED")
- Tiền điều kiện: đăng nhập `ha.nt@hcmus.edu.vn`, lớp "CSC10004 · Nhóm 2" đang hoạt động; một lớp khác của Hà đã lưu trữ.
- Bước:
  1. Mở `/teacher/classes/{id lớp Nhóm 2}`, bấm "Đổi tên lớp".
  2. Nhập "CSC10004 · Nhóm 2 (Sáng thứ Ba)", bấm "Lưu tên".
  3. Mở lại hộp, xoá hết tên, bấm "Lưu tên".
  4. Gọi `PATCH /api/v1/classes/{id lớp đã lưu trữ}` với `{ "name": "Tên mới" }`.
- Kết quả mong đợi:
  - Bước 2: `PATCH` trả `200`; toast "Đã đổi tên lớp"; tiêu đề trang và thanh bên hiện tên mới; mã tham gia, roster và hoạt động giữ nguyên.
  - Bước 3: dưới ô hiện "Nhập tên lớp, ví dụ CSC10004 · Nhóm 2.", không gọi máy chủ.
  - Bước 4: `409 CLASS_ARCHIVED`, tên không đổi.
- Ghi chú: code hiện chỉ sửa được tên (`UpdateClassDto` chỉ có `name`); BR-CLS-01 có sửa mô tả lớp nhưng lớp chưa có trường mô tả.

## TC-CLS-005: Lưu trữ lớp, lưu trữ lặp, không nhận người mới

- Đối chiếu: BR-CLS-01, RB-21, RB-24
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (rename, archive › "lưu trữ ghi archivedAt theo giờ máy chủ"; "lưu trữ lớp đã lưu trữ thì CLASS_ARCHIVED"; lookupByCode › "lớp lưu trữ trả CLASS_ARCHIVED"; enroll › "lớp lưu trữ thì CLASS_ARCHIVED (RB-21)")
- Tiền điều kiện: Hà có lớp "CSC10004 · Nhóm 3" đang hoạt động, mã đã biết; `outside@hcmus.edu.vn` chưa ở lớp này.
- Bước:
  1. Trên chi tiết lớp bấm "Lưu trữ lớp", xác nhận ở hộp "Lưu trữ lớp?" (gọi `POST /api/v1/classes/{id}/archive`).
  2. Gọi lại `POST /api/v1/classes/{id}/archive`.
  3. Gọi `GET /api/v1/class-enrollments/{mã}` không kèm token.
  4. Đăng nhập `outside@hcmus.edu.vn`, `POST /api/v1/class-enrollments` với mã đó; trên web nhập mã ở `/learn/join-class`.
- Kết quả mong đợi:
  - Bước 1: `200`, `archived: true`; toast "Đã lưu trữ lớp"; chỗ mã hiện "Lớp đã lưu trữ nên không còn mã tham gia...".
  - Bước 2: `409 CLASS_ARCHIVED`, mốc lưu trữ không đổi.
  - Bước 3: `409 CLASS_ARCHIVED`.
  - Bước 4: `409 CLASS_ARCHIVED`; web hiện "Lớp này đã lưu trữ và không nhận thành viên mới. Hỏi giáo viên."; roster không thêm ai.

## TC-CLS-006: Lớp lưu trữ giữ lịch sử, chặn thay đổi; mở lại thì nhận lại

- Đối chiếu: AC-12, RB-24, BR-CLS-01
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" của Hà (mã `K7M2QX`) có bài "Bài kiểm tra CSC10004 · 10 câu" đang mở; `trang.lt@hcmus.edu.vn` được giao, chưa nộp; Hà có một quiz đã xuất bản khác.
- Bước:
  1. Hà `POST /api/v1/classes/{id}/archive`.
  2. Trang bắt đầu lượt làm bài đang mở, lưu một câu, nộp.
  3. Hà gọi lần lượt: `PATCH /classes/{id}`, `POST /classes/{id}/rotate-code`, `POST /classes/{id}/members/import` (một dòng hợp lệ), `DELETE /classes/{id}/members/{id Minh}`, `POST /classes/{id}/members/resend-all-activations`.
  4. Hà `POST /api/v1/assignments` giao quiz khác cho lớp; `POST /api/v1/live-sessions` tạo live lớp cho lớp.
  5. Hà `GET /classes/{id}`, `GET /classes/{id}/members`, `GET /classes/{id}/gradebook`.
  6. Hà `POST /classes/{id}/unarchive`; `outside@hcmus.edu.vn` `POST /class-enrollments` với `K7M2QX`; Hà giao lại quiz ở bước 4.
- Kết quả mong đợi:
  - Bước 2: lưu và nộp thành công (`200`), bài đang mở vẫn chạy.
  - Bước 3: mọi thao tác trả `409 CLASS_ARCHIVED`, không đổi tên, mã, roster.
  - Bước 4: cả hai trả `409 CLASS_ARCHIVED`.
  - Bước 5: đều `200`; roster vẫn 30 người, chi tiết có `archived: true`.
  - Bước 6: mở lại trả `200` với `archived: false`; mã `K7M2QX` không đổi và nhận Nguyễn Minh Anh (`alreadyMember: false`); giao bài trả `201`, danh sách được giao có 31 người.

## TC-CLS-007: Mở lại lớp đã lưu trữ

- Đối chiếu: BR-CLS-01, RB-24, RB-69
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (unarchive › "mở lại lớp đã lưu trữ: xoá archivedAt, ghi nhật ký class.unarchive"; "lớp chưa lưu trữ thì CLASS_NOT_ARCHIVED, không ghi gì"; "giáo viên khác mở lại thì NOT_OWNER (RB-19)"; "chỗ chứa của lớp bị khoá thì ORG_SUSPENDED (RB-116)"); `apps/web/src/screens/teacher/ClassDetail.manage.test.tsx` ("lớp đã lưu trữ có nút Mở lại lớp; bấm thì lớp hoạt động lại và có lại nút Lưu trữ"; "lớp đang hoạt động không có nút Mở lại lớp")
- Tiền điều kiện: Hà có lớp đã lưu trữ và lớp đang hoạt động; Huy là giảng viên cùng tổ chức.
- Bước:
  1. Hà mở chi tiết lớp đã lưu trữ, bấm "Mở lại lớp".
  2. Hà `POST /api/v1/classes/{id lớp đang hoạt động}/unarchive`.
  3. Huy `POST /api/v1/classes/{id lớp đã lưu trữ của Hà}/unarchive`.
- Kết quả mong đợi:
  - Bước 1: `200`, toast "Đã mở lại lớp. Lớp nhận thành viên và hoạt động mới như trước."; nút "Lưu trữ lớp" hiện lại; nhật ký có `class.unarchive`.
  - Bước 2: `409 CLASS_NOT_ARCHIVED`, không ghi nhật ký.
  - Bước 3: `403 NOT_OWNER`, lớp vẫn lưu trữ.
  - Lớp đang hoạt động không có nút "Mở lại lớp".

## TC-CLS-008: Đổi mã lớp, mã cũ bị chặn

- Đối chiếu: AC-11, BR-CLS-02, RB-21
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (rotateCode › "đổi mã, mã cũ hết hiệu lực (RB-21)"; rotateCode › "lớp lưu trữ thì CLASS_ARCHIVED"; enroll › "mã cũ bị chặn sau khi đổi mã lớp (RB-21)")
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" mã `K7M2QX`, Minh đang là thành viên; `outside@hcmus.edu.vn` chưa vào lớp.
- Bước:
  1. Hà bấm "Đổi mã", xác nhận ở hộp "Đổi mã tham gia?" (`POST /api/v1/classes/{id}/rotate-code`).
  2. `outside@hcmus.edu.vn` gọi `POST /api/v1/class-enrollments` với `K7M2QX`.
  3. `outside@hcmus.edu.vn` gọi lại với mã mới.
  4. Hà xem roster.
- Kết quả mong đợi:
  - Bước 1: `200 { "code": "<mã mới 6 ký tự>" }`, khác `K7M2QX`; toast "Đã đổi mã thành <mã mới>"; mã QR đổi theo; nhật ký có `class.code_reset`.
  - Bước 2: `404 CLASS_CODE_INVALID`.
  - Bước 3: `200`, `alreadyMember: false`.
  - Bước 4: Minh vẫn trong roster.

## TC-CLS-009: Tra cứu và nhập mã: chuẩn hóa, mã sai, không lộ dữ liệu

- Đối chiếu: RB-19, RB-21, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (lookupByCode › "trả thông tin tối thiểu của lớp hợp lệ, không lộ dữ liệu cá nhân"; lookupByCode › "mã sai hoặc mã cũ trả CLASS_CODE_INVALID"; ClassCodeParamsDto và controller › "chuẩn hóa mã path và từ chối mã sai định dạng"; enroll › "mã sai hoặc mã cũ thì CLASS_CODE_INVALID (RB-21)")
- Tiền điều kiện: lớp mã `K7M2QX` đang hoạt động; không có lớp nào mã `ZZZZZZ`.
- Bước:
  1. Không đăng nhập, `GET /api/v1/class-enrollments/%20k7m2qx%20`.
  2. `GET /api/v1/class-enrollments/K7M2Q!` và `GET /api/v1/class-enrollments/SHORT`.
  3. `GET /api/v1/class-enrollments/ZZZZZZ`.
  4. Đăng nhập `outside@hcmus.edu.vn`, nhập "ZZZZZZ" ở `/learn/join-class`, bấm "Vào lớp".
- Kết quả mong đợi:
  - Bước 1: `200` chỉ có `{ "id", "name": "CSC10004 · Nhóm 2" }`; không có roster, email, tên giảng viên, tổ chức.
  - Bước 2: `400 VALIDATION_FAILED` ("Mã lớp gồm đúng 6 ký tự." hoặc "Mã lớp chỉ gồm chữ và số.").
  - Bước 3: `404 CLASS_CODE_INVALID`.
  - Bước 4: web hiện "Mã không hợp lệ hoặc lớp đã lưu trữ. Hỏi giáo viên mã mới."

## TC-CLS-010: Giới hạn dò mã lớp

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: cùng một IP; ngưỡng `RATE_LIMITS.joinClass` là 20 lần lỗi mỗi 60 giây.
- Bước:
  1. Gọi `GET /api/v1/class-enrollments/{mã sai khác nhau}` 20 lần trong một phút.
  2. Gọi lần 21 với mã sai.
  3. Ngay sau đó gọi với mã đúng `K7M2QX`.
  4. Lặp bước 1 nhưng xen 30 lần `POST /class-enrollments` thành công bằng 30 tài khoản learner khác nhau.
- Kết quả mong đợi:
  - Bước 2: `429 RATE_LIMITED`, có header `Retry-After`; web hiện "Bạn thao tác quá nhanh, thử lại sau N giây".
  - Bước 3: vẫn `429` cho tới khi hết cửa sổ; không trả thông tin lớp.
  - Bước 4: lần vào lớp thành công không tính vào ngưỡng; cả lớp chung một IP vẫn vào được.

## TC-CLS-011: Chiếu mã QR, link vào lớp điền sẵn mã

- Đối chiếu: BR-CLS-02, BR-LRN-02
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (quét bằng camera điện thoại thật kiểm tay một lần trước phát hành)
- Tiền điều kiện: Hà có lớp mã `K7M2QX` với roster 30 người; `outside@hcmus.edu.vn` chưa đăng nhập trên trình duyệt thứ hai.
- Bước:
  1. Hà mở chi tiết lớp, bấm "Chiếu mã QR".
  2. Bấm "Sao chép link", dán link vào trình duyệt thứ hai.
  3. Đăng nhập `outside@hcmus.edu.vn` khi được hỏi.
  4. Bấm "Vào lớp".
- Kết quả mong đợi:
  - Bước 1: hộp "Quét để vào lớp" có mã QR cỡ lớn và dòng "Hoặc nhập mã" `K7M2QX`; tên và email người học phía sau bị làm mờ.
  - Bước 2: toast "Đã sao chép link"; link dạng `/learn/join-class?code=K7M2QX`; chưa đăng nhập thì sang `/login?returnTo=...`.
  - Bước 3: sau đăng nhập quay lại đúng `/learn/join-class?code=K7M2QX`, ô Mã lớp điền sẵn và có dòng "Mã được điền sẵn từ mã QR bạn vừa quét (lớp CSC10004 · Nhóm 2)...".
  - Bước 4: "Đã vào lớp CSC10004 · Nhóm 2".

## TC-CLS-012: Người học vào lớp bằng mã, không thấy roster

- Đối chiếu: AC-11, BR-CLS-02, BR-CLS-05
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `outside@hcmus.edu.vn` (Người học HCMUS, chưa ở lớp nào); lớp mã `K7M2QX`.
- Bước:
  1. Đăng nhập, mở `/learn/join-class`, nhập "k7m2qx", bấm "Vào lớp".
  2. Mở `/groups`, ở phần Bạn tham gia mở nhóm vừa vào.
  3. Xem response `GET /api/v1/me/classes`.
  4. Gọi `GET /api/v1/classes/{id lớp}/members`.
- Kết quả mong đợi:
  - Bước 1: `POST /class-enrollments` trả `200 { classId, className, alreadyMember: false }`; hiện "Đã vào lớp CSC10004 · Nhóm 2".
  - Bước 2: lớp hiện trong danh sách; có dòng "Bạn chỉ thấy bài của mình và số người học trong lớp, không thấy danh sách người học khác."
  - Bước 3: không có tên, email hay MSSV của người học khác.
  - Bước 4: `403 NOT_OWNER`.

## TC-CLS-013: Vào lớp lặp không tạo trùng

- Đối chiếu: AC-11, RB-21
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (enroll › "vào lặp trả alreadyMember true, không tạo trùng (RB-21)")
- Tiền điều kiện: Minh đã là thành viên lớp `K7M2QX`.
- Bước:
  1. Minh `POST /api/v1/class-enrollments` với `K7M2QX`.
  2. Minh nhập lại mã ở `/learn/join-class`.
  3. Hà xem roster và số người học.
- Kết quả mong đợi:
  - Bước 1: `200`, `alreadyMember: true`.
  - Bước 2: hiện "Bạn đã là thành viên lớp CSC10004 · Nhóm 2".
  - Bước 3: Minh xuất hiện một lần; số người học vẫn 30; bảng `class_members` chỉ có một dòng cho Minh ở lớp này.

## TC-CLS-014: Hai yêu cầu vào lớp cùng lúc

- Đối chiếu: RB-21, NFR-03
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: `outside@hcmus.edu.vn` chưa ở lớp `K7M2QX`.
- Bước:
  1. Gửi đồng thời hai `POST /api/v1/class-enrollments` với `K7M2QX` bằng cùng token.
  2. Đếm dòng `class_members` của tài khoản này ở lớp.
- Kết quả mong đợi:
  - Cả hai trả `200` (không có `500`); một yêu cầu có `alreadyMember: false`, yêu cầu kia `false` hoặc `true`.
  - Chỉ có đúng một dòng thành viên; số người học tăng đúng 1.

## TC-CLS-015: Ngoài tổ chức, giảng viên nhập mã đều vào được; chủ lớp, quản trị thì không

- Đối chiếu: AC-11, RB-43, RB-46
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Lớp của giảng viên khác (AC-11) › "nhập đúng mã thì vào được dù không thuộc tổ chức; chủ lớp, quản trị tổ chức thì không"); `apps/api/src/modules/classes/classes.service.spec.ts` (enroll › "không cần tổ chức hay vai trò: ai là tài khoản thường nhập đúng mã đều vào được (AC-11, RB-46)"; enroll › "chủ lớp không vào lớp của mình; chỗ chứa bị khoá thì ORG_SUSPENDED (RB-116, RB-123)")
- Tiền điều kiện: lớp mã `K7M2QX` thuộc tổ chức HCMUS.
- Bước:
  1. `yen.lh@csc.hcmus.edu.vn` (tổ chức khác) `POST /api/v1/class-enrollments` với `K7M2QX`.
  2. Lặp với `canhan@hcmus.edu.vn`, `huy.pq@hcmus.edu.vn`, rồi `vinh.lq@hcmus.edu.vn` và chủ lớp.
  3. Trên web, `canhan@hcmus.edu.vn` mở `/learn/join-class?code=K7M2QX`, bấm "Vào lớp".
- Kết quả mong đợi:
  - Bước 1, 2: Yến, tài khoản cá nhân và Huy nhận `200`, có trong roster với MSSV trống. Vinh nhận `403 REGULAR_ACCOUNT_ONLY`; chủ lớp nhận `400 VALIDATION_FAILED`.
  - Bước 3: vào lớp được, thấy lớp ở mục Nhóm, phần "Bạn tham gia".

## TC-CLS-016: Giảng viên khác, người học không đọc hay sửa lớp và roster

- Đối chiếu: AC-11, RB-19, BR-CLS-05, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Lớp của giảng viên khác (AC-11) › "chủ lớp đọc được lớp và danh sách lớp (đối chứng)"; "giảng viên B không đọc, sửa, lưu trữ, đổi mã, xem hay sửa danh sách lớp của A"; "người học trong lớp không xem được danh sách lớp"; "danh sách lớp của B không chứa lớp của A")
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" của Hà; Huy cùng tổ chức; Minh là thành viên.
- Bước:
  1. Hà `GET /classes/{id}` và `GET /classes/{id}/members` (đối chứng).
  2. Huy gọi `GET /classes/{id}`, `PATCH /classes/{id}`, `POST /classes/{id}/archive`, `POST /classes/{id}/rotate-code`, `GET /classes/{id}/members`, `DELETE /classes/{id}/members/{id Minh}`.
  3. Minh gọi `GET /classes/{id}` và `GET /classes/{id}/members`.
  4. Huy `GET /classes`.
  5. Huy mở `/teacher/classes/{id lớp Hà}` trên web.
- Kết quả mong đợi:
  - Bước 1: `200`.
  - Bước 2, 3: mọi lời gọi bị từ chối (`403 NOT_OWNER` hoặc `404`); dữ liệu không đổi.
  - Bước 4: danh sách có lớp của Huy, không có lớp của Hà.
  - Bước 5: trang "Đây không phải lớp của bạn".

## TC-CLS-017: Thêm một sinh viên chưa có tài khoản

- Đối chiếu: AC-46, BR-27, RB-56, RB-106
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (đã có khung `it.todo` ở `classes.service.spec.ts` › "ClassesService.addMember thêm một sinh viên (RB-56, RB-106)")
- Tiền điều kiện: Hà; lớp "CSC10004 · Nhóm 2"; email `khoa.tm@hcmus.edu.vn` chưa có tài khoản; MSSV 22120001 chưa dùng trong tổ chức HCMUS; Supabase Auth đã cấu hình.
- Bước:
  1. `POST /api/v1/classes/{id}/members` với `{ "studentId": "22120001", "name": "Trần Minh Khoa", "email": "Khoa.TM@hcmus.edu.vn" }`.
  2. Hà `GET /classes/{id}/members`.
  3. Kiểm tra dòng `org_members` của email này ở HCMUS và nhật ký.
- Kết quả mong đợi:
  - Bước 1: `201`, `accountCreated: true`, `member.status` là `INACTIVE`, email lưu chữ thường `khoa.tm@hcmus.edu.vn`.
  - Bước 2: dòng Trần Minh Khoa, MSSV 22120001, trạng thái "Chưa kích hoạt".
  - Bước 3: tài khoản là Người học của HCMUS, trạng thái `INACTIVE`; sự kiện `invitation.created` phát kèm token kích hoạt (email mời của Supabase); nhật ký có `class.learner_add` và `org.invite`, không chứa email hay tên.
- Ghi chú: code hiện `addMember` còn `TODO(SCRUM-252)` nên endpoint trả `501`; web chưa có ô thêm một sinh viên ở chi tiết lớp (chỉ có "Nhập sinh viên" bằng tệp).

## TC-CLS-018: Thêm một sinh viên đã có tài khoản

- Đối chiếu: AC-46, RB-95, RB-106
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: `outside@hcmus.edu.vn` đã kích hoạt, là Người học HCMUS, chưa có MSSV, chưa ở lớp của Hà.
- Bước:
  1. Hà `POST /api/v1/classes/{id}/members` với `{ "studentId": "22120099", "name": "Nguyễn Minh Anh", "email": "outside@hcmus.edu.vn" }`.
  2. `outside@hcmus.edu.vn` mở `/notifications` và `/groups`.
- Kết quả mong đợi:
  - Bước 1: `201`, `accountCreated: false`, `member.status` là `JOINED`; không tạo tài khoản Supabase mới; không có email gửi đi.
  - Bước 2: có thông báo "được thêm vào lớp" CSC10004 · Nhóm 2; lớp hiện ở mục Nhóm, phần Bạn tham gia.
- Ghi chú: code hiện endpoint trả `501` (`TODO(SCRUM-252)`).

## TC-CLS-019: Từ chối thêm sinh viên sai hoặc trùng

- Đối chiếu: AC-46, RB-106
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Trần Minh Khoa (22120001, `khoa.tm@hcmus.edu.vn`) đã ở lớp "CSC10004 · Nhóm 2"; `trang.lt@hcmus.edu.vn` đã gắn MSSV 22120002 trong HCMUS.
- Bước:
  1. `POST /classes/{id}/members` với MSSV "2212000" (7 chữ số), họ tên "Lê Văn Phúc", email `phuc.lv@hcmus.edu.vn`.
  2. Gửi với họ tên rỗng; gửi với email "phuc.lv@".
  3. Gửi MSSV 22120001 với email `phuc.lv@hcmus.edu.vn`.
  4. Gửi MSSV 22120003 với email `trang.lt@hcmus.edu.vn`.
  5. Gửi lại đúng 22120001, Trần Minh Khoa, `khoa.tm@hcmus.edu.vn`.
  6. Tắt cấu hình Supabase trên môi trường thử, gửi một sinh viên mới hợp lệ.
- Kết quả mong đợi:
  - Bước 1: `400 VALIDATION_FAILED`, "MSSV gồm đúng 8 chữ số.".
  - Bước 2: `400 VALIDATION_FAILED` ("Thiếu họ tên.", "Email không đúng định dạng.").
  - Bước 3, 4: `409 STUDENT_ID_CONFLICT` kèm thông báo "MSSV đã được sử dụng bởi email khác" hoặc "Email đã được liên kết với MSSV khác".
  - Bước 5: `409 CLASS_MEMBER_EXISTS`, "Sinh viên đã ở trong lớp này.".
  - Bước 6: `503 AUTH_NOT_CONFIGURED`, không ghi dòng nào.
  - Không bước nào làm đổi roster.
- Ghi chú: code hiện endpoint trả `501` (`TODO(SCRUM-252)`); bước 1, 2 đã được DTO kiểm.

## TC-CLS-020: Thêm lại người đã bị loại, bài đã giao không đổi

- Đối chiếu: RB-106, RB-23
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Trần Minh Khoa (22120001) từng ở lớp, đã bị loại; bài A đã giao cho lớp trước khi thêm lại (Khoa không trong danh sách được giao).
- Bước:
  1. Hà `POST /classes/{id}/members` với 22120001, Trần Minh Khoa, `khoa.tm@hcmus.edu.vn`.
  2. Hà `GET /assignments/{id bài A}`.
  3. Hà giao bài B cho lớp.
- Kết quả mong đợi:
  - Bước 1: `201`; Khoa trở lại roster (một dòng, `removedAt` về rỗng).
  - Bước 2: danh sách được giao của bài A không có Khoa.
  - Bước 3: danh sách được giao của bài B có Khoa.
- Ghi chú: code hiện endpoint trả `501` (`TODO(SCRUM-252)`).

## TC-CLS-021: Xem trước nhập danh sách báo lỗi từng dòng

- Đối chiếu: BR-TEA-12, RB-56
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (previewImportStudents › "phát hiện dòng lỗi thiếu MSSV, thiếu tên, sai email"; "phát hiện MSSV trùng nhau trong chính file nhập"; "phát hiện email trùng nhau trong chính file nhập"; "phát hiện MSSV đã tồn tại trong tổ chức nhưng khác email (DUPLICATE_STUDENT_ID_DIFF_EMAIL)"; "phát hiện sinh viên đã có trong lớp (ALREADY_IN_CLASS)"; "phân biệt EXISTING_ACCOUNT vs VALID cho tài khoản mới")
- Tiền điều kiện: Hà; lớp "CSC10004 · Nhóm 2"; Minh đã gắn MSSV 22120010 và đang trong lớp; MSSV 22120020 đã thuộc `ngoc.dt@hcmus.edu.vn` trong HCMUS.
- Bước:
  1. Bấm "Nhập sinh viên", tải tệp CSV 8 dòng: (1) 22120011, Phạm Gia Hưng, `hung.pg@hcmus.edu.vn`; (2) thiếu MSSV; (3) 22120012, thiếu họ tên; (4) 22120013, Lê Thị Mai, `mai.lt@`; (5) 22120011 lặp với email khác; (6) 22120014, Võ Thị Hồng, `hung.pg@hcmus.edu.vn` (email lặp); (7) 22120020, Đỗ Thanh Tâm, `tam.dt@hcmus.edu.vn`; (8) 22120010, Trần Minh, `minh.tran@hcmus.edu.vn`.
  2. Xem bảng xem trước (`POST /classes/{id}/members/import/preview`).
- Kết quả mong đợi:
  - Dòng 2 đến 9 theo thứ tự có trạng thái: "Hợp lệ (tài khoản mới)", "Thiếu MSSV", "Thiếu họ tên", "Email không hợp lệ", "MSSV trùng trong file", "MSSV trùng trong file" (message "Email bị trùng trong file"), "MSSV trùng với email khác", "Đã ở trong lớp".
  - Tổng hiện "Tổng cộng: 8", "Hợp lệ: 1", "Lỗi: 7"; nút "Nhập 1 sinh viên".
  - Xem trước không ghi gì vào database.

## TC-CLS-022: MSSV không đủ 8 chữ số trong tệp bị báo lỗi

- Đối chiếu: RB-56, BR-TEA-12
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà; lớp "CSC10004 · Nhóm 2".
- Bước:
  1. `POST /classes/{id}/members/import/preview` với ba dòng: "2212001" (7 chữ số), "221200011" (9 chữ số), "2212000A"; họ tên, email `@hcmus.edu.vn` hợp lệ.
  2. `POST /classes/{id}/members/import` với cùng dữ liệu.
- Kết quả mong đợi:
  - Bước 1: cả ba dòng là lỗi, có thông báo MSSV gồm đúng 8 chữ số; `validCount` là 0.
  - Bước 2: `totalAdded` là 0; không tạo tài khoản, không gửi email.
- Ghi chú: code hiện `validateStudents` và `ImportStudentRowDto` không kiểm tra `STUDENT_ID_PATTERN`, nên ba dòng trên thành `VALID` và được nhập.

## TC-CLS-023: Nhập lại cùng tệp không tạo trùng

- Đối chiếu: AC-21, RB-21, RB-56
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (importStudents › "nhập lại cùng file không tạo trùng (idempotent)"; "nhập thành công danh sách: sinh viên mới tạo tài khoản chờ kích hoạt và bắn event"; "nhập sinh viên đã có tài khoản: thêm vào lớp, gửi thông báo đã thêm")
- Tiền điều kiện: Hà; tệp CSV 3 dòng sinh viên mới (22120031 Nguyễn Hoàng Long, `long.nh@hcmus.edu.vn`; 22120032 Trần Thu Thảo, `thao.tt@hcmus.edu.vn`; 22120033 Lê Quốc Việt, `viet.lq@hcmus.edu.vn`).
- Bước:
  1. Nhập tệp vào lớp (`POST /classes/{id}/members/import`).
  2. Nhập lại đúng tệp đó.
- Kết quả mong đợi:
  - Bước 1: `totalAdded: 3`, `newAccountsCreated: 3`; toast "Đã nhập 3 sinh viên vào lớp (3 tài khoản mới tạo và gửi liên kết kích hoạt)."; ba dòng "Chưa kích hoạt".
  - Bước 2: `totalAdded: 0`, `alreadyInClass: 3`; không tạo tài khoản, không gửi email; roster vẫn 33 người.

## TC-CLS-024: Tệp sai định dạng, quá 500 dòng, tệp .xlsx

- Đối chiếu: BR-TEA-12
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà; hộp "Nhập danh sách sinh viên vào lớp" đang mở.
- Bước:
  1. Chọn tệp `danh-sach.pdf`.
  2. Chọn tệp CSV có tiêu đề nhưng không có dòng dữ liệu.
  3. Chọn tệp CSV 501 dòng.
  4. Gọi thẳng `POST /classes/{id}/members/import` với mảng 501 phần tử.
  5. Chọn tệp `.xlsx` 3 cột MSSV, Họ và tên, Email (ô MSSV định dạng chữ), 2 dòng hợp lệ.
  6. Bấm "Tải file mẫu".
- Kết quả mong đợi:
  - Bước 1: "Vui lòng chọn file định dạng .csv hoặc .xlsx".
  - Bước 2: "File không có dữ liệu hoặc sai định dạng.".
  - Bước 3: "File vượt quá giới hạn tối đa 500 dòng.", không gọi máy chủ.
  - Bước 4: `400 VALIDATION_FAILED`, "Tối đa 500 dòng.".
  - Bước 5: bảng xem trước đúng 2 dòng, MSSV giữ nguyên 8 chữ số.
  - Bước 6: tải tệp CSV có tiêu đề `MSSV,Họ và tên,Email` và dòng mẫu email `@hcmus.edu.vn`.

## TC-CLS-025: Kịch bản môn CSC10004, hai lớp, nhập 100 sinh viên, kích hoạt

- Đối chiếu: AC-21, BR-TEA-11, BR-TEA-12, RB-54, RB-56, RB-57
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (lấy token kích hoạt từ sự kiện `invitation.created` hoặc database thử, không cần email thật)
- Tiền điều kiện: Hà; Hà có quiz đã xuất bản "CSC10004 · Cấu trúc dữ liệu tổng hợp"; tệp CSV 100 sinh viên mới MSSV 22120101 đến 22120200, email `sv22120101@hcmus.edu.vn` đến `sv22120200@hcmus.edu.vn`.
- Bước:
  1. `POST /subjects` với `{ "code": "CSC10004", "name": "Cấu trúc dữ liệu và giải thuật" }`.
  2. `POST /subjects/{id}/classes` tạo "24CLC01" (HK1, 2026-2027) và "24CLC02" (HK2, 2026-2027).
  3. Nhập tệp 100 sinh viên vào 24CLC01; nhập lại cùng tệp; nhập 10 dòng đầu của tệp vào 24CLC02.
  4. Từ trang môn, giao cùng quiz cho cả hai lớp.
  5. Sinh viên 22120101 mở link kích hoạt (`POST /activations/{token}`), đặt mật khẩu, đồng ý điều khoản.
  6. Mở lại đúng link đó lần hai.
  7. Sinh viên 22120101 đăng nhập, mở `/groups` và `/learn`.
  8. Huy `GET /subjects/{id}` và `GET /classes/{id 24CLC01}`.
- Kết quả mong đợi:
  - Bước 3: lần đầu `totalAdded: 100`, `newAccountsCreated: 100`; lần hai `totalAdded: 0`, `alreadyInClass: 100`; vào 24CLC02 thì `newAccountsCreated: 0`, cùng tài khoản được thêm.
  - Bước 4: hai bài giao, mỗi bài có đúng roster của lớp mình (100 và 10).
  - Bước 5: kích hoạt thành công; trạng thái ở cả hai lớp đổi thành "Đã kích hoạt".
  - Bước 6: bị từ chối (liên kết đã dùng, `404` hoặc `410`), không đổi mật khẩu.
  - Bước 7: thấy cả 24CLC01 và 24CLC02; thấy cả hai bài được giao.
  - Bước 8: `403 NOT_OWNER`.

## TC-CLS-026: Email kích hoạt thật của Supabase, vào thẳng lớp

- Đối chiếu: AC-35, RB-57, RB-62, RB-95
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay (cần hộp thư thật và mẫu email cấu hình trên Supabase staging)
- Tiền điều kiện: staging; ba hộp thư `@hcmus.edu.vn` của nhóm chưa có tài khoản Classail; `minh.tran@hcmus.edu.vn` đã có tài khoản.
- Bước:
  1. Hà nhập tệp 4 dòng: ba email mới (MSSV 22120201 đến 22120203) và Minh (MSSV 22120010) vào lớp "CSC10004 · Nhóm 2".
  2. Mở hộp thư của ba email mới.
  3. Với một email, bấm link, đặt mật khẩu, đồng ý điều khoản.
  4. Kiểm tra hộp thư và mục Thông báo của Minh.
- Kết quả mong đợi:
  - Bước 2: mỗi hộp thư nhận đúng một email mời kích hoạt tiếng Việt của Supabase.
  - Bước 3: sau khi đồng ý điều khoản, vào thẳng trang lớp CSC10004 · Nhóm 2; bảng roster của Hà đổi người này sang "Đã kích hoạt".
  - Bước 4: Minh không nhận email; mục Thông báo có thông báo được thêm vào lớp CSC10004 · Nhóm 2.

## TC-CLS-027: Gửi lại email kích hoạt một người, mọi người

- Đối chiếu: BR-TEA-12, RB-57
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (resendActivation và resendAllActivations › "resendActivation báo MEMBER_NOT_FOUND nếu không tìm thấy hoặc đã kích hoạt"; "resendActivation cập nhật token và bắn event cho người chưa kích hoạt"; "resendAllActivations gửi lại cho toàn bộ người chưa kích hoạt trong lớp")
- Tiền điều kiện: lớp có 3 sinh viên "Chưa kích hoạt" (22120031 đến 22120033) và Minh đã kích hoạt.
- Bước:
  1. Ở dòng Nguyễn Hoàng Long bấm "Gửi lại kích hoạt".
  2. Bấm "Gửi lại tất cả chưa kích hoạt".
  3. Gọi `POST /classes/{id}/members/{id Minh}/resend-activation`.
- Kết quả mong đợi:
  - Bước 1: `200 { resent: true }`; token kích hoạt mới, hạn mới 7 ngày; toast "Đã gửi lại email kích hoạt cho Nguyễn Hoàng Long (long.nh@hcmus.edu.vn)".
  - Bước 2: `200 { resentCount: 3 }`; toast "Đã gửi lại email kích hoạt cho 3 sinh viên".
  - Bước 3: `404 MEMBER_NOT_FOUND`.

## TC-CLS-028: Giới hạn gửi lại kích hoạt 5 lần mỗi giờ mỗi người

- Đối chiếu: RB-57, RB-70
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: lớp có hai sinh viên chưa kích hoạt: Nguyễn Hoàng Long và Trần Thu Thảo.
- Bước:
  1. Hà gọi `POST /classes/{id}/members/{id Long}/resend-activation` 5 lần trong một giờ.
  2. Gọi lần thứ 6 cho Long.
  3. Gọi một lần cho Thảo.
- Kết quả mong đợi:
  - Bước 1: cả 5 lần `200`.
  - Bước 2: `429` (`ACTIVATION_RESEND_LIMIT` hoặc `RATE_LIMITED`), thông báo "Bạn thao tác quá nhanh, thử lại sau N giây"; không tạo token mới, không gửi email.
  - Bước 3: `200`, vì giới hạn tính theo từng người nhận.
- Ghi chú: code hiện dùng `RATE_LIMITS.resendEmail` đếm theo tài khoản giảng viên (5 lần mỗi giờ cho mọi sinh viên cộng lại), nên bước 3 bị `429`; `rest-api.md` cũng ghi giới hạn mỗi người "chưa được kiểm".

## TC-CLS-029: Loại sinh viên khỏi lớp

- Đối chiếu: BR-TEA-12, BR-CLS-02, RB-23, RB-69
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/classes/classes.service.spec.ts` (listMembers, removeMember › "loại người học ghi removedAt, không xoá dòng (RB-23)"; "tài khoản chưa từng ở lớp thì MEMBER_NOT_FOUND"; "loại lặp không đổi removedAt"; "lớp lưu trữ thì CLASS_ARCHIVED")
- Tiền điều kiện: Chi (`chi.hl@hcmus.edu.vn`) trong lớp "CSC10004 · Nhóm 2"; `outside@hcmus.edu.vn` chưa từng ở lớp.
- Bước:
  1. Ở dòng Hoàng Lan Chi bấm "Loại khỏi lớp", xác nhận ở hộp "Loại Hoàng Lan Chi khỏi lớp?".
  2. Gọi lại `DELETE /classes/{id}/members/{id Chi}`.
  3. `DELETE /classes/{id}/members/{id outside}`.
- Kết quả mong đợi:
  - Bước 1: `204`; toast "Đã loại khỏi lớp"; Chi biến khỏi roster, số người học giảm 1; dòng thành viên còn trong database với `removedAt`; nhật ký có `class.learner_remove`.
  - Bước 2: `204`, `removedAt` không đổi, không ghi nhật ký thêm.
  - Bước 3: `404 MEMBER_NOT_FOUND`.

## TC-CLS-030: Đổi roster sau khi giao không sửa bài cũ

- Đối chiếu: AC-12, RB-23
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: bài "Bài kiểm tra CSC10004 · 10 câu" đang mở, giao 30 người; Chi được giao, chưa bắt đầu; `outside@hcmus.edu.vn` không thuộc lớp.
- Bước:
  1. Hà loại Chi khỏi lớp.
  2. `outside@hcmus.edu.vn` vào lớp bằng mã `K7M2QX`.
  3. Hà `GET /assignments/{id bài cũ}`.
  4. Chi `GET /me/assignments`, rồi `POST /assignments/{id bài cũ}/attempts`.
  5. `outside@hcmus.edu.vn` `POST /assignments/{id bài cũ}/attempts`.
  6. Hà giao bài mới cho lớp, xem danh sách được giao.
- Kết quả mong đợi:
  - Bước 3: vẫn 30 người được giao, có Chi, không có Nguyễn Minh Anh; tỷ lệ hoàn tất không đổi.
  - Bước 4: Chi vẫn thấy bài cũ và bắt đầu được (quyền bài cũ giữ nguyên).
  - Bước 5: bị từ chối (`403` hoặc `404`), không tạo lượt.
  - Bước 6: bài mới có 30 người: không có Chi, có Nguyễn Minh Anh.

## TC-CLS-031: Tỷ lệ hoàn tất 66,67% với lớp 30 người

- Đối chiếu: AC-12, RB-30, BR-CLS-04
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e (`apps/api-e2e/src/assignments/assignment-flow.spec.ts` đã kiểm tỷ lệ 2/5 = 40, chưa có ca 30 người)
- Tiền điều kiện: seed: bài "Bài kiểm tra CSC10004 · 10 câu" giao 30 người lớp "CSC10004 · Nhóm 2", 20 lượt đã nộp, 10 người chưa bắt đầu.
- Bước:
  1. Hà `GET /assignments/{id}`.
  2. Hà `POST /assignments/{id}/close`.
  3. Hà `GET /classes/{id lớp}/gradebook`.
- Kết quả mong đợi:
  - Bước 1: `recipientCount: 30`, `submittedCount: 20`, `completionRate: 66.67`; 10 người `NOT_STARTED`.
  - Bước 2: tỷ lệ vẫn 66,67%; không tạo lượt cho 10 người chưa bắt đầu; số dòng `attempts` của bài vẫn 20.
  - Bước 3: cột bài này có 20 ô có điểm; 10 ô của người chưa bắt đầu là `null` (hiện "Chưa tham gia"), không phải 0, không kéo trung bình.

## TC-CLS-032: Bảng điểm giữ dòng "Đã rời lớp"

- Đối chiếu: AC-36, RB-60
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/gradebook/gradebook.service.spec.ts` ("giữ dòng sinh viên đã rời lớp có điểm, nhãn left, xếp cuối; bỏ người rời lớp không có điểm (RB-60, G9)"; "xuất Excel ghi \"Đã rời lớp\" ở cột trạng thái"); `apps/web/src/screens/teacher/ClassDetail.test.tsx` ("loại người học cuối cùng thì Bảng điểm quay về \"Lớp chưa có sinh viên\"")
- Tiền điều kiện: bài về nhà 5 câu của lớp Huy đã đóng; Minh có điểm, `learner05@hcmus.edu.vn` (Phạm Gia Hân) không làm bài.
- Bước:
  1. Huy loại Minh và Phạm Gia Hân khỏi lớp "CSC10001 · Nhóm 1".
  2. Huy mở bảng điểm lớp và tải Excel.
- Kết quả mong đợi:
  - Dòng Trần Minh còn, có điểm cũ, nhãn "Đã rời lớp", nằm cuối bảng sau mọi người đang học.
  - Không có dòng Phạm Gia Hân.
  - Excel: cột Trạng thái của Minh là "Đã rời lớp".

## TC-CLS-033: Tạo môn học, mã môn trùng

- Đối chiếu: BR-TEA-11, RB-54
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/subjects/subjects.service.spec.ts` (create, update (F10) › "mã môn trùng môn khác của tôi thì SUBJECT_CODE_TAKEN (RB-54)"; khung dựng sẵn › "list lấy môn của tôi trong tổ chức đang làm việc, sắp theo mã (mẫu đã làm)")
- Tiền điều kiện: Hà chưa có môn nào; một môn CSC10001 của Hà đã lưu trữ.
- Bước:
  1. Mở `/teacher/subjects`, bấm "Tạo môn", nhập Mã môn "CSC10004", Tên môn "Cấu trúc dữ liệu và giải thuật".
  2. Tạo lại môn mã "CSC10004", tên "Cấu trúc dữ liệu".
  3. Tạo môn mã "CSC10001" (trùng môn đã lưu trữ).
  4. `PATCH /subjects/{id CSC10004}` với `{ "code": "CSC10001" }`.
- Kết quả mong đợi:
  - Bước 1: `201`; toast "Đã tạo môn học"; danh sách "Môn học của tôi" xếp theo mã.
  - Bước 2, 3, 4: `409 SUBJECT_CODE_TAKEN` "Mã môn đã được sử dụng."; không có môn trùng.

## TC-CLS-034: Đầu vào môn, học kỳ, năm học sai; mã môn trùng của giảng viên khác

- Đối chiếu: RB-54, RB-55
- Ưu tiên: P3
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà có môn CSC10004.
- Bước:
  1. `POST /subjects` với code "10004CSC"; với code " csc10006 "; với name rỗng; với name 121 ký tự.
  2. `POST /subjects/{id}/classes` với semester "HK4"; với academicYear "2026"; với academicYear "2026-2028".
  3. Huy `POST /subjects` với `{ "code": "CSC10004", "name": "Cấu trúc dữ liệu và giải thuật" }`.
- Kết quả mong đợi:
  - Bước 1: "10004CSC" trả `400` "Mã môn gồm chữ in hoa rồi chữ số, ví dụ CSC10004."; " csc10006 " được chuẩn hóa thành CSC10006 và tạo được; tên rỗng trả "Nhập tên môn."; 121 ký tự trả "Tên môn tối đa 120 ký tự.".
  - Bước 2: `400 VALIDATION_FAILED` với "Học kỳ là HK1, HK2 hoặc HK3." và "Năm học có dạng 2026-2027." cho cả "2026" và "2026-2028".
  - Bước 3: `201`; mã môn chỉ không trùng trong các môn của cùng giảng viên.
- Ghi chú: code hiện `subjects.dto.ts` dùng biểu thức `^\d{4}-\d{4}$` thay vì `isAcademicYear` của contracts, nên "2026-2028" được nhận.

## TC-CLS-035: Lớp của môn theo học kỳ, chép form live, xếp lớp chưa phân loại

- Đối chiếu: BR-TEA-11, RB-54, RB-55
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/subjects/subjects.service.spec.ts` (lớp của môn (F10) › "tạo lớp có học kỳ, năm học, sinh mã lớp; chép form live từ lớp cũ cùng môn"; "xếp lớp \"Chưa phân loại\" vào môn; lớp của người khác thì NOT_OWNER"; khung dựng sẵn › "toSubjectDetail gom lớp theo học kỳ, mới nhất trước")
- Tiền điều kiện: Hà có môn CSC10004 với lớp "24CLC01" (HK1, 2026-2027) đã đặt biểu mẫu live; lớp "CSC10004 · Nhóm 2" chưa chọn môn; Huy có lớp "CSC10001 · Nhóm 1".
- Bước:
  1. Ở trang môn bấm "Tạo lớp": Tên "24CLC02", Học kỳ "Học kỳ 2", Năm học "2026-2027", "Chép form live từ lớp cũ" chọn 24CLC01.
  2. Mở `GET /classes?subjectId=none`.
  3. Bấm "Xếp vào môn" cho "CSC10004 · Nhóm 2", chọn HK1 2026-2027.
  4. Hà `PUT /subjects/{id}/classes/{id lớp Huy}` với HK1 2026-2027.
  5. `POST /subjects/{id}/classes` với `copyLiveFormFromClassId` là lớp của Huy.
- Kết quả mong đợi:
  - Bước 1: toast "Đã tạo lớp mới"; lớp có mã 6 ký tự riêng và biểu mẫu live giống 24CLC01; mục "Lớp theo học kỳ" xếp HK2 trên HK1 của 2026-2027.
  - Bước 2: có "CSC10004 · Nhóm 2", không có lớp đã thuộc môn.
  - Bước 3: toast "Đã xếp lớp vào môn"; lớp rời nhóm "Chưa phân loại".
  - Bước 4, 5: `403 NOT_OWNER`.

## TC-CLS-036: Kho quiz của môn

- Đối chiếu: BR-TEA-11, RB-55
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/subjects/subjects.service.spec.ts` (kho quiz (F10) › "chỉ thêm quiz của tôi; quiz đã có thì bỏ qua (RB-55)"; "môn lưu trữ thì SUBJECT_ARCHIVED")
- Tiền điều kiện: Hà có môn CSC10004 và CSC10006, quiz "CSC10004 · Cấu trúc dữ liệu tổng hợp"; Huy có quiz "CSC10001 · Nhập môn lập trình".
- Bước:
  1. "Thêm quiz" quiz của Hà vào kho CSC10004; thêm lại lần nữa.
  2. Thêm cùng quiz đó vào kho CSC10006.
  3. `POST /subjects/{id CSC10004}/quizzes` với `quizIds` chỉ gồm quiz của Huy.
  4. Bỏ quiz khỏi kho CSC10004 (`DELETE /subjects/{id}/quizzes/{quizId}`), rồi mở `/quizzes`.
- Kết quả mong đợi:
  - Bước 1: toast "Đã thêm quiz vào kho môn"; quiz chỉ xuất hiện một lần.
  - Bước 2: quiz có trong cả hai kho.
  - Bước 3: `403 NOT_OWNER` "Bạn không sở hữu quiz đã chọn."; kho không đổi.
  - Bước 4: `204`; toast "Đã bỏ quiz khỏi kho môn"; quiz vẫn còn trong thư viện.

## TC-CLS-037: Lưu trữ môn không xoá lớp hay quiz

- Đối chiếu: RB-54
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/subjects/subjects.service.spec.ts` (create, update (F10) › "lưu trữ môn đặt archivedAt theo giờ máy chủ, không đụng lớp hay quiz"; kho quiz (F10) › "môn lưu trữ thì SUBJECT_ARCHIVED")
- Tiền điều kiện: môn CSC10004 có 2 lớp và 1 quiz trong kho.
- Bước:
  1. Ở trang môn bấm "Lưu trữ".
  2. Mở `/teacher/subjects` ở "Môn đang dùng" và "Đã lưu trữ".
  3. `POST /subjects/{id}/quizzes` và `POST /subjects/{id}/classes`.
  4. Mở `/groups` và `/quizzes`.
  5. Bấm "Bỏ lưu trữ".
- Kết quả mong đợi:
  - Bước 1: toast "Đã lưu trữ môn".
  - Bước 2: môn chỉ hiện ở "Đã lưu trữ".
  - Bước 3: `409 SUBJECT_ARCHIVED` "Môn học đã được lưu trữ.".
  - Bước 4: hai lớp và quiz vẫn còn, không bị lưu trữ theo.
  - Bước 5: toast "Đã mở lưu trữ môn"; môn về "Môn đang dùng".

## TC-CLS-038: Phân quyền môn học

- Đối chiếu: AC-21, RB-19, RB-46
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/subjects/subjects.service.spec.ts` (khung dựng sẵn › "mọi tài khoản thường dùng trang Môn học; tài khoản quản trị thì không (RB-43, RB-46)"; "giảng viên khác nhận NOT_OWNER; không có môn thì SUBJECT_NOT_FOUND"; create, update (F10) › "giảng viên khác không xem hoặc sửa được môn của người sở hữu khác")
- Tiền điều kiện: môn CSC10004 của Hà.
- Bước:
  1. Huy `GET /subjects/{id}` và `PATCH /subjects/{id}` với `{ "name": "Đổi trái phép" }`.
  2. Huy `GET /subjects/00000000-0000-4000-8000-000000000999`.
  3. Minh `GET /subjects`.
  4. Huy mở `/teacher/subjects/{id}` trên web.
- Kết quả mong đợi:
  - Bước 1: `403 NOT_OWNER`, tên môn không đổi.
  - Bước 2: `404 SUBJECT_NOT_FOUND`.
  - Bước 3: `200`, danh sách rỗng.
  - Bước 4: hiện "Không tìm thấy môn học" và "Môn học có thể đã bị xoá hoặc bạn không có quyền xem.", không lộ tên lớp hay quiz.

## TC-CLS-039: Bảng điểm tính đúng thang 10 và trung bình

- Đối chiếu: BR-TEA-13, RB-60, RB-17a
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/gradebook/gradebook.service.spec.ts` ("tính thang 10 theo số câu có chấm, không theo tổng câu có POLL/OPEN_ENDED"; "dựng bảng điểm: cột theo mốc công bố, ô trống không tính 0 (RB-60, mẫu đã làm)"; "hoạt động không có câu chấm điểm (chỉ khảo sát) không thành cột, không kéo trung bình (RB-60, SCRUM-285)"); `GradebookPrismaRepository` › "gom ba nguồn công bố, chấm response lẫn choice cũ, bỏ câu không chấm"
- Tiền điều kiện: lớp của Hà có: bài về nhà 5 câu đã đóng (Minh đúng 5); live lớp 4 câu đã kết thúc (Minh đúng 3); bài về nhà 5 câu trong đó 2 câu khảo sát, đã đóng (Minh đúng 2 trên 3 câu chấm); bài về nhà chỉ có câu khảo sát đã đóng; bài về nhà đang mở; Trang chỉ làm bài 5 câu đầu, đúng 2.
- Bước:
  1. Hà mở bảng điểm lớp (`GET /classes/{id}/gradebook`).
- Kết quả mong đợi:
  - Cột theo mốc công bố; không có cột cho bài đang mở và bài chỉ có khảo sát.
  - Minh: 10; 7,5; 6,67; trung bình 8,06 (làm tròn hai chữ số).
  - Trang: 4 ở bài đầu, các ô khác trống ("Chưa tham gia"), trung bình 4 (ô trống không tính 0).
  - Dòng ghi chú "Điểm thang 10. Ô chưa tham gia để trống và không tính vào trung bình.".

## TC-CLS-040: Phân quyền bảng điểm và tệp Excel

- Đối chiếu: BR-TEA-13, RB-19, RB-46, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/gradebook/gradebook.service.spec.ts` ("chỉ chủ lớp xem bảng điểm, kể cả khi đã mất vai trò Giảng viên (RB-19, RB-46, AC-73)"; "xuất Excel kiểm tra quyền trước khi đọc kết quả")
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" của Hà có điểm đã công bố.
- Bước:
  1. Huy `GET /classes/{id}/gradebook` và `GET /classes/{id}/gradebook.xlsx`.
  2. `GET /classes/00000000-0000-4000-8000-000000000999/gradebook`.
  3. Quản trị đổi vai trò Hà ở HCMUS sang Người học; Hà gọi lại bảng điểm.
- Kết quả mong đợi:
  - Bước 1: `403 NOT_OWNER` cho cả hai; không trả tệp.
  - Bước 2: `404 CLASS_NOT_FOUND`.
  - Bước 3: `200`, Hà vẫn xem được bảng điểm lớp của mình (AC-73).

## TC-CLS-041: Xuất Excel bảng điểm

- Đối chiếu: AC-22, BR-TEA-13
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/gradebook/gradebook.service.spec.ts` ("xuất Excel giữ MSSV dạng chữ, ô trống để trống"; "xuất Excel ghi \"Đã rời lớp\" ở cột trạng thái")
- Tiền điều kiện: lớp có sinh viên 22120001 Trần Minh Khoa "Chưa kích hoạt" và Minh "Đã kích hoạt"; hai cột điểm đã công bố, Khoa vắng một bài.
- Bước:
  1. Ở bảng điểm bấm "Xuất Excel (.xlsx)".
  2. Mở tệp bằng Excel hoặc LibreOffice.
- Kết quả mong đợi:
  - Tệp `bang-diem.xlsx`, trang "Bảng điểm", hàng tiêu đề in đậm: STT, MSSV, Họ và tên, Trạng thái, "<tên bài> (Bài về nhà)", "<tên phiên> (Phiên trực tiếp)", "Trung bình (thang 10)".
  - Ô MSSV định dạng chữ (`@`), không đổi thành số.
  - Trạng thái "Chưa kích hoạt", "Đã kích hoạt"; ô bài Khoa vắng để trống; số liệu khớp bảng trên web.

## TC-CLS-042: Bảng điểm khớp kết quả từng hoạt động đã công bố

- Đối chiếu: AC-22, BR-TEA-13, RB-60
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: lớp Huy "CSC10001 · Nhóm 1" (10 người) có bài 5 câu đã đóng; Huy mở live lớp quiz 5 câu, 6 người gắn MSSV đúng, 1 người "Ngoài danh sách" chưa ghép, rồi kết thúc.
- Bước:
  1. Huy `GET /activities/{id bài}/report` và báo cáo live.
  2. Huy `GET /classes/{id}/gradebook`.
  3. Huy ghép tay người "Ngoài danh sách" với `learner05@hcmus.edu.vn`, gọi lại bảng điểm.
  4. Huy mở lại bài 5 câu (`PATCH /assignments/{id}` với `status: "OPEN"`), gọi lại bảng điểm.
- Kết quả mong đợi:
  - Bước 2: mỗi ô bằng số câu đúng chia 5 nhân 10 của đúng người trong báo cáo; live chỉ có ô cho 6 người đã gắn; người "Ngoài danh sách" không có ô.
  - Bước 3: Phạm Gia Hân có ô ở cột live.
  - Bước 4: cột bài 5 câu tạm biến khỏi bảng điểm (bài chưa đóng lại).

## TC-CLS-043: Điểm của tôi

- Đối chiếu: AC-22, BR-LRN-09, RB-60
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/gradebook/gradebook.service.spec.ts` ("getMyGrades chỉ có điểm của người gọi, giữ null và xếp cột theo thời gian"; "getMyGrades tính ô như bảng điểm lớp: theo số câu có chấm và điểm tự luận đã duyệt"; "getMyGrades tải một lần cho mọi lớp, chỉ bài làm của người gọi, chia cột đúng lớp (SCRUM-285)")
- Tiền điều kiện: Minh ở lớp của Hà và lớp của Huy; bài 5 câu lớp Huy đã đóng (Minh đúng 3 câu); bài 10 câu lớp Hà đang mở.
- Bước:
  1. Minh mở `/learn/grades` (Điểm của tôi).
  2. Xem response `GET /api/v1/me/grades`.
- Kết quả mong đợi:
  - Có hai khối lớp; lớp Huy có cột bài 5 câu, ô Minh 6; lớp Hà hiện "Lớp chưa có điểm đã công bố.".
  - Ô không tham gia hiện "Chưa có điểm"; trung bình chỉ tính ô có điểm.
  - Response không có `rows`, `accountId` hay tên của người khác.

## TC-CLS-044: Người học không xem được điểm người khác

- Đối chiếu: AC-22, BR-LRN-09, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: lớp Huy có bài 5 câu đã đóng; Minh và Trang đều có điểm.
- Bước:
  1. Minh `GET /classes/{id lớp Huy}/gradebook` và `GET /classes/{id lớp Huy}/gradebook.xlsx`.
  2. Minh `GET /me/grades`; tìm email, tên, MSSV của Trang trong response.
  3. Minh mở `/teacher/classes/{id lớp Huy}` trên web.
  4. `outside@hcmus.edu.vn` (không ở lớp nào) `GET /me/grades`.
- Kết quả mong đợi:
  - Bước 1: `403 NOT_OWNER`, không trả tệp.
  - Bước 2: chỉ có ô của Minh; không có thông tin của Trang.
  - Bước 3: trang không có quyền ("Trang này dành cho Giảng viên").
  - Bước 4: `200 { "classes": [] }`; web hiện "Chưa có lớp đang học".

## TC-CLS-045: Chọn người không lặp, chia nhóm đều

- Đối chiếu: AC-34, BR-TEA-23, RB-94
- Ưu tiên: P3
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `libs/shared/contracts/src/lib/classroom-tools.spec.ts` (pickNext (RB-94) › "chọn 30 lần trong lớp 30 người không lặp ai, lần thứ 31 báo hết lượt"; "không chọn người vắng (không có trong danh sách được chọn)"; splitIntoGroups (RB-94) › "chia 30 người thành 4 nhóm 8, 8, 7, 7, mỗi người một nhóm"; "chia theo số người mỗi nhóm: 30 người, 8 người mỗi nhóm thành 4 nhóm"; "báo lỗi khi ngoài giới hạn hoặc không đủ người")
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" có 30 người học.
- Bước:
  1. Mở "Chọn người, chia nhóm", tab "Chọn người trả lời", bấm "Chọn" 30 lần.
  2. Bấm "Chọn" lần 31, rồi "Lượt mới".
  3. Bỏ đánh dấu "Có mặt hôm nay" cho 2 người, chọn tiếp cả lượt.
  4. Tab "Chia nhóm": "Theo số nhóm" 4, bấm "Chia nhóm"; đổi sang "Theo số người mỗi nhóm" 8; thử số nhóm 1 và 21.
- Kết quả mong đợi:
  - Bước 1: 30 tên khác nhau; dòng "Còn 0/30 người chưa được gọi trong lượt này".
  - Bước 2: hiện "Đã chọn hết lượt. Bấm \"Lượt mới\" để chọn lại từ đầu."; nút Chọn bị tắt; Lượt mới đặt lại 30/30.
  - Bước 3: hai người vắng không bao giờ được chọn; hiện "2 người vắng.".
  - Bước 4: 4 nhóm 8, 8, 7, 7; theo 8 người thì 4 nhóm; 1 và 21 bị báo lỗi (giới hạn 2 đến 20).
- Ghi chú: BRD xếp chọn người, chia nhóm vào v1.1 (mục 7.7, BR-TEA-23) nhưng code hiện hiện nút "Chọn người, chia nhóm" ở chi tiết lớp v1.0, không qua cờ tính năng.

## TC-CLS-046: Màn Chọn người, chia nhóm trên web

- Đối chiếu: BR-TEA-23, RB-94, NFR-05
- Ưu tiên: P3
- Loại: Phân quyền
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" có 30 người, Chi vừa bị loại; Huy cùng tổ chức.
- Bước:
  1. Hà mở `/teacher/classes/{id}/tools`, theo dõi tab Network.
  2. Bấm phím cách ba lần ở tab "Chọn người trả lời".
  3. Chia 3 nhóm, đặt "Tên nhóm 1" là "Nhóm Cây AVL".
  4. Huy mở `/teacher/classes/{id lớp Hà}/tools`.
  5. Hà mở công cụ của một lớp chưa có sinh viên.
- Kết quả mong đợi:
  - Bước 1: phụ đề "CSC10004 · Nhóm 2 · 29 sinh viên · chạy trên máy này, không lưu lên máy chủ"; Chi không có trong danh sách.
  - Bước 2: mỗi lần bấm chọn một người; không có yêu cầu ghi (`POST`, `PUT`, `PATCH`, `DELETE`) nào gửi lên API.
  - Bước 3: tên nhóm đổi trên màn; roster và bảng điểm không đổi.
  - Bước 4: trang "Đây không phải lớp của bạn".
  - Bước 5: "Lớp chưa có sinh viên".

## TC-CLS-047: Nhật ký thao tác của lớp

- Đối chiếu: RB-69, NFR-07
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e (unit đã kiểm từng sự kiện `audit.action` ở `classes.service.spec.ts`, chưa có kiểm tra dòng nhật ký thật)
- Tiền điều kiện: Hà; tài khoản quản trị nền tảng `vanhanh@hcmus.edu.vn`.
- Bước:
  1. Hà tạo lớp "CSC10004 · Nhóm 6", đổi mã, nhập 1 sinh viên mới (22120301, Bùi Ngọc Hà, `ha.bn@hcmus.edu.vn`), loại sinh viên đó, lưu trữ rồi mở lại lớp.
  2. `vanhanh@hcmus.edu.vn` `GET /platform-admin/audit-logs?orgId=<HCMUS>`; mở `/platform/audit` ở trang quản trị.
  3. Hà và `vinh.lq@hcmus.edu.vn` gọi `GET /platform-admin/audit-logs`.
- Kết quả mong đợi:
  - Bước 2: có các dòng `class.create`, `class.code_reset`, `class.roster_import`, `org.invite`, `class.learner_remove`, `class.archive`, `class.unarchive`, mỗi dòng có chủ thể, đối tượng, tổ chức, thời điểm; không chứa email, tên hay token.
  - Bước 3: `403`.

## TC-CLS-048: Trang lớp và bảng điểm ở màn hẹp, bằng bàn phím

- Đối chiếu: NFR-05
- Ưu tiên: P3
- Loại: Trợ năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: lớp "CSC10004 · Nhóm 2" có roster 30 người và bảng điểm có 3 cột; Minh có điểm.
- Bước:
  1. Đặt bề ngang 360px, Minh mở `/learn/join-class`, `/groups`, `/learn/grades`.
  2. Đặt bề ngang 1024px, Hà mở chi tiết lớp, chỉ dùng phím Tab, Enter, Esc để: đổi tên, mở hộp mã QR, đóng hộp, mở hộp "Nhập sinh viên".
  3. Bật trình đọc màn hình (VoiceOver), đọc bảng điểm.
- Kết quả mong đợi:
  - Bước 1: không tràn ngang trang; bảng điểm cuộn ngang trong vùng riêng; nút "Vào lớp" có nhãn.
  - Bước 2: mọi thao tác làm được bằng bàn phím, tiêu điểm nhìn thấy được, Esc đóng hộp thoại.
  - Bước 3: bảng có tiêu đề "Bảng điểm CSC10004 · Nhóm 2"; trạng thái "Đã kích hoạt", "Chưa kích hoạt", "Đã rời lớp" đọc bằng chữ, không chỉ bằng màu.

## TC-CLS-049: Gói Miễn phí chặn tính năng Pro, lớp thứ 4 và người học vượt hạn mức

- Đối chiếu: AC-60, AC-61, RB-125, RB-134
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/classes/personal-class.spec.ts` ("gói Miễn phí: tính năng Pro bị chặn, lớp thứ 4 bị chặn kèm hạn mức 3 lớp"; "đủ người học theo gói thì người mới nhận CLASS_FULL"); `apps/api/src/modules/platform-system/plans.service.spec.ts`
- Tiền điều kiện: Khoa (`khoa.nd@hcmus.edu.vn`) chưa gán gói, có 2 lớp.
- Bước:
  1. Khoa `GET /me`.
  2. Khoa mở bảng điểm, tải Excel, xem trước và nhập danh sách, thêm một sinh viên, tạo môn, tạo trò chơi, giao bài có bật "Ghi nhận rời trang".
  3. Khoa tạo lớp thứ ba, rồi lớp thứ tư.
  4. Chủ lớp đã đủ người học theo gói; Đạt nhập mã lớp; Yến (đang học lớp khác của Khoa) nhập cùng mã.
- Kết quả mong đợi:
  - Bước 1: `plan.code` là `personal-free`, hạn mức 3 lớp, 50 người học.
  - Bước 2: mọi yêu cầu trả `403 PLAN_FEATURE_REQUIRED`.
  - Bước 3: lớp thứ ba `201`; lớp thứ tư `422 PLAN_LIMIT_REACHED`, câu báo nêu "tối đa 3 lớp".
  - Bước 4: Đạt nhận `422 CLASS_FULL` kèm câu báo cho chủ lớp; Yến vào được.

## TC-CLS-050: Gán Cá nhân Pro, rồi Pro hết hạn quá 7 ngày

- Đối chiếu: AC-61, RB-125, RB-126
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/classes/personal-class.spec.ts` ("được gán Cá nhân Pro thì tạo được lớp thứ 4, lớp cũ có ngay bảng điểm"; "Pro hết hạn quá 7 ngày")
- Tiền điều kiện: Khoa đang ở gói Miễn phí, có 3 lớp; quản trị nền tảng `vanhanh@hcmus.edu.vn`.
- Bước:
  1. Khoa tự gọi `POST /platform-admin/accounts/{id}/subscriptions`; quản trị gán gói tổ chức cho Khoa.
  2. Quản trị gán Cá nhân Pro không hết hạn. Khoa tạo lớp thứ tư, mở bảng điểm lớp đầu tiên.
  3. Quản trị gán Cá nhân Pro đã hết hạn 8 ngày trước. Khoa mở bảng điểm, tải Excel, tạo lớp, mở live lớp, giao bài cho lớp cũ.
- Kết quả mong đợi:
  - Bước 1: `403 PLATFORM_ADMIN_ONLY`; `400 VALIDATION_FAILED`.
  - Bước 2: lớp thứ tư tạo được, bảng điểm mở được.
  - Bước 3: bảng điểm và Excel `200`; tạo lớp `422 PLAN_LIMIT_REACHED`; live lớp `403 PLAN_FEATURE_REQUIRED`; giao bài `201`.

## Ngoài phạm vi

- Bài kiểm tra giấy, bài tự luận có AI gợi ý điểm, cột `PAPER_EXAM` và `ESSAY_EXAM` của bảng điểm, trò chơi lớp học, phòng thi, đồng hồ phòng thi, app di động (v1.1, sau cờ `NEXT_PUBLIC_PAPER_EXAMS`, `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS`); dùng nhóm làm đội trong trò chơi trình chiếu (RB-86).
- Mời thành viên tổ chức, lời mời hết hạn, đổi vai trò, cổng quản trị ở `apps/admin` (mô-đun Tổ chức). Ca liên kết kích hoạt hết hạn chung (`organizations.spec.ts`) thuộc mô-đun đó.
- Giao bài, làm bài, nộp, đóng, mở lại và đổi tên bài đã giao, thêm đáp án chấp nhận rồi chấm lại, giao bài cho sinh viên chưa kích hoạt (RB-59), theo dõi trạng thái từng người (mô-đun Bài giao). Ở đây chỉ kiểm phần roster và tỷ lệ theo lớp.
- Live lớp không đăng nhập, ghép MSSV, "Ngoài danh sách", biểu mẫu live (mô-đun Live). Ở đây chỉ kiểm cột live trong bảng điểm.
- Báo cáo hoạt động và tệp CSV báo cáo (mô-đun Báo cáo).
- Xoá tài khoản và "Tài khoản đã xoá" trong bảng điểm, điều khoản, tải dữ liệu của tôi (mô-đun Tài khoản).
- Giới hạn tần suất chung, Sentry, sao lưu, đo tải 1000 người (mô-đun Vận hành và phi chức năng).
