# Test case: Soạn và xuất bản quiz

Phạm vi: thư viện quiz của tôi (T-01, `/quizzes`), trình soạn dạng slide (T-02, `/quizzes/{id}`), màn Kiểm tra và xuất bản (T-03, `/quizzes/{id}/publish`), bản sửa và xuất bản lại, xoá, nhân bản quiz của mình, nhập câu hỏi từ tệp và trang mẫu định dạng (`/quizzes/import-format`), xuất câu hỏi ra CSV, Excel, ảnh bìa, ảnh trong câu hỏi, giải thích đáp án ở phía người soạn. Tài khoản mẫu (seed, `libs/shared/web-core/src/dev-accounts.ts`): Nguyễn Thu Hà `ha.nt@hcmus.edu.vn` (giảng viên HCMUS, chủ quiz chính), Phạm Quang Huy `huy.pq@hcmus.edu.vn` (giảng viên khác cùng tổ chức), Trịnh Bảo Châu `canhan@hcmus.edu.vn` (tài khoản thường ngoài tổ chức), Lê Quang Vinh `vinh.lq@hcmus.edu.vn` (quản trị tổ chức), Trần Minh `minh.tran@hcmus.edu.vn` (người học trong lớp của Hà). Dữ liệu cần có: quiz của Hà trong seed gồm một quiz đã xuất bản công khai (`QUIZZES.avlPublic`), một quiz đã xuất bản riêng tư (`QUIZZES.cppPrivate`), một quiz nháp (`QUIZZES.graphDraft`); lớp của Hà mã `K7M2QX` có Trần Minh; tệp nhập mẫu tải từ `GET /quizzes/import/templates/{format}`; ảnh PNG 1,5 MB, ảnh 3 MB, một tệp PDF đổi đuôi thành `.jpg`, một ảnh JPEG có EXIF GPS. Mọi nội dung câu dùng môn HCMUS, ví dụ CSC10004 Cấu trúc dữ liệu.

## Tóm tắt

| Mã        | Tên                                                             | Đối chiếu                                     | Ưu tiên | Mức      | Tự động  |
| --------- | --------------------------------------------------------------- | --------------------------------------------- | ------- | -------- | -------- |
| TC-QZ-001 | Thư viện chỉ có quiz của mình                                   | BR-TEA-02, RB-19                              | P1      | API e2e  | Đã có    |
| TC-QZ-002 | Thư viện trên web: trạng thái, nhãn, tìm kiếm, nút Tổ chức      | BR-TEA-02, BR-TEA-09, RB-03                   | P2      | Web e2e  | Ứng viên |
| TC-QZ-003 | Tạo quiz nháp mặc định                                          | BR-TEA-03, RB-01, RB-46                       | P2      | Unit     | Đã có    |
| TC-QZ-004 | Tài khoản quản trị tổ chức không soạn quiz                      | RB-43, AC-17                                  | P1      | API e2e  | Đã có    |
| TC-QZ-005 | Lưu nháp chưa đủ, mở lại giữ thứ tự; version cũ bị từ chối      | BR-TEA-03, RB-01, BR-07, NFR-03               | P1      | API e2e  | Ứng viên |
| TC-QZ-006 | Trình soạn slide: thêm, xoá, nhân bản, đổi thứ tự, đổi dạng câu | BR-TEA-03, RB-01                              | P2      | Web e2e  | Một phần |
| TC-QZ-007 | Giới hạn độ dài khi lưu câu                                     | RB-02, RB-02d                                 | P2      | Unit     | Đã có    |
| TC-QZ-008 | Kiểm tra hợp lệ và chặn xuất bản quiz thiếu nội dung            | AC-01, RB-01, RB-02, RB-02a                   | P1      | Unit     | Đã có    |
| TC-QZ-009 | Màn Kiểm tra và xuất bản chỉ rõ lỗi, khoá nút Xuất bản          | AC-01, NFR-05                                 | P1      | Web e2e  | Ứng viên |
| TC-QZ-010 | Biên số câu 0, 1, 100, 101                                      | AC-01, RB-01                                  | P1      | Unit     | Đã có    |
| TC-QZ-011 | Xuất bản quiz hợp lệ                                            | AC-01, BR-TEA-04, RB-03                       | P1      | Unit     | Đã có    |
| TC-QZ-012 | Quiz nháp và bản sửa không mở được live hay giao bài            | AC-01, RB-03                                  | P1      | API e2e  | Ứng viên |
| TC-QZ-013 | Tám dạng câu hợp lệ xuất bản được                               | AC-19, BR-02, RB-02a, RB-02h                  | P1      | Unit     | Đã có    |
| TC-QZ-014 | Soạn đủ 8 dạng câu trên web, xem trước, xuất bản                | AC-19, BR-TEA-03                              | P1      | Web e2e  | Ứng viên |
| TC-QZ-015 | Câu lựa chọn, Đúng/Sai, Khảo sát, Trả lời mở sai bị chặn        | AC-01, RB-02a, RB-02b, RB-02c, RB-02g, RB-02h | P1      | Unit     | Đã có    |
| TC-QZ-016 | Câu Điền đáp án, Sắp xếp, Ghép cặp sai bị chặn                  | AC-19, RB-02d, RB-02e, RB-02f                 | P1      | Unit     | Đã có    |
| TC-QZ-017 | Tạo bản sửa; quiz đã xuất bản không lưu thẳng                   | BR-TEA-04, RB-04                              | P2      | Unit     | Đã có    |
| TC-QZ-018 | Xuất bản lại không đổi nội dung hoạt động đã mở                 | AC-08, BR-07, RB-04                           | P1      | API e2e  | Ứng viên |
| TC-QZ-019 | Bản sửa còn lỗi không xuất bản được                             | AC-01, RB-04                                  | P2      | Unit     | Đã có    |
| TC-QZ-020 | Xuất bản bản sửa giữ công khai, lượt chơi, ảnh bìa              | BR-TEA-04, RB-04, RB-101                      | P2      | Unit     | Đã có    |
| TC-QZ-021 | Huỷ bản sửa trên web                                            | BR-TEA-04, RB-04                              | P2      | Web e2e  | Ứng viên |
| TC-QZ-022 | Không xoá quiz đã có hoạt động                                  | BR-07, RB-04                                  | P1      | Unit     | Đã có    |
| TC-QZ-023 | Xoá quiz chưa có hoạt động trên web                             | BR-TEA-02, RB-69, RB-101                      | P2      | Web e2e  | Ứng viên |
| TC-QZ-024 | Nhân bản quiz của mình                                          | BR-TEA-02, RB-45                              | P2      | Unit     | Đã có    |
| TC-QZ-025 | Giảng viên khác không thao tác được quiz của Hà                 | AC-08, RB-19, NFR-02                          | P1      | API e2e  | Đã có    |
| TC-QZ-026 | Tệp mẫu đọc lại sạch; xem trước báo lỗi từng dòng               | BR-TEA-14, RB-61                              | P2      | Unit     | Đã có    |
| TC-QZ-027 | Tạo quiz từ tệp trên web                                        | BR-TEA-14, RB-61                              | P2      | Web e2e  | Ứng viên |
| TC-QZ-028 | Tệp có dòng lỗi thì không nhập câu nào                          | BR-TEA-14, RB-61                              | P1      | Unit     | Đã có    |
| TC-QZ-029 | Giới hạn 100 câu khi nhập                                       | RB-61, RB-01                                  | P2      | Unit     | Đã có    |
| TC-QZ-030 | Tệp nhập sai loại, quá cỡ, sai mã hoá, sai cấu trúc             | RB-61                                         | P2      | API e2e  | Ứng viên |
| TC-QZ-031 | Nhập nối: quyền, trạng thái quiz, version                       | BR-TEA-14, RB-61, RB-19, RB-43                | P2      | API e2e  | Ứng viên |
| TC-QZ-032 | Giới hạn tần suất nhập tệp                                      | RB-70, NFR-10                                 | P2      | API e2e  | Ứng viên |
| TC-QZ-033 | Xuất CSV, Excel nhập lại được, có cảnh báo, tên tệp sạch        | BR-TEA-14, BR-02                              | P2      | Unit     | Đã có    |
| TC-QZ-034 | Xuất tệp từ thư viện và trình soạn, mở bằng Excel thật          | BR-TEA-14, BR-TEA-02                          | P3      | Kiểm tay | Kiểm tay |
| TC-QZ-035 | Ảnh bìa PNG 1,5 MB hiện ở thư viện, trang chủ, trang tự chơi    | AC-40, BR-22, RB-101                          | P2      | Web e2e  | Ứng viên |
| TC-QZ-036 | Ảnh bìa: web nhận ảnh iPhone, API chặn sai loại và quá 2 MB     | AC-40, RB-101                                 | P2      | API e2e  | Ứng viên |
| TC-QZ-037 | Ảnh bìa được xoay, thu nhỏ, bỏ metadata, không tăng version     | RB-101, BR-22                                 | P2      | API e2e  | Ứng viên |
| TC-QZ-038 | Thay, gỡ ảnh bìa; nhân bản giữ ảnh; xoá quiz xoá ảnh            | AC-40, RB-101                                 | P2      | Unit     | Đã có    |
| TC-QZ-039 | Người khác, quản trị, bản sửa không đổi được ảnh bìa            | AC-40, RB-19, RB-43                           | P1      | Unit     | Đã có    |
| TC-QZ-040 | Kho ảnh bìa riêng tư, URL có hạn                                | RB-101, NFR-02                                | P2      | Kiểm tay | Kiểm tay |
| TC-QZ-041 | Lưu giải thích đáp án, giới hạn 1000 ký tự                      | AC-42, BR-24, RB-103                          | P2      | API e2e  | Ứng viên |
| TC-QZ-042 | Giải thích không ảnh hưởng xuất bản, đi theo bản sao và bản sửa | BR-24, RB-103                                 | P2      | API e2e  | Ứng viên |
| TC-QZ-043 | Sửa giải thích sau khi giao không đổi bài đã giao               | AC-42, RB-04, RB-103                          | P2      | API e2e  | Ứng viên |
| TC-QZ-044 | Nhật ký xuất bản và xoá quiz                                    | RB-69, NFR-07                                 | P2      | Unit     | Đã có    |
| TC-QZ-045 | Thời gian lưu nháp quiz 100 câu                                 | NFR-01                                        | P2      | Kiểm tay | Kiểm tay |
| TC-QZ-046 | Trình soạn và màn xuất bản dùng được bằng bàn phím              | NFR-05                                        | P3      | Kiểm tay | Kiểm tay |
| TC-QZ-047 | Soạn câu có ảnh trên kho thật, xuất bản với lựa chọn chỉ có ảnh | AC-90, BR-52, RB-155                          | P1      | Kiểm tay | Kiểm tay |
| TC-QZ-048 | Đổi ảnh, dọn ảnh không đổi bài đã giao                          | AC-90, RB-04, RB-157                          | P2      | API e2e  | Đã có    |
| TC-QZ-049 | Nhân bản quiz có ảnh; xoá bản gốc, bản sao còn ảnh              | RB-45, RB-157                                 | P2      | API e2e  | Đã có    |
| TC-QZ-050 | Kho ảnh câu hỏi riêng tư, URL không lộ thông tin, có hạn        | RB-16, RB-157, NFR-02                         | P2      | Kiểm tay | Kiểm tay |

## TC-QZ-001: Thư viện chỉ có quiz của mình

- Đối chiếu: BR-TEA-02, RB-19
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Truy cập chéo > Quiz của giảng viên khác > thư viện của B không chứa quiz của A)
- Tiền điều kiện: seed có quiz của Hà (`cppPrivate`, `graphDraft`); Huy đăng nhập.
- Bước:
  1. Huy gọi `GET /api/v1/quizzes`.
  2. Hà gọi `GET /api/v1/quizzes`.
- Kết quả mong đợi: cả hai nhận 200. Danh sách của Huy không có id `cppPrivate` hay `graphDraft`. Danh sách của Hà có cả hai, mặc định quiz sửa gần nhất đứng đầu.

## TC-QZ-002: Thư viện trên web: trạng thái, nhãn, tìm kiếm, nút Tổ chức

- Đối chiếu: BR-TEA-02, BR-TEA-09, RB-03
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà có ít nhất một quiz nháp, một quiz đã xuất bản riêng tư, một quiz công khai và một quiz đang có bản sửa.
- Bước:
  1. Hà mở `/quizzes`.
  2. Xem cột Trạng thái và nhãn của từng quiz.
  3. Gõ "CSC10004" vào ô "Tìm quiz"; sau đó gõ "khongcoquiznay".
  4. Di chuột lên nút "Tổ chức" của quiz nháp và của quiz đã xuất bản.
- Kết quả mong đợi: quiz nháp hiện trạng thái nháp, quiz đã xuất bản hiện đã xuất bản; quiz công khai có nhãn "Công khai"; quiz có bản sửa có nhãn "Có bản sửa". Bước 3 chỉ còn quiz có tên chứa CSC10004; từ khoá không khớp hiện "Không có quiz nào khớp “khongcoquiznay”.". Nút "Tổ chức" của quiz nháp bị khoá, của quiz đã xuất bản bấm được và mở `/quizzes/{id}/host`.

## TC-QZ-003: Tạo quiz nháp mặc định

- Đối chiếu: BR-TEA-03, RB-01, RB-46
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (create > tài khoản ngoài tổ chức tạo nháp riêng tư có một câu trống (RB-01, RB-46))
- Tiền điều kiện: Trịnh Bảo Châu (`canhan@hcmus.edu.vn`, không thuộc tổ chức nào) đăng nhập.
- Bước:
  1. Gọi `POST /api/v1/quizzes` không có body.
  2. Gọi `GET /api/v1/quizzes/{id}` với id vừa nhận.
- Kết quả mong đợi: bước 1 trả 201. Quiz có `status` DRAFT, `visibility` PRIVATE, tên "Quiz chưa đặt tên", đúng 1 câu một đáp án với nội dung rỗng, 4 lựa chọn rỗng, `correctIndex` null. Bước 2 trả cùng nội dung. Tài khoản ngoài tổ chức vẫn tạo được quiz.

## TC-QZ-004: Tài khoản quản trị tổ chức không soạn quiz

- Đối chiếu: RB-43, AC-17
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/organizations/organizations.spec.ts` (Quản trị và Giảng viên tách biệt (RB-43, AC-17) > tài khoản quản trị không soạn quiz, không mở lớp); `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (giới hạn tài khoản quản trị (RB-43) > chặn quản trị gọi %s dù trùng ownerId)
- Liên quan: TC-ORG-035 (quản trị tổ chức không soạn được quiz)
- Tiền điều kiện: Lê Quang Vinh (`vinh.lq@hcmus.edu.vn`) đăng nhập.
- Bước:
  1. Gọi `POST /api/v1/quizzes`.
  2. Gọi `PUT /api/v1/quizzes/{graphDraft}` với body hợp lệ.
  3. Gọi `POST /api/v1/quizzes/{graphDraft}/publish` body `{"visibility":"PRIVATE"}`.
  4. Mở `/quizzes` trên web bằng tài khoản Vinh.
- Kết quả mong đợi: bước 1 trả 403 (`REGULAR_ACCOUNT_ONLY`). Bước 2, 3 trả 403, không có dòng nào trong `quizzes` đổi. Bước 4 hiện trang không có quyền, không chuyển hướng im lặng.

## TC-QZ-005: Lưu nháp chưa đủ, mở lại giữ thứ tự; version cũ bị từ chối

- Đối chiếu: BR-TEA-03, RB-01, BR-07, NFR-03
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà có quiz nháp mới (version 1).
- Bước:
  1. `PUT /api/v1/quizzes/{id}` với `version: 1`, tên "CSC10004 Tuần 3", 3 câu theo thứ tự: câu 1 một đáp án đủ nội dung, câu 2 nội dung rỗng, câu 3 Đúng/Sai chưa chọn đáp án.
  2. `GET /api/v1/quizzes/{id}`.
  3. Gửi lại đúng request ở bước 1 (vẫn `version: 1`).
  4. Gửi đồng thời hai `PUT` cùng `version` hiện tại với nội dung khác nhau.
- Kết quả mong đợi: bước 1 trả 200, `version` tăng thành 2. Bước 2 trả đúng 3 câu theo thứ tự đã gửi, câu thiếu nội dung vẫn được giữ. Bước 3 trả 409 `VERSION_CONFLICT` "Quiz đã thay đổi. Hãy tải lại trước khi lưu.". Bước 4: một request 200, request còn lại 409 `VERSION_CONFLICT`; nội dung cuối là của request thành công, không trộn câu của hai bên.

## TC-QZ-006: Trình soạn slide: thêm, xoá, nhân bản, đổi thứ tự, đổi dạng câu

- Đối chiếu: BR-TEA-03, RB-01
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Một phần: `apps/web-e2e/src/quiz-editor.spec.ts` (tạo quiz, nhập câu và lựa chọn, chọn đáp án đúng, chờ "Đã lưu", nội dung còn sau khi tải lại). Xoá, nhân bản, đổi thứ tự, đổi dạng: Ứng viên: Web e2e
- Tiền điều kiện: Hà mở quiz nháp có 2 câu tại `/quizzes/{id}`.
- Bước:
  1. Bấm "Thêm slide", chọn ô "Sắp xếp thứ tự" ("Xếp các mục theo đúng thứ tự").
  2. Ở câu 3 bấm "Chuyển slide lên trước" hai lần.
  3. Bấm "Nhân bản" ở câu 1, rồi "Xoá câu" ở câu 2 và xác nhận trong hộp "Xoá câu 2?".
  4. Bấm "Đổi dạng" ở câu 1, chọn "Đúng/Sai".
  5. Đợi trạng thái "Nháp · lưu tự động", tải lại trang.
  6. Mở cùng quiz ở tab thứ hai, sửa và lưu; quay lại tab đầu sửa tiếp.
  7. Dùng tệp nhập để quiz có 100 câu rồi thử "Thêm slide".
- Kết quả mong đợi: thứ tự câu sau tải lại đúng như thao tác cuối. Hộp xoá có câu "Các hoạt động đã mở vẫn giữ nội dung cũ.". Bước 6: tab đầu hiện "Quiz vừa được lưu hoặc xuất bản ở nơi khác (tab hay thiết bị khác)..." kèm nút "Tải lại"; không ghi đè bản của tab hai. Bước 7: nút "Thêm slide" bị khoá ở 100 câu.

## TC-QZ-007: Giới hạn độ dài khi lưu câu

- Đối chiếu: RB-02, RB-02d
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (Biên RB-02a..h và nhập file nguyên vẹn > validator báo đúng trường cho giới hạn cứng và dữ liệu rỗng)
- Tiền điều kiện: Hà có quiz nháp.
- Bước:
  1. Lưu câu một đáp án có nội dung 501 ký tự.
  2. Lưu câu có một lựa chọn 201 ký tự.
  3. Lưu câu Điền đáp án có một đáp án chấp nhận 101 ký tự.
  4. Lưu câu một đáp án có 5 lựa chọn.
  5. Lưu câu có nội dung đúng 500 ký tự.
- Kết quả mong đợi: bước 1 đến 4 bị chặn: `PUT` trả 400 `VALIDATION_FAILED` hoặc `GET /validation` báo đúng trường (`text`, `options`, `acceptedAnswers`). Bước 5 lưu được, không có lỗi ở trường `text`.

## TC-QZ-008: Kiểm tra hợp lệ và chặn xuất bản quiz thiếu nội dung

- Đối chiếu: AC-01, RB-01, RB-02, RB-02a
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (validate và publish > báo lỗi câu thiếu nội dung, thiếu lựa chọn, chưa chọn đáp án (RB-01, RB-02); validate và publish > không xuất bản quiz còn lỗi, trả đường dẫn trường cần sửa (QUIZ_INVALID))
- Tiền điều kiện: quiz nháp của Hà có tên chỉ gồm khoảng trắng, 1 câu một đáp án với nội dung rỗng, lựa chọn B để trống, chưa chọn đáp án.
- Bước:
  1. `GET /api/v1/quizzes/{id}/validation`.
  2. `POST /api/v1/quizzes/{id}/publish` body `{"visibility":"PRIVATE"}`.
- Kết quả mong đợi: bước 1 trả `valid: false` với 4 lỗi: "Quiz chưa có tên.", câu 1 "Thiếu nội dung câu hỏi.", "Mỗi câu có đúng 4 lựa chọn không trống.", "Chọn một đáp án đúng từ 0 đến 3.". Bước 2 trả 422 `QUIZ_INVALID`, `errors` có `title`, `questions[0].text`, `questions[0].options`, `questions[0].correctIndex`; quiz vẫn DRAFT.

## TC-QZ-009: Màn Kiểm tra và xuất bản chỉ rõ lỗi, khoá nút Xuất bản

- Đối chiếu: AC-01, NFR-05
- Ưu tiên: P1
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: quiz nháp của Hà có 3 câu, câu 2 thiếu đáp án đúng, câu 3 câu Sắp xếp chỉ có 2 mục.
- Bước:
  1. Trong trình soạn bấm "Kiểm tra & xuất bản".
  2. Đọc khung kết quả ở `/quizzes/{id}/publish`.
  3. Bấm "Quay lại soạn", sửa hết lỗi, đợi lưu xong rồi bấm lại "Kiểm tra & xuất bản".
- Kết quả mong đợi: bước 2 hiện "2 lỗi cần sửa trước khi xuất bản", liệt kê "Câu 2", "Câu 3" kèm chữ mô tả lỗi; câu 1 hiện "Hợp lệ". Lỗi hiện bằng chữ và biểu tượng, không chỉ bằng màu. Nút "Xuất bản" bị khoá. Bước 3 hiện "Quiz hợp lệ" và nút "Xuất bản" bấm được. Khi còn thay đổi chưa lưu, nút "Kiểm tra & xuất bản" trong trình soạn bị khoá.

## TC-QZ-010: Biên số câu 0, 1, 100, 101

- Đối chiếu: AC-01, RB-01
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (validate và publish > không xuất bản được bộ có %i câu (RB-01); chấp nhận %i câu hợp lệ ở hai biên (RB-01))
- Tiền điều kiện: bốn quiz nháp của Hà có 0, 1, 100, 101 câu hợp lệ (quiz 101 câu dựng thẳng trong database thử).
- Bước:
  1. `GET /api/v1/quizzes/{id}/validation` cho từng quiz.
  2. `PUT /api/v1/quizzes/{id}` với 101 câu.
- Kết quả mong đợi: quiz 0 và 101 câu có lỗi trường `questions` "Quiz phải có từ 1 đến 100 câu hỏi.". Quiz 1 và 100 câu `valid: true`. Bước 2 trả 400 `VALIDATION_FAILED` "Một quiz tối đa 100 câu.".

## TC-QZ-011: Xuất bản quiz hợp lệ

- Đối chiếu: AC-01, BR-TEA-04, RB-03
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (validate và publish > xuất bản đặt giờ máy chủ, visibility %s và trả bản đã lưu)
- Tiền điều kiện: quiz nháp hợp lệ 5 câu CSC10004 của Hà.
- Bước:
  1. `POST /api/v1/quizzes/{id}/publish` body `{"visibility":"PRIVATE"}`.
  2. `GET /api/v1/quizzes`.
- Kết quả mong đợi: bước 1 trả 200, `status` PUBLISHED, `visibility` PRIVATE, `publishedAt` là giờ máy chủ (không lấy giờ máy khách), `version` tăng. Bước 2 hiện quiz ở trạng thái đã xuất bản. Body chứa trường khác `PRIVATE`, `PUBLIC` (ví dụ `"PENDING_REVIEW"`) trả 400 `VALIDATION_FAILED`.

## TC-QZ-012: Quiz nháp và bản sửa không mở được live hay giao bài

- Đối chiếu: AC-01, RB-03
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà có quiz nháp `graphDraft`, quiz `cppPrivate` đã xuất bản kèm một bản sửa (id bản sửa R); lớp `K7M2QX`.
- Bước:
  1. `POST /api/v1/live-sessions` với `quizId` = `graphDraft`, `kind: "OPEN"`.
  2. `POST /api/v1/assignments` với `quizId` = `graphDraft`, `classId` của lớp `K7M2QX`.
  3. Lặp lại bước 1, 2 với `quizId` = R.
  4. Lặp lại bước 1 với `quizId` = `cppPrivate`.
- Kết quả mong đợi: bước 1, 2, 3 trả 409 `QUIZ_NOT_PUBLISHED`, không tạo phiên hay bài giao. Bước 4 trả 201, phiên ở trạng thái chờ.

## TC-QZ-013: Tám dạng câu hợp lệ xuất bản được

- Đối chiếu: AC-19, BR-02, RB-02a, RB-02h
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (Soạn tám dạng câu hỏi > xuất bản câu %s hợp lệ; lưu, đọc, nhân bản và tạo bản sửa giữ type/details)
- Tiền điều kiện: quiz nháp của Hà có 8 câu: SINGLE_CHOICE "CSC10004 FIFO?" (đáp án Hàng đợi), MULTIPLE_CHOICE (đáp án Mảng, Hàng đợi), TRUE_FALSE (Đúng), FILL_IN đáp án số "0,5", ORDERING 3 mục, MATCHING 3 cặp, POLL 2 lựa chọn, OPEN_ENDED `maxLength` 500.
- Bước:
  1. `GET /api/v1/quizzes/{id}/validation`.
  2. `POST /api/v1/quizzes/{id}/publish` body `{"visibility":"PRIVATE"}`.
  3. `GET /api/v1/quizzes/{id}`.
- Kết quả mong đợi: bước 1 `valid: true`, không có lỗi. Bước 2 trả 200. Bước 3 trả đủ 8 câu đúng `type` và chi tiết từng dạng (đáp án, mục, cặp, `maxLength`, cờ so đáp án).

## TC-QZ-014: Soạn đủ 8 dạng câu trên web, xem trước, xuất bản

- Đối chiếu: AC-19, BR-TEA-03
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà tạo quiz mới ở `/quizzes` bằng "Tạo quiz".
- Bước:
  1. Thêm lần lượt 8 slide, mỗi dạng một slide, điền nội dung như TC-QZ-013. Câu Điền đáp án bật "Bỏ dấu tiếng Việt", đáp án "Hà Nội".
  2. Ở mỗi câu bấm "Xem trước".
  3. Bấm "Kiểm tra & xuất bản", rồi "Xuất bản".
  4. Tải lại `/quizzes/{id}`.
- Kết quả mong đợi: câu Sắp xếp hiện gợi ý "Nhập theo thứ tự đúng. Người làm sẽ thấy các mục đã trộn."; câu Ghép cặp hiện "Mỗi dòng là một cặp đúng. Vế phải sẽ được trộn khi làm bài."; câu Khảo sát và Trả lời mở có nhãn "Không chấm điểm". Xem trước câu Sắp xếp có nút Lên, Xuống từng mục. Xuất bản thành công, hiện "Đã xuất bản". Sau tải lại quiz ở chế độ chỉ xem "Đã xuất bản · chỉ xem", đủ 8 câu đúng dạng và cờ "Bỏ dấu tiếng Việt" vẫn bật.

## TC-QZ-015: Câu lựa chọn, Đúng/Sai, Khảo sát, Trả lời mở sai bị chặn

- Đối chiếu: AC-01, RB-02a, RB-02b, RB-02c, RB-02g, RB-02h
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (validate và publish > phát hiện số lựa chọn sai %j; Soạn tám dạng câu hỏi > chặn câu sai %j trước xuất bản; Biên RB-02a..h và nhập file nguyên vẹn > validator báo đúng trường cho giới hạn cứng và dữ liệu rỗng)
- Tiền điều kiện: quiz nháp của Hà, mỗi lần chỉ một câu sai.
- Bước:
  1. SINGLE_CHOICE có 3 lựa chọn; có 4 lựa chọn nhưng `correctIndex` 4.
  2. MULTIPLE_CHOICE `correctIndexes` rỗng; `correctIndexes` [0, 0].
  3. TRUE_FALSE `correct` null.
  4. POLL 1 lựa chọn; 7 lựa chọn.
  5. OPEN_ENDED `maxLength` 0; 2001; 1.5.
  6. Mỗi trường hợp gọi `GET /validation` rồi `POST /publish`.
- Kết quả mong đợi: mỗi trường hợp `valid: false` với lỗi đúng trường (`options`, `correctIndex`, `correctIndexes`, `correct`, `maxLength`); `POST /publish` trả 422 `QUIZ_INVALID`; quiz vẫn DRAFT. Ví dụ thông báo: "Chọn ít nhất một đáp án đúng từ 0 đến 3, không trùng.", "Chọn đáp án Đúng hoặc Sai.", "Giới hạn trả lời phải là số nguyên từ 1 đến 2000.".

## TC-QZ-016: Câu Điền đáp án, Sắp xếp, Ghép cặp sai bị chặn

- Đối chiếu: AC-19, RB-02d, RB-02e, RB-02f
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (Soạn tám dạng câu hỏi > chặn câu sai %j trước xuất bản; Biên RB-02a..h và nhập file nguyên vẹn > validator báo đúng trường cho giới hạn cứng và dữ liệu rỗng)
- Tiền điều kiện: quiz nháp của Hà, mỗi lần một câu sai.
- Bước:
  1. FILL_IN không có đáp án; 11 đáp án; bật `numeric` với đáp án "ba mươi".
  2. ORDERING 2 mục; 7 mục; 3 mục có một mục rỗng.
  3. MATCHING 2 cặp; 7 cặp; 3 cặp có một vế phải rỗng.
  4. Gọi `GET /validation` và `POST /publish` cho từng trường hợp.
- Kết quả mong đợi: lỗi đúng trường `acceptedAnswers` ("Nhập từ 1 đến 10 đáp án, mỗi đáp án từ 1 đến 100 ký tự." hoặc "Đáp án số phải đọc được thành số."), `items` ("Nhập từ 3 đến 6 mục không trống, tối đa 200 ký tự mỗi mục."), `pairs` ("Nhập từ 3 đến 6 cặp, mỗi vế không trống và tối đa 200 ký tự."); xuất bản trả 422 `QUIZ_INVALID`.

## TC-QZ-017: Tạo bản sửa; quiz đã xuất bản không lưu thẳng

- Đối chiếu: BR-TEA-04, RB-04
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (save > chỉ sửa được quiz DRAFT (RB-04); revision > chỉ tạo bản sửa cho quiz đã xuất bản; revision > đã có bản sửa thì trả bản cũ kể cả còn thiếu nội dung; QuizzesPrismaRepository.createDraft > vẫn phục hồi P2002 bằng bản sửa đã được tab khác tạo)
- Tiền điều kiện: Hà có `cppPrivate` (đã xuất bản, chưa có bản sửa) và `graphDraft` (nháp).
- Bước:
  1. `PUT /api/v1/quizzes/{cppPrivate}` với nội dung mới.
  2. `POST /api/v1/quizzes/{graphDraft}/revision`.
  3. `POST /api/v1/quizzes/{cppPrivate}/revision` hai lần liên tiếp.
  4. `GET /api/v1/quizzes/{cppPrivate}/revision`.
- Kết quả mong đợi: bước 1 trả 409 `VERSION_CONFLICT` "Quiz đã xuất bản; hãy tạo bản sửa.", nội dung không đổi. Bước 2 trả 409 `QUIZ_NOT_PUBLISHED`. Bước 3 hai lần trả cùng một id bản sửa (DRAFT, nội dung bằng quiz gốc). Bước 4 trả bản sửa đó. Trước khi tạo, `GET /revision` trả 404 `REVISION_NOT_FOUND`.

## TC-QZ-018: Xuất bản lại không đổi nội dung hoạt động đã mở

- Đối chiếu: AC-08, BR-07, RB-04
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Liên quan: TC-ASG-007 (xuất bản lại không đổi hoạt động đã mở)
- Tiền điều kiện: Hà có `cppPrivate` (câu 1 "CSC10004: cấu trúc FIFO?", đáp án Hàng đợi). Hà giao quiz cho lớp `K7M2QX`; Trần Minh đã bắt đầu lượt làm. Hà mở thêm một phiên live mở bằng quiz này (đang chờ).
- Bước:
  1. `POST /quizzes/{cppPrivate}/revision`, sửa câu 1 thành "CSC10004: cấu trúc LIFO?" đáp án Ngăn xếp, thêm câu 6, lưu bằng `PUT /quizzes/{revisionId}`.
  2. `POST /quizzes/{cppPrivate}/revision/publish`.
  3. Trần Minh gọi `GET /attempts/{attemptId}`.
  4. Hà xem câu của phiên live đã tạo; bắt đầu phiên.
  5. Hà đóng bài giao, gọi `GET /assignments/{assignmentId}/report`.
  6. Hà giao quiz lần nữa cho lớp `K7M2QX`.
- Kết quả mong đợi: bước 2 trả 200, quiz gốc có nội dung mới, `GET /quizzes/{cppPrivate}/revision` trả 404 `REVISION_NOT_FOUND`. Bước 3 vẫn 5 câu, câu 1 vẫn "CSC10004: cấu trúc FIFO?". Bước 4 phiên live vẫn dùng 5 câu cũ. Bước 5 báo cáo chấm theo đáp án Hàng đợi, mẫu số 5 câu. Bước 6 bài giao mới có 6 câu và câu 1 mới.

## TC-QZ-019: Bản sửa còn lỗi không xuất bản được

- Đối chiếu: AC-01, RB-04
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (revision > không xuất bản bản sửa còn lỗi và chỉ đúng câu thứ hai; revision > từ chối xuất bản nếu bản sửa sau khi lưu có nội dung không hợp lệ (QUIZ_INVALID))
- Tiền điều kiện: bản sửa của `cppPrivate` có câu 2 bỏ trống nội dung.
- Bước:
  1. `POST /api/v1/quizzes/{cppPrivate}/revision/publish`.
  2. `GET /api/v1/quizzes/{cppPrivate}`.
- Kết quả mong đợi: bước 1 trả 422 `QUIZ_INVALID`, `errors` có `questions[1].text`. Bước 2 quiz gốc giữ nội dung cũ, bản sửa vẫn còn.

## TC-QZ-020: Xuất bản bản sửa giữ công khai, lượt chơi, ảnh bìa

- Đối chiếu: BR-TEA-04, RB-04, RB-101
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (revision > xuất bản bản sửa trả quiz gốc, nội dung mới và giữ visibility/plays (RB-04); validate và publish > không dùng endpoint publish thường cho bản sửa; QuizzesService ảnh bìa (RB-101) > get, getRevision: bản sửa dùng ảnh bìa của quiz gốc; ký lỗi ở chi tiết thì URL null)
- Tiền điều kiện: `avlPublic` của Hà đang công khai, có ảnh bìa và số lượt chơi lớn hơn 0; đã có bản sửa hợp lệ R.
- Bước:
  1. `GET /api/v1/quizzes/{avlPublic}/revision`.
  2. `POST /api/v1/quizzes/{R}/publish` body `{"visibility":"PRIVATE"}`.
  3. `POST /api/v1/quizzes/{avlPublic}/revision/publish`.
- Kết quả mong đợi: bước 1 có `coverImageUrl` của quiz gốc. Bước 2 trả 409 `VERSION_CONFLICT` "Bản sửa phải được xuất bản qua quiz gốc.". Bước 3 trả 200 với id quiz gốc, nội dung mới, `visibility` và số lượt chơi giữ nguyên, ảnh bìa giữ nguyên.

## TC-QZ-021: Huỷ bản sửa trên web

- Đối chiếu: BR-TEA-04, RB-04
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà mở `cppPrivate` ở `/quizzes/{id}`.
- Bước:
  1. Bấm "Tạo bản sửa", sửa tên câu 1, đợi lưu.
  2. Bấm "Huỷ bản sửa", trong hộp "Huỷ bản sửa?" bấm "Giữ bản sửa".
  3. Bấm lại "Huỷ bản sửa" và xác nhận.
  4. Mở lại `/quizzes`.
- Kết quả mong đợi: bước 1 hiện "Đã tạo bản sửa" và khung "Bạn đang sửa bản nháp của quiz đã xuất bản". Bước 2 bản sửa còn nguyên. Bước 3 hiện "Đã huỷ bản sửa", quiz về "Đã xuất bản · chỉ xem" với câu 1 cũ. Bước 4 quiz không còn nhãn "Có bản sửa".

## TC-QZ-022: Không xoá quiz đã có hoạt động

- Đối chiếu: BR-07, RB-04
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (remove > không xoá quiz có %i hoạt động (QUIZ_HAS_ACTIVITIES); remove > giữ lỗi khi hoạt động được tạo đồng thời lúc xoá)
- Tiền điều kiện: `cppPrivate` đã có một bài giao (đã đóng) và một phiên live đã kết thúc.
- Bước:
  1. Hà gọi `DELETE /api/v1/quizzes/{cppPrivate}`.
  2. Hà gọi `GET /assignments/{assignmentId}/report`.
- Kết quả mong đợi: bước 1 trả 409 `QUIZ_HAS_ACTIVITIES` "Không thể xoá quiz đã có hoạt động.". Quiz và ảnh bìa còn nguyên. Bước 2 vẫn trả báo cáo đầy đủ.

## TC-QZ-023: Xoá quiz chưa có hoạt động trên web

- Đối chiếu: BR-TEA-02, RB-69, RB-101
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà có quiz nháp "CSC10004 Nháp xoá" có ảnh bìa, chưa có hoạt động; `cppPrivate` đã có hoạt động.
- Bước:
  1. Ở `/quizzes` bấm nút xoá ("Xoá quiz CSC10004 Nháp xoá").
  2. Đọc hộp thoại, bấm "Xoá quiz".
  3. Thử xoá `cppPrivate`.
- Kết quả mong đợi: hộp thoại bước 2 ghi "Quiz và mọi câu hỏi trong đó sẽ bị xoá, không khôi phục được."; xoá xong hiện "Đã xoá quiz", quiz biến khỏi danh sách, `GET /quizzes/{id}` trả 404 `QUIZ_NOT_FOUND`, ảnh bìa không còn trong bucket `quiz-covers`. Bước 3 hộp thoại ghi "Quiz này đã có hoạt động (live hoặc bài giao), máy chủ sẽ không cho xoá để giữ báo cáo..."; nếu vẫn xác nhận thì hiện lỗi, quiz còn trong danh sách.

## TC-QZ-024: Nhân bản quiz của mình

- Đối chiếu: BR-TEA-02, RB-45
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (visibility và duplicate > chủ sở hữu nhân bản quiz PUBLISHED/PRIVATE giữ mô tả, thứ tự nhiều câu và đặt lại trạng thái nháp (BR-TEA-02, RB-45); chủ sở hữu nhân bản nháp riêng tư với tên tự chọn)
- Tiền điều kiện: `avlPublic` của Hà đã xuất bản, công khai, có mô tả và 8 câu đủ dạng.
- Bước:
  1. `POST /api/v1/quizzes/{avlPublic}/duplicate` body `{}`.
  2. `POST /api/v1/quizzes/{avlPublic}/duplicate` body `{"title":"Ôn tập CSC10004"}`.
  3. Sửa câu 1 của bản sao, lưu; `GET /quizzes/{avlPublic}`.
- Kết quả mong đợi: bước 1 trả 201, bản sao tên "<tên gốc> (bản sao)", `status` DRAFT, `visibility` PRIVATE, lượt chơi 0, giữ mô tả, thứ tự và chi tiết 8 câu. Bước 2 bản sao tên "Ôn tập CSC10004". Bước 3 quiz gốc không đổi. Trên web, hộp "Nhân bản quiz" có ô "Tên bản sao" và hiện "Đã nhân bản quiz".

## TC-QZ-025: Giảng viên khác không thao tác được quiz của Hà

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Truy cập chéo > Quiz của giảng viên khác > giảng viên B không đọc, sửa, xuất bản, xoá hay nhân bản quiz riêng tư của A; người học và tài khoản tổ chức khác cũng không đọc được)
- Liên quan: TC-NFR-001 (giảng viên khác không thao tác được quiz)
- Tiền điều kiện: Huy, Trần Minh, Lương Hải Yến (`yen.lh@csc.hcmus.edu.vn`) đăng nhập; quiz `cppPrivate`, `graphDraft` của Hà.
- Bước:
  1. Huy gọi lần lượt: `GET /quizzes/{cppPrivate}`, `PUT /quizzes/{graphDraft}`, `PATCH /quizzes/{cppPrivate}`, `DELETE /quizzes/{graphDraft}`, `GET /quizzes/{graphDraft}/validation`, `POST /quizzes/{graphDraft}/publish`, `POST /quizzes/{cppPrivate}/duplicate`, `GET` và `POST /quizzes/{cppPrivate}/revision`, `POST /quizzes/{cppPrivate}/revision/publish`.
  2. Trần Minh và Yến gọi `GET /quizzes/{cppPrivate}`.
  3. Hà gọi `GET /quizzes/{cppPrivate}` (đối chứng).
- Kết quả mong đợi: mọi lệnh ở bước 1, 2 trả 403 (`NOT_OWNER`) hoặc 404 (`QUIZ_NOT_FOUND`, `QUIZ_NOT_PUBLIC` khi nhân bản quiz riêng tư); không có thay đổi nào trong database. Bước 3 trả 200.

## TC-QZ-026: Tệp mẫu đọc lại sạch; xem trước báo lỗi từng dòng

- Đối chiếu: BR-TEA-14, RB-61
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (Nhập file tám dạng và DTO đa hình > mẫu %s parse lại đủ tám dạng; CSV giữ BOM, dấu phẩy, nháy kép và xuống dòng; báo lỗi đúng dòng; JSON sai cấu trúc báo lỗi và không crash: %j)
- Tiền điều kiện: Hà đăng nhập.
- Bước:
  1. `GET /api/v1/quizzes/import/templates/csv`, `.../json`, `.../xlsx`.
  2. Gửi từng tệp mẫu vào `POST /api/v1/quizzes/import/preview`.
  3. Gửi CSV có BOM, dòng 2 là câu hợp lệ có dấu phẩy và nháy kép trong nội dung, dòng 4 là MULTIPLE_CHOICE đáp án "A,A".
  4. Gửi JSON không phải mảng; JSON có câu `type` "UNKNOWN".
- Kết quả mong đợi: bước 1 tải được tệp `mau-cau-hoi.csv`, `.json`, `.xlsx` có đủ 8 dạng câu môn CSC10004. Bước 2 trả 200, `issues` rỗng, `questions` đủ 8 dạng. Bước 3 trả 1 câu hợp lệ, nội dung giữ nguyên dấu phẩy, nháy kép, xuống dòng; `issues` có dòng 4 trường `correctIndexes`. Bước 4 có issue, không lỗi 500 ("JSON phải là mảng câu hỏi.", "Dạng câu hỏi không hợp lệ."). Không ghi gì vào database.

## TC-QZ-027: Tạo quiz từ tệp trên web

- Đối chiếu: BR-TEA-14, RB-61
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà có tệp `CSC10004-tuan3.csv` (UTF-8) 10 câu hợp lệ và tệp `CSC10004-loi.xlsx` 10 câu, dòng 5 thiếu đáp án.
- Bước:
  1. Ở `/quizzes` bấm "Nhập từ file"; bấm "Xem mẫu định dạng" và "Tải mẫu .xlsx".
  2. Chọn `CSC10004-loi.xlsx`.
  3. Chọn `CSC10004-tuan3.csv`, để trống ô "Tên quiz", bấm "Nhập câu hỏi".
- Kết quả mong đợi: bước 1 mở `/quizzes/import-format` ở thẻ mới và tải về `mau-cau-hoi.xlsx`. Bước 2 hiện "9 câu hợp lệ, 1 lỗi.", "Dòng 5" kèm lý do; nút nhập khoá với chữ "Sửa hết lỗi trước khi nhập". Bước 3 hiện "Đã nhập 10 câu hỏi", mở quiz nháp mới tên "CSC10004-tuan3" có 10 câu đúng thứ tự tệp.

## TC-QZ-028: Tệp có dòng lỗi thì không nhập câu nào

- Đối chiếu: BR-TEA-14, RB-61
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (Nhập file tám dạng và DTO đa hình > nhập file có lỗi hoặc quá 100 câu không tạo quiz; nhập nối dùng version và giữ câu cũ; Biên RB-02a..h và nhập file nguyên vẹn > save lỗi khi tạo quiz từ file thì dọn nháp mới tạo)
- Tiền điều kiện: Hà có quiz nháp 3 câu; tệp JSON 10 câu có câu 7 sai.
- Bước:
  1. `POST /api/v1/quizzes/import` với tệp lỗi.
  2. `POST /api/v1/quizzes/{id}/import` với tệp lỗi và `version` hiện tại.
  3. Đếm quiz của Hà và số câu của quiz nháp.
- Kết quả mong đợi: bước 1 và 2 trả 422 `QUIZ_INVALID` "File có lỗi; chưa nhập câu nào.", `errors` có `field` dạng "row 7...". Bước 3: số quiz không tăng, quiz nháp vẫn 3 câu, `version` không đổi.

## TC-QZ-029: Giới hạn 100 câu khi nhập

- Đối chiếu: RB-61, RB-01
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (Nhập file tám dạng và DTO đa hình > xem trước file 101 câu báo lỗi ngay vì một quiz tối đa 100 câu; 100 câu vẫn hợp lệ; nhập file có lỗi hoặc quá 100 câu không tạo quiz; nhập nối dùng version và giữ câu cũ)
- Tiền điều kiện: tệp CSV 100 câu và 101 câu hợp lệ; quiz nháp của Hà đã có 95 câu; tệp mẫu JSON 8 câu.
- Bước:
  1. `POST /quizzes/import/preview` với tệp 101 câu.
  2. `POST /quizzes/import/preview` với tệp 100 câu.
  3. `POST /quizzes/{id}/import` tệp 8 câu vào quiz 95 câu.
- Kết quả mong đợi: bước 1 trả 200, `questions` rỗng, một issue dòng 1 "File có 101 câu; một quiz tối đa 100 câu. Bỏ bớt câu hoặc tách thành nhiều file.". Bước 2 `issues` rỗng, 100 câu. Bước 3 trả 422 `QUIZ_INVALID` "Một quiz tối đa 100 câu.", quiz vẫn 95 câu. Trên web, hộp nhập hiện "Quiz đang có 95 câu, file có 8 câu: vượt giới hạn 100 câu của một quiz...".
- Ghi chú: code hiện giới hạn 100 câu mỗi tệp (bằng giới hạn một quiz ở RB-01); RB-61 ghi 200 câu mỗi lần. Hai quy tắc BRD tự giới hạn nhau nên kết quả với người dùng không đổi, nên sửa câu chữ RB-61.

## TC-QZ-030: Tệp nhập sai loại, quá cỡ, sai mã hoá, sai cấu trúc

- Đối chiếu: RB-61
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà đăng nhập; các tệp: `cauhoi.txt`, CSV đúng 2 MB + 1 byte, CSV 3 MB, CSV mã hoá UTF-16, `.xlsx` có ô công thức ở dòng 3, CSV có dòng tiêu đề thiếu cột `answer`, CSV dòng 4 thừa một cột.
- Bước:
  1. Gửi từng tệp vào `POST /api/v1/quizzes/import/preview`.
  2. Gửi request không có trường `file`.
- Kết quả mong đợi: `.txt` trả 400 `IMPORT_FILE_INVALID` "Chỉ nhận file .json, .csv hoặc .xlsx."; thiếu tệp trả 400 `IMPORT_FILE_INVALID` "Chọn một file .json, .csv hoặc .xlsx."; tệp 2 MB + 1 byte trả 413 `IMPORT_FILE_TOO_LARGE` "File tối đa 2 MB."; tệp 3 MB bị từ chối, thông báo tiếng Việt về giới hạn 2 MB. UTF-16 trả issue "Không đọc được CSV UTF-8. Kiểm tra định dạng file."; công thức trả issue "Dòng 3: không dùng công thức trong file nhập."; tiêu đề sai trả issue "Dòng tiêu đề phải là type, text, option1, ..., answer."; dòng thừa cột trả issue dòng 4 "Số cột không khớp dòng tiêu đề.". Không có lỗi 500.
- Ghi chú: trước SCRUM-296, multer chặn tệp lớn hơn 2 MB và trả 413 `VALIDATION_FAILED` thông báo tiếng Anh; nay cả ba route nhập trả 413 `IMPORT_FILE_TOO_LARGE`.

## TC-QZ-031: Nhập nối: quyền, trạng thái quiz, version

- Đối chiếu: BR-TEA-14, RB-61, RB-19, RB-43
- Ưu tiên: P2
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà có quiz nháp vừa tạo (chỉ có câu trống mặc định), quiz nháp 3 câu `graphDraft`, quiz đã xuất bản `cppPrivate`; tệp mẫu JSON 8 câu.
- Bước:
  1. Hà nhập tệp vào quiz vừa tạo với đúng `version`.
  2. Hà nhập tệp vào `graphDraft` với đúng `version`; lặp lại với `version` cũ.
  3. Hà nhập tệp vào `cppPrivate`.
  4. Huy nhập tệp vào `graphDraft`.
  5. Vinh gọi `POST /quizzes/import/preview` và `POST /quizzes/import`.
- Kết quả mong đợi: bước 1 trả 200, quiz có đúng 8 câu (câu trống bị thay). Bước 2 lần đầu trả 200, quiz có 11 câu, 3 câu cũ đứng trước; lần `version` cũ trả 409 `VERSION_CONFLICT`. Bước 3 trả 409 `VERSION_CONFLICT` "Quiz đã xuất bản; hãy tạo bản sửa.". Bước 4 trả 403 `NOT_OWNER`. Bước 5 trả 403 `REGULAR_ACCOUNT_ONLY`. Các lần bị từ chối không đổi số câu.

## TC-QZ-032: Giới hạn tần suất nhập tệp

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Hà đăng nhập; ngưỡng `importFile` là 10 lần trong 10 phút mỗi tài khoản.
- Bước:
  1. Gọi `POST /api/v1/quizzes/import/preview` 10 lần liên tiếp với tệp mẫu.
  2. Gọi lần thứ 11 bằng `POST /api/v1/quizzes/import`.
  3. Huy gọi `POST /quizzes/import/preview` ngay sau đó.
- Kết quả mong đợi: 10 lần đầu trả 200. Lần 11 trả 429 `RATE_LIMITED` có header `Retry-After`; web hiện "Bạn thao tác quá nhanh, thử lại sau N giây"; không tạo quiz nào. Bước 3 của Huy trả 200 (giới hạn theo tài khoản).

## TC-QZ-033: Xuất CSV, Excel nhập lại được, có cảnh báo, tên tệp sạch

- Đối chiếu: BR-TEA-14, BR-02
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/web/src/screens/teacher/quizExport.test.ts` (xuất câu hỏi ra tệp đúng mẫu nhập > vòng tròn %s: bộ đọc của API đọc lại không lỗi, giống bản gốc; báo trước đúng những gì bộ đọc làm mất hoặc báo lỗi; CSV có BOM để Excel mở đúng tiếng Việt; tên tệp theo tên quiz, bỏ ký tự không hợp lệ)
- Tiền điều kiện: quiz của Hà tên "CSC10004: Cấu trúc dữ liệu / Tuần 3?" có 8 câu đủ dạng; thêm một bản có câu Điền bật "Đáp án số", câu Trả lời mở giới hạn 1500, câu Ghép cặp có vế "||", câu Đúng/Sai chưa chọn đáp án.
- Bước:
  1. Xuất CSV và Excel từ quiz 8 câu.
  2. Gửi hai tệp vào `POST /quizzes/import/preview`.
  3. Mở hộp "Xuất câu hỏi ra tệp" với quiz có câu đặc biệt.
- Kết quả mong đợi: tên tệp "CSC10004 Cấu trúc dữ liệu Tuần 3.csv"; CSV bắt đầu bằng BOM và dòng tiêu đề đúng `QUESTION_IMPORT_COLUMNS`. Bước 2 `issues` rỗng, 8 câu giống bản gốc. Bước 3 hiện "Một số câu không giữ nguyên khi nhập lại" với 4 cảnh báo đúng câu và dòng (cách so đáp án, giới hạn ký tự 500, ký tự "|", câu chưa đủ nội dung).
- Ghi chú: BRD chưa có yêu cầu riêng cho xuất câu hỏi ra tệp; đối chiếu tạm với BR-TEA-14 (mẫu nhập) và BR-02 (dùng lại quiz).

## TC-QZ-034: Xuất tệp từ thư viện và trình soạn, mở bằng Excel thật

- Đối chiếu: BR-TEA-14, BR-TEA-02
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: quiz `avlPublic` của Hà; máy có Microsoft Excel và Google Trang tính.
- Bước:
  1. Ở `/quizzes` bấm nút xuất của quiz ("Xuất câu hỏi của quiz ... ra tệp"), chọn "CSV (UTF-8)", bấm "Tải tệp".
  2. Trong trình soạn bấm "Xuất tệp", chọn "Excel (.xlsx)".
  3. Mở hai tệp bằng Excel và Google Trang tính.
  4. Thử với quiz không có câu nào.
- Kết quả mong đợi: hiện "Đã xuất N câu hỏi". Chữ tiếng Việt có dấu hiện đúng, không lỗi mã hoá; dòng đầu là tên cột và được cố định; không có ô công thức. Hộp xuất ghi rõ "Tệp chỉ chứa câu hỏi. Tên, mô tả và ảnh bìa của quiz không nằm trong tệp.". Quiz trống hiện "Quiz chưa có câu hỏi nào để xuất.", nút xuất trong trình soạn bị khoá.

## TC-QZ-035: Ảnh bìa PNG 1,5 MB hiện ở thư viện, trang chủ, trang tự chơi

- Đối chiếu: AC-40, BR-22, RB-101
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: bucket `quiz-covers` đã tạo; `avlPublic` của Hà đang công khai, chưa có ảnh bìa; ảnh PNG 1,5 MB.
- Bước:
  1. Hà mở trình soạn `avlPublic`, vào "Cài đặt", bấm "Tải ảnh bìa", chọn ảnh PNG.
  2. Mở `/quizzes`, trang chủ `/`, `/explore/quizzes` và `/practice/{avlPublic}` (khách chưa đăng nhập).
- Kết quả mong đợi: bước 1 hiện "Đã cập nhật ảnh bìa", nút đổi thành "Đổi ảnh" và "Gỡ ảnh". API `PUT /quizzes/{id}/cover` trả 200 có `coverImageUrl` và `coverImageUrlExpiresAt` khoảng 1 giờ sau. Bước 2 thẻ quiz ở mọi trang hiện ảnh mới tỉ lệ 16:9; quiz không cần xuất bản lại.

## TC-QZ-036: Ảnh bìa: web nhận ảnh iPhone, API chặn sai loại và quá 2 MB

- Đối chiếu: AC-40, RB-101
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz `cppPrivate` của Hà có ảnh bìa A; các tệp: ảnh JPEG 3 MB, ảnh HEIC, ảnh JPEG 16 MB, ảnh GIF, PDF đổi đuôi thành `bia.jpg`, ảnh GIF đổi đuôi thành `bia.png`, ảnh WebP đúng 2 MB.
- Bước:
  1. Trên web, ở "Tải ảnh bìa", lần lượt chọn ảnh JPEG 3 MB, ảnh HEIC chụp bằng iPhone, ảnh 16 MB và ảnh GIF.
  2. Gọi `PUT /api/v1/quizzes/{id}/cover` (multipart, trường `file`) với ảnh 3 MB, `bia.jpg`, `bia.png`, gửi `Content-Type: image/jpeg` hoặc `image/png` theo đuôi.
  3. Gọi với ảnh WebP 2 MB.
- Kết quả mong đợi: bước 1 ảnh 3 MB và ảnh HEIC được web đổi thành JPEG dưới 2 MB rồi lưu; ảnh 16 MB báo "quá mức 15 MB", ảnh GIF báo "Classail chưa nhận ảnh GIF", cả hai không gọi API. Bước 2 mọi tệp bị từ chối: 422 `QUIZ_COVER_INVALID` với thông báo tiếng Việt ("Ảnh bìa phải là JPEG, PNG hoặc WebP, tối đa 2 MB." hoặc "Không đọc được ảnh này."); ảnh bìa A giữ nguyên, bucket không có tệp mới. Bước 3 trả 200.
- Ghi chú: từ SCRUM-296, API kiểm loại thật của ảnh theo nội dung (chỉ JPEG, PNG, WebP), nên GIF, SVG hay TIFF đổi đuôi bị từ chối với 422 `QUIZ_COVER_INVALID`; tệp lớn hơn 2 MB cũng trả 422 `QUIZ_COVER_INVALID`, không còn 413 `VALIDATION_FAILED`.

## TC-QZ-037: Ảnh bìa được xoay, thu nhỏ, bỏ metadata, không tăng version

- Đối chiếu: RB-101, BR-22
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: ảnh JPEG 4000×3000 chụp dọc (EXIF Orientation 6) có EXIF GPS và tên thiết bị; quiz nháp của Hà ở `version` 3.
- Bước:
  1. `PUT /api/v1/quizzes/{id}/cover` với ảnh trên.
  2. Tải ảnh qua `coverImageUrl`, đọc kích thước và metadata.
  3. `GET /api/v1/quizzes/{id}`.
- Kết quả mong đợi: ảnh lưu ở `quiz-covers/<quizId>/<uuid>.webp`, định dạng WebP, cạnh dài 1600 px, hiển thị đúng chiều dọc. Không còn EXIF GPS, tên thiết bị. Bước 3 `version` vẫn 3; không có lần gọi AI kiểm duyệt nào.

## TC-QZ-038: Thay, gỡ ảnh bìa; nhân bản giữ ảnh; xoá quiz xoá ảnh

- Đối chiếu: AC-40, RB-101
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (QuizzesService ảnh bìa (RB-101) > putCover: lưu đường dẫn mới, xoá ảnh cũ sau khi ghi; không tăng version; removeCover: gỡ ảnh, trả coverImageUrl null; chưa có ảnh thì trả chi tiết không lỗi; duplicate: chép ảnh bìa sang bản sao; chép lỗi thì bản sao không có ảnh, nhân bản vẫn thành công; remove: xoá quiz thì xoá ảnh bìa trong bucket; putCover: ghi database lỗi thì xoá ảnh vừa tải lên)
- Tiền điều kiện: quiz nháp X của Hà có ảnh bìa A.
- Bước:
  1. Tải ảnh B cho X.
  2. Nhân bản X thành Y.
  3. Gỡ ảnh của Y (`DELETE /quizzes/{Y}/cover`), gọi lại lần hai.
  4. Xoá X.
- Kết quả mong đợi: bước 1 đường dẫn mới là B, tệp A bị xoá khỏi bucket. Bước 2 Y có ảnh bìa là một bản chép riêng (đường dẫn `<Y>/<uuid>.webp`). Bước 3 cả hai lần trả 200, `coverImageUrl` null, thẻ Y về ảnh mặc định; ảnh của X vẫn hiện. Bước 4 tệp B của X bị xoá khỏi bucket.

## TC-QZ-039: Người khác, quản trị, bản sửa không đổi được ảnh bìa

- Đối chiếu: AC-40, RB-19, RB-43
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (QuizzesService ảnh bìa (RB-101) > putCover: không phải chủ quiz thì NOT_OWNER; tài khoản quản trị tổ chức thì REGULAR_ACCOUNT_ONLY; putCover: bản sửa thì VERSION_CONFLICT, không gọi covers.put)
- Tiền điều kiện: `cppPrivate` của Hà có ảnh bìa và một bản sửa R.
- Bước:
  1. Huy gọi `PUT` và `DELETE /api/v1/quizzes/{cppPrivate}/cover`.
  2. Vinh gọi `PUT /api/v1/quizzes/{cppPrivate}/cover`.
  3. Hà gọi `PUT /api/v1/quizzes/{R}/cover`.
- Kết quả mong đợi: bước 1 trả 403 `NOT_OWNER`. Bước 2 trả 403 `REGULAR_ACCOUNT_ONLY`. Bước 3 trả 409 `VERSION_CONFLICT` "Bản sửa dùng ảnh bìa của quiz gốc."; trên web bản sửa hiện ghi chú "Bản sửa dùng ảnh bìa của quiz gốc. Mở quiz gốc để đổi ảnh...". Ảnh bìa không đổi.

## TC-QZ-040: Kho ảnh bìa riêng tư, URL có hạn

- Đối chiếu: RB-101, NFR-02
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: `cppPrivate` (riêng tư) có ảnh bìa; biết đường dẫn `quiz-covers/<quizId>/<uuid>.webp`.
- Bước:
  1. Mở URL công khai dạng `<SUPABASE_URL>/storage/v1/object/public/quiz-covers/<đường dẫn>`.
  2. Mở `coverImageUrl` Hà nhận được, đợi quá 1 giờ rồi mở lại.
  3. Kiểm tra mã nguồn trang `/quizzes` và gói JavaScript.
- Kết quả mong đợi: bước 1 bị từ chối (bucket riêng tư). Bước 2 lần đầu xem được, sau 1 giờ báo hết hạn; tải lại `/quizzes` thì có URL mới xem được. Bước 3 không có khoá `sb_secret_…` hay đường dẫn ký vĩnh viễn.

## TC-QZ-041: Lưu giải thích đáp án, giới hạn 1000 ký tự

- Đối chiếu: AC-42, BR-24, RB-103
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz nháp của Hà có 3 câu (một đáp án, Điền đáp án, Khảo sát).
- Bước:
  1. `PUT /quizzes/{id}` với `explanation` câu 1 là "Hàng đợi vào trước ra trước (FIFO)." có khoảng trắng hai đầu, câu 2 đúng 1000 ký tự, câu 3 chuỗi rỗng.
  2. `GET /quizzes/{id}`.
  3. `PUT` với `explanation` câu 1 dài 1001 ký tự.
  4. Trên web mở trình soạn câu 1, tìm ô giải thích.
- Kết quả mong đợi: bước 1 trả 200. Bước 2: câu 1 trả giải thích đã bỏ khoảng trắng hai đầu, câu 2 đủ 1000 ký tự, câu 3 `explanation` null. Bước 3 trả 400 `VALIDATION_FAILED` "Giải thích tối đa 1000 ký tự.", nội dung đã lưu không đổi. Bước 4 trình soạn có ô nhập giải thích cho mọi dạng câu, hiện lại giá trị đã lưu.
- Ghi chú: code hiện chưa lưu giải thích (TODO SCRUM-248 ở `common/questions.ts`): `PUT` nhận và kiểm độ dài nhưng bỏ qua khi ghi, `GET` không trả trường này; web chưa có ô nhập giải thích. Các test RB-103 trong `quizzes.service.spec.ts` đang là `it.todo`.

## TC-QZ-042: Giải thích không ảnh hưởng xuất bản, đi theo bản sao và bản sửa

- Đối chiếu: BR-24, RB-103
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: quiz nháp hợp lệ 2 câu của Hà, câu 1 có giải thích, câu 2 không có.
- Bước:
  1. `GET /quizzes/{id}/validation`, rồi xuất bản.
  2. Nhân bản quiz.
  3. Tạo bản sửa, đổi giải thích câu 1, thêm giải thích câu 2, xuất bản bản sửa.
  4. `GET` quiz gốc, bản sao.
- Kết quả mong đợi: bước 1 `valid: true` dù câu 2 không có giải thích; xuất bản thành công. Bước 2 bản sao giữ giải thích câu 1. Bước 3 bản sửa mở ra có sẵn giải thích của quiz gốc. Bước 4 quiz gốc có giải thích mới của cả hai câu; bản sao vẫn giải thích cũ. Lần gọi AI kiểm duyệt (nếu quiz công khai) không chứa chữ giải thích.
- Ghi chú: code hiện chưa chép giải thích khi nhân bản, tạo và xuất bản bản sửa (TODO SCRUM-248).

## TC-QZ-043: Sửa giải thích sau khi giao không đổi bài đã giao

- Đối chiếu: AC-42, RB-04, RB-103
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: `cppPrivate` có giải thích câu 1 "Giải thích bản 1"; Hà giao quiz cho lớp `K7M2QX`, Trần Minh nộp bài.
- Bước:
  1. Hà tạo bản sửa, đổi giải thích câu 1 thành "Giải thích bản 2", xuất bản bản sửa.
  2. Hà đóng bài giao.
  3. Trần Minh gọi `GET /attempts/{attemptId}/result`; Hà gọi `GET /assignments/{assignmentId}/report`.
- Kết quả mong đợi: kết quả của Trần Minh và báo cáo của Hà đều hiện "Giải thích bản 1" ở câu 1. Bài giao mới tạo sau bước 1 dùng "Giải thích bản 2".
- Ghi chú: code hiện chưa chụp giải thích vào hoạt động (TODO SCRUM-248), nên chưa kiểm được trên bản hiện tại.

## TC-QZ-044: Nhật ký xuất bản và xoá quiz

- Đối chiếu: RB-69, NFR-07
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/quizzes/quizzes.service.spec.ts` (QuizzesService audit sau ghi thành công > publish dùng quiz gốc làm target; lỗi repository không phát audit; remove > xoá quiz chưa có hoạt động)
- Tiền điều kiện: Hà có một quiz nháp hợp lệ và một quiz nháp không có hoạt động.
- Bước:
  1. Xuất bản quiz thứ nhất; xuất bản một bản sửa của nó.
  2. Xoá quiz thứ hai.
  3. Thử xuất bản một quiz còn lỗi.
  4. Vận hành viên (`vanhanh@hcmus.edu.vn`) mở nhật ký ở trang quản trị `/platform/audit`.
- Kết quả mong đợi: có dòng `quiz.publish` (hai lần, đối tượng là id quiz gốc) và `quiz.delete`, mỗi dòng có chủ thể là Hà, thời điểm, tổ chức rỗng. Không có tên quiz, nội dung câu, đáp án hay email. Bước 3 không tạo dòng nào.

## TC-QZ-045: Thời gian lưu nháp quiz 100 câu

- Đối chiếu: NFR-01
- Ưu tiên: P2
- Loại: Hiệu năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: môi trường staging, mạng ổn định; quiz nháp của Hà có 100 câu đủ 8 dạng; công cụ đo tải (k6 hoặc tương đương).
- Bước:
  1. Gửi 200 lần `PUT /quizzes/{id}` liên tiếp (mỗi lần đúng `version` mới), ghi thời gian phản hồi.
  2. Đồng thời 30 giảng viên thử lưu 30 quiz khác nhau, mỗi người 20 lần.
  3. Ghi biên bản: số mẫu, cấu hình triển khai, số người đồng thời, điều kiện mạng.
- Kết quả mong đợi: p95 thời gian lưu không quá 2 giây ở cả hai bước; không có 5xx; không có lần lưu nào mất câu.

## TC-QZ-046: Trình soạn và màn xuất bản dùng được bằng bàn phím

- Đối chiếu: NFR-05
- Ưu tiên: P3
- Loại: Trợ năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Hà mở quiz nháp 3 câu trên máy tính 1024 px, có trình đọc màn hình (VoiceOver hoặc NVDA).
- Bước:
  1. Chỉ dùng phím Tab, Enter, Space để thêm slide, chọn dạng câu, nhập lựa chọn, chọn đáp án đúng, đổi thứ tự câu.
  2. Nghe nhãn các nút biểu tượng.
  3. Mở màn Kiểm tra và xuất bản khi còn lỗi.
- Kết quả mong đợi: mọi thao tác ở bước 1 làm được, thứ tự Tab hợp lý, có viền focus. Nút biểu tượng đọc đúng nhãn như "Chuyển slide lên trước", "Chuyển slide ra sau", "Nhân bản", "Xoá câu", "Lựa chọn A là đáp án đúng". Lỗi xuất bản được đọc bằng chữ, không chỉ thể hiện bằng màu.

## TC-QZ-047: Soạn câu có ảnh trên kho thật, xuất bản với lựa chọn chỉ có ảnh

- Đối chiếu: AC-90, BR-52, RB-155
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay (e2e và CI không có kho ảnh)
- Tiền điều kiện: kho `question-images` đã có (staging); Hà có quiz nháp X một câu Một đáp án "Cây nào là cây AVL?"; ảnh JPEG chụp dọc bằng điện thoại có vị trí, ảnh PNG 1 MB, ảnh GIF đổi đuôi thành `cay.png`.
- Bước:
  1. Thêm ảnh JPEG cho câu, thêm ảnh PNG cho cả bốn lựa chọn, để trống chữ ở lựa chọn C. Lưu, tải lại trang.
  2. Tải ảnh của câu về, xem kích thước và metadata.
  3. Bỏ ảnh của lựa chọn C, mở màn Kiểm tra và xuất bản; thêm lại ảnh rồi xuất bản.
  4. Gọi `POST /api/v1/quizzes/{id}/images` với `cay.png` và với ảnh lớn hơn 2 MB.
  5. Mở phòng live, giao bài và tự chơi quiz đó, xem báo cáo.
- Kết quả mong đợi: bước 1 đủ năm ảnh, đúng vị trí, ảnh dọc hiện đúng chiều. Bước 2 ảnh WebP, cạnh dài tối đa 1600 px, không còn EXIF. Bước 3 thiếu cả chữ và ảnh thì báo lỗi lựa chọn, có ảnh thì xuất bản được. Bước 4 đều trả 422 `QUESTION_IMAGE_INVALID`. Bước 5 mọi màn hiện đúng ảnh, lựa chọn C gọi theo chữ cái.

## TC-QZ-048: Đổi ảnh, dọn ảnh không đổi bài đã giao

- Đối chiếu: AC-90, RB-04, RB-157
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/quizzes/question-images-lifecycle.spec.ts` (dọn ảnh; gỡ ảnh bằng bản sửa > gỡ ảnh giữa lúc giao bài rồi dọn: bài vừa giao vẫn có ảnh, kể cả khi ảnh đã cũ)
- Tiền điều kiện: quiz X của Hà đã xuất bản, câu 1 có ảnh A.
- Bước:
  1. Giao X cho lớp, tạo bản sửa thay ảnh A bằng ảnh B, xuất bản bản sửa.
  2. Đặt `last_used_at` của ảnh A lùi 25 giờ (database thử), khởi động lại API để chạy dọn ảnh.
  3. Xem bài đã giao và quiz X.
- Kết quả mong đợi: bài đã giao vẫn hiện ảnh A, quiz X hiện ảnh B; dòng và tệp của A còn.

## TC-QZ-049: Nhân bản quiz có ảnh; xoá bản gốc, bản sao còn ảnh

- Đối chiếu: RB-45, RB-157
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/quizzes/question-images-lifecycle.spec.ts` (nhân bản > quiz công khai của người khác: imageId mới, cùng tệp, lưu lại được; xoá bản gốc rồi dọn, bản sao vẫn đủ ảnh)
- Tiền điều kiện: quiz công khai X của Hà có ảnh ở câu và lựa chọn, chưa có hoạt động.
- Bước:
  1. Huy nhân bản X thành Y, sửa chữ một câu rồi lưu.
  2. Hà xoá X. Đặt `last_used_at` của ảnh cũ lùi 25 giờ, khởi động lại API.
  3. Huy mở lại Y.
- Kết quả mong đợi: bước 1 lưu được, không có 422 `QUESTION_IMAGE_NOT_FOUND`. Bước 3 Y vẫn đủ ảnh; dòng ảnh của X đã bị xoá, tệp trong kho còn vì Y dùng chung.

## TC-QZ-050: Kho ảnh câu hỏi riêng tư, URL không lộ thông tin, có hạn

- Đối chiếu: RB-16, RB-157, NFR-02
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Minh đang làm bài có ảnh ở cả bốn lựa chọn (staging).
- Bước:
  1. Xem phản hồi `GET /api/v1/attempts/{id}` trong tab Network.
  2. Mở URL ảnh sau khi bỏ phần từ dấu `?`.
  3. Mở URL đầy đủ, đợi quá 4 giờ rồi mở lại.
- Kết quả mong đợi: bước 1 không có `imageId`, tên tệp gốc, id quiz hay trường đáp án đúng; `urlExpiresAt` sau hiện tại 2 đến 4 giờ. Bước 2 bị từ chối. Bước 3 lần đầu xem được, sau 4 giờ báo hết hạn; tải lại bài thì ảnh hiện lại.

## Ngoài phạm vi

- Bật, tắt Công khai, AI kiểm duyệt, hàng chờ "Chờ duyệt", cảnh báo khi bật Công khai có hoạt động đang mở (AC-18, AC-38, AC-45), nhân bản quiz công khai của người khác, báo cáo vi phạm, đánh giá sao: mô-đun quiz công khai.
- Chấm từng dạng câu khi chơi live và làm bài (phần chơi của AC-19: nhiều đáp án chọn thiếu, "ha noi" khớp "Hà Nội", sắp xếp và ghép cặp sai một vị trí, khảo sát và trả lời mở không tính điểm), thứ tự trộn chốt khi mở hoạt động: mô-đun live và bài tự làm.
- Người học chỉ thấy giải thích sau khi công bố (phần còn lại của AC-42), thêm đáp án chấp nhận rồi chấm lại (AC-43): mô-đun live, bài tự làm, báo cáo.
- Tạo phiên live, giao bài, kho quiz của môn học (RB-55): mô-đun live, bài tự làm, môn học. TC-QZ-012 chỉ kiểm điều kiện quiz đã xuất bản.
- Nhật ký thao tác nói chung và trang xem nhật ký (AC-25): mô-đun vận hành.
- Đổi ngôn ngữ, giao diện Sáng, Tối (AC-37): mô-đun tài khoản.
- Nhập, xuất giải thích qua tệp câu hỏi: RB-103 ghi chưa có ở v1.0.
- v1.1, ẩn sau cờ: bài kiểm tra giấy (câu in được từ quiz), AI gợi ý điểm và chấm tự luận, trò chơi lớp học, phòng thi, đồng hồ phòng thi, app di động.
