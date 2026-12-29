# Test case: Tài khoản và cá nhân hoá

Mô-đun gồm đăng ký, xác minh email bằng mã 6 số, đăng nhập bằng email và mật khẩu có CAPTCHA Turnstile, quên và đặt lại mật khẩu, quay lại trang đang mở sau đăng nhập (`returnTo`), đồng ý điều khoản, xoá tài khoản và tải dữ liệu của tôi, hộp Cài đặt (`?settings=`), ngôn ngữ Việt/Anh, giao diện Sáng/Tối/Theo máy và thông báo trong ứng dụng. Tài khoản mẫu lấy từ seed (`libs/shared/web-core/src/dev-accounts.ts`, `docs/backend/supabase.md`): Nguyễn Thu Hà `ha.nt@hcmus.edu.vn` (Giảng viên HCMUS), Lê Quang Vinh `vinh.lq@hcmus.edu.vn` (quản trị tổ chức HCMUS), Trần Minh `minh.tran@hcmus.edu.vn` (Người học, có lời mời chờ từ Trung tâm Tin học), Lê Thu Trang `trang.lt@hcmus.edu.vn` (Người học HCMUS, đã nộp bài ở lớp của Hà), Trịnh Bảo Châu `canhan@hcmus.edu.vn` (soạn quiz ngoài tổ chức, có quiz công khai), Ngô Thanh Phong `phong.nt@hcmus.edu.vn` (nhiều vai trò). Tài khoản mới để thử đăng ký dùng dạng `sv.thu01@hcmus.edu.vn` với hộp thư thật nhận được email. Dữ liệu cần có: database đã seed và đã áp mọi migration; Supabase Auth bật Confirm email, Email OTP Length 6, Email OTP Expiration 3600 giây; Turnstile bật trên môi trường kiểm (staging) để thử CAPTCHA. Ca xoá tài khoản và ca đổi dữ liệu chạy trên Postgres local (bộ `apps/api-e2e` hoặc Docker), không chạy trên Supabase dev dùng chung.

## Tóm tắt

| Mã         | Tên                                                                | Đối chiếu                    | Ưu tiên | Mức      | Tự động  |
| ---------- | ------------------------------------------------------------------ | ---------------------------- | ------- | -------- | -------- |
| TC-ACC-001 | Đăng ký thành công, không chọn vai trò                             | BR-01, BR-TEA-01, BR-LRN-01  | P1      | Web e2e  | Ứng viên |
| TC-ACC-002 | Đăng ký: đầu vào sai và email đã có tài khoản                      | BR-TEA-01, BR-LRN-01         | P2      | Web e2e  | Ứng viên |
| TC-ACC-003 | CAPTCHA ở đăng ký, đăng nhập, quên mật khẩu, gửi lại email         | RB-70, NFR-10                | P1      | Kiểm tay | Kiểm tay |
| TC-ACC-004 | Xác minh email bằng mã đúng                                        | BR-TEA-01, BR-LRN-01         | P1      | Unit     | Đã có    |
| TC-ACC-005 | Mã thiếu, sai hoặc hết hạn; dán mã có khoảng trắng                 | BR-TEA-01, BR-LRN-01, NFR-05 | P2      | Unit     | Đã có    |
| TC-ACC-006 | Gửi lại mã sau đếm ngược; liên kết trong email                     | BR-TEA-01, RB-95             | P2      | Kiểm tay | Kiểm tay |
| TC-ACC-007 | Email chưa xác minh không đăng nhập được                           | BR-TEA-01, BR-LRN-01         | P1      | Web e2e  | Ứng viên |
| TC-ACC-008 | Đăng nhập đúng, trang đến mặc định theo vai trò                    | BR-TEA-01, BR-LRN-01, RB-46  | P1      | Web e2e  | Ứng viên |
| TC-ACC-009 | Sai mật khẩu, không lộ email có tồn tại                            | BR-LRN-01, NFR-10, NFR-02    | P1      | Web e2e  | Ứng viên |
| TC-ACC-010 | returnTo: đăng nhập xong quay về đúng bài                          | BR-LRN-02, AC-04             | P1      | Web e2e  | Ứng viên |
| TC-ACC-011 | returnTo trỏ ra ngoài bị bỏ qua                                    | NFR-02, BR-LRN-02            | P1      | Unit     | Đã có    |
| TC-ACC-012 | Đăng xuất từ hộp Cài đặt                                           | BR-TEA-01, BR-LRN-01         | P2      | Web e2e  | Ứng viên |
| TC-ACC-013 | Phiên hết hạn trả 401 thì về trạng thái chưa đăng nhập             | BR-LRN-01, NFR-02            | P2      | Unit     | Đã có    |
| TC-ACC-014 | Trang quản trị đăng nhập riêng và hỏi điều khoản                   | RB-43, RB-62, BR-01          | P2      | Web e2e  | Ứng viên |
| TC-ACC-015 | Quên mật khẩu: mã, mật khẩu mới, đăng nhập lại                     | BR-TEA-01, BR-LRN-01         | P1      | Web e2e  | Ứng viên |
| TC-ACC-016 | Quên mật khẩu với email chưa đăng ký không lộ thông tin            | RB-70, NFR-10                | P1      | Kiểm tay | Kiểm tay |
| TC-ACC-017 | Đặt mật khẩu mới: đầu vào sai, phiên khôi phục hết hạn             | BR-TEA-01, BR-LRN-01         | P2      | Web e2e  | Ứng viên |
| TC-ACC-018 | Không ghi mật khẩu, token ra log và công cụ theo dõi               | NFR-06, NFR-11               | P1      | Kiểm tay | Kiểm tay |
| TC-ACC-019 | Tài khoản mới phải đồng ý điều khoản trước khi vào trang làm việc  | AC-23, RB-62, BR-14, DR-17   | P1      | Web e2e  | Ứng viên |
| TC-ACC-020 | Đổi phiên bản điều khoản thì hỏi lại                               | AC-23, RB-62                 | P1      | API e2e  | Ứng viên |
| TC-ACC-021 | API đồng ý điều khoản: phiên bản cũ, thiếu, đồng ý lặp             | RB-62, DR-17                 | P2      | Unit     | Đã có    |
| TC-ACC-022 | Máy chủ chặn chức năng khi chưa đồng ý điều khoản                  | RB-62, NFR-02                | P2      | API e2e  | Ứng viên |
| TC-ACC-023 | Khách live thấy liên kết chính sách, không bị hỏi đồng ý           | RB-62, NFR-12                | P3      | Web e2e  | Ứng viên |
| TC-ACC-024 | Kiểm tra điều kiện xoá và nhập email xác nhận trên web             | RB-63, RB-65, BR-14          | P2      | Web e2e  | Ứng viên |
| TC-ACC-025 | Email xác nhận sai không xoá tài khoản                             | RB-63, AC-23                 | P1      | Unit     | Đã có    |
| TC-ACC-026 | Chặn xoá: quản trị còn thành viên, live chưa kết thúc, bài giao mở | AC-23, RB-65, RB-44          | P1      | API e2e  | Ứng viên |
| TC-ACC-027 | Xoá thành công: không đăng nhập được, token cũ bị từ chối          | AC-23, RB-63, AC-25, RB-69   | P1      | API e2e  | Ứng viên |
| TC-ACC-028 | Bảng điểm, báo cáo giữ điểm dưới "Tài khoản đã xoá"                | AC-23, RB-64, DR-17          | P1      | API e2e  | Ứng viên |
| TC-ACC-029 | Quiz công khai, đánh giá sao, thông báo của tài khoản đã xoá       | RB-64, RB-102, NFR-12        | P2      | API e2e  | Ứng viên |
| TC-ACC-030 | Email dùng lại được để đăng ký mới sau khi xoá                     | RB-63                        | P2      | Kiểm tay | Kiểm tay |
| TC-ACC-031 | Tải dữ liệu của tôi chỉ có dữ liệu của mình                        | AC-23, RB-66, NFR-12         | P1      | API e2e  | Ứng viên |
| TC-ACC-032 | Giới hạn tần suất tải dữ liệu                                      | RB-70, NFR-10                | P2      | API e2e  | Ứng viên |
| TC-ACC-033 | Mở hộp Cài đặt bằng `?settings=` và dùng bằng bàn phím             | BR-20, NFR-05                | P2      | Web e2e  | Ứng viên |
| TC-ACC-034 | Đổi tên hiển thị                                                   | BR-TEA-01, RB-43             | P2      | Unit     | Đã có    |
| TC-ACC-035 | Chỉ chọn được tổ chức đã tham gia làm tổ chức đang làm việc        | RB-31, BR-TEA-01             | P2      | Unit     | Đã có    |
| TC-ACC-036 | Đổi sang tiếng Anh, lựa chọn giữ theo tài khoản                    | AC-37, RB-96, BR-20, DR-27   | P2      | Web e2e  | Ứng viên |
| TC-ACC-037 | Lỗi của máy chủ hiện tiếng Anh theo mã lỗi                         | AC-37, RB-96                 | P3      | Web e2e  | Ứng viên |
| TC-ACC-038 | Khách thấy ngôn ngữ theo trình duyệt, tự đăng ký nhận ngôn ngữ đó  | RB-96, BR-20                 | P3      | Web e2e  | Ứng viên |
| TC-ACC-039 | Sáng, Tối, Theo máy; màn live giữ Sân khấu                         | AC-37, RB-97, BR-20, DR-27   | P2      | Web e2e  | Một phần |
| TC-ACC-040 | API lựa chọn cá nhân: giá trị sai, body rỗng                       | RB-96, RB-97, DR-27          | P3      | Unit     | Đã có    |
| TC-ACC-041 | Chế độ Tối giữ tương phản và nghĩa màu                             | RB-97, NFR-05                | P3      | Kiểm tay | Kiểm tay |
| TC-ACC-042 | Danh sách thông báo của tôi, lọc chưa đọc                          | RB-95, RB-19                 | P2      | Unit     | Đã có    |
| TC-ACC-043 | Đánh dấu đã đọc, chưa đọc, tất cả; chặn thông báo người khác       | RB-19, NFR-02                | P2      | Unit     | Đã có    |
| TC-ACC-044 | Nút hành động trong thông báo mở đúng trang                        | BR-ORG-04, RB-95, RB-12      | P2      | Web e2e  | Ứng viên |
| TC-ACC-045 | Thông báo viết theo ngôn ngữ người nhận                            | RB-96, RB-95                 | P3      | Unit     | Đã có    |
| TC-ACC-046 | Góp ý, báo lỗi trong web                                           | NFR-06, NFR-11               | P2      | Unit     | Đã có    |

## TC-ACC-001: Đăng ký thành công, không chọn vai trò

- Đối chiếu: BR-01, BR-TEA-01, BR-LRN-01
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Email `sv.thu01@hcmus.edu.vn` chưa có tài khoản, hộp thư nhận được. Chưa đăng nhập.
- Bước:
  1. Mở `/register`.
  2. Nhập Email `sv.thu01@hcmus.edu.vn`, Mật khẩu `Hcmus@2026`, Tên hiển thị `Võ Thị Thu`.
  3. Bấm "Tạo tài khoản" (nếu ô CAPTCHA hiện ra thì làm theo ô trước).
- Kết quả mong đợi:
  - Form không có ô chọn vai trò.
  - Trang chuyển tới `/verify-email?email=sv.thu01%40hcmus.edu.vn`, hiện "Kiểm tra hộp thư" và "Đã gửi mã 6 số đến sv.thu01@hcmus.edu.vn".
  - Hộp thư nhận email xác minh tiếng Việt có mã 6 số và nút liên kết.
  - Email được lưu chữ thường dù nhập chữ hoa (thử lại với `SV.Thu02@HCMUS.edu.vn`, trang xác minh hiện `sv.thu02@hcmus.edu.vn`).

## TC-ACC-002: Đăng ký: đầu vào sai và email đã có tài khoản

- Đối chiếu: BR-TEA-01, BR-LRN-01
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Chưa đăng nhập. `ha.nt@hcmus.edu.vn` đã có tài khoản.
- Bước:
  1. Mở `/register`, để trống mọi ô, bấm "Tạo tài khoản".
  2. Nhập Email `ha.nt@hcmus`, Mật khẩu `1234567` (7 ký tự), Tên hiển thị 61 ký tự, bấm "Tạo tài khoản".
  3. Nhập Tên hiển thị chỉ có khoảng trắng, bấm lại.
  4. Sửa thành Email `ha.nt@hcmus.edu.vn`, Mật khẩu `Hcmus@2026`, Tên `Nguyễn Thu Hà`, bấm "Tạo tài khoản".
- Kết quả mong đợi:
  - Bước 1 đến 3: không gọi Supabase; dưới ô Email hiện "Email chưa đúng định dạng, ví dụ ban@hcmus.edu.vn."; dưới ô Mật khẩu hiện "Mật khẩu cần ít nhất 8 ký tự."; dưới ô Tên hiện "Nhập tên hiển thị, tối đa 60 ký tự.".
  - Bước 4: không tạo tài khoản thứ hai; dưới ô Email hiện "Email này đã có tài khoản. Đăng nhập hoặc đặt lại mật khẩu." (hoặc, nếu Supabase che lỗi này, trang chuyển sang xác minh nhưng không có email mới và không có dòng `accounts` mới).
  - Lỗi hiện bằng chữ cạnh ô nhập, không chỉ bằng màu.

## TC-ACC-003: CAPTCHA ở đăng ký, đăng nhập, quên mật khẩu, gửi lại email

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging có `NEXT_PUBLIC_TURNSTILE_SITE_KEY` và secret Turnstile ở Supabase (Attack Protection).
- Bước:
  1. Mở `/register`, điền hợp lệ, bấm "Tạo tài khoản" ngay khi trang vừa tải, trước khi Cloudflare kiểm xong (chặn tạm `challenges.cloudflare.com` để chắc chắn chưa có token).
  2. Bỏ chặn, đợi vài giây, bấm lại.
  3. Lặp bước 1 và 2 ở `/login`, `/forgot-password` và nút "Gửi lại email" ở `/verify-email`.
  4. Dùng công cụ dev gửi thẳng yêu cầu đăng ký tới Supabase Auth không kèm token CAPTCHA.
  5. Sau một lần đăng nhập sai, bấm "Đăng nhập" lại ngay không chờ ô kiểm tra mới.
- Kết quả mong đợi:
  - Trình duyệt bình thường: không thấy ô kiểm tra nào (Cloudflare tự xác nhận). Ô chỉ hiện khi Cloudflare cần người dùng bấm; khi hiện thì rộng bằng các ô nhập và cùng giao diện Sáng/Tối với trang.
  - Bước 1: không gửi yêu cầu, hiện "Đang kiểm tra bạn không phải máy tự động. Đợi vài giây rồi bấm lại; nếu hiện ô kiểm tra thì làm theo hướng dẫn trong ô.".
  - Bước 2 và 3: yêu cầu đi qua bình thường.
  - Bước 4: Supabase từ chối, không tạo tài khoản.
  - Bước 5: ô kiểm tra được làm mới (mỗi token dùng một lần), phải chờ Cloudflare kiểm lại mới gửi được.
  - Không tải được ô kiểm tra (chặn `challenges.cloudflare.com`) thì hiện "Không tải được ô kiểm tra chống máy tự động. Tải lại trang hoặc kiểm tra mạng.".

## TC-ACC-004: Xác minh email bằng mã đúng

- Đối chiếu: BR-TEA-01, BR-LRN-01
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/web/src/screens/common/AuthPages.test.tsx` (VerifyEmailPage: nhập mã xác minh đăng ký / "đúng mã thì xác minh, tải hồ sơ và vào trang vào", "người chỉ là Người học thì vào trang học")
- Tiền điều kiện: Vừa đăng ký `sv.thu01@hcmus.edu.vn` ở TC-ACC-001, đang ở `/verify-email`.
- Bước:
  1. Mở email xác minh, chép mã 6 số.
  2. Nhập mã vào ô "Mã trong email", bấm "Xác minh".
- Kết quả mong đợi:
  - Hiện thông báo "Đã xác minh email", có phiên đăng nhập, `GET /me` trả `emailVerified: true`.
  - Tài khoản thường chuyển tới `/`; tài khoản mà mọi vai trò đều là Người học chuyển tới `/learn`.
  - Tài khoản mới chưa đồng ý điều khoản nên tiếp theo thấy màn điều khoản (TC-ACC-019).

## TC-ACC-005: Mã thiếu, sai hoặc hết hạn; dán mã có khoảng trắng

- Đối chiếu: BR-TEA-01, BR-LRN-01, NFR-05
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/web/src/screens/common/AuthPages.test.tsx` ("mã thiếu chữ số thì báo, không gọi Supabase", "mã sai hoặc hết hạn thì báo và gợi ý gửi lại, không chuyển trang", ForgotPage: "mã sai hoặc hết hạn thì báo, ở lại bước nhập mã"); `libs/shared/web-core/src/supabase.test.ts` (cleanEmailCode / "giữ chữ số, bỏ khoảng trắng và gạch nối khi dán")
- Tiền điều kiện: Đang ở bước nhập mã của `/verify-email` hoặc `/forgot-password`.
- Bước:
  1. Nhập `12345`, bấm "Xác minh".
  2. Nhập 6 số sai `000000`, bấm "Xác minh".
  3. Dán `123 456` vào ô mã.
  4. Kiểm tay: dùng mã đúng nhưng đã quá 1 giờ kể từ lúc gửi.
- Kết quả mong đợi:
  - Bước 1: hiện "Nhập đủ 6 chữ số của mã trong email.", không gọi Supabase.
  - Bước 2 và 4: hiện "Mã không đúng hoặc đã hết hạn. Kiểm tra mã trong email mới nhất, hoặc bấm gửi lại để nhận mã mới.", không chuyển trang, không có phiên.
  - Bước 3: ô hiện `123456`.
  - Ô mã mở bàn phím số trên điện thoại (`inputmode="numeric"`, `autocomplete="one-time-code"`), có nhãn đọc được bằng trình đọc màn hình.

## TC-ACC-006: Gửi lại mã sau đếm ngược; liên kết trong email

- Đối chiếu: BR-TEA-01, RB-95
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Vừa đăng ký `sv.thu03@hcmus.edu.vn`, hộp thư thật.
- Bước:
  1. Ở `/verify-email`, quan sát nút "Gửi lại email".
  2. Chờ hết đếm ngược, qua CAPTCHA, bấm "Gửi lại email".
  3. Nhập mã trong email cũ, rồi mã trong email mới.
  4. Với tài khoản khác chưa xác minh, mở nút liên kết trong email trên một máy khác.
  5. Quay lại máy đầu, bấm "Tôi đã bấm liên kết trong email".
- Kết quả mong đợi:
  - Bước 1: nút bị khoá, hiện "Gửi lại được sau 00:45" đếm lùi.
  - Bước 2: hiện "Đã gửi lại email xác minh", đếm ngược bắt đầu lại, ô mã được xoá trống.
  - Bước 3: mã trong email mới nhất xác minh được.
  - Bước 4: email được xác minh dù mở ở máy khác.
  - Bước 5: chuyển tới `/login`; đăng nhập được bằng mật khẩu đã đặt.
  - Email do Supabase gửi theo mẫu tiếng Việt, API không gửi email riêng.

## TC-ACC-007: Email chưa xác minh không đăng nhập được

- Đối chiếu: BR-TEA-01, BR-LRN-01
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Đã đăng ký `sv.thu04@hcmus.edu.vn` nhưng chưa nhập mã hay bấm liên kết.
- Bước:
  1. Mở `/login`, nhập email và đúng mật khẩu, qua CAPTCHA, bấm "Đăng nhập".
- Kết quả mong đợi:
  - Không có phiên, vẫn ở `/login`.
  - Hiện "Email chưa được xác minh. Mở liên kết trong email rồi đăng nhập lại.".

## TC-ACC-008: Đăng nhập đúng, trang đến mặc định theo vai trò

- Đối chiếu: BR-TEA-01, BR-LRN-01, RB-46
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Tài khoản seed `ha.nt@hcmus.edu.vn`, `trang.lt@hcmus.edu.vn`, `phong.nt@hcmus.edu.vn` (mật khẩu seed). Chưa đăng nhập.
- Bước:
  1. Mở `/login` (không có `returnTo`), đăng nhập bằng `HA.NT@hcmus.edu.vn ` (chữ hoa, có khoảng trắng cuối).
  2. Đăng xuất, đăng nhập bằng `trang.lt@hcmus.edu.vn`.
  3. Đăng xuất, đăng nhập bằng `phong.nt@hcmus.edu.vn`.
- Kết quả mong đợi:
  - Bước 1: email được chuẩn hoá, đăng nhập thành công, chuyển tới `/`.
  - Bước 2: tài khoản chỉ có vai trò Người học chuyển tới `/learn`.
  - Bước 3: tài khoản có cả Giảng viên và Người học chuyển tới `/`.
  - Nút "Đăng nhập" hiện "Đang đăng nhập…" và bị khoá trong lúc gửi, bấm nhiều lần không gửi nhiều yêu cầu.

## TC-ACC-009: Sai mật khẩu, không lộ email có tồn tại

- Đối chiếu: BR-LRN-01, NFR-10, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Chưa đăng nhập.
- Bước:
  1. Ở `/login`, nhập `ha.nt@hcmus.edu.vn` với mật khẩu sai, bấm "Đăng nhập".
  2. Nhập `khongtontai@hcmus.edu.vn` với một mật khẩu bất kỳ, bấm "Đăng nhập".
  3. Nhập `ha.nt@hcmus` (sai định dạng), bấm "Đăng nhập".
- Kết quả mong đợi:
  - Bước 1 và 2 hiện cùng một câu "Email hoặc mật khẩu không đúng. Thử lại hoặc đặt lại mật khẩu.", không phân biệt email có hay không.
  - Bước 3: hiện "Email chưa đúng định dạng, ví dụ ban@hcmus.edu.vn.", không gọi Supabase.
  - Gửi sai liên tiếp nhiều lần thì Supabase giới hạn, trang hiện "Bạn thao tác quá nhanh. Đợi một phút rồi thử lại.".

## TC-ACC-010: returnTo: đăng nhập xong quay về đúng bài

- Đối chiếu: BR-LRN-02, AC-04
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Bài giao đang mở của lớp Hà giao cho `minh.tran@hcmus.edu.vn`, biết mã bài `<aid>`. Chưa đăng nhập.
- Bước:
  1. Mở `/learn/assignments/<aid>`.
  2. Quan sát địa chỉ và trang đăng nhập.
  3. Đăng nhập bằng `minh.tran@hcmus.edu.vn`.
  4. Lặp lại với `/quizzes?tab=library` và tài khoản `ha.nt@hcmus.edu.vn`.
- Kết quả mong đợi:
  - Bước 2: chuyển tới `/login?returnTo=%2Flearn%2Fassignments%2F<aid>`, hiện "Sau khi đăng nhập bạn sẽ quay về trang bạn đang mở.".
  - Bước 3: về đúng `/learn/assignments/<aid>`, không về `/learn`.
  - Bước 4: về đúng đường dẫn, giữ cả phần `?tab=library`.

## TC-ACC-011: returnTo trỏ ra ngoài bị bỏ qua

- Đối chiếu: NFR-02, BR-LRN-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `libs/shared/web-core/src/return-to.test.ts` (safeReturnTo / "từ chối %j", "giữ đường dẫn hợp lệ kèm query và hash")
- Liên quan: TC-NFR-011 (cùng ca kiểm returnTo)
- Tiền điều kiện: Chưa đăng nhập.
- Bước:
  1. Lần lượt mở `/login?returnTo=` với các giá trị `//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:alert(1)`, `/%09/evil.com`, `/.//evil.com`, `teacher/quizzes`.
  2. Đăng nhập bằng `ha.nt@hcmus.edu.vn` sau mỗi lần.
- Kết quả mong đợi:
  - Không hiện thông báo "Sau khi đăng nhập bạn sẽ quay về…".
  - Sau đăng nhập luôn ở lại origin của Classail, về trang mặc định `/`; không mở tên miền khác, không chạy script.
  - Cùng kiểm tra áp dụng ở trang đăng nhập của `apps/admin`.

## TC-ACC-012: Đăng xuất từ hộp Cài đặt

- Đối chiếu: BR-TEA-01, BR-LRN-01
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `ha.nt@hcmus.edu.vn` đăng nhập ở hai trình duyệt A và B.
- Bước:
  1. Ở A, mở `/?settings=account`, bấm "Đăng xuất".
  2. Ở A, mở `/quizzes`.
  3. Ở B, tải lại `/quizzes` sau khi phiên cũ hết hạn hoặc gọi API.
- Kết quả mong đợi:
  - Bước 1: hộp Cài đặt đóng, chuyển tới `/login`.
  - Bước 2: chuyển tới `/login?returnTo=%2Fquizzes`.
  - Bước 3: web chỉ đăng xuất thiết bị A (phạm vi `local`), B vẫn giữ phiên và dùng tiếp được.

## TC-ACC-013: Phiên hết hạn trả 401 thì về trạng thái chưa đăng nhập

- Đối chiếu: BR-LRN-01, NFR-02
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `libs/shared/web-core/src/session.test.ts` (useSession.load khi API staging đang ngủ / "401 không thử lại: về trạng thái chưa đăng nhập")
- Tiền điều kiện: Đang đăng nhập; token bị thu hồi hoặc hết hạn.
- Bước:
  1. Gọi `GET /api/v1/me` với token hết hạn hoặc sai chữ ký.
  2. Trên web, mở một trang cần đăng nhập.
- Kết quả mong đợi:
  - Bước 1: `401`, `code: UNAUTHENTICATED`.
  - Bước 2: web không thử lại `/me`, chuyển về `/login?returnTo=<đường dẫn>`.

## TC-ACC-014: Trang quản trị đăng nhập riêng và hỏi điều khoản

- Đối chiếu: RB-43, RB-62, BR-01
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `vinh.lq@hcmus.edu.vn` (quản trị tổ chức) đã đăng nhập ở web `localhost:3000`. Trang quản trị chạy ở `localhost:3001`. Một tài khoản quản trị khác có `terms_version` cũ.
- Bước:
  1. Mở `http://localhost:3001/org/members`.
  2. Đăng nhập bằng `vinh.lq@hcmus.edu.vn`.
  3. Quan sát trang đăng nhập: có liên kết đăng ký, quên mật khẩu không.
  4. Đăng nhập bằng tài khoản quản trị có điều khoản cũ.
- Kết quả mong đợi:
  - Bước 1: chưa có phiên ở origin trang quản trị, chuyển tới `/login?returnTo=%2Forg%2Fmembers`.
  - Bước 2: có CAPTCHA như web; đăng nhập xong về `/org/members`.
  - Bước 3: không có form đăng ký; "Quên mật khẩu" dẫn sang `http://localhost:3000/forgot-password`.
  - Bước 4: thấy màn điều khoản với nút "Tôi đã đọc và đồng ý" trước khi vào cổng quản trị.

## TC-ACC-015: Quên mật khẩu: mã, mật khẩu mới, đăng nhập lại

- Đối chiếu: BR-TEA-01, BR-LRN-01
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Tài khoản `sv.thu01@hcmus.edu.vn` đã xác minh, hộp thư thật.
- Bước:
  1. Ở `/login`, bấm "Quên mật khẩu?".
  2. Nhập email, qua CAPTCHA, bấm "Gửi mã đặt lại".
  3. Nhập mã 6 số trong email, bấm "Tiếp tục".
  4. Ở `/reset-password`, nhập "Mật khẩu mới" và "Nhập lại mật khẩu" là `Hcmus@2027`, bấm "Đổi mật khẩu".
  5. Đăng nhập bằng mật khẩu cũ, rồi bằng mật khẩu mới.
- Kết quả mong đợi:
  - Bước 2: chuyển sang bước "Nhập mã trong email", có nút "Gửi lại mã" khoá 45 giây và nút "Đổi email".
  - Bước 3: chuyển tới `/reset-password`.
  - Bước 4: hiện "Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.", chuyển tới `/login`.
  - Bước 5: mật khẩu cũ bị từ chối, mật khẩu mới đăng nhập được.
  - Nút "Đổi mật khẩu" ở hộp Cài đặt mục Tài khoản dẫn tới cùng luồng `/forgot-password`.

## TC-ACC-016: Quên mật khẩu với email chưa đăng ký không lộ thông tin

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Email `chuaco@hcmus.edu.vn` không có tài khoản.
- Bước:
  1. Ở `/forgot-password`, nhập `chuaco@hcmus.edu.vn`, qua CAPTCHA, bấm "Gửi mã đặt lại".
  2. So sánh màn hình, thời gian phản hồi và mã HTTP với lần gửi cho `ha.nt@hcmus.edu.vn`.
- Kết quả mong đợi:
  - Cả hai lần đều sang bước nhập mã với câu "Nếu chuaco@hcmus.edu.vn đã đăng ký, bạn sẽ nhận email có mã 6 số…".
  - Không có câu nào cho biết email có hay không có tài khoản; không có email gửi tới địa chỉ chưa đăng ký.

## TC-ACC-017: Đặt mật khẩu mới: đầu vào sai, phiên khôi phục hết hạn

- Đối chiếu: BR-TEA-01, BR-LRN-01
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Đã có phiên khôi phục (nhập đúng mã ở TC-ACC-015 bước 3).
- Bước:
  1. Nhập Mật khẩu mới `1234567`, bấm "Đổi mật khẩu".
  2. Nhập `Hcmus@2027` và nhập lại `Hcmus@2028`, bấm "Đổi mật khẩu".
  3. Mở `/reset-password` trong cửa sổ ẩn danh (không có phiên khôi phục), nhập hai mật khẩu hợp lệ, bấm "Đổi mật khẩu".
- Kết quả mong đợi:
  - Bước 1: "Mật khẩu cần ít nhất 8 ký tự.", không gọi Supabase.
  - Bước 2: "Hai mật khẩu chưa giống nhau.", không gọi Supabase.
  - Bước 3: hiện "Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Vào Quên mật khẩu để nhận mã mới.", mật khẩu không đổi.

## TC-ACC-018: Không ghi mật khẩu, token ra log và công cụ theo dõi

- Đối chiếu: NFR-06, NFR-11
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging có Sentry; mở DevTools.
- Bước:
  1. Đăng nhập sai mật khẩu, đăng ký, quên mật khẩu, nhập mã sai, đặt mật khẩu mới.
  2. Xem Console, Network (URL), log API trên Render và sự kiện Sentry trong thời gian đó.
  3. Xoá một tài khoản khi Supabase Admin API lỗi (chặn mạng tới Supabase ở môi trường thử).
- Kết quả mong đợi:
  - Không có mật khẩu, mã OTP, access token, refresh token trong console, URL, log hay Sentry.
  - Bước 3: log lỗi chỉ có id tài khoản, không có email.

## TC-ACC-019: Tài khoản mới phải đồng ý điều khoản trước khi vào trang làm việc

- Đối chiếu: AC-23, RB-62, BR-14, DR-17
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Tài khoản `sv.thu01@hcmus.edu.vn` vừa xác minh, chưa đồng ý lần nào.
- Bước:
  1. Gọi `GET /api/v1/me`.
  2. Mở `/quizzes`, `/learn`, `/notifications`.
  3. Xem nút "Tôi đã đọc và đồng ý", rồi cuộn văn bản tới cuối (chuột, chạm, hoặc bàn phím: Tab vào khung văn bản, bấm End).
  4. Bấm "Tôi đã đọc và đồng ý".
  5. Gọi lại `GET /api/v1/me`, tải lại `/quizzes`.
- Kết quả mong đợi:
  - Bước 1: `termsAcceptedVersion: null`, `mustAcceptTerms: true`.
  - Bước 2: mọi trang làm việc chỉ hiện màn điều khoản có tiêu đề "Đồng ý điều khoản sử dụng", phiên bản `1.4`, toàn văn Điều khoản và Chính sách, nút "Tôi đã đọc và đồng ý" và nút Đăng xuất; không hiện nội dung trang. `/terms`, `/privacy` vẫn mở được.
  - Bước 3: nút bị khoá kèm câu "Cuộn đến cuối văn bản để bấm đồng ý."; tới cuối thì nút mở, cuộn ngược lên vẫn bấm được. Màn đủ cao để thấy hết văn bản thì nút mở ngay.
  - Bước 4: `POST /me/terms-acceptance` trả `200`, trang làm việc hiện ra.
  - Bước 5: `termsAcceptedVersion: "1.4"`, `mustAcceptTerms: false`; database lưu thời điểm đồng ý; tải lại không hỏi lại.

## TC-ACC-020: Đổi phiên bản điều khoản thì hỏi lại

- Đối chiếu: AC-23, RB-62
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Postgres e2e; `ha.nt@hcmus.edu.vn` đã đồng ý `1.4`.
- Bước:
  1. Đặt `accounts.terms_version = '1.0'` cho Hà (giả lập điều khoản lên phiên bản mới).
  2. Gọi `GET /api/v1/me` bằng tài khoản Hà.
  3. Trên web, mở `/quizzes`.
  4. Gọi `POST /api/v1/me/terms-acceptance` với `{ "termsVersion": "1.4" }`.
- Kết quả mong đợi:
  - Bước 2: `termsAcceptedVersion: "1.0"`, `mustAcceptTerms: true`.
  - Bước 3: web chặn trang làm việc và hiện màn điều khoản.
  - Bước 4: `200`, `mustAcceptTerms: false`, thời điểm đồng ý được cập nhật.

## TC-ACC-021: API đồng ý điều khoản: phiên bản cũ, thiếu, đồng ý lặp

- Đối chiếu: RB-62, DR-17
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/accounts/accounts.service.spec.ts` (acceptTerms / "phiên bản khác LEGAL_TERMS_VERSION trả TERMS_VERSION_OUTDATED (RB-62)", "ghi phiên bản và thời điểm theo clock.now()", "đồng ý lại cùng phiên bản vẫn thành công"; Thông báo kiểm tra dữ liệu tiếng Việt / "accounts: thiếu phiên bản điều khoản, tên quá 60 ký tự")
- Tiền điều kiện: Đăng nhập `ha.nt@hcmus.edu.vn`.
- Bước:
  1. `POST /api/v1/me/terms-acceptance` với `{ "termsVersion": "0.9" }`.
  2. Gửi body rỗng `{}`.
  3. Gửi `{ "termsVersion": "1.4" }` hai lần liên tiếp.
- Kết quả mong đợi:
  - Bước 1: `409 TERMS_VERSION_OUTDATED`, "Điều khoản đã được cập nhật. Hãy tải lại trang và xem phiên bản mới."; không ghi gì.
  - Bước 2: `400 VALIDATION_FAILED`, lỗi ở trường `termsVersion`, câu tiếng Việt.
  - Bước 3: cả hai lần `200`, lần sau ghi lại thời điểm.

## TC-ACC-022: Máy chủ chặn chức năng khi chưa đồng ý điều khoản

- Đối chiếu: RB-62, NFR-02
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Postgres e2e; tài khoản `canhan@hcmus.edu.vn` có `terms_version` null.
- Bước:
  1. Gọi thẳng `POST /api/v1/quizzes` tạo quiz nháp bằng token của tài khoản đó (bỏ qua web).
  2. Gọi `GET /api/v1/me`, `POST /api/v1/me/terms-acceptance`, `DELETE /api/v1/me`.
- Kết quả mong đợi:
  - Bước 1: bị từ chối (mã 4xx do nhóm chốt), không tạo quiz.
  - Bước 2: các route hồ sơ, đồng ý điều khoản và xoá tài khoản vẫn dùng được để người dùng đồng ý hoặc rời đi.
- Ghi chú: code hiện chỉ chặn ở web (`RequireAuth` trong `apps/web/src/components/Guards.tsx`); API không kiểm `mustAcceptTerms`, nên gọi thẳng API vẫn dùng được mọi chức năng.

## TC-ACC-023: Khách live thấy liên kết chính sách, không bị hỏi đồng ý

- Đối chiếu: RB-62, NFR-12
- Ưu tiên: P3
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Hà mở một phòng live mở, có PIN 6 số. Trình duyệt chưa đăng nhập.
- Bước:
  1. Mở `/join?pin=<PIN>`.
  2. Bấm liên kết "Chính sách quyền riêng tư".
- Kết quả mong đợi:
  - Màn vào phòng có liên kết tới `/privacy`; khách vào phòng chỉ với tên hiển thị, không bị hỏi đồng ý điều khoản, không phải nhập email.

## TC-ACC-024: Kiểm tra điều kiện xoá và nhập email xác nhận trên web

- Đối chiếu: RB-63, RB-65, BR-14
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Đăng nhập `trang.lt@hcmus.edu.vn` (không có live hay bài giao của mình).
- Bước:
  1. Mở `/?settings=privacy`, bấm "Kiểm tra điều kiện xoá".
  2. Nhập `trang.lt@hcmus.edu.vn` vào "Email xác nhận" nhưng thiếu một chữ.
  3. Sửa thành `Trang.LT@hcmus.edu.vn`.
- Kết quả mong đợi:
  - Bước 1: `GET /me/deletion-check` trả `{ canDelete: true, blockers: [] }`; hiện "Có thể xoá tài khoản" và "Xoá là thao tác không thể hoàn tác. Nhập email tài khoản để xác nhận.".
  - Bước 2: nút "Xoá tài khoản của tôi" bị khoá.
  - Bước 3: nút mở (so không phân biệt hoa thường). Chưa bấm thì chưa có thay đổi nào.

## TC-ACC-025: Email xác nhận sai không xoá tài khoản

- Đối chiếu: RB-63, AC-23
- Ưu tiên: P1
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/accounts/accounts.service.spec.ts` (deleteMe / "email sai từ chối và không ẩn danh", "ẩn danh và xử lý email không phân biệt hoa thường")
- Tiền điều kiện: Đăng nhập `trang.lt@hcmus.edu.vn`.
- Bước:
  1. Gọi `DELETE /api/v1/me` với `{ "confirmEmail": "minh.tran@hcmus.edu.vn" }`.
  2. Gọi với `{ "confirmEmail": "" }`.
- Kết quả mong đợi:
  - Bước 1: `400 ACCOUNT_DELETE_CONFIRM_MISMATCH`, "Email xác nhận không khớp với tài khoản."; tài khoản không đổi, vẫn đăng nhập được.
  - Bước 2: `400 VALIDATION_FAILED`, "Nhập email của bạn để xác nhận.".
  - Không ai xoá hộ được: không có route xoá tài khoản người khác.

## TC-ACC-026: Chặn xoá: quản trị còn thành viên, live chưa kết thúc, bài giao mở

- Đối chiếu: AC-23, RB-65, RB-44
- Ưu tiên: P1
- Loại: Chức năng
- Mức: API e2e
- Tự động: Ứng viên: API e2e (đã có phần đếm thành viên ở `apps/api/src/modules/accounts/accounts.service.spec.ts`, "AccountsPrismaRepository chặn xoá quản trị viên (SCRUM-288)")
- Tiền điều kiện: Postgres e2e. `vinh.lq@hcmus.edu.vn` là quản trị HCMUS còn thành viên. `ha.nt@hcmus.edu.vn` có phiên live ở trạng thái CHỜ và một bài giao đang mở. Một tổ chức thử chỉ có một quản trị viên, không còn thành viên nào khác (chỉ có lời mời đã từ chối).
- Bước:
  1. Bằng Vinh, gọi `GET /me/deletion-check` rồi `DELETE /me` với đúng email.
  2. Bằng Hà, gọi `GET /me/deletion-check` rồi `DELETE /me` với đúng email.
  3. Hà kết thúc live và đóng bài, gọi lại `DELETE /me` (dừng trước bước này nếu chỉ kiểm chặn).
  4. Bằng quản trị viên của tổ chức thử, gọi `DELETE /me`.
- Kết quả mong đợi:
  - Bước 1: `blockers: ["ORG_ADMIN_WITH_MEMBERS"]`; `409 ACCOUNT_DELETE_BLOCKED`, thông báo có "bạn đang là quản trị viên tổ chức còn thành viên"; không đổi dữ liệu.
  - Bước 2: `blockers` có `LIVE_RUNNING` và `ASSIGNMENT_OPEN`; `409`, thông báo nêu cả hai lý do bằng tiếng Việt.
  - Bước 3: `204`.
  - Bước 4: `204`; dòng `ADMIN JOINED` của tài khoản chuyển `DECLINED`.
  - Web hiện từng lý do ở mục Quyền riêng tư, ví dụ "Bạn đang là quản trị viên tổ chức còn thành viên.", không có ô nhập email.

## TC-ACC-027: Xoá thành công: không đăng nhập được, token cũ bị từ chối

- Đối chiếu: AC-23, RB-63, AC-25, RB-69
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e (đã có phần phát nhật ký ở `apps/api/src/modules/accounts/accounts.service.spec.ts`, deleteMe / "Supabase lỗi vẫn phát audit sau khi ẩn danh")
- Tiền điều kiện: Postgres local, API có `SUPABASE_URL` và `SUPABASE_SECRET_KEY` (không có thì `DELETE /me` trả `503 AUTH_NOT_CONFIGURED`). Đăng nhập `trang.lt@hcmus.edu.vn`, giữ lại access token.
- Bước:
  1. Ở `/?settings=privacy`, bấm "Kiểm tra điều kiện xoá", nhập email, bấm "Xoá tài khoản của tôi".
  2. Dùng token cũ gọi `GET /api/v1/me` và `GET /api/v1/me/notifications`.
  3. Đăng nhập lại bằng `trang.lt@hcmus.edu.vn` và mật khẩu cũ.
  4. Bằng `vanhanh@hcmus.edu.vn`, gọi `GET /platform-admin/audit-logs?action=account.delete`.
- Kết quả mong đợi:
  - Bước 1: `DELETE /me` trả `204`; web đăng xuất, hộp Cài đặt đóng.
  - Bước 2: `401 UNAUTHENTICATED` dù token còn hạn.
  - Bước 3: đăng nhập thất bại.
  - Bước 4: có dòng `account.delete` với `actorId` và `targetId` là id của Trang, không có email hay tên.

## TC-ACC-028: Bảng điểm, báo cáo giữ điểm dưới "Tài khoản đã xoá"

- Đối chiếu: AC-23, RB-64, DR-17
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Postgres local. Trang đã nộp bài giao A của lớp Hà; Hà đã đóng bài (kết quả công bố). Ghi lại điểm của Trang và điểm trung bình lớp trước khi xoá.
- Bước:
  1. Trang xoá tài khoản như TC-ACC-027.
  2. Bằng Hà, mở bảng điểm lớp, báo cáo bài A và xuất Excel bảng điểm.
  3. Truy vấn bảng `accounts` và `org_members` của Trang.
- Kết quả mong đợi:
  - Bảng điểm vẫn có dòng với tên "Tài khoản đã xoá", đúng điểm cũ; điểm trung bình lớp và báo cáo không đổi.
  - Không còn email hay họ tên thật của Trang ở bảng điểm, báo cáo, tệp Excel.
  - `accounts.deleted_at` có giá trị; tên là "Tài khoản đã xoá"; email đổi thành địa chỉ ẩn danh. MSSV trong danh sách lớp giữ để đối chiếu điểm (mặc định của RB-64).

## TC-ACC-029: Quiz công khai, đánh giá sao, thông báo của tài khoản đã xoá

- Đối chiếu: RB-64, RB-102, NFR-12
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e (đã có phần xoá lượt chơi, đánh giá ở `apps/api/src/modules/accounts/accounts.service.spec.ts`, "AccountsPrismaRepository.anonymize (RB-102)")
- Tiền điều kiện: Postgres local. `canhan@hcmus.edu.vn` có quiz công khai, đã chấm sao một quiz công khai của Hà, có thông báo. Không có live hay bài giao đang mở.
- Bước:
  1. Ghi lại số lượt đánh giá trên thẻ quiz của Hà.
  2. Trịnh Bảo Châu xoá tài khoản.
  3. Mở trang chủ, `/explore`, `/practice/<quizId của Châu>` bằng khách.
  4. Xem lại thẻ quiz của Hà.
- Kết quả mong đợi:
  - Quiz của Châu không còn ở trang chủ và Khám phá; trang tự chơi báo quiz không còn công khai.
  - Số lượt đánh giá trên quiz của Hà giảm 1; bản ghi lượt chơi và đánh giá của Châu bị xoá.
  - Thông báo của Châu bị xoá.
  - Hoạt động đã mở trước đó từ quiz của Châu vẫn giữ bản chụp nội dung.

## TC-ACC-030: Email dùng lại được để đăng ký mới sau khi xoá

- Đối chiếu: RB-63
- Ưu tiên: P2
- Loại: Dữ liệu
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging. Tài khoản `sv.thu01@hcmus.edu.vn` đã đồng ý điều khoản, có một quiz nháp; xoá tài khoản thành công.
- Bước:
  1. Đăng ký lại bằng `sv.thu01@hcmus.edu.vn`, xác minh, đồng ý điều khoản.
  2. Mở `/` và mục Quyền riêng tư, bấm "Tải dữ liệu của tôi".
- Kết quả mong đợi:
  - Đăng ký được, không báo "Email này đã có tài khoản".
  - Tài khoản mới có id khác, không thấy quiz nháp cũ; tệp dữ liệu không có dữ liệu của tài khoản cũ.
- Ghi chú: code hiện vẫn coi là đã xoá khi Supabase Admin API lỗi lúc xoá người dùng; khi đó thông tin đăng nhập Supabase còn, nên email chưa đăng ký lại được.

## TC-ACC-031: Tải dữ liệu của tôi chỉ có dữ liệu của mình

- Đối chiếu: AC-23, RB-66, NFR-12
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Postgres e2e. `minh.tran@hcmus.edu.vn` có lượt làm đang dở ở bài A (chưa đóng), có một lượt live gắn tài khoản; `trang.lt@hcmus.edu.vn` cùng lớp đã nộp.
- Bước:
  1. Bằng Minh, mở `/?settings=privacy`, bấm "Tải dữ liệu của tôi".
  2. Gọi trực tiếp `GET /api/v1/me/export`.
  3. Đóng bài A bằng Hà, gọi lại `GET /me/export` bằng Minh.
- Kết quả mong đợi:
  - Bước 1: tải tệp `classail-my-data.json`.
  - Bước 2: `200`; có `profile` (email, tên của Minh), `memberships`, `classes`, `attempts`, `liveParticipations`, `quizzes`, `termsAcceptedVersion`, `exportedAt`.
  - Không có email, tên hay điểm của Trang hay người khác; không có đáp án đúng hay nội dung câu hỏi.
  - Trước khi đóng bài, lượt của bài A có `score: null`, `correct: null`; sau khi đóng mới có điểm.

## TC-ACC-032: Giới hạn tần suất tải dữ liệu

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Đăng nhập `minh.tran@hcmus.edu.vn`; bộ đếm giới hạn sạch.
- Bước:
  1. Gọi `GET /api/v1/me/export` 4 lần trong 1 giờ.
  2. Gọi lần thứ 5 bằng `trang.lt@hcmus.edu.vn`.
  3. Trên web, bấm "Tải dữ liệu của tôi" lần thứ 4 bằng Minh.
- Kết quả mong đợi:
  - Ba lần đầu `200`; lần thứ 4 `429 RATE_LIMITED` kèm header `Retry-After`, "Bạn thao tác quá nhanh, thử lại sau N giây."; không lộ dữ liệu.
  - Tài khoản Trang không bị ảnh hưởng.
  - Web hiện thông báo thử lại sau N giây ở mục Quyền riêng tư.

## TC-ACC-033: Mở hộp Cài đặt bằng `?settings=` và dùng bằng bàn phím

- Đối chiếu: BR-20, NFR-05
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `ha.nt@hcmus.edu.vn`.
- Bước:
  1. Chưa đăng nhập, mở `/quizzes?settings=privacy`.
  2. Đăng nhập.
  3. Mở `/?settings=abc`, rồi `/account`.
  4. Dùng phím Tab chuyển giữa các mục "Tài khoản", "Giao diện", "Ngôn ngữ", "Quyền riêng tư"; nhấn Escape.
  5. Thu bề ngang trình duyệt còn 360px, mở `/?settings=appearance`.
- Kết quả mong đợi:
  - Bước 1: chuyển tới `/login?returnTo=%2Fquizzes%3Fsettings%3Dprivacy`.
  - Bước 2: về `/quizzes`, hộp Cài đặt mở ở mục Quyền riêng tư; tham số `settings` bị bỏ khỏi địa chỉ.
  - Bước 3: mục lạ mở mục Tài khoản; `/account` chuyển sang `/?settings=account`.
  - Bước 4: tiêu điểm vào mục đang chọn, mục có `aria-current`; Escape đóng hộp, tiêu điểm trở về phần tử trước đó.
  - Bước 5: các mục thành hàng tab cuộn ngang, không tràn trang.

## TC-ACC-034: Đổi tên hiển thị

- Đối chiếu: BR-TEA-01, RB-43
- Ưu tiên: P2
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/accounts/accounts.service.spec.ts` (updateMe / "ghi tên đã trim rồi trả MeResponse mới (BR-TEA-01)", "tài khoản quản trị cũng đổi được tên của mình (RB-43)"; "accounts: thiếu phiên bản điều khoản, tên quá 60 ký tự")
- Tiền điều kiện: `ha.nt@hcmus.edu.vn`, `vinh.lq@hcmus.edu.vn`.
- Bước:
  1. `PATCH /api/v1/me` với `{ "name": "  Nguyễn Thu Hà (CSC10004)  " }`.
  2. Gửi `{ "name": "   " }` và tên 61 ký tự.
  3. Bằng Vinh, gửi `{ "name": "Lê Quang Vinh" }`.
  4. Trên web, mở `/?settings=account`, xoá trống tên, bấm lưu.
- Kết quả mong đợi:
  - Bước 1: `200`, `name: "Nguyễn Thu Hà (CSC10004)"`.
  - Bước 2: `400 VALIDATION_FAILED`; tên quá dài báo "Tên hiển thị tối đa 60 ký tự.".
  - Bước 3: `200`, tài khoản quản trị đổi được tên.
  - Bước 4: web hiện "Nhập tên hiển thị, tối đa 60 ký tự." dưới ô, không gọi API; lưu đúng thì hiện "Đã lưu thay đổi".

## TC-ACC-035: Chỉ chọn được tổ chức đã tham gia làm tổ chức đang làm việc

- Đối chiếu: RB-31, BR-TEA-01
- Ưu tiên: P2
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/accounts/accounts.service.spec.ts` (setActiveOrganization / "chỉ chọn được tổ chức đã tham gia (RB-31)", "tổ chức chưa tham gia hoặc chỉ có lời mời trả ORGANIZATION_NOT_FOUND", "organizationId = null về ngữ cảnh cá nhân, bỏ qua kiểm tra tổ chức (C-07)")
- Tiền điều kiện: `minh.tran@hcmus.edu.vn` là Người học HCMUS, có lời mời chờ từ Trung tâm Tin học.
- Bước:
  1. `PUT /api/v1/me/active-organization` với id tổ chức HCMUS, gọi hai lần.
  2. Gửi id tổ chức Trung tâm Tin học.
  3. Gửi `{ "organizationId": null }`.
  4. Gửi `{ "organizationId": "abc" }`.
- Kết quả mong đợi:
  - Bước 1: cả hai lần `200`, `activeOrgId` là HCMUS.
  - Bước 2: `404 ORGANIZATION_NOT_FOUND`, `activeOrgId` không đổi.
  - Bước 3: `200`, `activeOrgId: null`.
  - Bước 4: `400 VALIDATION_FAILED`, "organizationId phải là UUID hoặc null.".

## TC-ACC-036: Đổi sang tiếng Anh, lựa chọn giữ theo tài khoản

- Đối chiếu: AC-37, RB-96, BR-20, DR-27
- Ưu tiên: P2
- Loại: Ngôn ngữ
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `minh.tran@hcmus.edu.vn` đang dùng tiếng Việt. Hà có quiz tên tiếng Việt và một bài giao cho Minh.
- Bước:
  1. Mở `/?settings=language`, chọn "English".
  2. Xem khung trang (đầu trang, tiêu đề), `/groups`, `/learn`, trang làm bài, màn vào live `/join`.
  3. Đăng xuất, xem trang `/login`.
  4. Đăng nhập Minh ở một trình duyệt khác chưa từng mở Classail.
- Kết quả mong đợi:
  - Bước 1: `PATCH /me/preferences` với `{ "locale": "EN" }` trả `200`; giao diện đổi ngay, `<html lang="en">`.
  - Bước 2: chữ của khung, tên trạng thái, nút đều tiếng Anh; tên quiz, tên lớp và câu trả lời giữ nguyên tiếng Việt.
  - Bước 3: trang đăng nhập hiện "Sign in" (máy này nhớ lựa chọn).
  - Bước 4: sau khi tải `/me`, giao diện chuyển tiếng Anh dù trình duyệt mới.
  - Email của Supabase vẫn tiếng Việt.

## TC-ACC-037: Lỗi của máy chủ hiện tiếng Anh theo mã lỗi

- Đối chiếu: AC-37, RB-96
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `trang.lt@hcmus.edu.vn` chọn English.
- Bước:
  1. Ở mục Privacy của Settings, kiểm tra điều kiện xoá, nhập đúng email nhưng chặn bằng công cụ dev để body gửi email khác (giả lập `ACCOUNT_DELETE_CONFIRM_MISMATCH`).
  2. Bấm "Download my data" 4 lần trong giờ.
- Kết quả mong đợi:
  - Bước 1: hiện "The email doesn't match your account.", không hiện câu tiếng Việt của máy chủ.
  - Bước 2: thông báo giới hạn tần suất tiếng Anh, có số giây chờ.

## TC-ACC-038: Khách thấy ngôn ngữ theo trình duyệt, tự đăng ký nhận ngôn ngữ đó

- Đối chiếu: RB-96, BR-20
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Web e2e
- Tự động: Một phần: `libs/shared/web-core/src/i18n/core.test.ts` (chọn ngôn ngữ theo danh sách ngôn ngữ của trình duyệt). Luồng trên trình duyệt: Ứng viên: Web e2e
- Tiền điều kiện: Trình duyệt mới (chưa có `localStorage['aq-locale']`), chưa đăng nhập. Tài khoản `ha.nt@hcmus.edu.vn` đang lưu `locale: VI`.
- Bước:
  1. Đặt ngôn ngữ trình duyệt `en-US`, mở `/`.
  2. Đặt ngôn ngữ trình duyệt `ja-JP` (trình duyệt mới), mở `/`; rồi `vi-VN`, mở `/`.
  3. Với trình duyệt `en-US`, đăng ký tài khoản mới `sv.moi@hcmus.edu.vn`.
  4. Với trình duyệt `en-US`, đăng nhập bằng Hà.
- Kết quả mong đợi:
  - Bước 1: giao diện tiếng Anh; đầu trang và chân trang không có nút đổi ngôn ngữ, giao diện.
  - Bước 2: `ja-JP` hiện tiếng Anh; `vi-VN` hiện tiếng Việt.
  - Bước 3: `GET /me` của tài khoản mới trả `locale: EN`.
  - Bước 4: sau khi tải `/me`, giao diện về tiếng Việt theo lựa chọn của tài khoản.

## TC-ACC-039: Sáng, Tối, Theo máy; màn live giữ Sân khấu

- Đối chiếu: AC-37, RB-97, BR-20, DR-27
- Ưu tiên: P2
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Một phần: `apps/web-e2e/src/smoke.spec.ts` (chọn "Tối" trong Cài đặt, Giao diện thì lưu theo tài khoản, tải lại vẫn Tối). Theo máy và màn live: Ứng viên: Web e2e
- Tiền điều kiện: `ha.nt@hcmus.edu.vn`, giao diện mặc định. Hà có một phòng live.
- Bước:
  1. `GET /me` của một tài khoản mới tạo.
  2. Bằng Hà, mở `/?settings=appearance`, chọn "Tối".
  3. Mở `/quizzes`, rồi màn chiếu `/host/<sid>` và màn khách `/room/<sid>`.
  4. Chọn "Theo máy", đổi chế độ sáng tối của hệ điều hành (giả lập `prefers-color-scheme`).
  5. Chọn "Tối", đăng nhập Hà ở trình duyệt khác.
- Kết quả mong đợi:
  - Bước 1: `theme: "SYSTEM"`, `locale: "VI"`.
  - Bước 2: `PATCH /me/preferences` với `{ "theme": "DARK" }` trả `200`; `<html data-theme="dark">`.
  - Bước 3: khu làm việc nền tối; màn chiếu và màn khách vẫn dùng Sân khấu, không đổi theo lựa chọn.
  - Bước 4: giao diện đổi ngay theo hệ điều hành, không cần tải lại.
  - Bước 5: trình duyệt khác cũng tối sau khi tải `/me`; tải lại trang không nháy nền sáng.

## TC-ACC-040: API lựa chọn cá nhân: giá trị sai, body rỗng

- Đối chiếu: RB-96, RB-97, DR-27
- Ưu tiên: P3
- Loại: Kiểm tra đầu vào
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/accounts/accounts.service.spec.ts` (updatePreferences (F55) / "ghi giao diện đã chọn và trả trong MeResponse (RB-97)", "ghi ngôn ngữ, giữ nguyên giao diện (RB-96)", "body rỗng thì không ghi, trả hồ sơ hiện tại"; "accounts: thiếu phiên bản điều khoản, tên quá 60 ký tự")
- Tiền điều kiện: `ha.nt@hcmus.edu.vn` đang `theme: DARK`, `locale: VI`.
- Bước:
  1. `PATCH /api/v1/me/preferences` với `{ "theme": "BLUE" }`.
  2. Gửi `{ "locale": "FR" }`.
  3. Gửi `{}`.
  4. Gửi `{ "locale": "EN" }`.
- Kết quả mong đợi:
  - Bước 1: `400 VALIDATION_FAILED`, "Giao diện phải là LIGHT, DARK hoặc SYSTEM.".
  - Bước 2: `400`, "Ngôn ngữ phải là VI hoặc EN.".
  - Bước 3: `200`, không ghi, trả hồ sơ hiện tại.
  - Bước 4: `200`, `locale: "EN"`, `theme` vẫn `DARK`.

## TC-ACC-041: Chế độ Tối giữ tương phản và nghĩa màu

- Đối chiếu: RB-97, NFR-05
- Ưu tiên: P3
- Loại: Trợ năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: `phong.nt@hcmus.edu.vn` (nhiều vai trò), chọn "Tối".
- Bước:
  1. Mở thư viện quiz, danh sách lớp, bảng điểm, hộp Cài đặt, trang thông báo.
  2. Đo tương phản chữ bằng công cụ kiểm tra (Lighthouse hoặc axe).
  3. So sánh màu và biểu tượng vai trò, nhãn trạng thái với chế độ Sáng.
- Kết quả mong đợi:
  - Chữ thường đạt tương phản tối thiểu 4.5:1.
  - Màu vai trò và nhãn trạng thái giữ cùng nghĩa; trạng thái lỗi có chữ hoặc biểu tượng, không chỉ dựa vào màu.

## TC-ACC-042: Danh sách thông báo của tôi, lọc chưa đọc

- Đối chiếu: RB-95, RB-19
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/notifications/notifications.service.spec.ts` (list / "chỉ lấy thông báo của người gọi, mới nhất trước (RB-19)", "unread=true chỉ lấy thông báo chưa đọc", "unread=true trả đúng số thông báo chưa đọc qua meta.total (số chưa đọc theo N-01)", "phân trang mặc định trang 1, 20 dòng")
- Tiền điều kiện: `minh.tran@hcmus.edu.vn` có thông báo lời mời (chưa đọc) và thông báo bài đã đóng (đã đọc); `trang.lt@hcmus.edu.vn` có thông báo riêng.
- Bước:
  1. Bằng Minh, `GET /api/v1/me/notifications`.
  2. `GET /api/v1/me/notifications?unread=true`, rồi `?unread=false`, rồi `?unread=abc`.
  3. Mở `/notifications` trên web.
- Kết quả mong đợi:
  - Bước 1: chỉ thông báo của Minh, mới nhất trước, trang 1 tối đa 20 dòng.
  - Bước 2: `unread=true` chỉ trả thông báo chưa đọc, `meta.total` bằng số chưa đọc; `unread=false` không bị hiểu thành `true`; `unread=abc` trả `400 VALIDATION_FAILED`, "unread phải là true hoặc false.".
  - Bước 3: tiêu đề phụ hiện số thông báo chưa đọc, thông báo chưa đọc có nhãn mới.

## TC-ACC-043: Đánh dấu đã đọc, chưa đọc, tất cả; chặn thông báo người khác

- Đối chiếu: RB-19, NFR-02
- Ưu tiên: P2
- Loại: Phân quyền
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/notifications/notifications.service.spec.ts` (update / "trả NOT_FOUND khi không có thông báo (mẫu đã làm)", "chặn người không phải người nhận (NOT_OWNER, RB-19, mẫu đã làm)", "read=true đặt readAt theo giờ máy chủ", "đã đọc rồi thì giữ readAt cũ (gọi lặp ra cùng kết quả)", "read=false đặt readAt null"; markAllRead / "chỉ đánh dấu thông báo chưa đọc của người gọi, theo giờ máy chủ", "gọi lặp không lỗi")
- Tiền điều kiện: Như TC-ACC-042; biết id `<nTrang>` của một thông báo của Trang.
- Bước:
  1. Bằng Minh, `PATCH /me/notifications/<nMinh>` với `{ "read": true }` hai lần.
  2. Gửi `{ "read": false }`.
  3. `PATCH /me/notifications/<nTrang>` với `{ "read": true }`.
  4. `PATCH /me/notifications/<uuid không tồn tại>` và `/me/notifications/abc`.
  5. `POST /me/notifications/mark-all-read` hai lần; bấm "Đọc tất cả" trên `/notifications` hoặc trong danh sách xổ từ chuông.
- Kết quả mong đợi:
  - Bước 1: `200`, `readAt` theo giờ máy chủ, lần hai giữ nguyên `readAt` cũ.
  - Bước 2: `200`, `readAt: null`.
  - Bước 3: `403 NOT_OWNER`; thông báo của Trang không đổi, không lộ nội dung.
  - Bước 4: `404 NOT_FOUND`; id không phải UUID trả `400`.
  - Bước 5: cả hai lần `204`; thông báo của Trang không đổi; số chưa đọc về 0; nút trên trang bị khoá, nút trong danh sách ẩn đi.

## TC-ACC-044: Nút hành động trong thông báo mở đúng trang

- Đối chiếu: BR-ORG-04, RB-95, RB-12
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: `minh.tran@hcmus.edu.vn` có thông báo "Lời mời vào Trung tâm Tin học" và một thông báo "Bài đã đóng: <tên bài>".
- Bước:
  1. Mở `/notifications`, bấm "Xem lời mời" ở thông báo lời mời.
  2. Quay lại, bấm nút xem kết quả ở thông báo bài đã đóng.
  3. Mở `/?settings=account`, xem khối lời mời đang chờ.
- Kết quả mong đợi:
  - Bước 1: mở `/invitations/<memberId>` đúng lời mời; thông báo được đánh dấu đã đọc.
  - Bước 2: mở `/activities?tab=joined`.
  - Bước 3: hộp Cài đặt liệt kê lời mời đang chờ (`GET /me/invitations`), lời mời quá 7 ngày ghi đã hết hạn theo giờ máy chủ.

## TC-ACC-045: Thông báo viết theo ngôn ngữ người nhận

- Đối chiếu: RB-96, RB-95
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/notifications/notifications.service.spec.ts` (theo ngôn ngữ người nhận (Account.locale) / "mỗi người nhận một thông báo đúng ngôn ngữ của mình; không rõ thì tiếng Việt", "lời mời, thêm vào lớp, AI dừng gợi ý viết tiếng Anh cho người chọn English")
- Tiền điều kiện: `minh.tran@hcmus.edu.vn` chọn English, `trang.lt@hcmus.edu.vn` dùng tiếng Việt; cả hai được giao bài A.
- Bước:
  1. Hà đóng bài A.
  2. Xem thông báo mới của Minh và Trang.
  3. Minh đổi về tiếng Việt, xem lại thông báo cũ.
- Kết quả mong đợi:
  - Minh nhận "Assignment closed: <tên bài>"; Trang nhận "Bài đã đóng: <tên bài>"; tên bài giữ nguyên văn.
  - Bước 3: thông báo cũ không được dịch lại, vẫn tiếng Anh.

## TC-ACC-046: Góp ý, báo lỗi trong web

- Đối chiếu: NFR-06, NFR-11
- Ưu tiên: P2
- Loại: Chức năng, bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/web/src/lib/feedback.test.ts`, `apps/web/src/screens/common/FeedbackDialog.test.tsx`, `apps/web/src/shells/PublicHeader.test.tsx`. Gửi thật tới Sentry: kiểm tay trên staging.
- Tiền điều kiện: môi trường có `NEXT_PUBLIC_SENTRY_DSN` và `NEXT_PUBLIC_SUPPORT_EMAIL`.
- Bước:
  1. Khách mở `/join?pin=<PIN>`, sang Trợ giúp, tab Tài khoản và hỗ trợ, bấm "Góp ý, báo lỗi".
  2. Bấm gửi khi chưa viết gì và email là `anh.tm@hcmus`.
  3. Viết nội dung, sửa email thành `anh.tm@hcmus.edu.vn`, ngắt mạng rồi gửi.
  4. Nối mạng, bấm "Gửi lại".
  5. Đăng nhập `minh.tran@hcmus.edu.vn`, mở một nhóm, gửi góp ý từ menu tài khoản, để trống email.
  6. Mở Sentry, dự án `classail-web`, **User Feedback**, xem hai mục vừa gửi.
- Kết quả mong đợi:
  - Bước 2: báo lỗi ở từng ô, con trỏ về ô nội dung, không gửi.
  - Bước 3: hộp ghi "Chưa gửi được", nội dung còn nguyên, có liên kết "gửi qua email".
  - Bước 4: hộp đóng, hiện "Đã gửi báo lỗi. Cảm ơn bạn.".
  - Bước 5: phần "Gửi kèm" ghi `/groups/…`, không có mã nhóm.
  - Bước 6: chỉ có nội dung, email đã tự điền, trang, phiên bản, trình duyệt, kích thước màn hình; không có PIN, mã nhóm, tên, email tài khoản của Minh.

## Ngoài phạm vi

- Tổ chức: đăng ký tổ chức, mời thành viên, chấp nhận hay từ chối lời mời, kích hoạt tài khoản do quản trị viên hay giảng viên tạo (`/activate/<token>`, `/activations/*`), giới hạn gửi lại email kích hoạt 5 lần mỗi giờ: thuộc mô-đun Tổ chức.
- Lớp: nhập danh sách lớp, thêm một sinh viên, thông báo "được thêm vào lớp" của AC-35, AC-46: thuộc mô-đun Lớp.
- Quyền theo giao diện vai trò (trang Không có quyền, RB-43, RB-46) và cổng quản trị (thành viên, hàng chờ duyệt, nhật ký): thuộc mô-đun Phân quyền và Quản trị. Ở đây chỉ kiểm đăng nhập và điều khoản của trang quản trị.
- Nhật ký thao tác nói chung (AC-25) và giới hạn tần suất vào phòng bằng PIN: thuộc mô-đun Vận hành và Live. Ở đây chỉ kiểm dòng `account.delete` và giới hạn tải dữ liệu.
- Thông báo "Điểm đã được cập nhật" sau khi thêm đáp án chấp nhận (RB-104, AC-43): thuộc mô-đun Chấm điểm; listener còn `TODO(SCRUM-249)`.
- Lý do chặn xoá `PAPER_EXAM_OPEN` và mọi phần bài kiểm tra giấy, AI chấm tự luận, trò chơi lớp học, phòng thi, đồng hồ phòng thi, app di động (đăng nhập app, đổi ngôn ngữ trên app): v1.1.
- Đăng nhập bằng mạng xã hội hay SSO: ngoài phạm vi (Q04).
- Nội dung pháp lý của trang `/terms`, `/privacy` (NFR-12, chủ sản phẩm duyệt): kiểm bằng rà soát tài liệu, không viết test case.
