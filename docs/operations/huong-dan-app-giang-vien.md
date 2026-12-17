# Hướng dẫn app Classail cho giảng viên

Dành cho giảng viên dùng thử app **Classail Giảng viên** (iOS, Android) để chấm bài kiểm tra trên giấy. Soạn đề, in phiếu làm trên trang web Classail; chụp phiếu và duyệt điểm làm được trên app hoặc web. Căn cứ BRD v0.9: BR-16, BR-17, NFR-13.

## 1. Cài app và đăng nhập

1. Nhóm Classail gửi bạn một trong hai cách cài:
   - **iPhone:** lời mời TestFlight qua email. Cài app TestFlight từ App Store, mở lời mời, bấm Cài đặt.
   - **Android:** đường dẫn tải tệp APK. Mở bằng trình duyệt, cho phép "Cài ứng dụng không rõ nguồn gốc" khi máy hỏi, rồi cài.
2. Mở app, đăng nhập bằng tài khoản giảng viên Classail (email trường, ví dụ `ha.nt@hcmus.edu.vn`). Tài khoản sinh viên hay quản trị tổ chức không vào được app.
3. Lần đầu chụp, app hỏi quyền camera: chọn Cho phép. Ảnh chỉ gửi tới máy chủ của trường để chấm.

App tự nhận bản sửa lỗi nhỏ: khi thấy thông báo "Có bản cập nhật", bấm Khởi động lại (ảnh đang chờ gửi vẫn được giữ) hoặc Để sau.

## 2. Trước buổi kiểm tra (trên web)

- **Trắc nghiệm:** tạo bài kiểm tra giấy từ quiz, chọn bố cục phiếu và số mã đề, chốt đề, in đề và phiếu (phiếu trống hoặc in sẵn tên cả lớp).
- **Tự luận:** tạo bài tự luận, nhập câu hỏi, đáp án mẫu và rubric (tiêu chí, điểm từng tiêu chí), chốt đề, in phiếu tự luận.
- In đúng khổ A4, **không thu nhỏ** ("Thực tế" hoặc 100%), để bốn ô vuông đen ở bốn góc phiếu còn nguyên.
- Nhắc sinh viên tô kín ô bằng bút chì hoặc bút bi, ghi MSSV đúng ô; không viết ra ngoài khung trả lời của phiếu tự luận.

## 3. Quét phiếu trắc nghiệm

1. Lớp của tôi → chọn lớp → chọn bài kiểm tra (trạng thái "Đang nhận phiếu") → **Quét phiếu**.
2. Đặt phiếu trên mặt bàn phẳng, đủ sáng; đưa máy sao cho **bốn ô đen nằm trong bốn góc khung** trên màn hình.
3. Bật **Tự chụp**: giữ máy yên khoảng một giây là app tự chụp, rồi chuyển sang phiếu kế tiếp. Có thể bấm nút tròn để chụp tay.
4. Thẻ dưới màn hình báo phiếu vừa chấm (MSSV, tên, mã đề, điểm) hoặc lý do cần xem lại.

Mất mạng vẫn chụp tiếp được: ảnh nằm trong hàng đợi trên máy, tự gửi khi có mạng (dòng "chờ tải" cho biết còn bao nhiêu). Không xoá app khi còn ảnh chờ gửi. Ảnh quá 7 ngày chưa gửi được sẽ bị xoá; app báo trước khi còn dưới một ngày. Mở lại app khi đang mất mạng vẫn vào được lớp và màn quét (dùng danh sách lần cuối tải được). Máy dùng chung: ảnh chỉ được gửi bằng tài khoản đã chụp; đăng xuất khi còn ảnh chờ thì app hỏi lại, ảnh được giữ tới khi bạn đăng nhập lại.

## 4. Xử lý phiếu cần xem lại

Phiếu vào hàng xem lại khi không đọc được MSSV hoặc mã đề, MSSV không có trong lớp hoặc trùng, có ô tô mờ, hoặc câu một đáp án tô nhiều ô.

1. Màn bài → **Xem lại … phiếu chưa chắc chắn**.
2. Mở từng phiếu: xem ảnh, sửa MSSV, mã đề hoặc ô tô cho đúng bài làm.
3. Bấm **Xác nhận phiếu**; phiếu chụp nhầm thì **Loại phiếu**.

Màn bài cho biết còn bao nhiêu sinh viên trong lớp chưa có phiếu.

## 5. Chụp bài tự luận

1. Lớp → **Bài tự luận của lớp** → chọn bài (trạng thái "Đang nhận bài").
2. Bấm **Quét các trang bài làm**: trình quét tài liệu của điện thoại tự tìm mép giấy; chụp lần lượt **mọi trang** của các bài làm rồi bấm Lưu. Máy không có trình quét thì dùng **Chụp bằng camera** và chụp từng trang.
3. App gửi từng trang; máy chủ đọc mã QR và MSSV trên trang, gom các trang của cùng một sinh viên. Đủ trang thì AI chép chữ và gợi ý điểm (vài phút cho cả lớp).
4. Trang không đọc được mã QR hay MSSV vào **Trang chờ xử lý**: nhập MSSV và số trang để gom vào bài làm, hoặc Bỏ trang nếu chụp nhầm. Trang có MSSV không thuộc lớp, ô MSSV tô mờ, hoặc thuộc bài làm đã duyệt cũng vào đây, không bị gom nhầm. Trang lỡ gom nhầm sinh viên vẫn chuyển được sang đúng người (trừ khi bài làm đó đã duyệt). Phiếu in sẵn tên (MSSV nằm trong mã QR) ít phải xử lý tay nhất.
5. Trang máy chủ không nhận (không thấy bốn ô đen ở góc) hiện trong khung màu vàng ở màn bài kèm lý do; quét lại các trang đó rồi bấm Đã xem.

## 6. Duyệt và công bố điểm tự luận

- AI **chỉ gợi ý**. Mở từng bài: xem ảnh câu trả lời, chữ AI chép lại, điểm gợi ý từng tiêu chí và mức tin cậy. Sửa điểm, viết nhận xét cho sinh viên, rồi **Duyệt bài này**; app mở bài chờ duyệt tiếp theo.
- Câu có nhãn **Cần chấm tay** (AI không chắc, chữ khó đọc, hoặc AI tắt) phải tự cho điểm trước khi duyệt.
- **Duyệt bài chắc chắn** duyệt một lần các bài mà mọi câu đều được AI chấm với độ tin cậy cao. Nên mở xem ngẫu nhiên vài bài trước khi dùng.
- Duyệt hết bài và xử lý hết trang chờ thì bấm **Công bố điểm**. Điểm vào bảng điểm lớp theo thang 10, sinh viên xem được điểm và nhận xét (không thấy mức tin cậy của AI). Sau khi công bố không sửa điểm được nữa.

Trên web có cùng các chức năng với màn hình rộng hơn: bài tự luận → **Bài làm và duyệt**.

## 7. Dữ liệu và quyền riêng tư

- Ảnh phiếu có MSSV và chữ viết của sinh viên: lưu ở kho riêng tư của trường, chỉ bạn xem được; tự xoá 30 ngày sau khi công bố, điểm giữ nguyên.
- Với bài tự luận, chỉ ảnh **vùng trả lời** từng câu (không có họ tên, MSSV) được gửi tới dịch vụ AI để chép chữ và gợi ý điểm. Muốn chấm tay toàn bộ, tắt "Dùng AI gợi ý điểm" trong bài trên web.
- Ảnh trên điện thoại xoá ngay sau khi gửi xong.

## 8. Khi gặp sự cố

| Hiện tượng                  | Cách xử lý                                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| "Không thấy đủ bốn mốc góc" | Chụp lại cho cả tờ phiếu nằm trong khung, không che góc, đủ sáng; phiếu in thu nhỏ thì in lại đúng 100%. |
| Ảnh chờ tải mãi không gửi   | Kiểm tra mạng; mở lại app. Không xoá app khi còn ảnh chờ.                                                |
| Không đăng nhập được        | Kiểm tra tài khoản là giảng viên trong tổ chức; đặt lại mật khẩu trên web.                               |
| Không thấy bài trong app    | Bài phải được chốt đề trên web; kéo xuống để tải lại danh sách.                                          |
| App tự thoát                | Mở lại; lỗi được ghi tự động (không kèm dữ liệu sinh viên). Báo nhóm kèm giờ xảy ra.                     |

Báo lỗi cho nhóm Classail kèm **dòng phiên bản** ở cuối màn "Lớp của tôi" (ví dụ `1.0.0 · preview · bản cập nhật 3f2a9c1d`) và ảnh chụp màn hình nếu có (che MSSV, họ tên sinh viên).
