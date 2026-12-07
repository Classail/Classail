# Test case: Tổ chức và trang quản trị

Mô-đun gồm: đăng ký tổ chức theo gói ở web (`/org/new`, A-01); mời thành viên bằng email đã có tài khoản (TH1) và email mới (TH2); nhận, từ chối lời mời (`/invitations/{memberId}`, I-01); kích hoạt tài khoản TH2 (`/activate/{token}`, I-02); danh sách thành viên, đổi vai trò Giảng viên và Người học, loại thành viên, gửi lại lời mời trên trang quản trị riêng `apps/admin` (`/org/members`, `/org/invite`, A-02, A-03); tài khoản quản trị tổ chức chỉ dùng cổng quản trị (RB-43); đăng nhập riêng của trang quản trị, trang không có quyền, chuyển hướng từ `/org/members` cũ của web; đổi tổ chức đang dùng (RB-31). Tài khoản mẫu theo seed: Lê Quang Vinh `vinh.lq@hcmus.edu.vn` (quản trị tổ chức HCMUS), Nguyễn Thu Hà `ha.nt@hcmus.edu.vn` và Phạm Quang Huy `huy.pq@hcmus.edu.vn` (Giảng viên HCMUS), Lương Hải Yến `yen.lh@csc.hcmus.edu.vn` (Giảng viên Trung tâm Tin học), Ngô Thanh Phong `phong.nt@hcmus.edu.vn` (Giảng viên Trung tâm Tin học, Người học HCMUS), Trần Minh `minh.tran@hcmus.edu.vn` (Người học HCMUS, có lời mời Giảng viên đang chờ từ Trung tâm Tin học), Lê Thu Trang `trang.lt@hcmus.edu.vn` (Người học HCMUS), Trịnh Bảo Châu `canhan@hcmus.edu.vn` (soạn quiz ngoài tổ chức), Đội vận hành Aquora `vanhanh@hcmus.edu.vn` (quản trị nền tảng). Bộ API e2e dùng thêm Khoa `khoa.nd@hcmus.edu.vn`, Đạt, Tuấn, Linh trong `apps/api-e2e/src/support/data.ts`. Tổ chức có sẵn: "Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM" (tên miền hcmus.edu.vn) và "Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên" (csc.hcmus.edu.vn). Dữ liệu tạo mới khi thử: tài khoản chưa dùng `qtv.daotao@hcmus.edu.vn`, email chưa có tài khoản `an.nv@hcmus.edu.vn` (Nguyễn Văn An), tổ chức "Khoa Công nghệ Thông tin, Trường ĐH Khoa học Tự nhiên". Lệnh ghi lên Supabase dev dùng chung phải hỏi chủ dự án trước; nên chạy trên Postgres tạm của api-e2e hoặc staging.

## Tóm tắt

| Mã         | Tên                                                              | Đối chiếu                             | Ưu tiên | Mức      | Tự động            |
| ---------- | ---------------------------------------------------------------- | ------------------------------------- | ------- | -------- | ------------------ |
| TC-ORG-001 | Đăng ký tổ chức bằng tài khoản chưa dùng                         | AC-17, BR-12, BR-ORG-01, RB-44        | P1      | Web e2e  | Ứng viên           |
| TC-ORG-002 | Tài khoản đã soạn quiz không đăng ký được tổ chức                | AC-17, BR-ORG-01, RB-44               | P1      | Unit     | Đã có              |
| TC-ORG-003 | Giảng viên mở form đăng ký thấy cảnh báo, nút bị khoá            | BR-ORG-01, RB-44                      | P2      | Web e2e  | Ứng viên           |
| TC-ORG-004 | Tên tổ chức trùng sau chuẩn hoá bị chặn                          | BR-ORG-01                             | P2      | Unit     | Đã có              |
| TC-ORG-005 | Kiểm tra đầu vào khi đăng ký tổ chức                             | BR-ORG-01, DR-11                      | P2      | API e2e  | Ứng viên           |
| TC-ORG-006 | Đổi tên, tên miền tổ chức                                        | BR-ORG-01, RB-43                      | P3      | Unit     | Đã có              |
| TC-ORG-007 | Xem trước lời mời phân loại từng email                           | BR-ORG-02, RB-44                      | P2      | Unit     | Đã có              |
| TC-ORG-008 | Hộp thoại Mời thành viên trên trang quản trị                     | BR-ORG-02, RB-95                      | P2      | Web e2e  | Ứng viên           |
| TC-ORG-009 | Mời email đã có tài khoản (TH1), mời lặp không trùng             | AC-17, BR-ORG-04, RB-32, RB-95        | P1      | API e2e  | Đã có              |
| TC-ORG-010 | Mời email chưa có tài khoản (TH2)                                | AC-17, BR-12, BR-ORG-04, RB-32, RB-95 | P1      | API e2e  | Ứng viên           |
| TC-ORG-011 | Chặn lời mời xung đột vai trò (BUSY, ADMIN)                      | AC-17, BR-ORG-02, RB-44               | P1      | Unit     | Đã có              |
| TC-ORG-012 | Một email lỗi không làm hỏng cả lượt mời                         | BR-ORG-02, NFR-03                     | P2      | Unit     | Đã có              |
| TC-ORG-013 | Kiểm tra đầu vào lời mời và kích hoạt                            | BR-ORG-02, BR-ORG-04                  | P3      | API e2e  | Ứng viên           |
| TC-ORG-014 | Người được mời TH1 chấp nhận từ thông báo                        | AC-17, BR-ORG-04, RB-31, RB-95        | P1      | Web e2e  | Ứng viên           |
| TC-ORG-015 | Từ chối lời mời không đổi tài khoản                              | BR-ORG-04, RB-33                      | P2      | API e2e  | Đã có              |
| TC-ORG-016 | Lời mời hết hạn không chấp nhận được                             | RB-32, RB-33, NFR-09                  | P2      | API e2e  | Đã có              |
| TC-ORG-017 | Người khác không xem, không trả lời lời mời                      | RB-19, NFR-02, BR-ORG-04              | P1      | API e2e  | Đã có              |
| TC-ORG-018 | Trả lời lặp, trạng thái sai, xung đột lúc chấp nhận              | RB-33, RB-44, NFR-03                  | P2      | Unit     | Đã có              |
| TC-ORG-019 | Kích hoạt tài khoản TH2 rồi chấp nhận lời mời                    | AC-17, BR-ORG-04, RB-32, RB-62        | P1      | Web e2e  | Ứng viên           |
| TC-ORG-020 | Liên kết kích hoạt hết hạn hoặc không tồn tại                    | RB-32, RB-33                          | P2      | API e2e  | Đã có              |
| TC-ORG-021 | Gửi lại email kích hoạt không lộ email                           | RB-57, RB-70, NFR-10                  | P2      | Unit     | Đã có              |
| TC-ORG-022 | Gửi lại email kích hoạt tối đa 5 lần mỗi giờ                     | RB-57, RB-70                          | P2      | Unit     | Đã có              |
| TC-ORG-023 | Người học do quản trị viên mời bằng email mới kích hoạt          | BR-ORG-04, RB-33                      | P2      | API e2e  | Ứng viên           |
| TC-ORG-024 | Tài khoản chưa kích hoạt có lời mời hết hạn không đăng nhập được | RB-33                                 | P2      | Kiểm tay | Kiểm tay           |
| TC-ORG-025 | Danh sách thành viên: thống kê, lọc, tìm, phân trang             | BR-ORG-03                             | P2      | Web e2e  | Ứng viên           |
| TC-ORG-026 | Đổi vai trò giữa Giảng viên và Người học                         | BR-ORG-03, RB-31, RB-44               | P2      | Unit     | Đã có              |
| TC-ORG-027 | Không đổi vai trò sang hay khỏi Quản trị                         | AC-17, RB-44                          | P1      | API e2e  | Đã có              |
| TC-ORG-028 | Không loại được quản trị viên cuối cùng                          | AC-17, RB-44                          | P1      | API e2e  | Đã có              |
| TC-ORG-029 | Hai quản trị viên loại nhau cùng lúc                             | RB-44, NFR-03                         | P2      | API e2e  | Ứng viên           |
| TC-ORG-030 | Loại thành viên không xoá quiz, lớp, kết quả                     | BR-ORG-03, RB-34                      | P1      | API e2e  | Đã có              |
| TC-ORG-031 | Không thao tác được dòng thành viên của tổ chức khác             | RB-19, NFR-02                         | P1      | Unit     | Đã có              |
| TC-ORG-032 | Gửi lại lời mời đang chờ, mời lại người đã từ chối               | BR-ORG-03, RB-32                      | P2      | API e2e  | Đã có              |
| TC-ORG-033 | Giới hạn tần suất gửi lại lời mời                                | RB-70, NFR-10                         | P3      | API e2e  | Ứng viên           |
| TC-ORG-034 | API quản trị chỉ cho quản trị viên của đúng tổ chức              | RB-43, NFR-02, BR-01                  | P1      | API e2e  | Đã có              |
| TC-ORG-035 | Tài khoản quản trị không soạn quiz, không xem lớp                | AC-17, RB-43                          | P1      | API e2e  | Đã có              |
| TC-ORG-036 | Tài khoản quản trị không mở live, không vào lớp, không làm bài   | AC-17, RB-43, BR-01                   | P1      | API e2e  | Ứng viên           |
| TC-ORG-037 | Tài khoản quản trị mở trang web thường nhận trang không có quyền | AC-17, RB-43                          | P1      | Web e2e  | Ứng viên           |
| TC-ORG-038 | Tài khoản không phải quản trị tổ chức mở trang quản trị          | AC-17, RB-43, RB-98                   | P1      | Web e2e  | Ứng viên           |
| TC-ORG-039 | Đăng nhập riêng của trang quản trị và returnTo an toàn           | RB-43, NFR-02                         | P2      | Web e2e  | Ứng viên           |
| TC-ORG-040 | Chuyển hướng từ /org/members, /org/invite cũ của web             | RB-43, BR-ORG-03                      | P2      | Web e2e  | Ứng viên           |
| TC-ORG-041 | Đổi tổ chức đang dùng trong Cài đặt                              | RB-31, BR-TEA-01                      | P2      | Web e2e  | Ứng viên           |
| TC-ORG-042 | Chọn tổ chức chưa tham gia bị từ chối                            | RB-31, RB-19                          | P2      | Unit     | Gộp vào TC-ACC-035 |
| TC-ORG-043 | Nhật ký ghi thao tác tổ chức, không chứa email                   | AC-25, RB-69, NFR-07                  | P2      | API e2e  | Ứng viên           |
| TC-ORG-044 | Trang Thành viên dùng được bằng bàn phím                         | NFR-05                                | P3      | Kiểm tay | Kiểm tay           |
| TC-ORG-045 | Trang quản trị bằng tiếng Anh                                    | BR-20, RB-96                          | P3      | Kiểm tay | Kiểm tay           |
| TC-ORG-046 | Luồng AC-17 đầy đủ với email thật trên staging                   | AC-17, BR-12, BR-ORG-01..04, RB-95    | P1      | Kiểm tay | Kiểm tay           |

## TC-ORG-001: Đăng ký tổ chức bằng tài khoản chưa dùng

- Đối chiếu: AC-17, BR-12, BR-ORG-01, RB-44, DR-11
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Tài khoản `qtv.daotao@hcmus.edu.vn` vừa đăng ký và xác minh email, đã đồng ý điều khoản, chưa soạn quiz, chưa có lớp, lượt làm hay vai trò ở tổ chức nào. Chưa có tổ chức tên "Khoa Công nghệ Thông tin, Trường ĐH Khoa học Tự nhiên".
- Bước:
  1. Chưa đăng nhập, mở `/org/new`. Thấy ba thẻ gói; bấm "Chọn Enterprise".
  2. Trang chuyển sang `/login?returnTo=%2Forg%2Fnew%3Fplan%3Denterprise`. Đăng nhập bằng `qtv.daotao@hcmus.edu.vn`.
  3. Sau đăng nhập, kiểm tra đang ở bước 2 với thẻ "Gói đã chọn: Enterprise". Bấm "Đổi gói", chọn lại "Chọn Enterprise".
  4. Nhập "Tên trường / tổ chức" là "Khoa Công nghệ Thông tin, Trường ĐH Khoa học Tự nhiên", "Tên miền email" là "fit.hcmus.edu.vn". Ô "Người đại diện" hiện tên và email đang đăng nhập, chỉ đọc.
  5. Bấm "Tạo tổ chức".
  6. Gọi `GET /api/v1/me` bằng token của tài khoản này.
- Kết quả mong đợi:
  - Bước 5: `POST /organizations` trả 201 với `name` đã trim, `domain` = "fit.hcmus.edu.vn", `plan` = "enterprise", `memberCount` = 1. Toast "Đã tạo tổ chức"; trình duyệt sang `<ADMIN_URL>/org/members`.
  - Bước 6: `memberships` có đúng một dòng vai trò ADMIN của tổ chức mới, `activeOrgId` là id tổ chức mới, `modes` = `["admin"]`, `canTeachClasses` = false.
  - Trong database có một dòng `org_members` ADMIN, JOINED cho tài khoản này.
- Ghi chú: BRD chỉ có gói Enterprise; web hiện ba gói mẫu (Miễn phí, Tiêu chuẩn, Enterprise) nhưng máy chủ không nhận gói, gói nào cũng tạo tổ chức `plan` = "enterprise".

## TC-ORG-002: Tài khoản đã soạn quiz không đăng ký được tổ chức

- Đối chiếu: AC-17, BR-ORG-01, RB-44
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (create: "chặn tài khoản đã soạn quiz, dạy hoặc học (ACCOUNT_IN_USE, RB-44)", "cho tài khoản quản trị của tổ chức khác đăng ký thêm")
- Tiền điều kiện: `canhan@hcmus.edu.vn` (Trịnh Bảo Châu) có 4 quiz, không thuộc tổ chức nào. Vinh là quản trị HCMUS.
- Bước:
  1. Đăng nhập web bằng `canhan@hcmus.edu.vn`, mở `/org/new?plan=enterprise`. Thấy form, không có cảnh báo trước (web không biết số quiz).
  2. Nhập tên "Nhóm Tin học Ứng dụng HCMUS", bấm "Tạo tổ chức".
  3. Gọi `POST /api/v1/organizations` với `{ "name": "Nhóm Tin học Ứng dụng HCMUS" }` bằng token của Vinh (đối chứng).
- Kết quả mong đợi:
  - Bước 2: API trả 422 `ACCOUNT_IN_USE`, detail "Tài khoản này đã dùng để soạn quiz, dạy hoặc học. Hãy đăng ký tổ chức bằng email khác." Web hiện khung cảnh báo "Cần một tài khoản quản trị riêng", nút "Tạo tổ chức" bị khoá. Không có tổ chức mới, quiz của Châu giữ nguyên.
  - Bước 3: 201, Vinh là quản trị của thêm tổ chức thứ hai (tài khoản quản trị của tổ chức khác được đăng ký thêm).

## TC-ORG-003: Giảng viên mở form đăng ký thấy cảnh báo, nút bị khoá

- Đối chiếu: BR-ORG-01, RB-44
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà là Giảng viên HCMUS; Trang là Người học HCMUS.
- Bước:
  1. Đăng nhập web bằng `ha.nt@hcmus.edu.vn`, mở `/org/new?plan=enterprise`.
  2. Thử bấm "Tạo tổ chức" và nhấn Enter trong ô tên.
  3. Lặp lại với `trang.lt@hcmus.edu.vn`.
- Kết quả mong đợi:
  - Ngay khi mở trang thấy Notice "Cần một tài khoản quản trị riêng" với chữ "Tài khoản này đang dùng để dạy hoặc học nên không đăng ký tổ chức được...".
  - Nút "Tạo tổ chức" bị khoá; không có yêu cầu `POST /organizations` nào được gửi.

## TC-ORG-004: Tên tổ chức trùng sau chuẩn hoá bị chặn

- Đối chiếu: BR-ORG-01
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (create: "chặn tên trùng tổ chức đã có sau khi chuẩn hoá (ORG_NAME_EXISTS 409, BR-ORG-01)"; normalizeOrgName: "NFC, bỏ khoảng trắng đầu cuối, gộp khoảng trắng, chữ thường")
- Tiền điều kiện: Tài khoản chưa dùng `qtv.daotao@hcmus.edu.vn`. Đã có tổ chức "Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM".
- Bước:
  1. Ở bước 2 của `/org/new`, nhập tên " trường đại học KHOA HỌC tự nhiên, ĐHQG TP.HCM " rồi bấm "Tạo tổ chức".
  2. Đổi tên thành "Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM - Cơ sở 2" rồi bấm lại.
- Kết quả mong đợi:
  - Bước 1: 409 `ORG_NAME_EXISTS`, `errors` có `{ field: "name" }`; ô tên hiện "Tên tổ chức đã được dùng. Hãy chọn tên khác."; không tạo tổ chức, tài khoản chưa thành tài khoản quản trị.
  - Bước 2: 201, tạo được.
- Ghi chú: code hiện không có ràng buộc unique ở database (JSDoc assertNameAvailable), hai yêu cầu cùng tên gửi đồng thời vẫn có thể lọt; BRD yêu cầu không trùng. Kiểm thêm bằng tay: gửi hai `POST /organizations` cùng tên song song từ hai tài khoản chưa dùng, mong đợi chỉ một 201.

## TC-ORG-005: Kiểm tra đầu vào khi đăng ký tổ chức

- Đối chiếu: BR-ORG-01, DR-11
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Tài khoản chưa dùng, có token.
- Bước: gọi `POST /api/v1/organizations` lần lượt với:
  1. `{ "name": "K" }`
  2. `name` dài 121 ký tự.
  3. `{ "name": "Khoa Vật lý HCMUS", "domain": "hcmus" }`
  4. `{ "name": "Khoa Vật lý HCMUS", "domain": "  PHYS.HCMUS.EDU.VN " }`
  5. Với tài khoản chưa dùng khác: `{ "name": "Khoa Hoá học HCMUS", "domain": "" }`
  6. Không gửi `Authorization`.
- Kết quả mong đợi:
  - Bước 1: 400 `VALIDATION_FAILED`, lỗi trường `name` "Tên tổ chức cần ít nhất 2 ký tự."
  - Bước 2: 400, "Tên tổ chức tối đa 120 ký tự."
  - Bước 3: 400, lỗi trường `domain` "Tên miền chưa đúng định dạng, ví dụ hcmus.edu.vn."
  - Bước 4: 201, `domain` = "phys.hcmus.edu.vn".
  - Bước 5: 201, `domain` = null.
  - Bước 6: 401 `UNAUTHENTICATED`.
  - Web: tên trống hiện "Nhập tên trường hoặc tổ chức."; tên miền sai hiện "Tên miền chưa đúng, ví dụ hcmus.edu.vn." mà không gọi API.

## TC-ORG-006: Đổi tên, tên miền tổ chức

- Đối chiếu: BR-ORG-01, RB-43
- Ưu tiên: P3
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (get và update: "đổi tên trùng tổ chức khác thì ORG_NAME_EXISTS, giữ tên của chính mình thì được (BR-ORG-01)", "chỉ ghi trường có trong dto; domain null hoặc rỗng thì xoá tên miền", "chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY)")
- Tiền điều kiện: Vinh quản trị HCMUS (id `0a000000-0000-4000-8000-000000000001`).
- Bước:
  1. Vinh gọi `PATCH /organizations/{hcmus}` với `{ "name": "trung tâm tin học, trường đh khoa học tự nhiên" }`.
  2. Vinh gọi với `{ "name": "trường đại học khoa học tự nhiên, đhqg tp.hcm" }`.
  3. Vinh gọi với `{ "domain": null }`.
  4. Hà gọi với `{ "name": "HCMUS" }`.
- Kết quả mong đợi:
  - Bước 1: 409 `ORG_NAME_EXISTS` (trùng Trung tâm Tin học).
  - Bước 2: 200, tên đổi hoa thường của chính mình được nhận.
  - Bước 3: 200, `domain` = null, tên giữ nguyên.
  - Bước 4: 403 `ADMIN_ACCOUNT_ONLY`, tên không đổi.
- Ghi chú: trang quản trị hiện chưa có màn sửa tên, tên miền tổ chức; chỉ thử được qua API.

## TC-ORG-007: Xem trước lời mời phân loại từng email

- Đối chiếu: BR-ORG-02, RB-44
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (previewInvitations và invite: "phân loại INVALID, SKIP, BUSY, ADMIN, TH1, TH2 theo thứ tự nhập (BR-ORG-02)", "email trùng trong cùng yêu cầu thì lần sau là SKIP", "SKIP khi đã JOINED hoặc lời mời PENDING, INACTIVE còn hạn", "xem trước không ghi gì, không gọi Supabase, không phát sự kiện")
- Tiền điều kiện: Vinh quản trị HCMUS. `canhan@hcmus.edu.vn` có tài khoản, không thuộc tổ chức. `an.nv@hcmus.edu.vn` chưa có tài khoản.
- Bước:
  1. Vinh gọi `POST /organizations/{hcmus}/invitations/preview` với `emails` = ["an.nv@", "canhan@hcmus.edu.vn", "an.nv@hcmus.edu.vn", "AN.NV@hcmus.edu.vn", "trang.lt@hcmus.edu.vn"], `role` = "TEACHER".
  2. Đếm `org_members` và `accounts` có email `an.nv@hcmus.edu.vn` trước và sau.
- Kết quả mong đợi:
  - `items` giữ đúng thứ tự nhập: INVALID, TH1, TH2, SKIP (trùng trong yêu cầu), SKIP (Trang đã JOINED).
  - Không có dòng `org_members` hay `accounts` mới, không gọi Supabase, không có thông báo hay nhật ký.

## TC-ORG-008: Hộp thoại Mời thành viên trên trang quản trị

- Đối chiếu: BR-ORG-02, RB-95
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Vinh đã đăng nhập trang quản trị.
- Bước:
  1. Mở `/org/members`, bấm "Mời thành viên".
  2. Ô "Email (mỗi dòng một email)" nhập ba dòng: `canhan@hcmus.edu.vn`, `an.nv@`, `an.nv@hcmus.edu.vn`. Vai trò "Giảng viên".
  3. Sửa dòng 2 thành `ha.nt@hcmus.edu.vn`, đổi vai trò sang "Quản trị".
  4. Dán 51 email hợp lệ.
  5. Trả về ba dòng ở bước 2 (đã sửa dòng 2 thành email hợp lệ chưa có tài khoản `binh.lt@hcmus.edu.vn`), vai trò "Giảng viên", bấm "Gửi lời mời (3)".
- Kết quả mong đợi:
  - Bước 2: "Xem trước · 3 email" có nhãn "TH1 · Mời", "Sai", "TH2 · Tạo"; báo "Email thứ 2 chưa đúng định dạng. Sửa rồi gửi lại."
  - Bước 3: dòng Hà có nhãn "Không mời" và ghi chú "Tài khoản này đang dùng để dạy hoặc học. Quản trị cần email riêng".
  - Bước 4: báo "Mỗi lần mời tối đa 50 email. Bớt email rồi gửi lại.", không gọi preview.
  - Bước 5: toast "Đã gửi 3 lời mời"; thẻ "Chờ chấp nhận" tăng 1, "Chưa kích hoạt" tăng 2; bảng có các dòng mới.
- Ghi chú: code hiện ghi nhãn TH1 là "Đã có tài khoản · nhận email và thông báo trong app", trong khi RB-95 (bổ sung 22/11) chỉ cho thông báo trong ứng dụng, không gửi email cho TH1; BR-ORG-04 còn ghi "nhận email mời", BRD cần thống nhất.

## TC-ORG-009: Mời email đã có tài khoản (TH1), mời lặp không trùng

- Đối chiếu: AC-17, BR-ORG-04, RB-32, RB-95
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Mời email đã có tài khoản (RB-32): "không tạo tài khoản trùng, mời lặp không tạo dòng trùng"); `apps/api/src/modules/organizations/organizations.service.spec.ts` (previewInvitations và invite: "TH1: dòng PENDING hạn 7 ngày, không tạo tài khoản, phát invitationCreated có accountId (RB-32)"; onInvitationCreated (RB-95): "TH1 (đã có tài khoản): không gửi email, thông báo trong ứng dụng do notifications tạo")
- Tiền điều kiện: Khoa `khoa.nd@hcmus.edu.vn` có tài khoản, chưa thuộc HCMUS.
- Bước:
  1. Vinh gọi `POST /organizations/{hcmus}/invitations` với `{ "emails": ["khoa.nd@hcmus.edu.vn"], "role": "LEARNER" }`.
  2. Gọi lại đúng yêu cầu đó.
  3. Khoa gọi `GET /me/notifications`.
- Kết quả mong đợi:
  - Bước 1: 200 hoặc 201, `items[0].outcome` = "TH1", `sent` = 1. Một dòng `org_members` PENDING, `account_id` của Khoa, `expires_at` = thời điểm mời cộng 7 ngày.
  - Bước 2: outcome "SKIP", `sent` = 0. Vẫn một tài khoản và một dòng `org_members` cho email này.
  - Bước 3: có thông báo INVITE "Lời mời vào Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM", chữ "Lê Quang Vinh mời bạn tham gia với vai trò Người học. Lời mời hết hạn sau 7 ngày."; không có email nào được gửi.

## TC-ORG-010: Mời email chưa có tài khoản (TH2)

- Đối chiếu: AC-17, BR-12, BR-ORG-04, RB-32, RB-95
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (phần service đã có ở `organizations.service.spec.ts`, "TH2: tạo người dùng Auth không mật khẩu, dòng INACTIVE, chỉ lưu hashToken, sự kiện có token gốc"; `docs/testing/e2e.md` ghi luồng TH2 còn thiếu)
- Tiền điều kiện: `an.nv@hcmus.edu.vn` chưa có tài khoản. Môi trường e2e dùng Supabase giả hoặc chưa nối Supabase.
- Bước:
  1. Vinh gọi `POST /organizations/{hcmus}/invitations` với `{ "emails": ["an.nv@hcmus.edu.vn"], "role": "TEACHER" }`.
  2. Kiểm tra database và log API.
  3. Vinh mời lại email đó với vai trò "LEARNER" khi lời mời còn hạn.
- Kết quả mong đợi:
  - Bước 1: outcome "TH2", `sent` = 1.
  - Bước 2: có một tài khoản Auth chưa xác minh, tên mặc định "an.nv"; một dòng `org_members` INACTIVE, vai trò TEACHER, hạn 7 ngày, chỉ lưu `activation_token_hash` (không lưu token gốc). Supabase được nhờ gửi email "Invite user" dẫn tới `<web>/activate/<token>`. Không tạo thông báo trong ứng dụng.
  - Bước 3: outcome "SKIP", không tạo tài khoản thứ hai.
- Ghi chú: code hiện ghi email người nhận vào log khi gửi email kích hoạt lỗi (`onInvitationCreated`, "Không gửi được email kích hoạt tới ..."), trái NFR-11 (lỗi gửi công cụ theo dõi không kèm email).

## TC-ORG-011: Chặn lời mời xung đột vai trò (BUSY, ADMIN)

- Đối chiếu: AC-17, BR-ORG-02, RB-44
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (previewInvitations và invite: "không mời Quản trị cho tài khoản đã dạy, học hoặc soạn quiz (BUSY, RB-44)", "không mời Giảng viên hay Người học cho tài khoản quản trị (ADMIN, RB-44)")
- Tiền điều kiện: Tổ chức "Khoa Công nghệ Thông tin, Trường ĐH Khoa học Tự nhiên" do `qtv.daotao@hcmus.edu.vn` quản trị (TC-ORG-001).
- Bước:
  1. Quản trị viên mới gọi `POST /organizations/{fit}/invitations` với `emails` = ["ha.nt@hcmus.edu.vn", "canhan@hcmus.edu.vn"], `role` = "ADMIN".
  2. Gọi với `emails` = ["vinh.lq@hcmus.edu.vn"], `role` = "TEACHER", rồi `role` = "LEARNER".
  3. Gọi với `emails` = ["vinh.lq@hcmus.edu.vn"], `role` = "ADMIN".
- Kết quả mong đợi:
  - Bước 1: cả hai outcome "BUSY" (Hà là Giảng viên, Châu đã soạn quiz), `sent` = 0, không ghi dòng nào.
  - Bước 2: outcome "ADMIN", `sent` = 0.
  - Bước 3: outcome "TH1" (tài khoản quản trị nhận thêm vai trò Quản trị ở tổ chức khác được).

## TC-ORG-012: Một email lỗi không làm hỏng cả lượt mời

- Đối chiếu: BR-ORG-02, NFR-03
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (previewInvitations và invite: "một email lỗi khi tạo tài khoản không làm hỏng cả yêu cầu: email đó FAILED, email khác vẫn gửi (SCRUM-288)", "sent đếm TH1 và TH2, skipped là phần còn lại")
- Tiền điều kiện: Supabase giả ném lỗi khi tạo người dùng `loi.tao@hcmus.edu.vn`.
- Bước:
  1. Vinh mời `emails` = ["loi.tao@hcmus.edu.vn", "an.nv@hcmus.edu.vn", "khoa.nd@hcmus.edu.vn"], `role` = "LEARNER".
  2. Trên trang quản trị, gửi cùng danh sách qua hộp thoại Mời.
- Kết quả mong đợi:
  - API trả 200, không trả 500: `loi.tao` có outcome "FAILED", hai email còn lại TH2 và TH1; `sent` = 2.
  - Không có dòng `org_members` cho `loi.tao`; quản trị viên gửi lại được.
  - Web hiện toast cảnh báo "Chưa gửi được lời mời cho 1 email. Thử gửi lại sau."

## TC-ORG-013: Kiểm tra đầu vào lời mời và kích hoạt

- Đối chiếu: BR-ORG-02, BR-ORG-04
- Ưu tiên: P3
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e (riêng vai trò sai đã có ở `apps/api/src/modules/accounts/accounts.service.spec.ts`, "organizations: vai trò mời không hợp lệ")
- Tiền điều kiện: Vinh có token; một liên kết kích hoạt còn hạn.
- Bước:
  1. `POST /organizations/{hcmus}/invitations` với `emails` = [].
  2. Với 51 email.
  3. Với `role` = "OWNER".
  4. Với một email dài 255 ký tự.
  5. `PATCH /organizations/{hcmus}/members/{id}` với `role` = "OWNER".
  6. `POST /activations/{token}` với `name` = " ", `password` = "Aquora@2026".
  7. Với `name` = "Nguyễn Văn An", `password` = "1234567" rồi `password` 73 ký tự.
- Kết quả mong đợi:
  - Bước 1 đến 5: 400 `VALIDATION_FAILED`, thông báo tiếng Việt: "Nhập ít nhất một email.", "Mỗi lần mời tối đa 50 email.", "Vai trò chỉ là Giảng viên, Người học hoặc Quản trị viên.", "Email tối đa 254 ký tự.", "Chỉ đổi vai trò giữa Giảng viên và Người học."
  - Bước 6: 400, lỗi trường `name` "Tên hiển thị không được để trống."
  - Bước 7: 400, "Mật khẩu cần ít nhất 8 ký tự." và "Mật khẩu tối đa 72 ký tự."
  - Không có dòng nào thay đổi; liên kết kích hoạt vẫn dùng được.

## TC-ORG-014: Người được mời TH1 chấp nhận từ thông báo

- Đối chiếu: AC-17, BR-ORG-04, RB-31, RB-95
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (phần service đã có ở `organizations.service.spec.ts`, "chấp nhận: JOINED, respondedAt, đặt activeOrgId nếu còn trống")
- Tiền điều kiện: Seed có lời mời PENDING của Trung tâm Tin học mời Trần Minh làm Giảng viên, còn hạn. Minh là Người học HCMUS, tổ chức đang dùng là HCMUS.
- Bước:
  1. Đăng nhập web bằng `minh.tran@hcmus.edu.vn`, mở `/notifications`, bấm "Xem lời mời" ở thông báo "Lời mời vào Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên".
  2. Kiểm tra trang `/invitations/{memberId}`: người mời Lương Hải Yến, vai trò Giảng viên, hạn chấp nhận; Notice "Không bắt buộc".
  3. Mở `/?settings=account`: mục "Lời mời đang chờ" có lời mời này với nút "Xem lời mời".
  4. Quay lại trang lời mời, bấm "Chấp nhận".
  5. Gọi `GET /me`.
- Kết quả mong đợi:
  - Bước 4: `POST /invitations/{id}/accept` trả 200, `status` = "JOINED". Toast "Đã tham gia tổ chức"; trang hiện "Đã tham gia Trung tâm Tin học, Trường ĐH Khoa học Tự nhiên", "Vai trò: Giảng viên."
  - Bước 5: `memberships` có HCMUS (Người học) và Trung tâm Tin học (Giảng viên); `activeOrgId` vẫn là HCMUS; `modes` gồm "teacher" và "learner"; `canTeachClasses` = true.
  - Mục "Lời mời đang chờ" không còn lời mời này.

## TC-ORG-015: Từ chối lời mời không đổi tài khoản

- Đối chiếu: BR-ORG-04, RB-33
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Từ chối lời mời không đổi tài khoản: "Linh từ chối lời mời của Trung tâm Tin học, vẫn là Người học HCMUS")
- Tiền điều kiện: Linh `linh.vm@hcmus.edu.vn` là Người học HCMUS, có lời mời PENDING của Trung tâm Tin học.
- Bước:
  1. Chụp email, tên, `active_org_id` và các dòng JOINED của Linh.
  2. Linh gọi `POST /invitations/{memberId}/decline` (hoặc bấm "Từ chối" ở `/invitations/{memberId}`).
- Kết quả mong đợi:
  - 200, dòng lời mời thành DECLINED.
  - Email, tên, tổ chức đang dùng và vai trò ở HCMUS giữ nguyên.
  - Web hiện toast "Đã từ chối lời mời" và về trang chính.

## TC-ORG-016: Lời mời hết hạn không chấp nhận được

- Đối chiếu: RB-32, RB-33, NFR-09
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Lời mời hết hạn (RB-32): "người nhận thấy lời mời đã hết hạn và không chấp nhận được")
- Tiền điều kiện: Yến có lời mời PENDING của HCMUS đã quá 7 ngày theo giờ máy chủ.
- Bước:
  1. Yến gọi `GET /invitations/{id}`.
  2. Yến gọi `POST /invitations/{id}/accept`, rồi `POST /invitations/{id}/decline`.
  3. Đặt đồng hồ máy khách lùi 8 ngày rồi mở `/invitations/{id}` trên web.
- Kết quả mong đợi:
  - Bước 1: 200, `expired` = true.
  - Bước 2: cả hai 410 `INVITATION_EXPIRED`; dòng vẫn PENDING.
  - Bước 3: web vẫn hiện "Lời mời đã hết hạn" vì tính theo giờ máy chủ, không hiện nút Chấp nhận dùng được.

## TC-ORG-017: Người khác không xem, không trả lời lời mời

- Đối chiếu: RB-19, NFR-02, BR-ORG-04
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Lời mời hết hạn (RB-32): "người khác không xem hay trả lời lời mời không gửi cho mình")
- Tiền điều kiện: Lời mời của Yến; Minh đăng nhập.
- Bước:
  1. Minh gọi `GET /invitations/{id của Yến}`, `POST .../accept`, `POST .../decline`.
  2. Minh mở `/invitations/{id của Yến}` trên web.
  3. Minh mở `/invitations/khong-co-id`.
- Kết quả mong đợi:
  - Bước 1: 403 `NOT_OWNER` "Lời mời này gửi tới tài khoản khác."; lời mời của Yến không đổi.
  - Bước 2 và 3: web chuyển sang `/forbidden?type=generic`, không hiện tên tổ chức, vai trò hay người mời.

## TC-ORG-018: Trả lời lặp, trạng thái sai, xung đột lúc chấp nhận

- Đối chiếu: RB-33, RB-44, NFR-03
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (getInvitation, acceptInvitation, declineInvitation: "chấp nhận lặp khi đã JOINED trả lại lời mời, không lỗi", "chấp nhận lời mời đã từ chối trả INVITATION_ALREADY_ANSWERED", "từ chối khi đã JOINED trả INVITATION_ALREADY_ANSWERED", "chấp nhận bị chặn khi tài khoản nay xung đột vai trò (ACCOUNT_IN_USE, RB-44)")
- Tiền điều kiện: Ba lời mời: A đã JOINED, B đã DECLINED, C mời vai trò Quản trị cho tài khoản chưa dùng.
- Bước:
  1. Bấm "Chấp nhận" hai lần liên tiếp ở lời mời A (hoặc gửi hai `POST .../accept`).
  2. Gọi `POST .../accept` cho lời mời B.
  3. Gọi `POST .../decline` cho lời mời A.
  4. Chủ lời mời C tạo một quiz (`POST /quizzes`) rồi gọi `POST .../accept` cho lời mời C.
- Kết quả mong đợi:
  - Bước 1: cả hai 200, chỉ một dòng JOINED, một dòng nhật ký chấp nhận.
  - Bước 2 và 3: 409 `INVITATION_ALREADY_ANSWERED`; web tải lại và hiện đúng trạng thái.
  - Bước 4: 422 `ACCOUNT_IN_USE` "Tài khoản của bạn xung đột vai trò với lời mời này."; lời mời C vẫn PENDING.

## TC-ORG-019: Kích hoạt tài khoản TH2 rồi chấp nhận lời mời

- Đối chiếu: AC-17, BR-ORG-04, RB-32, RB-62
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (phần service đã có ở `organizations.service.spec.ts`, "kích hoạt xong lời mời ở trạng thái PENDING, chỉ khi chấp nhận mới tạo vai trò JOINED (BR-ORG-04, RB-33)")
- Tiền điều kiện: TC-ORG-010 đã tạo lời mời TH2 vai trò Giảng viên cho `an.nv@hcmus.edu.vn`; lấy liên kết `/activate/<token>` từ email hoặc log máy dev.
- Bước:
  1. Không đăng nhập, mở `/activate/<token>`.
  2. Kiểm tra trang hiện email cố định `an.nv@hcmus.edu.vn` và câu "Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM đã tạo tài khoản cho bạn. Đặt tên và mật khẩu để bắt đầu."
  3. Nhập "Tên hiển thị" là "Nguyễn Văn An", "Mật khẩu" 8 ký tự trở lên, bấm "Kích hoạt và tiếp tục".
  4. Đồng ý điều khoản nếu được hỏi.
  5. Ở trang lời mời, bấm "Chấp nhận".
  6. Mở lại `/activate/<token>` cũ.
- Kết quả mong đợi:
  - Bước 3: `POST /activations/{token}` trả 200, `status` = "PENDING". Toast "Đã kích hoạt tài khoản"; tự đăng nhập và sang `/invitations/{memberId}`.
  - Bước 4: chưa đồng ý điều khoản thì không vào trang làm việc (RB-62).
  - Bước 5: 200, `status` = "JOINED"; Vinh thấy dòng của An ở `/org/members` với trạng thái "Đã tham gia".
  - Bước 6: trang hiện "Liên kết kích hoạt không còn hiệu lực hoặc đã dùng".

## TC-ORG-020: Liên kết kích hoạt hết hạn hoặc không tồn tại

- Đối chiếu: RB-32, RB-33
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Tài khoản chưa kích hoạt (RB-33): "liên kết kích hoạt hết hạn không dùng được", "liên kết không tồn tại trả không tìm thấy")
- Tiền điều kiện: Dòng INACTIVE có liên kết quá 7 ngày (`EXPIRED_ACTIVATION_TOKEN` trong dữ liệu e2e).
- Bước:
  1. `GET /activations/{token hết hạn}` không kèm token đăng nhập.
  2. `POST /activations/{token hết hạn}` với tên "Trịnh Như Quỳnh" và mật khẩu hợp lệ.
  3. `GET /activations/khong-co-lien-ket-nay`.
  4. Mở `/activate/{token hết hạn}` trên web.
- Kết quả mong đợi:
  - Bước 1: 200, `expired` = true, response không có `token` hay `accountId`.
  - Bước 2: 410 `ACTIVATION_EXPIRED`; dòng vẫn INACTIVE, mật khẩu không được đặt.
  - Bước 3: 404 `INVITATION_NOT_FOUND`.
  - Bước 4: web hiện "Liên kết kích hoạt đã hết hạn", "Liên kết có hiệu lực 7 ngày..." và nút "Gửi lại email kích hoạt".

## TC-ORG-021: Gửi lại email kích hoạt không lộ email

- Đối chiếu: RB-57, RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (resendActivation (F12): "email không tồn tại vẫn trả cùng phản hồi thành công, không gửi gì (không lộ email, SCRUM-288)", "tài khoản đã kích hoạt (có dòng JOINED) vẫn trả cùng phản hồi, không gửi (SCRUM-288)", "gửi lại email kích hoạt thành công cho tài khoản INACTIVE, phát invitationCreated"; resendInvitation: "INACTIVE nhận token mới, liên kết cũ hết hiệu lực")
- Tiền điều kiện: `an.nv@hcmus.edu.vn` có dòng INACTIVE; `ha.nt@hcmus.edu.vn` đã kích hoạt; `khongco@hcmus.edu.vn` không có tài khoản.
- Bước:
  1. Không đăng nhập, gọi `POST /activations/resend` lần lượt với ba email trên.
  2. Mở liên kết kích hoạt cũ của An.
- Kết quả mong đợi:
  - Cả ba trả 200 `{ "resent": true }`, nội dung phản hồi giống hệt nhau.
  - Chỉ An có token mới và email kích hoạt mới; liên kết cũ trả 404 `INVITATION_NOT_FOUND`.

## TC-ORG-022: Gửi lại email kích hoạt tối đa 5 lần mỗi giờ

- Đối chiếu: RB-57, RB-70
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (resendActivation (F12): "đã gửi 5 lần trong giờ thì không gửi nữa nhưng vẫn trả cùng phản hồi (RB-57, SCRUM-288)", "lần gửi gần nhất đã quá 1 giờ thì đếm lại từ 1")
- Tiền điều kiện: `an.nv@hcmus.edu.vn` có dòng INACTIVE, chưa gửi lại lần nào trong giờ.
- Bước:
  1. Gọi `POST /activations/resend` cho An 6 lần trong 10 phút, đổi IP sau lần thứ 5.
  2. Từ một IP, gọi tiếp tới khi vượt giới hạn của route.
  3. Trên web ở trang liên kết hết hạn, bấm "Gửi lại email kích hoạt" khi đã vượt giới hạn.
  4. Chờ quá 1 giờ, gọi lại.
- Kết quả mong đợi:
  - Bước 1: cả 6 lần trả 200 `{ "resent": true }`; chỉ 5 email được gửi (`activation_send_count` = 5).
  - Bước 2: 429 `RATE_LIMITED`, có header `Retry-After`; không đổi dữ liệu.
  - Bước 3: web báo đã vượt số lần cho phép, không hiện thành công.
  - Bước 4: gửi được lần nữa, bộ đếm về 1.
- Ghi chú: code hiện ở web báo "tối đa 3 lần" (`activate.rateLimited`), lệch RB-57 (5 lần mỗi giờ).

## TC-ORG-023: Người học do quản trị viên mời bằng email mới kích hoạt

- Đối chiếu: BR-ORG-04, RB-33
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Vinh mời `binh.lt@hcmus.edu.vn` (chưa có tài khoản) vai trò "LEARNER".
- Bước:
  1. Mở `/activate/<token>`, đặt tên "Lê Thanh Bình" và mật khẩu, bấm "Kích hoạt và tiếp tục".
  2. Kiểm tra trạng thái dòng `org_members` và trang được mở.
- Kết quả mong đợi (theo BRD): sau kích hoạt lời mời ở trạng thái chờ chấp nhận; Bình thấy trang lời mời với "Chấp nhận" và "Từ chối"; từ chối thì tài khoản không có vai trò ở HCMUS.
- Ghi chú: code hiện chuyển thẳng mọi lời mời LEARNER sang JOINED khi kích hoạt và mở `/learn` (dành cho sinh viên do giảng viên nhập, RB-56), nên người học do quản trị viên mời không có bước chấp nhận hay từ chối như BR-ORG-04, RB-33.

## TC-ORG-024: Tài khoản chưa kích hoạt có lời mời hết hạn không đăng nhập được

- Đối chiếu: RB-33
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging có Supabase thật. `binh.lt@hcmus.edu.vn` có dòng INACTIVE, lời mời đã quá 7 ngày (sửa `expires_at` trên database staging).
- Bước:
  1. Ở `/login`, đăng nhập bằng `binh.lt@hcmus.edu.vn` với một mật khẩu bất kỳ.
  2. Ở `/forgot-password`, yêu cầu mã đặt lại mật khẩu cho email này, nhập mã từ email, đặt mật khẩu mới.
  3. Đăng nhập lại bằng mật khẩu mới.
  4. Vinh bấm "Gửi lại" ở dòng của Bình, Bình dùng liên kết mới.
- Kết quả mong đợi:
  - Bước 1 đến 3: không vào được trang làm việc; thông báo không cho biết email có tồn tại hay không.
  - Bước 4: kích hoạt được bằng liên kết mới.
- Ghi chú: soát nghiệp vụ 21/11 (A14, SCRUM-186) ghi nhận tài khoản chưa kích hoạt đăng nhập được qua "Quên mật khẩu"; guard hiện không xét trạng thái kích hoạt, cần xác nhận trên staging.

## TC-ORG-025: Danh sách thành viên: thống kê, lọc, tìm, phân trang

- Đối chiếu: BR-ORG-03
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (API lọc đã có ở `organizations.service.spec.ts`, listMembers: "gồm mọi trạng thái, lọc role, status, q (BR-ORG-03)", "đánh dấu expired cho PENDING, INACTIVE quá hạn theo clock.now() (RB-32)")
- Tiền điều kiện: HCMUS có hơn 20 thành viên JOINED (seed có learner01 đến learner25), ít nhất một lời mời PENDING hết hạn, một INACTIVE, một DECLINED.
- Bước:
  1. Vinh mở `/org/members` trên trang quản trị.
  2. Đọc bốn thẻ "Thành viên", "Chờ chấp nhận", "Chưa kích hoạt", "Đã từ chối".
  3. Bấm chip "Giảng viên", rồi "Người học", rồi "Quản trị", rồi "Tất cả".
  4. Gõ "trang" vào ô "Tìm theo tên hoặc email".
  5. Gõ "khongcoai".
  6. Xoá ô tìm, bấm "Trang sau".
- Kết quả mong đợi:
  - Tiêu đề phụ hiện "Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM · Enterprise · hcmus.edu.vn".
  - Mỗi thẻ khớp số dòng theo trạng thái ở database; lời mời quá hạn có dòng "Hết hạn <ngày>" dưới nhãn trạng thái.
  - Bước 3: "Giảng viên" chỉ còn Hà, Huy; "Quản trị" chỉ còn Vinh.
  - Bước 4: chỉ còn Lê Thu Trang.
  - Bước 5: "Không có thành viên phù hợp. Thử đổi từ khoá hoặc bộ lọc."
  - Bước 6: mỗi trang 20 dòng, có "Trang 2/N · M thành viên".

## TC-ORG-026: Đổi vai trò giữa Giảng viên và Người học

- Đối chiếu: BR-ORG-03, RB-31, RB-44
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (changeMemberRole: "đổi giữa Giảng viên và Người học, kể cả lời mời chưa trả lời (RB-44)", "cùng vai trò thì trả nguyên, không ghi", "chặn người không phải quản trị viên của tổ chức (ADMIN_ACCOUNT_ONLY, RB-43)")
- Tiền điều kiện: Trang là Người học HCMUS; một lời mời PENDING vai trò Người học.
- Bước:
  1. Vinh ở `/org/members`, mở "Thêm hành động cho Lê Thu Trang", chọn "Đổi vai trò", chọn "Giảng viên", bấm "Lưu vai trò".
  2. Trang gọi `GET /me`.
  3. Vinh đổi vai trò của lời mời PENDING sang "Giảng viên" bằng ô chọn trong bảng.
  4. Gọi `PATCH` với cùng vai trò hiện tại.
- Kết quả mong đợi:
  - Bước 1: 200, toast "Đã lưu vai trò", dòng hiện "Giảng viên".
  - Bước 2: `canTeachClasses` = true, `modes` có "teacher".
  - Bước 3: 200, lời mời vẫn PENDING với vai trò mới.
  - Bước 4: 200, không ghi database, không thêm nhật ký.
- Ghi chú: code hiện ghi ở trang quản trị "Vai trò chỉ dùng để phân nhóm... Mọi tài khoản, trong hay ngoài tổ chức, đều soạn quiz, tổ chức live, giao bài và làm bài" và mô tả Giảng viên, Người học là "Phân nhóm trong tổ chức"; trái RB-46 (giao bài, lớp cần vai trò Giảng viên; làm bài được giao cần vai trò Người học).

## TC-ORG-027: Không đổi vai trò sang hay khỏi Quản trị

- Đối chiếu: AC-17, RB-44
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Quản trị và Giảng viên tách biệt (RB-43, AC-17): "không đổi vai trò thành Quản trị"); `apps/api/src/modules/organizations/organizations.service.spec.ts` (changeMemberRole: "không đổi vai trò của dòng ADMIN (ROLE_CHANGE_NOT_ALLOWED)")
- Tiền điều kiện: Đạt là Giảng viên HCMUS (dữ liệu e2e); Vinh là quản trị viên duy nhất.
- Bước:
  1. Vinh gọi `PATCH /organizations/{hcmus}/members/{Đạt}` với `{ "role": "ADMIN" }`.
  2. Vinh gọi `PATCH` dòng của chính mình với `{ "role": "TEACHER" }`.
  3. Trên `/org/members`, xem ô vai trò và mục "Đổi vai trò" ở dòng Vinh.
- Kết quả mong đợi:
  - Bước 1: 400 `VALIDATION_FAILED` "Chỉ đổi vai trò giữa Giảng viên và Người học."; Đạt vẫn là Giảng viên.
  - Bước 2: 422 `ROLE_CHANGE_NOT_ALLOWED`.
  - Bước 3: ô vai trò bị khoá, chỉ có "Quản trị", gợi ý "Quản trị là tài khoản riêng, không đổi vai trò."; mục "Đổi vai trò" bị khoá. Ô vai trò của Đạt chỉ có "Giảng viên" và "Người học".

## TC-ORG-028: Không loại được quản trị viên cuối cùng

- Đối chiếu: AC-17, RB-44
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Quản trị và Giảng viên tách biệt (RB-43, AC-17): "không loại được quản trị viên cuối cùng")
- Tiền điều kiện: Vinh là quản trị viên JOINED duy nhất của HCMUS; có một lời mời Quản trị đang PENDING.
- Bước:
  1. Vinh gọi `DELETE /organizations/{hcmus}/members/{dòng của Vinh}`.
  2. Trên `/org/members`, mở menu hành động ở dòng Vinh.
  3. Vinh loại lời mời Quản trị đang PENDING.
- Kết quả mong đợi:
  - Bước 1: 422 `LAST_ADMIN` "Không thể loại quản trị viên cuối cùng của tổ chức."; dòng vẫn JOINED.
  - Bước 2: "Loại khỏi tổ chức" bị khoá, dưới menu ghi "Quản trị viên cuối cùng không thể bị loại."
  - Bước 3: 204, loại được (lời mời chưa trả lời không tính là quản trị viên đã tham gia).

## TC-ORG-029: Hai quản trị viên loại nhau cùng lúc

- Đối chiếu: RB-44, NFR-03
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e (thiết kế giao dịch có khoá đã có ở `organizations.service.spec.ts`, "khoá tổ chức, đếm quản trị viên rồi mới xoá")
- Tiền điều kiện: Tổ chức "Khoa Công nghệ Thông tin" có đúng hai quản trị viên JOINED: `qtv.daotao@hcmus.edu.vn` và `qtv.phophong@hcmus.edu.vn`.
- Bước:
  1. Gửi đồng thời: A gọi `DELETE` dòng của B, B gọi `DELETE` dòng của A.
  2. Đếm quản trị viên JOINED của tổ chức.
- Kết quả mong đợi:
  - Một yêu cầu trả 204, yêu cầu kia trả 422 `LAST_ADMIN`.
  - Tổ chức còn đúng một quản trị viên JOINED; chạy lại 20 lần đều đúng.

## TC-ORG-030: Loại thành viên không xoá quiz, lớp, kết quả

- Đối chiếu: BR-ORG-03, RB-34
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Loại thành viên không xoá dữ liệu (RB-34): "Tuấn bị loại khỏi tổ chức, quiz của Tuấn vẫn còn nguyên")
- Tiền điều kiện: Tuấn là thành viên HCMUS, có quiz riêng 2 câu (dữ liệu e2e). Trên staging dùng Phạm Quang Huy (có lớp và bài giao).
- Bước:
  1. Vinh mở menu dòng Tuấn, chọn "Loại khỏi tổ chức"; hộp thoại "Loại Tuấn khỏi tổ chức?" ghi quiz, lớp, kết quả được giữ; bấm "Loại khỏi tổ chức".
  2. Kiểm tra database và `GET /me` của Tuấn.
- Kết quả mong đợi:
  - `DELETE` trả 204; toast "Đã loại <tên> khỏi tổ chức".
  - Không còn dòng JOINED của Tuấn ở HCMUS; quiz và 2 câu hỏi, tài khoản của Tuấn còn nguyên; lớp, bài giao, lượt làm do Tuấn tạo không bị xoá.
  - `GET /me` của Tuấn không còn HCMUS, `activeOrgId` = null nếu trước đó là HCMUS.
- Ghi chú: code hiện xoá hẳn dòng `org_members` (kể cả MSSV), `docs/backend/rest-api.md` ghi trái RB-34 "chỉ gỡ vai trò" (SCRUM-186).

## TC-ORG-031: Không thao tác được dòng thành viên của tổ chức khác

- Đối chiếu: RB-19, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/organizations/organizations.service.spec.ts` (changeMemberRole: "trả MEMBER_NOT_FOUND khi dòng thuộc tổ chức khác"; removeMember: "trả MEMBER_NOT_FOUND khi dòng thuộc tổ chức khác")
- Tiền điều kiện: Vinh quản trị HCMUS; dòng thành viên của Yến ở Trung tâm Tin học.
- Bước:
  1. Vinh gọi `PATCH /organizations/{hcmus}/members/{dòng của Yến ở CSC}` với `{ "role": "LEARNER" }`.
  2. Vinh gọi `DELETE` và `POST .../resend-invitation` với cùng memberId dưới đường dẫn HCMUS.
- Kết quả mong đợi:
  - 404 `MEMBER_NOT_FOUND` cho cả ba; dòng của Yến không đổi; không có nhật ký.

## TC-ORG-032: Gửi lại lời mời đang chờ, mời lại người đã từ chối

- Đối chiếu: BR-ORG-03, RB-32
- Ưu tiên: P2
- Loại: Chức năng
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Lời mời hết hạn (RB-32): "quản trị gửi lại thì lời mời có hạn mới và chấp nhận được"); `apps/api/src/modules/organizations/organizations.service.spec.ts` (resendInvitation: "INACTIVE nhận token mới, liên kết cũ hết hiệu lực", "mời lại DECLINED thành PENDING", "không gửi lại cho thành viên đã JOINED (INVITATION_ALREADY_ANSWERED)")
- Tiền điều kiện: HCMUS có lời mời PENDING đã hết hạn (Yến), một dòng INACTIVE (An), một dòng DECLINED, một thành viên JOINED.
- Bước:
  1. Vinh bấm "Gửi lại" ở dòng Yến; Yến chấp nhận.
  2. Vinh bấm "Gửi lại" ở dòng An; mở liên kết kích hoạt cũ.
  3. Vinh bấm "Mời lại" ở dòng đã từ chối.
  4. Vinh gọi `POST .../resend-invitation` cho thành viên JOINED.
- Kết quả mong đợi:
  - Bước 1: 200, toast "Đã gửi lại lời mời", `expires_at` lớn hơn hiện tại 6 ngày trở lên; Yến chấp nhận được, dòng JOINED.
  - Bước 2: dòng vẫn INACTIVE, token mới; liên kết cũ báo "Liên kết kích hoạt không còn hiệu lực hoặc đã dùng".
  - Bước 3: dòng thành PENDING, toast "Đã mời lại", người nhận có thông báo mới.
  - Bước 4: 409 `INVITATION_ALREADY_ANSWERED`.

## TC-ORG-033: Giới hạn tần suất gửi lại lời mời

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P3
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Vinh; một lời mời PENDING; ngưỡng `RATE_LIMITS.resendEmail` = 5 lần mỗi giờ theo tài khoản.
- Bước:
  1. Vinh gọi `POST /organizations/{hcmus}/members/{id}/resend-invitation` 6 lần trong 1 phút.
  2. Trên trang quản trị, bấm "Gửi lại" lần thứ 6.
- Kết quả mong đợi:
  - 5 lần đầu 200; lần 6 trả 429 `RATE_LIMITED` kèm header `Retry-After`; `expires_at` và token không đổi ở lần bị chặn.
  - Web hiện toast lỗi dạng "Bạn thao tác quá nhanh, thử lại sau N giây".

## TC-ORG-034: API quản trị chỉ cho quản trị viên của đúng tổ chức

- Đối chiếu: RB-43, NFR-02, BR-01
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Chỉ Quản trị quản lý thành viên: "quản trị xem được thành viên (đối chứng)", "%s không mời, đổi vai trò, loại thành viên hay gửi lại lời mời")
- Tiền điều kiện: Hà (Giảng viên HCMUS), Minh (Người học HCMUS), Yến (Giảng viên tổ chức khác).
- Bước:
  1. Với từng người, gọi trên HCMUS: `GET .../members`, `POST .../invitations/preview`, `POST .../invitations` (mời Khoa), `PATCH .../members/{Đạt}`, `DELETE .../members/{Tuấn}`, `POST .../resend-invitation`.
  2. Vinh gọi `GET /organizations/0a000000-0000-4000-8000-0000000000ff` (id không tồn tại).
- Kết quả mong đợi:
  - Bước 1: mọi lời gọi bị từ chối 403 (`ADMIN_ACCOUNT_ONLY` "Chỉ quản trị viên của tổ chức này dùng được chức năng."); không có dòng mời Khoa nào được ghi.
  - Bước 2: 403 `ADMIN_ACCOUNT_ONLY`, không trả 404, nên không dò được id tổ chức.

## TC-ORG-035: Tài khoản quản trị không soạn quiz, không xem lớp

- Đối chiếu: AC-17, RB-43
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Quản trị và Giảng viên tách biệt (RB-43, AC-17): "tài khoản quản trị không soạn quiz, không mở lớp")
- Liên quan: TC-QZ-004 (quản trị tổ chức không soạn được quiz)
- Tiền điều kiện: Vinh là tài khoản quản trị (chỉ có vai trò Quản trị).
- Bước:
  1. Vinh gọi `POST /quizzes`.
  2. Vinh gọi `GET /classes`.
- Kết quả mong đợi:
  - Bước 1: 403 `REGULAR_ACCOUNT_ONLY` "Tài khoản quản trị tổ chức chỉ dùng cổng quản trị."; không tạo quiz.
  - Bước 2: 403 `ORG_ROLE_REQUIRED`.

## TC-ORG-036: Tài khoản quản trị không mở live, không vào lớp, không làm bài

- Đối chiếu: AC-17, RB-43, BR-01
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Vinh; một quiz đã xuất bản của Hà; một mã lớp còn hiệu lực của Hà; một bài giao đang mở; một quiz công khai.
- Bước:
  1. Vinh gọi `POST /live-sessions` với quiz của Hà.
  2. Vinh gọi `POST /class-enrollments` với mã lớp.
  3. Vinh gọi `GET /me/assignments` và `POST /assignments/{id}/attempts`.
  4. Vinh gọi `POST /assignments` để giao bài.
  5. Vinh gọi `GET /me` và `PATCH /me` đổi tên thành "Lê Quang Vinh (QT)".
- Kết quả mong đợi:
  - Bước 1: 403 `REGULAR_ACCOUNT_ONLY`.
  - Bước 2 và 3: 403 `ORG_ROLE_REQUIRED`; không tạo thành viên lớp hay lượt làm.
  - Bước 4: 403 (`REGULAR_ACCOUNT_ONLY` hoặc `ORG_ROLE_REQUIRED`); không tạo bài giao.
  - Bước 5: 200; `modes` = `["admin"]`; đổi tên được (trang tài khoản của mình).

## TC-ORG-037: Tài khoản quản trị mở trang web thường nhận trang không có quyền

- Đối chiếu: AC-17, RB-43
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Vinh đăng nhập web (cổng 3000).
- Bước:
  1. Mở `/quizzes`.
  2. Mở `/quizzes/{id quiz của Hà}/host`.
  3. Mở `/teacher/classes`.
  4. Mở `/learn` và `/learn/join-class`.
- Kết quả mong đợi:
  - Mỗi trang chuyển sang `/forbidden?type=role`, tiêu đề "Trang này thuộc giao diện khác", chữ "Quản trị tổ chức dùng tài khoản riêng, tách khỏi Giảng viên và Người học...".
  - Không có màn hình nào hiện dữ liệu quiz, lớp hay bài rồi mới chuyển; không chuyển hướng im lặng về trang khác.

## TC-ORG-038: Tài khoản không phải quản trị tổ chức mở trang quản trị

- Đối chiếu: AC-17, RB-43, RB-98
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (phần API đã có ở `apps/api-e2e/src/organizations/organizations.spec.ts`, "giảng viên không mở cổng quản trị")
- Tiền điều kiện: Trang quản trị chạy ở cổng 3001. Tài khoản Hà và `vanhanh@hcmus.edu.vn`.
- Bước:
  1. Ở `<ADMIN_URL>/login`, đăng nhập bằng `ha.nt@hcmus.edu.vn`.
  2. Mở thẳng `<ADMIN_URL>/org/members` và `<ADMIN_URL>/org/invite`.
  3. Bấm "Đăng nhập tài khoản khác", đăng nhập `vanhanh@hcmus.edu.vn`, mở `/org/members`.
  4. Bấm "Về trang quản trị".
- Kết quả mong đợi:
  - Bước 1 và 2: trang "Tài khoản này không có quyền quản trị", chữ có email `ha.nt@hcmus.edu.vn`, nút "Sang trang Aquora" và "Đăng nhập tài khoản khác"; không hiện danh sách thành viên; `GET /organizations/{hcmus}` nếu có gọi trả 403 `ADMIN_ACCOUNT_ONLY`.
  - Bước 3: trang "Trang này dành cho Quản trị tổ chức", có nút "Về trang quản trị".
  - Bước 4: sang `/platform`.

## TC-ORG-039: Đăng nhập riêng của trang quản trị và returnTo an toàn

- Đối chiếu: RB-43, NFR-02
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e (lọc returnTo đã có ở `libs/shared/web-core/src/return-to.test.ts`, safeReturnTo: "từ chối %j")
- Tiền điều kiện: Vinh đã đăng nhập web ở cổng 3000, chưa đăng nhập trang quản trị.
- Bước:
  1. Mở `<ADMIN_URL>/org/members`.
  2. Đăng nhập bằng `vinh.lq@hcmus.edu.vn`.
  3. Mở lại `<ADMIN_URL>/login`.
  4. Đăng xuất, mở `<ADMIN_URL>/login?returnTo=//evil.com` và đăng nhập.
  5. Ở trang đăng nhập, nhập email "vinh.lq@" rồi bấm đăng nhập.
- Kết quả mong đợi:
  - Bước 1: chuyển sang `/login?returnTo=%2Forg%2Fmembers`, tiêu đề "Đăng nhập trang quản trị"; phiên ở web không dùng chung.
  - Bước 2: về đúng `/org/members`.
  - Bước 3: tự về trang quản trị, không hiện form.
  - Bước 4: bỏ qua returnTo, về `/` rồi sang `/org/members`; không rời khỏi origin trang quản trị.
  - Bước 5: báo lỗi định dạng email, không gọi Supabase. Trang không có nút đăng ký; "Quên mật khẩu" dẫn sang web.

## TC-ORG-040: Chuyển hướng từ /org/members, /org/invite cũ của web

- Đối chiếu: RB-43, BR-ORG-03
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Web cổng 3000, trang quản trị cổng 3001 (`NEXT_PUBLIC_ADMIN_URL`).
- Bước:
  1. Mở `http://localhost:3000/org/members`.
  2. Mở `http://localhost:3000/org/invite`, đăng nhập Vinh khi được hỏi.
  3. Tạo tổ chức mới ở web (TC-ORG-001) và theo dõi trang được mở sau "Tạo tổ chức".
- Kết quả mong đợi:
  - Bước 1: phản hồi chuyển hướng tạm (307), tới `http://localhost:3001/org/members`.
  - Bước 2: tới `http://localhost:3001/org/invite`; sau đăng nhập thấy trang Thành viên kèm hộp thoại "Mời thành viên" mở sẵn.
  - Bước 3: sang `<ADMIN_URL>/org/members`, phải đăng nhập lại ở trang quản trị rồi thấy tổ chức vừa tạo.

## TC-ORG-041: Đổi tổ chức đang dùng trong Cài đặt

- Đối chiếu: RB-31, BR-TEA-01
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Phong là Giảng viên Trung tâm Tin học (tổ chức đang dùng) và Người học HCMUS.
- Bước:
  1. Đăng nhập web bằng `phong.nt@hcmus.edu.vn`, mở `/?settings=account`.
  2. Ở mục "Tổ chức", thấy hai dòng; Trung tâm Tin học có nhãn "Đang làm việc".
  3. Bấm "Chuyển sang" ở dòng HCMUS.
  4. Gọi `GET /classes`.
  5. Chuyển lại Trung tâm Tin học, gọi `GET /classes`.
- Kết quả mong đợi:
  - Bước 3: `PUT /me/active-organization` trả 200; toast "Đã chuyển sang Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM (Người học)"; nhãn "Đang làm việc" chuyển sang HCMUS; tải lại trang vẫn giữ.
  - Bước 4: 403 `ORG_ROLE_REQUIRED` (ở HCMUS Phong không là Giảng viên).
  - Bước 5: 200, trả danh sách lớp của Phong ở Trung tâm Tin học (có thể rỗng).

## TC-ORG-042: Chọn tổ chức chưa tham gia bị từ chối

- Đối chiếu: RB-31, RB-19
- Ưu tiên: P2
- Gộp vào: TC-ACC-035. Cùng gọi `PUT /me/active-organization` với tổ chức đã và chưa tham gia. Chạy và ghi kết quả ở TC-ACC-035; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-ORG-043: Nhật ký ghi thao tác tổ chức, không chứa email

- Đối chiếu: AC-25, RB-69, NFR-07
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Database e2e trống bảng nhật ký.
- Bước:
  1. Vinh mời Khoa (TH1) và An (TH2); gửi lại lời mời của An; Khoa chấp nhận; một người từ chối lời mời khác; Vinh đổi vai trò Trang; Vinh loại Tuấn; An kích hoạt.
  2. Đọc bảng nhật ký thao tác.
- Kết quả mong đợi:
  - Có dòng cho từng hành động: `org.invite` (2 dòng), `org.invite_resend`, `org.invite_accept`, `org.invite_decline`, `org.member_role_change`, `org.member_remove`, `account.activate`; mỗi dòng có chủ thể, đối tượng, tổ chức, thời điểm.
  - Không dòng nào chứa email, tên, token hay mật khẩu.
  - Xem trước lời mời và yêu cầu bị từ chối không tạo dòng nhật ký.

## TC-ORG-044: Trang Thành viên dùng được bằng bàn phím

- Đối chiếu: NFR-05
- Ưu tiên: P3
- Loại: Trợ năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Vinh đăng nhập trang quản trị ở màn hình 1024px; bật trình đọc màn hình (VoiceOver hoặc NVDA).
- Bước:
  1. Chỉ dùng Tab, Shift+Tab, Enter, Space, mũi tên để: tìm "trang", bấm chip "Người học", đổi vai trò một dòng, mở menu "Thêm hành động cho <tên>", mở và đóng hộp thoại "Loại khỏi tổ chức".
  2. Mở hộp thoại "Mời thành viên" bằng bàn phím, nhập email, chọn vai trò, gửi.
  3. Nghe trình đọc màn hình ở ô vai trò và nhãn trạng thái.
- Kết quả mong đợi:
  - Mọi thao tác làm được không cần chuột; focus nằm trong hộp thoại khi hộp thoại mở, đóng được bằng bàn phím (trừ hộp thoại mở từ `/org/invite`).
  - Ô vai trò đọc "Vai trò của <tên>"; nút menu đọc "Thêm hành động cho <tên>" và trạng thái mở rộng.
  - Trạng thái thành viên có chữ ("Đã tham gia", "Chờ chấp nhận"...), lỗi và lời mời hết hạn không chỉ dựa vào màu.

## TC-ORG-045: Trang quản trị bằng tiếng Anh

- Đối chiếu: BR-20, RB-96
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Vinh và Hà chọn ngôn ngữ tiếng Anh ở web (lưu theo tài khoản).
- Bước:
  1. Vinh đăng nhập trang quản trị, mở `/org/members` và hộp thoại "Mời thành viên".
  2. Vinh thử loại chính mình qua API rồi xem toast lỗi trên trang.
  3. Hà đăng nhập trang quản trị.
- Kết quả mong đợi:
  - Bước 1: khung, tiêu đề, cột, nhãn vai trò ("Admin", "Teacher", "Learner"), nhãn TH1/TH2 hiện tiếng Anh; tên tổ chức và tên người giữ nguyên.
  - Bước 2: lỗi `LAST_ADMIN` hiện câu tiếng Anh theo mã lỗi.
  - Bước 3: trang không có quyền hiện "This account has no admin access".

## TC-ORG-046: Luồng AC-17 đầy đủ với email thật trên staging

- Đối chiếu: AC-17, BR-12, BR-ORG-01..04, RB-95
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging có Supabase thật, mẫu email tiếng Việt. Hộp thư thật cho `qtv.daotao@hcmus.edu.vn` và `an.nv@hcmus.edu.vn`. `canhan@hcmus.edu.vn` có tài khoản, không thuộc tổ chức nào.
- Bước:
  1. Đăng ký tài khoản mới `qtv.daotao@hcmus.edu.vn` ở `/register`, xác minh bằng mã trong email.
  2. Đăng ký tổ chức "Khoa Công nghệ Thông tin, Trường ĐH Khoa học Tự nhiên" gói Enterprise.
  3. Đăng nhập trang quản trị, mời `canhan@hcmus.edu.vn` và `an.nv@hcmus.edu.vn` vai trò Giảng viên.
  4. Châu đăng nhập web, mở thông báo, chấp nhận lời mời.
  5. An mở email mời của Supabase, kích hoạt, đồng ý điều khoản, chấp nhận lời mời.
  6. Quản trị viên mở thẳng `/quizzes` ở web; Châu mở `<ADMIN_URL>/org/members`.
  7. Quản trị viên mời `ha.nt@hcmus.edu.vn` vai trò Quản trị; đổi vai trò Châu sang Quản trị; loại chính mình.
- Kết quả mong đợi:
  - Bước 3: preview hiện Châu "TH1 · Mời", An "TH2 · Tạo". Châu không nhận email, chỉ có thông báo trong ứng dụng; An nhận email "Mời người dùng" tiếng Việt có liên kết `/activate/...`.
  - Bước 4 và 5: cả hai thành "Đã tham gia" với vai trò Giảng viên ở `/org/members`; thẻ "Thành viên" = 3.
  - Bước 6: quản trị viên thấy "Trang này thuộc giao diện khác"; Châu thấy "Tài khoản này không có quyền quản trị".
  - Bước 7: Hà bị "Không mời"; ô vai trò của Châu không có "Quản trị"; loại chính mình bị chặn với "Không thể loại quản trị viên cuối cùng của tổ chức."

## Ngoài phạm vi

- Nhập danh sách lớp, thêm một sinh viên, kích hoạt sinh viên do giảng viên nhập và vào thẳng lớp (RB-56, RB-57, AC-21, AC-35, AC-46): thuộc mô-đun Lớp.
- Lớp, vào lớp bằng mã, giao bài theo vai trò (RB-46, AC-11, AC-18): thuộc mô-đun Lớp và Giao bài; ở đây chỉ kiểm tài khoản quản trị bị chặn.
- Hàng chờ duyệt quiz công khai, báo cáo vi phạm, xem nhật ký ở trang quản trị (RB-67, RB-68, RB-98, RB-99, AC-24, AC-38): thuộc mô-đun Quản trị nền tảng.
- Đăng ký tài khoản, xác minh email, quên mật khẩu, CAPTCHA, đồng ý điều khoản, xoá tài khoản quản trị còn thành viên, tải dữ liệu (RB-62 đến RB-66, AC-23): thuộc mô-đun Tài khoản và quyền riêng tư.
- Chọn Sáng, Tối, Theo máy (RB-97, AC-37): thuộc mô-đun Ngôn ngữ và giao diện.
- App giảng viên và tài khoản quản trị không vào app (RB-71, AC-26), kiểm tra giấy, AI chấm tự luận, trò chơi, phòng thi: v1.1, ẩn sau cờ.
- Giới hạn số thành viên theo gói (`maxMembers`, `ORG_MEMBER_LIMIT`) và thanh toán: chưa có ở v1.0, gói chỉ là dữ liệu mẫu.
