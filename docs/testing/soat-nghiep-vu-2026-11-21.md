# Soát nghiệp vụ toàn bộ mã nguồn (21/11/2026)

**Cập nhật 03/12/2026:** trong Sprint 1 đã merge các task theo dõi SCRUM-147, SCRUM-149, SCRUM-153, SCRUM-154, SCRUM-155, SCRUM-181, SCRUM-182, SCRUM-184, SCRUM-188, SCRUM-189 (22/11), SCRUM-185 (26/11), SCRUM-176, SCRUM-187 (28/11). SCRUM-186 chưa merge, còn mở. Phần dưới giữ nguyên như lúc soát.

Lượt soát sau khi app giảng viên và chấm tự luận (E13) merge, trên `main` tại `884524d`. Đối chiếu BRD v0.9 (`docs/brd/IAP_BRD_MVP_v0.9.md`) với API (`apps/api`), web (`apps/web`), app (`apps/mobile`), hợp đồng (`libs/shared/contracts`) và docs. Bốn mảng soát song song, chỉ đọc code; mỗi phát hiện đã kiểm lại trong code, các lỗi Nghiêm trọng và Cao được kiểm lần hai. Task tổng: SCRUM-180.

Mã phát hiện: **A** tài khoản và tổ chức, **Q** quiz và live, **G** bài về nhà, bảng điểm, kiểm tra giấy, **T** tự luận và app. Hàm còn `TODO(SCRUM-xx)` không tính là lỗi; chỉ ghi khi JSDoc "Quy tắc" sai hoặc thiếu so với BRD, hoặc khi việc của task phải sửa cả hàm đã làm.

## 1. Tóm tắt

| Mảng                                                          | Nghiêm trọng | Cao    | Trung bình | Thấp   | Tổng   |
| ------------------------------------------------------------- | ------------ | ------ | ---------- | ------ | ------ |
| A · Tài khoản, tổ chức, lớp, môn học, thông báo               | 0            | 7      | 11         | 4      | 22     |
| Q · Quiz, dạng câu hỏi, live, quiz công khai, báo cáo         | 1            | 6      | 6          | 7      | 20     |
| G · Bài về nhà, bảng điểm, kiểm tra giấy, quét phiếu trên app | 0            | 4      | 6          | 6      | 16     |
| T · Tự luận, gợi ý điểm bằng AI, app giảng viên               | 1            | 4      | 11         | 7      | 23     |
| **Tổng**                                                      | **2**        | **21** | **34**     | **24** | **81** |

Bốn cặp trùng nhau giữa các mảng (G3 = T5, G5 = T9, G7 = T14, G11 = Q14), nên còn 77 việc riêng.

## 2. Cần xử lý trước

1. **Q1 (Nghiêm trọng):** live lớp vẫn bắt đăng nhập và phải có trong danh sách lớp, không gắn kết quả theo MSSV (luật v0.7). Trái RB-22, RB-46, RB-58; AC-22 không đạt và bảng điểm sẽ không có cột live lớp. SCRUM-149.
2. **T1 (Nghiêm trọng, đã sửa):** trang tự luận có MSSV đọc sai, tô mờ hay ngoài lớp vẫn gom thẳng vào bài làm, có thể ghi đè ảnh và gợi ý của sinh viên khác. SCRUM-181 đã sửa cùng T3, T4, T6, T7, T10.
3. **Quyền và dữ liệu cá nhân:** guard chưa chặn tài khoản đã xoá (A1), ẩn danh còn giữ email và họ tên (A2), loại thành viên xoá luôn MSSV (A6), nhập danh sách lớp biến tài khoản quản trị thành Người học (A4), chỉ kiểm chủ sở hữu mà không kiểm vai trò Giảng viên trong tổ chức (A7, G5, T9). SCRUM-174, SCRUM-186, SCRUM-146, SCRUM-185.
4. **Luồng sinh viên:** sinh viên do giảng viên nhập phải chấp nhận lời mời sau khi kích hoạt mới vào được lớp (A5, trái AC-21). SCRUM-147.
5. **Dạng câu hỏi mới (E11):** soạn, nhân bản, live, chấm điểm, giao bài, tự chơi chỉ hiểu trắc nghiệm một đáp án; nhân bản hay xuất bản bản sửa có thể làm mất dạng câu đã có (Q2 đến Q5, G4). SCRUM-153, 154, 155.
6. **Nhật ký thao tác và quiz bị ẩn:** chưa có nơi nào phát sự kiện nhật ký (A3, Q8); quiz bị ẩn vẫn bật lại Công khai, nhân bản được (Q6). SCRUM-176.
7. **Ảnh có dữ liệu sinh viên (đã sửa):** ảnh phiếu trắc nghiệm không bao giờ bị xoá (G1, trái RB-53). SCRUM-184 đã sửa cùng G13 (phiếu của bài khác xác nhận được) và thông báo tiếng Việt của G14.

## 3. Cần chủ dự án quyết

- **Sửa hàm đã làm:** nhiều task đang mở phải sửa hàm đã làm xong (không có TODO): F14 sửa `live.service.ts` `join` và `LivePolicy`, F18 sửa `quizzes.service.ts`, F19 sửa `live.service.ts` `create`, `answer`, F20 sửa `common/scoring.ts`, F38 thêm điểm phát nhật ký ở nhiều service, F36 sửa guard. `apps/api/README.md` đã thêm ngoại lệ: task ghi rõ trong mô tả hay bình luận Jira thì được sửa hàm đó.
- **Schema mới:** `org_members.removed_at`, `accounts.kind` (SCRUM-186); `paper_exams.images_purged_at` (SCRUM-184); bảng lịch sử điểm tự luận, lý do chấm tay, `ai_calls` không xoá dây chuyền (SCRUM-182). Cần duyệt migration.
- **RB-82:** lịch sử điểm tự luận giữ mọi lần đổi điểm (bảng sự kiện) hay chỉ bản mới nhất (sửa BRD).
- **RB-72:** v1.0 chấp nhận tự chụp theo độ rung của máy (chưa nhận bốn mốc góc trên máy) hay làm nhận mốc góc (VisionCamera); ghi vào BRD (G12).
- **Bảng điểm:** sinh viên đã rời lớp có điểm cũ thì giữ dòng kèm nhãn "Đã rời lớp" hay bỏ (G9).
- **Báo cáo vi phạm:** tài khoản quản trị tổ chức có được báo cáo quiz công khai không (Q15, RB-43).
- **Điều khoản Gemini:** xác nhận gói trả phí trước buổi chấm bài thật (T15, SCRUM-189).

## 4. Việc của frontend (chủ dự án, không có task Jira)

- Live lớp: màn vào phòng theo form, không bắt đăng nhập (Q1); màn chiếu có bảng xếp hạng cuối phiên (Q16); độ chính xác lấy từ máy chủ (Q20).
- Nhập câu hỏi từ file (Q17); nút báo cáo vi phạm (Q18); trang Khám phá gửi `q` lên API thay vì lọc 100 quiz đầu (Q19).
- Kiểm tra giấy trên web: tạo bài, mã đề, in, tải ảnh, hàng chờ, kết quả, công bố (G2).
- Nhập sinh viên nhận .xlsx (A12); màn kích hoạt cho sinh viên do giảng viên nhập đi thẳng vào lớp (A5); màn môn học, điều khoản, xoá tài khoản, tải dữ liệu (đã có task backend).
- Trang "Điểm của tôi" mở kết quả tự luận `/learn/essay-exams/{id}` (T5); theo dõi bài giao hiện "Chưa kích hoạt" (G10); gom bài theo `classId` (G16).
- Duyệt tự luận chặn Lưu/Duyệt khi câu đã sửa còn ô trống (T10).

## 5. Danh sách phát hiện

### A · Tài khoản, tổ chức, lớp, môn học, thông báo

| Mã  | Mức độ     | Phát hiện                                                             | BRD                                                                   | Task                       |
| --- | ---------- | --------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------- |
| A1  | Cao        | Guard không chặn tài khoản đã xoá                                     | RB-63 ("Sau khi xoá không đăng nhập được"), AC-23.                    | SCRUM-174                  |
| A2  | Cao        | Ẩn danh khi xoá tài khoản vẫn giữ email và họ tên                     | RB-64 ("xoá họ tên, email và thông tin đăng nhập"), DR-17, NFR-12.    | SCRUM-174                  |
| A3  | Cao        | Nhật ký thao tác: không mô-đun nào phát sự kiện                       | RB-69, DR-19, NFR-07 (ưu tiên Cao), AC-25.                            | SCRUM-176                  |
| A4  | Cao        | Nhập danh sách lớp không kiểm vai trò của tài khoản có sẵn            | RB-43…                                                                | SCRUM-146                  |
| A5  | Cao        | Sinh viên do giảng viên nhập phải chấp nhận lời mời sau khi kích hoạt | RB-56 ("thêm vào tổ chức với vai trò Người học"), RB-46…              | SCRUM-147                  |
| A6  | Cao        | Loại thành viên khỏi tổ chức xoá luôn MSSV                            | RB-34 ("chỉ gỡ vai trò trong tổ chức")…                               | SCRUM-186                  |
| A7  | Cao        | Môn học không kiểm vai trò Giảng viên ở tổ chức của môn               | RB-46, RB-54, RB-19.                                                  | SCRUM-185, SCRUM-145       |
| A8  | Trung bình | Gửi lại email kích hoạt không giới hạn 5 lần mỗi giờ                  | RB-57 ("gửi lại tối đa 5 lần mỗi giờ cho một người"), RB-70, NFR-10.  | SCRUM-146, SCRUM-175       |
| A9  | Trung bình | Tài khoản chưa kích hoạt được nhập vào tổ chức thứ hai thành JOINED   | RB-56 ("chỉ kích hoạt một lần"), RB-57…                               | SCRUM-146, SCRUM-147       |
| A10 | Trung bình | Thông báo "Bạn được thêm vào lớp" không có ai nhận                    | RB-56 ("Email đã có tài khoản: thêm vào lớp và gửi thông báo").       | SCRUM-146                  |
| A11 | Trung bình | Không kiểm MSSV 8 chữ số và độ dài họ tên khi nhập                    | RB-56 ("MSSV (8 chữ số)").                                            | SCRUM-146                  |
| A12 | Trung bình | Web chỉ nhận tệp .csv                                                 | BR-TEA-12 ("Nhập sinh viên từ file .csv hoặc .xlsx").                 | SCRUM-146 (web: chủ dự án) |
| A13 | Trung bình | Dòng nhập lỗi ở Supabase bị bỏ qua mà không báo                       | BR-TEA-12 ("báo lỗi từng dòng").                                      | SCRUM-146                  |
| A14 | Trung bình | Tài khoản chưa kích hoạt đăng nhập được qua "Quên mật khẩu"           | RB-33 ("Tài khoản chưa kích hoạt mà lời mời hết hạn thì không đăng …  | SCRUM-186                  |
| A15 | Trung bình | Lớp không trả môn, học kỳ; không lọc được "Chưa phân loại"            | BR-TEA-11, RB-54 ("Lớp chưa chọn môn hiện ở nhóm Chưa phân loại")…    | SCRUM-145                  |
| A16 | Trung bình | Lý do chặn xoá tài khoản lệch BRD                                     | RB-65 ("có bài giao hoặc bài kiểm tra giấy đang mở"), RB-48.          | SCRUM-174                  |
| A17 | Trung bình | Loại tài khoản quản trị suy ra từ vai trò, không lưu                  | DR-01 ("Loại tài khoản: thường hoặc quản trị tổ chức"), RB-43, RB-44. | SCRUM-186                  |
| A18 | Trung bình | Thiếu test cho quy tắc quan trọng                                     | NFR-08, `docs/bug-workflow.md`.                                       | theo từng mục              |
| A19 | Thấp       | Giới hạn độ dài tên hiển thị không thống nhất                         | BR-TEA-01.                                                            | SCRUM-188                  |
| A20 | Thấp       | Một số thông báo kiểm tra dữ liệu không phải tiếng Việt               | quy tắc dự án (thông báo lỗi tiếng Việt).                             | SCRUM-188                  |
| A21 | Thấp       | Email mẫu trên web không phải HCMUS                                   | quy tắc dự án (dữ liệu mẫu chỉ HCMUS).                                | SCRUM-188                  |
| A22 | Thấp       | JSDoc lỗi thời ở lớp và môn học                                       | không có mã riêng; để người làm TODO không làm sai.                   | SCRUM-145, SCRUM-188       |

### Q · Quiz, dạng câu hỏi, live, quiz công khai, báo cáo

| Mã  | Mức độ       | Phát hiện                                                                                                                  | BRD                                                               | Task                       |
| --- | ------------ | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------- |
| Q1  | Nghiêm trọng | Live lớp bắt đăng nhập và phải có trong danh sách lớp; không gắn kết quả theo MSSV                                         | RB-22, RB-46 ("live lớp không cần tài khoản"), RB-58, BR-LRN-08…  | SCRUM-149                  |
| Q2  | Cao          | Soạn quiz chỉ hiểu trắc nghiệm một đáp án; nhân bản, bản sửa làm mất dạng câu                                              | BR-02, BR-TEA-03, RB-02, RB-02a đến RB-02h, RB-04, AC-19          | SCRUM-153                  |
| Q3  | Cao          | Live chỉ chụp, gửi và chấm câu trắc nghiệm một đáp án                                                                      | RB-02a đến RB-02h, RB-17a, AC-19                                  | SCRUM-154                  |
| Q4  | Cao          | Báo cáo, bảng xếp hạng, lịch sử chấm theo `choice`; khảo sát bị tính sai                                                   | RB-17, RB-17a, RB-18, AC-07, AC-19                                | SCRUM-155                  |
| Q5  | Cao          | Tự chơi chỉ chạy trắc nghiệm một đáp án và lộ thứ tự đúng của câu sắp xếp                                                  | RB-45, BR-GST-06, RB-02e, AC-18                                   | SCRUM-155                  |
| Q6  | Cao          | Quiz bị ẩn (RB-68) vẫn bật Công khai lại, vẫn nhân bản, vẫn chơi được                                                      | RB-68, BR-15, AC-24                                               | SCRUM-176                  |
| Q7  | Trung bình   | Công tắc ẩn nhân vật ẩn luôn nhân vật trên bảng xếp hạng của người chơi                                                    | RB-42, RB-29, BR-LIV-02                                           | SCRUM-187                  |
| Q8  | Trung bình   | Không ghi nhật ký thao tác cho quiz và live                                                                                | RB-69, NFR-07, AC-25                                              | SCRUM-176                  |
| Q9  | Trung bình   | Chưa giới hạn tần suất vào phòng bằng PIN, nhập file, báo cáo vi phạm                                                      | RB-70, NFR-10, AC-25                                              | SCRUM-175                  |
| Q10 | Trung bình   | Nhập file: quá 2 MB trả lỗi tiếng Anh sai mã; tạo quiz mới có thể để lại quiz rỗng; giới hạn 200 câu vượt 100 câu của quiz | RB-61, RB-01, BR-TEA-14                                           | SCRUM-144                  |
| Q11 | Thấp         | Tên hiển thị live lớp không giới hạn 16 ký tự                                                                              | RB-40                                                             | SCRUM-149                  |
| Q12 | Thấp         | Lựa chọn ngoài khoảng ở live trả `ANSWER_LOCKED`                                                                           | RB-09 (thông báo đúng cho người chơi)                             | SCRUM-154                  |
| Q13 | Thấp         | Trộn sắp xếp, ghép cặp có thể giữ nguyên thứ tự đúng                                                                       | RB-02e, RB-02f ("người làm thấy các mục đã trộn")                 | SCRUM-154                  |
| Q14 | Thấp         | Lịch sử của tôi chỉ lấy live theo `accountId`                                                                              | BR-LRN-08, RB-58, RB-66                                           | SCRUM-149                  |
| Q15 | Thấp         | Tài khoản quản trị tổ chức được báo cáo vi phạm                                                                            | RB-43, RB-67                                                      | SCRUM-176                  |
| Q16 | Cao          | Màn chiếu của giáo viên không có bảng xếp hạng cuối phiên                                                                  | BR-11, BR-LIV-02, RB-28, RB-29 ("giáo viên thấy toàn bộ"), RB-42… | web (chủ dự án)            |
| Q17 | Trung bình   | Web chưa có màn nhập câu hỏi từ file                                                                                       | BR-TEA-14, RB-61                                                  | SCRUM-144 (web: chủ dự án) |
| Q18 | Trung bình   | Web chưa có hộp báo cáo vi phạm; hợp đồng không cho biết quiz có phải của mình                                             | RB-67, BR-15, AC-24                                               | SCRUM-176                  |
| Q19 | Thấp         | Trang Khám phá chỉ tìm trong 100 quiz đầu                                                                                  | BR-GST-06 (tìm theo tên hoặc tác giả)                             | web (chủ dự án)            |
| Q20 | Thấp         | Độ chính xác của người chơi sau live làm tròn số nguyên                                                                    | RB-17 (làm tròn hai chữ số), RB-17a                               | SCRUM-155                  |

### G · Bài về nhà, bảng điểm, kiểm tra giấy, quét phiếu trên app

| Mã  | Mức độ     | Phát hiện                                                                                                   | BRD                                                                  | Task                                       |
| --- | ---------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------ |
| G1  | Cao        | Ảnh phiếu trắc nghiệm không bao giờ bị xoá sau khi công bố                                                  | RB-53 (đã chốt ở v0.9: xoá ảnh 30 ngày sau khi công bố…              | SCRUM-184                                  |
| G2  | Cao        | Web chưa có màn nào cho kiểm tra giấy trắc nghiệm                                                           | BR-13, BR-TEA-10 (tạo bài, in đề và phiếu, tải ảnh…                  | web (chủ dự án); API: SCRUM-156, SCRUM-158 |
| G3  | Cao        | PR #92: bảng điểm thiếu cột bài tự luận, trang "Điểm của tôi" bỏ điểm có sẵn                                | RB-60, RB-82 (công bố bài tự luận thì thêm cột vào bảng điểm lớp)…   | SCRUM-151                                  |
| G4  | Cao        | Giao bài làm mất dạng câu: câu khảo sát vẫn tính vào điểm, câu nhiều đáp án không bao giờ đúng              | RB-02a đến RB-02h, RB-17a, AC-19, RB-04.                             | SCRUM-155                                  |
| G5  | Trung bình | Kiểm tra giấy và bảng điểm chỉ kiểm tra chủ sở hữu, không kiểm tra vai trò Giảng viên trong tổ chức của lớp | RB-48 ("Chỉ chủ bài, là Giảng viên trong tổ chức của lớp…            | SCRUM-185, SCRUM-151                       |
| G6  | Trung bình | Hai phiếu cùng MSSV vẫn có thể cùng được xác nhận và vào bảng điểm                                          | RB-49 ("hai phiếu cùng MSSV thì chờ giảng viên xử lý"), RB-51.       | SCRUM-158                                  |
| G7  | Trung bình | App không báo trước khi xoá ảnh quá 7 ngày chưa gửi được                                                    | RB-73 ("xoá sau 7 ngày nếu chưa tải được (báo giảng viên trước khi … | SCRUM-183 (trùng T14)                      |
| G8  | Trung bình | App chỉ tải 100 phiếu đầu: số phiếu chờ xem lại và số sinh viên chưa có phiếu sai với lớp lớn               | RB-74 (danh sách phiếu đã quét, phiếu chờ xem lại…                   | SCRUM-183                                  |
| G9  | Trung bình | Bảng điểm bỏ hẳn sinh viên đã bị loại khỏi lớp, cùng điểm các hoạt động cũ                                  | RB-23 ("Quyền, roster và kết quả hoạt động cũ giữ nguyên"), RB-60…   | SCRUM-151                                  |
| G10 | Trung bình | Màn theo dõi bài giao không phân biệt sinh viên chưa kích hoạt                                              | RB-59, AC-22, BR-TEA-07; phạm vi F15.                                | SCRUM-150                                  |
| G11 | Thấp       | Lịch sử của sinh viên không có các phiên live lớp đã được gắn theo MSSV                                     | BR-LRN-07, RB-58.                                                    | SCRUM-149 (trùng Q14)                      |
| G12 | Thấp       | Tự chụp trên app không kiểm tra bốn mốc góc và độ nét như RB-72                                             | RB-72 ("tự chụp khi thấy đủ bốn mốc góc và ảnh đủ nét")…             | cần chốt (mục 3)                           |
| G13 | Thấp       | Phiếu thuộc bài khác (WRONG_EXAM) vẫn xác nhận được và được chấm theo đáp án của bài này                    | RB-50 ("phiếu thuộc bài khác" phải chờ xem lại).                     | SCRUM-184                                  |
| G14 | Thấp       | Một số lỗi kiểm tra dữ liệu của kiểm tra giấy trả câu tiếng Anh                                             | quy tắc dự án (thông báo lỗi cho người dùng bằng tiếng Việt).        | SCRUM-184, SCRUM-158                       |
| G15 | Thấp       | Công bố được bài không có phiếu nào, rồi xoá được bài đã công bố                                            | RB-48 (vòng đời NHÁP → ĐANG NHẬN PHIẾU → ĐÃ CÔNG BỐ), RB-51, RB-60.  | SCRUM-156, SCRUM-158                       |
| G16 | Thấp       | Web gom bài về nhà theo tên lớp, nhầm giữa hai lớp trùng tên                                                | RB-55 (lớp theo môn, học kỳ…                                         | SCRUM-150                                  |

### T · Tự luận, gợi ý điểm bằng AI, app giảng viên

| Mã  | Mức độ       | Phát hiện                                                                                                                                         | BRD                                                                   | Task                 |
| --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------- |
| T1  | Nghiêm trọng | Trang có MSSV đọc sai, ô MSSV tô mờ hay MSSV ngoài danh sách lớp vẫn được gom thẳng vào bài làm, không sửa được                                   | RB-76, RB-77, RB-49 (áp dụng như kiểm tra giấy)…                      | SCRUM-181            |
| T2  | Cao          | Chạm hạn mức chi phí AI không báo giảng viên; mã `AI_BUDGET_EXCEEDED` không được dùng                                                             | RB-81 ("chạm hạn mức thì dừng gợi ý, báo giảng viên"), AC-28, RISK-12 | SCRUM-182            |
| T3  | Cao          | Chụp lại một trang của bài đã duyệt làm mất trạng thái duyệt mà không báo, điểm thang 10 cũ còn lại                                               | RB-78, RB-82                                                          | SCRUM-181            |
| T4  | Cao          | Sửa rubric khi đang nhận bài: điểm đã chốt theo rubric cũ không được kiểm lại, bài đã duyệt không được gợi ý lại                                  | RB-75 ("rubric sửa được tới khi công bố và các bài đã chấm được gợi…  | SCRUM-181            |
| T5  | Cao          | Bảng điểm lớp chưa có cột tự luận; TODO của SCRUM-151 không nhắc ESSAY_EXAM                                                                       | RB-60, RB-82…                                                         | SCRUM-151 (trùng G3) |
| T6  | Trung bình   | Hàng đợi gợi ý bỏ mất lần xếp hàng khi bài làm đang được chấm; sửa rubric hay thêm trang lúc đó để lại câu không có gợi ý và không có cờ chấm tay | RB-75, RB-79                                                          | SCRUM-181            |
| T7  | Trung bình   | Tắt AI giữa lúc đang chấm vẫn tiếp tục gọi Gemini cho các câu còn lại                                                                             | NFR-14, AC-28 ("tắt AI cho một bài thì không có lần gọi nào")         | SCRUM-181            |
| T8  | Trung bình   | Lịch sử điểm chỉ giữ một bản, bị ghi đè khi chụp lại trang hay sửa rubric                                                                         | RB-82 ("lưu lịch sử điểm của từng câu: điểm AI gợi ý…                 | SCRUM-182            |
| T9  | Trung bình   | Mọi thao tác trên bài sau khi tạo chỉ kiểm chủ bài, không kiểm vai trò Giảng viên trong tổ chức của lớp                                           | RB-48 (áp dụng qua RB-75), RB-71 ("mọi kiểm tra quyền ở máy chủ")…    | SCRUM-185 (trùng G5) |
| T10 | Trung bình   | Web và app bỏ âm thầm câu có ô điểm để trống khi Lưu hoặc Duyệt                                                                                   | RB-78, RB-79                                                          | SCRUM-181            |
| T11 | Trung bình   | App mở lại khi mất mạng bị đẩy ra màn đăng nhập, không chụp tiếp được                                                                             | BR-16 ("quét phiếu hàng loạt kể cả khi mạng yếu"), RB-73, NFR-13…     | SCRUM-183            |
| T12 | Trung bình   | Hàng đợi ảnh trên máy không gắn tài khoản: đăng xuất rồi tài khoản khác đăng nhập thì ảnh chờ của người trước bị xoá                              | RB-73 ("tắt app không mất ảnh"), RB-53                                | SCRUM-183            |
| T13 | Trung bình   | Trang bị máy chủ từ chối khi dùng trình quét tài liệu (đường chính của tự luận) bị xoá mà không báo                                               | RB-72, RB-73, RB-77                                                   | SCRUM-183            |
| T14 | Trung bình   | App không báo trước khi xoá ảnh quá 7 ngày chưa gửi                                                                                               | RB-73 ("xoá sau 7 ngày nếu chưa tải được (báo giảng viên trước khi …  | SCRUM-183            |
| T15 | Trung bình   | Chưa có bằng chứng nhà cung cấp AI cam kết không dùng dữ liệu để huấn luyện                                                                       | RB-80 ("chỉ dùng nhà cung cấp cam kết không dùng dữ liệu để huấn lu…  | SCRUM-189            |
| T16 | Trung bình   | Xoá tài khoản và tải dữ liệu (SCRUM-174) chưa tính bài tự luận                                                                                    | RB-65 (chặn xoá khi có bài kiểm tra giấy đang mở)…                    | SCRUM-174            |
| T17 | Thấp         | Hạn mức chi phí có thể vượt khi hai bài làm cùng bài chạy song song; tháng tính theo giờ UTC                                                      | RB-81                                                                 | SCRUM-182            |
| T18 | Thấp         | Ba lần thử lại khi lỗi 429/5xx chỉ ghi một dòng `ai_calls`                                                                                        | RB-81 ("mỗi lần gọi AI ghi nhật ký")                                  | SCRUM-182            |
| T19 | Thấp         | Không giới hạn tần suất tải ảnh trang                                                                                                             | RB-70 ("tải ảnh phiếu")                                               | SCRUM-175            |
| T20 | Thấp         | Nhật ký `ai_calls` bị xoá dây chuyền theo bài                                                                                                     | RB-81, NFR-14 ("chứng minh bằng nhật ký")                             | SCRUM-182            |
| T21 | Thấp         | Lời xin quyền camera nói "gửi tới máy chủ của trường"                                                                                             | RB-53, RB-80                                                          | SCRUM-183            |
| T22 | Thấp         | Làm sạch báo cáo lỗi: JSDoc nói bỏ `contexts` nhưng code không bỏ; không lọc họ tên                                                               | RB-53, NFR-13                                                         | SCRUM-183            |
| T23 | Thấp         | Test thiếu cho các quy tắc quan trọng                                                                                                             | RB-73, RB-75, RB-77, RB-79, RB-81                                     | theo từng mục        |

Đã sửa sau lượt soát: T1, T3, T4, T6, T7, T10 (SCRUM-181); G1, G13, G14 (SCRUM-184); G7, G8, T11, T12, T13, T14, T21, T22 (SCRUM-183); A19, A20, A21, A22 (SCRUM-188: thông báo kiểm tra dữ liệu luôn tiếng Việt, email mẫu HCMUS, tên hiển thị tối đa 60 ký tự); T2, T8, T17, T18, T20 (SCRUM-182: báo chủ bài và lý do `BUDGET` khi chạm hạn mức, bỏ mã `AI_BUDGET_EXCEEDED`; lịch sử điểm từng câu `essay_score_events`, chủ dự án chốt RB-82 lưu mọi lần đổi; tháng theo giờ Việt Nam; `ai_calls.attempts`; xoá bài giữ nhật ký AI).

Chi tiết từng phát hiện (tệp và dòng, mô tả, hướng sửa) đã chép vào mô tả hoặc bình luận của task Jira tương ứng.

## 6. Đã kiểm và đúng nghiệp vụ

- Live: timer theo giờ máy chủ, khoá đáp án sau hạn trong giao dịch, gửi lặp không cộng điểm (RB-09, RB-10, RB-20, NFR-09); chuyển câu không bỏ qua câu (AC-03); câu gửi người chơi không có đáp án (RB-16); Socket.IO chỉ báo hiệu (ADR-0003); leaderboard đồng hạng 1, 1, 3, top 10 và hạng mình (RB-28, RB-29).
- Chấm theo dạng câu ở contracts (`gradeAnswer`, `normalizeFillIn`, `parseNumericAnswer`) khớp RB-02b đến RB-02f.
- Bài về nhà: chỉ OPEN → CLOSED, đóng bài chốt lượt dở trong một giao dịch, điểm chỉ có sau khi đóng, 100 điểm mỗi câu, độ chính xác làm tròn hai chữ số (RB-12 đến RB-18); danh sách được giao gồm sinh viên chưa kích hoạt (RB-59).
- Kiểm tra giấy: 1 đến 4 mã đề, chấm theo mã đề, câu một đáp án tô nhiều ô tính sai, ô trống là chưa trả lời, còn phiếu chờ xem lại thì không công bố (RB-47 đến RB-51); ảnh ở kho riêng tư, URL 10 phút, bỏ EXIF và GPS.
- Bảng điểm: ô không tham gia để trống, trung bình chỉ tính ô có điểm (RB-60).
- Tự luận: chỉ gửi AI ảnh vùng trả lời, câu hỏi, đáp án mẫu, rubric (RB-80); nhật ký `ai_calls` không có ảnh, chữ hay danh tính (RB-81, DR-22); ngưỡng tin cậy và duyệt hàng loạt (RB-79); sinh viên không thấy độ tin cậy (RB-78); xoá ảnh 30 ngày sau công bố (RB-53).
- App: chặn tài khoản không có vai trò Giảng viên (RB-71); hàng đợi giữ ảnh khi tắt app, `clientUploadId` chống gửi trùng (RB-73).
- Dữ liệu mẫu và test của API, contracts chỉ dùng `@hcmus.edu.vn`.

## 7. Docs đã sửa cùng lượt soát

`docs/backend/rest-api.md`, `docs/backend/essay-exams.md`, `docs/backend/paper-exams.md`, `docs/backend/question-types.md`, `docs/mobile.md`, `docs/operations/huong-dan-app-giang-vien.md`, `docs/operations/data-policy.md`, `docs/onboarding.md`, `docs/README.md`, `docs/testing/README.md`, `apps/api/README.md`: sửa chỗ ghi như đã làm mà code chưa làm, ghi rõ hiện trạng và task sẽ sửa. JSDoc trong code để task tương ứng sửa cùng code.
