**INTELLIGENT ASSESSMENT PLATFORM**

Nền tảng quiz giáo dục

# **ĐẶC TẢ YÊU CẦU** **NGHIỆP VỤ**

## *Business Requirements Document*

## *Bản phát hành 1.0*

Quiz trực tiếp và bài tự làm

Phiên bản 1.0  
Ngày 22 tháng 11 năm 2026

Nhóm thực hiện  Classail  
Giảng viên hướng dẫn  Trần Duy Hoàng

# **Mục lục**

Đặc tả nghiệp vụ cho bản phát hành v1.0 (25/12/2026) gồm hai chế độ tổ chức quiz, lớp học theo môn, kiểm tra giấy và app giảng viên chấm bài giấy; từ phiên bản tài liệu 1.0 có thêm công cụ lớp học và phòng thi cho bản v1.1 (mục 7.7).

1  Thông tin đề tài	3

2  Tổng quan tài liệu	4

3  Bối cảnh và cơ hội kinh doanh	5

4  Mục tiêu nghiệp vụ	6

5  Phạm vi và các bên liên quan	7

6  Hiện trạng và nghiệp vụ đề xuất	8

7  Danh mục yêu cầu nghiệp vụ	9

8  Quy tắc nghiệp vụ	14

9  Yêu cầu dữ liệu nghiệp vụ	17

10  Yêu cầu phi chức năng mức nghiệp vụ	18

11  Giả định ràng buộc và rủi ro	19

12  Chỉ số thành công và tiêu chí nghiệm thu	22

13  Sản phẩm bàn giao và định hướng tiếp theo	25

Mục 7 phân nhóm yêu cầu theo giáo viên, người học và khách. Mục 8 quy định cách chấm, quyền và vòng đời. Mục 11 ghi các mặc định đã review và chốt. Mục 12 dùng để nghiệm thu.

# **1** **Thông tin đề tài**

Đề tài đề xuất: Xây dựng nền tảng tạo và tổ chức quiz phục vụ học tập trực tiếp và tự làm.

| Thuộc tính | Nội dung |
| :---: | :---- |
| **Tên làm việc** | Intelligent Assessment Platform (IAP) |
| **Loại tài liệu** | Business Requirements Document (BRD) |
| **Phạm vi phiên bản** | MVP cho giáo viên, giảng viên và người học |
| **Phiên bản tài liệu** | 0.7 |
| **Ngày cập nhật** | 10/11/2026 |
| **Trạng thái** | Đã chốt Q01–Q13 (10/11/2026); dùng làm cơ sở xây dựng và nghiệm thu MVP |
| **Nhóm thực hiện** | Classail: Đinh Hoàng Nam (trưởng nhóm), Nguyễn Quốc Bảo, Nguyễn Trường Duy, Nguyễn Văn Hộp, \[họ tên thành viên thlam23\] |
| **Môn học hoặc đơn vị** | \[Điền theo đề tài thực tế\] |
| **Giảng viên hướng dẫn** | Trần Duy Hoàng |
| **Người duyệt phạm vi** | Đinh Hoàng Nam (chủ sản phẩm) |

## **Phạm vi sử dụng**

Tài liệu xác định bài toán, phạm vi, vai trò, yêu cầu và điều kiện nghiệm thu của MVP. Nhóm dùng BRD làm cơ sở xây dựng đặc tả chức năng cho từng lát cắt, thiết kế giao diện, lựa chọn giải pháp, cài đặt và kiểm thử.

MVP phải có cả quiz trực tiếp, bài tự làm, leaderboard, timer và lớp học/danh sách lớp. Khách được tham gia quiz trực tiếp; người làm bài tự làm phải có tài khoản. AI tạo câu hỏi nằm ngoài phiên bản này. Dự kiến triển khai trong repo mới; khả năng kế thừa code demo QForge sẽ được đánh giá riêng.

# **2** **Tổng quan tài liệu**

## **2.1 Mục đích tài liệu**

Chuẩn hóa cách hiểu về sản phẩm trước khi nhóm bắt đầu phát triển. Tài liệu mô tả kết quả người dùng cần đạt, các quy tắc bảo vệ tính đúng đắn của bài làm và tiêu chí có thể quan sát khi nghiệm thu. Chi tiết endpoint, bảng cơ sở dữ liệu và công nghệ được xác định trong bước thiết kế tiếp theo.

## **2.2 Đối tượng sử dụng tài liệu**

Chủ sản phẩm dùng để review phạm vi và ưu tiên. Nhóm phát triển và thiết kế dùng để chia việc và phác thảo luồng. Người kiểm thử dùng mã yêu cầu để xây dựng kịch bản nghiệm thu. Giáo viên thí điểm, giảng viên hướng dẫn hoặc người đánh giá dùng để đối chiếu sản phẩm bàn giao với mục tiêu.

## **2.3 Định nghĩa ngắn**

| Thuật ngữ | Định nghĩa |
| :---: | :---- |
| **Quiz** | Bộ câu hỏi và đáp án dùng lại cho nhiều hoạt động học tập. |
| **Phiên trực tiếp** | Một lần tổ chức quiz cùng thời điểm: giáo viên mở, theo dõi và kết thúc phiên; câu hỏi chuyển do giáo viên bấm hoặc tự động theo từng người tham gia tùy chế độ đã chọn (BR-LIV-03). |
| **Bài được giao** | Một hoạt động mà người học làm theo tiến độ riêng; không cần giáo viên cùng online. |
| **Người tham gia** | Danh tính live gắn với tài khoản hoặc là khách. |
| **Lớp và danh sách lớp** | Nhóm loại Lớp học (mục 7.12): người học có tài khoản, do Chủ nhóm và Admin quản lý. Trong BRD, "lớp" là nhóm loại này và "chủ lớp" là Chủ nhóm. Mỗi hoạt động giữ danh sách được giao riêng; bài còn mở nhận thêm người vào sau (RB-146). |
| **Lượt làm** | Một lần làm bài cá nhân trong một hoạt động cụ thể. |
| **Câu trả lời** | Lựa chọn của người học, khác với đáp án đúng dùng để chấm. |
| **Kết quả và báo cáo** | Kết quả mô tả một lượt làm; báo cáo tổng hợp toàn bộ hoạt động. |
| **Tổ chức** | Trường hoặc đơn vị đăng ký gói Enterprise; có ít nhất một quản trị viên. Từ 23/12/2026 phần tổ chức để phát triển sau (mục 7.6); không chức năng nào khác được phụ thuộc vào nó. |
| **Gói cá nhân** | Miễn phí hoặc Cá nhân Pro, gắn với tài khoản người tạo lớp; quyết định tính năng và hạn mức của các lớp người đó tạo (RB-125, RB-134). |
| **Quiz công khai** | Quiz đã xuất bản mà chủ sở hữu bật Công khai: hiện ở mục Thư viện của trang Quiz để mọi người xem, tự chơi hoặc mở phòng live chơi cùng bạn bè (BR-42); tài khoản soạn quiz khác nhân bản được (RB-45). |
| **Cộng đồng** | Trang liệt kê các nhóm để tìm, tham gia hoặc xin vào, mở từ tab ở đầu trang, khách xem được (RB-145). Trước 25/12/2026 trang này liệt kê quiz công khai. |
| **Nhóm** | Nơi một chủ và các thành viên học cùng nhau: bảng tin, bài giao, live, điểm. Loại nhóm chọn lúc tạo quyết định nhóm có chức năng gì; hiện chỉ có loại Lớp học (RB-127). |
| **Vai trò trong nhóm** | Chủ nhóm, Admin hoặc Thành viên, tính riêng ở từng nhóm; một tài khoản là Chủ nhóm ở nhóm này và Thành viên ở nhóm khác (RB-142). |
| **Thư viện** | Mục trong trang Quiz liệt kê quiz công khai để tự chơi, mở phòng chơi cùng bạn bè hoặc nhân bản. |
| **Tự chơi** | Chơi một mình một quiz công khai, không giới hạn thời gian, đáp án hiện sau mỗi câu; không phải hoạt động, không tạo lượt làm hay báo cáo. |
| **Tài khoản quản trị tổ chức** | Tài khoản riêng chỉ dùng cổng quản trị của tổ chức (thành viên, lời mời, vai trò); không soạn quiz, không dạy, không làm bài (RB-43). Mọi tài khoản khác là **tài khoản thường**. |
| **Thành viên tổ chức** | Tài khoản đã chấp nhận lời mời vào một tổ chức, kèm vai trò trong tổ chức đó (Quản trị, Giảng viên, Người học). Vai trò Quản trị chỉ gán cho tài khoản quản trị tổ chức. |
| **Quản trị nền tảng** | Vai trò của đội vận hành Classail, không thuộc tổ chức nào: duyệt quiz công khai bị AI nghi ngờ, xử lý báo cáo vi phạm, ẩn hoặc bỏ ẩn quiz công khai (RB-98). Khác tài khoản quản trị tổ chức. |
| **Lời mời** | Yêu cầu do quản trị viên gửi tới một email để tham gia tổ chức; có hạn và có thể từ chối. |

Mã BR chỉ yêu cầu nghiệp vụ; RB chỉ quy tắc; DR chỉ dữ liệu; NFR chỉ chất lượng; AC chỉ nghiệm thu. Các mã trong BRD thuộc hệ đánh số riêng, không thay thế mã US trong PRD.

## **2.4 Thay đổi so với phiên bản 0.9**

| Mục | Thay đổi (22/11/2026, chủ sản phẩm quyết định) |
| :---: | :---- |
| Phạm vi | Thêm nhóm **công cụ lớp học và phòng thi** cho bản v1.1 (từ 28/12/2026), không đổi phạm vi v1.0: hai trò chơi trình chiếu trong lớp, sơ đồ phòng thi và xếp chỗ, coi thi, đồng hồ phòng thi, chọn người và chia nhóm (mục 5.4, 7.7). |
| Trò chơi | **Ô chữ từ khoá** và **Lật tranh**: giảng viên soạn câu hỏi, chiếu bảng trò chơi lên màn hình, lớp trả lời theo đội, giảng viên mở hàng hay ô (BR-18, BR-TEA-16, BR-TEA-17, RB-83 đến RB-86). Đợt sau: sinh viên chơi bằng PIN như live (BR-TEA-18, đặc tả khi đưa vào sprint). |
| Phòng thi | Sơ đồ phòng tuỳ biến theo cấu trúc từng phòng; xếp sinh viên của lớp vào chỗ theo nhiều cách; gán mã đề để người ngồi cạnh không trùng đề; điểm danh, ghi vi phạm, xuất danh sách ký tên và biên bản; đối chiếu người có mặt với phiếu đã quét (BR-19, BR-TEA-19 đến BR-TEA-21, RB-87 đến RB-92). |
| Công cụ trên lớp | Đồng hồ phòng thi trình chiếu; chọn ngẫu nhiên sinh viên trả lời và chia nhóm ngẫu nhiên (BR-TEA-22, BR-TEA-23, RB-93, RB-94). |
| Cần chốt | Điểm mặc định của trò chơi theo đội (RB-86); số đội tối đa; mẫu biên bản phòng thi theo quy chế của trường (RB-91). |
| Mã mới | BR-18, BR-19, BR-TEA-16 đến BR-TEA-23, RB-83 đến RB-94, DR-23 đến DR-26, NFR-16, AC-29 đến AC-34, RISK-13. Mọi mã khác giữ nguyên nghĩa. |
| Email (bổ sung 22/11) | Email do **Supabase Auth** gửi, API không gửi email riêng (bỏ SMTP của API). Kích hoạt tài khoản do giảng viên nhập dùng mẫu "Mời người dùng" của Supabase; người đã có tài khoản (lời mời tổ chức, được thêm vào lớp) nhận thông báo trong ứng dụng (RB-56, RB-57, RB-95). |
| Bảng điểm (bổ sung 22/11) | Sinh viên đã rời lớp mà có điểm vẫn giữ dòng, ghi nhãn "Đã rời lớp" (RB-60, quyết định G9). |
| Ngôn ngữ và giao diện (bổ sung 22/11) | Web chuyển được tiếng Việt và tiếng Anh; chọn Sáng, Tối hoặc Theo máy cho khu làm việc, màn live luôn là Sân khấu (BR-20, RB-96, RB-97). App giảng viên đổi ngôn ngữ ở bản sau. |
| Nội dung công khai (bổ sung 22/11) | Quiz công khai do **quản trị nền tảng** quản lý, khác quản trị tổ chức (quản trị tổ chức chỉ quản lý trong tổ chức của mình, không nhận báo cáo vi phạm; quyết định Q15). AI kiểm tra nội dung trước khi công khai; nghi ngờ thì chờ quản trị nền tảng duyệt (BR-15, BR-21, RB-67, RB-68, RB-98, RB-99). |
| Hoãn (bổ sung 22/11) | RB-72 (app tự chụp khi thấy đủ bốn mốc góc) chưa làm ở v1.0; app thuộc v1.1. |
| Mã mới (bổ sung 22/11) | BR-20, BR-21, RB-95 đến RB-99, DR-27, DR-28, AC-35 đến AC-38, RISK-14. RB-56, RB-57, RB-60, RB-67, RB-68, RB-80 sửa nội dung như trên. |
| Tải (bổ sung 23/11) | Hệ thống phục vụ 1000 người cùng lúc; mỗi phòng live tối đa 120 người (NFR-17, RB-100, AC-39). Kiến trúc: Redis (Render Key Value) cho Socket.IO adapter, cache phiên live và bộ đếm giới hạn tần suất (ADR-0008). |
| Quiz công khai (bổ sung 02/12) | Thêm vào phạm vi v1.0: **ảnh bìa quiz** do chủ quiz tải lên, hiện ở thư viện, trang chủ, trang Khám phá và trang tự chơi (BR-22, RB-101); **đánh giá sao quiz công khai** từ 1 đến 5 sao của tài khoản đã tự chơi hết quiz, thẻ quiz hiện trung bình và số lượt (BR-23, RB-102). Bình luận, gắn thẻ, theo dõi tác giả vẫn ngoài phạm vi (mục 5.2). Sửa BR-GST-06, DR-02. |
| Lượt chơi theo tài khoản (bổ sung 02/12, chủ dự án chốt) | Tài khoản đang đăng nhập khi chơi hết một quiz công khai được ghi nhận "đã chơi xong" (mỗi tài khoản một bản ghi cho mỗi quiz, giữ lần chơi xong gần nhất); đây là điều kiện đánh giá sao (RB-102, DR-30). Khách vẫn chỉ tăng số lượt chơi (RB-45). |
| Mã mới (bổ sung 02/12) | BR-22, BR-23, RB-101, RB-102, DR-29, DR-30, AC-40, AC-41. |
| Kiểm duyệt (bổ sung 03/12, chủ dự án chốt) | Lịch sử kiểm duyệt của quiz ghi cả thao tác ẩn, bỏ ẩn của quản trị nền tảng kèm người làm, thời điểm và lý do ẩn. RB-68, DR-28 sửa nội dung. |
| Góp ý người dùng (bổ sung 02/12, chủ dự án chốt) | Thêm vào phạm vi v1.0: **giải thích đáp án** cho từng câu, người học thấy sau khi công bố kết quả (BR-24, RB-103); **thêm đáp án chấp nhận cho câu điền** của một hoạt động đã giao rồi chấm lại, chỉ thêm nên điểm chỉ tăng, người có điểm tăng được báo (BR-25, RB-104); **sửa bài đã giao**: đổi tên, mở lại bài đã đóng (BR-26, RB-105); **cảnh báo khi bật Công khai** quiz đang dùng cho hoạt động đang mở, chỉ cảnh báo, không ẩn đáp án ở trang tự chơi (RB-45); **thêm một sinh viên vào lớp** không cần tệp (BR-27, RB-106). Nhập, xuất giải thích qua tệp câu hỏi: làm sau (cột tệp mẫu giữ nguyên, RB-61). |
| Chờ chốt (bổ sung 02/12) | Sửa **số lượt làm tối đa** của bài đã giao chưa đưa vào v1.0: bài tự làm vẫn một lượt mỗi tài khoản (RB-11, Q02) và thi lại ngoài phạm vi (mục 5.2). Muốn cho nhiều lượt cần chốt thêm lượt nào tính điểm, báo cáo và bảng điểm hiển thị thế nào. |
| Mã mới (bổ sung 02/12, góp ý người dùng) | BR-24 đến BR-27, RB-103 đến RB-106, AC-42 đến AC-46. Sửa nội dung: BR-TEA-03, BR-TEA-07, BR-TEA-12, RB-04, RB-12, RB-16, RB-45, RB-69, DR-02, DR-03. |
| Lớp (bổ sung 03/12, chủ dự án chốt) | Giảng viên đổi tên lớp trên giao diện và mở lại lớp đã lưu trữ; mở lại khôi phục khả năng nhận thành viên và hoạt động mới, có ghi nhật ký. BR-CLS-01, RB-24, RB-69 sửa nội dung như trên. |
| Tổ chức (bổ sung 03/12, chủ dự án chốt) | Tên tổ chức không trùng tên tổ chức đã có, so không phân biệt hoa thường và khoảng trắng thừa; áp dụng khi đăng ký và khi đổi tên (sửa BR-ORG-01). Tổ chức trùng tên đã tạo trước đó giữ nguyên. |
| Phạm vi (bổ sung 05/12, chốt với giảng viên hướng dẫn) | **AI kiểm duyệt quiz công khai** trở lại v1.0 (đảo quyết định 29/11/2026), mô hình không bắt buộc Gemini, chọn theo độ chính xác tiếng Việt, chi phí và điều khoản dữ liệu (RB-99, ADR-0010). **App giảng viên, bài kiểm tra giấy và AI gợi ý điểm tự luận** làm sau release v1.0 (mục 5.4); các mã BR-13, BR-16, BR-17 giữ nguyên nội dung nhưng không nghiệm thu ở v1.0. |
| Chống gian lận (bổ sung 05/12) | Giảng viên bật từng biện pháp khi giao bài tự làm: ghi nhận rời trang, yêu cầu toàn màn hình, chặn sao chép, làm mờ đề, hình mờ, tự chốt khi vượt số lần vi phạm; máy chủ đếm và quyết định. Trình duyệt không chặn được mọi cách chụp màn hình: v1.0 phát hiện, làm mờ và truy vết (BR-28, RB-107, RB-108). |
| Thời gian làm bài và điểm tốc độ (bổ sung 05/12) | Sửa quy tắc đã chốt từ MVP: bài tự làm được đặt **giới hạn thời gian** có đếm ngược, máy chủ tự chốt khi hết giờ (BR-29, RB-109; sửa RB-12, Q06); live có công tắc **điểm theo tốc độ**, mặc định tắt, câu đúng được từ 50 đến 100 điểm theo thời gian trả lời; bảng điểm lớp và độ chính xác vẫn theo số câu đúng (BR-30, RB-110; sửa RB-08, RB-17, RB-27, RB-28, Q12). Bỏ "timer bài tự làm, điểm tốc độ" khỏi mục 5.2. |
| Giải đấu và cổng quản trị (bổ sung 05/12) | Làm trên nhánh riêng, merge khi kiểm thử xong, không chặn phát hành v1.0: **giải đấu nhiều vòng** trong một tổ chức hoặc lớp (phạm vi sửa 13/12), mỗi vòng là một phiên live hoặc bài tự làm, điểm cộng dồn, tuỳ chọn giữ top N (BR-31, RB-111 đến RB-113); **cổng quản trị nền tảng là trang web riêng** cho đội vận hành Classail; quản trị tổ chức vẫn ở trang chính (BR-32, RB-114, ADR-0009). Tích hợp Moodle qua LTI 1.3 chỉ là báo cáo khả thi và bản thử, chưa vào phạm vi. |
| Mã mới (bổ sung 05/12) | BR-28 đến BR-32, RB-107 đến RB-114, DR-31, DR-32, AC-47 đến AC-51, RISK-15, RISK-16, Q16. Sửa nội dung: mục 5.1, 5.2, 5.4, 7.5, RB-08, RB-12, RB-15, RB-17, RB-27, RB-28, RB-30, RB-69, CON-02, Q06, Q12. |
| Quản trị hệ thống (bổ sung 07/12, chủ dự án chốt) | Thêm vào v1.0 app quản trị hệ thống cho đội vận hành (mục 7.8): tổng quan, quản lý tổ chức (tạm khoá), gói dịch vụ và hạn mức (danh mục gói quản lý trong app, ghi tay thanh toán, hết hạn có 7 ngày ân hạn rồi chỉ đọc), quản lý tài khoản (khoá), chi phí AI, thông báo hệ thống. Mã mới: BR-33 đến BR-38, RB-115 đến RB-121, DR-33 đến DR-35, AC-52 đến AC-57. Sửa nội dung RB-98. |
| Ngôn ngữ (bổ sung 08/12, chủ dự án chốt) | Ngôn ngữ mặc định theo trình duyệt (tiếng Việt hoặc tiếng Anh; ngôn ngữ khác hiện tiếng Anh), giao diện mặc định Theo máy như cũ. Bỏ nút đổi ngôn ngữ, giao diện ở đầu trang và chân trang công khai, trang đăng nhập quản trị; người đã đăng nhập đổi trong Cài đặt. Tự đăng ký thì tài khoản nhận ngôn ngữ đang hiển thị. RB-96, BR-20 sửa nội dung. |
| Không gian cá nhân (bổ sung 08/12, chủ dự án chốt) | Thêm vào v1.1 không gian cá nhân cho giảng viên độc lập và nhóm học (mục 7.9): tài khoản thường tạo lớp không cần tổ chức, gói Cá nhân miễn phí và Cá nhân Pro, kiểu hiển thị Nhóm học. Mã mới: BR-39 đến BR-41, RB-122 đến RB-127, DR-36, AC-59 đến AC-62, RISK-17. Sửa nội dung: mục 5.4, 7.6, RB-46, RB-117. Phạm vi v1.0 không đổi. |
| Đúng sai từng câu trong live (bổ sung 09/12, chủ dự án chốt) | Live chế độ giáo viên chuyển câu: khi câu khoá, máy người học thấy mình đúng hay sai và đáp án đúng của câu đó; câu không chấm điểm chỉ báo "đã ghi nhận"; không báo điểm hay hạng giữa chừng. Chế độ tự động (RB-39) và giải thích đáp án (RB-103, chỉ sau khi phiên kết thúc) giữ nguyên. Mã mới: AC-58. Sửa nội dung RB-16, RB-39. |
| Chơi quiz công khai cùng bạn bè (bổ sung 13/12, chủ dự án chốt) | Thẻ quiz công khai có nút **Chơi** (chính) và **Tự chơi** (phụ). Đã đăng nhập bấm Chơi thì mở ngay một phòng live bằng PIN từ quiz đó, người bấm làm chủ phòng, vào thẳng sảnh chờ; chủ phòng chơi cùng được bằng nút "Tham gia trên thiết bị này". Chưa đăng nhập thì popup nhắc đăng nhập, có lựa chọn "Tiếp tục với tư cách khách" để tự chơi một mình; khách không mở phòng (BR-01). Sảnh chờ của mọi phiên live có cột cài đặt: cách chuyển câu, thời gian mỗi câu, điểm tốc độ sửa được khi phòng còn CHỜ; hiện nhân vật, ẩn bảng xếp hạng, âm thanh như cũ. Chế độ đội, tắt tiếng máy người chơi, chỉ tên an toàn chưa làm ở v1.0. Làm trong Sprint 2 (mục 7.10). |
| Mã mới (bổ sung 13/12) | BR-42, BR-43, RB-128 đến RB-132, AC-63 đến AC-67, Q17, RISK-18. Sửa nội dung: định nghĩa Quiz công khai, mục 5.1, 6.3, BR-GST-06, BR-TEA-05, RB-25, RB-37, RB-45, RB-70, RB-110. |
| Giải đấu trong tổ chức, lớp (bổ sung 13/12, chủ dự án chốt) | Giải đấu không có bản công khai cho mọi người: mỗi giải thuộc một tổ chức hoặc một lớp trong tổ chức, chỉ thành viên của phạm vi đó vào được, bằng nút Vào giải trong danh sách giải hoặc bằng mã giải. Chỉ người quản lý phạm vi tạo giải: quản trị tổ chức tạo giải cấp tổ chức và chọn giảng viên của tổ chức làm người dẫn giải (tài khoản quản trị không soạn quiz, không mở live); giảng viên phụ trách lớp tạo và dẫn giải cấp lớp. "Tổ chức tự phát" là Nhóm học của không gian cá nhân (v1.1, mục 7.9), dùng như lớp. Thể thức không đổi: chơi cá nhân, vòng live hoặc bài tự làm, cộng dồn, tuỳ chọn top N. Vẫn làm trên nhánh riêng, web ẩn sau cờ tới khi kiểm thử xong. Mã mới: Q18. Sửa nội dung: BR-31, RB-43, RB-111, RB-112, RB-113, DR-32, AC-50. |
| Đăng nhập xã hội (bổ sung 14/12, theo phạm vi SCRUM-291 đã chốt 09/12) | V1.0 chỉ tích hợp đăng ký/đăng nhập Google và Microsoft qua Supabase Auth; nối email đã xác minh với tài khoản có sẵn; xác minh OAuth kích hoạt sinh viên do giảng viên nhập nhưng không chấp nhận thay lời mời tổ chức; tài khoản ORG_ADMIN chỉ dùng email/mật khẩu. Tên miền và quiz phạm vi tổ chức tiếp tục ở v1.1. Thêm BR-TEA-24, RB-133, AC-68; sửa BR-TEA-01, RB-57, Q04. |
| Quyền theo gói, không theo vai trò tổ chức (bổ sung 23/12, chủ dự án chốt) | Mọi tài khoản thường đều tạo được lớp (hoặc nhóm học) với gói **Miễn phí** có giới hạn; gói **Cá nhân Pro** mở đủ tính năng dạy học. "Giảng viên" không còn là vai trò phải được tổ chức cấp. **Tích hợp LMS (LTI 1.3)** thuộc gói Cá nhân Pro: người dùng tự khai báo LMS và dùng được ngay, không cần tổ chức hay đội vận hành duyệt. Phần tổ chức (đăng ký, mời thành viên, quản trị tổ chức, giải đấu cấp tổ chức) để phát triển sau, ẩn trên web, và mọi chức năng khác không được phụ thuộc vào vai trò trong tổ chức. Mã mới: BR-44, RB-134 đến RB-138, DR-37, AC-69 đến AC-73, Q19, RISK-19. Sửa nghĩa: BR-01, BR-09, BR-31, BR-39, BR-40, BR-41, BR-TEA-01, BR-TEA-07, RB-21, RB-46, RB-54, RB-56, RB-71, RB-48, RB-83, RB-87, RB-106, RB-111, RB-122 đến RB-127, DR-16, DR-36, AC-11, AC-46, AC-59 đến AC-62, Q04, Q09, Q18. Tới khi các task của E17 merge, bản đang chạy vẫn theo RB-46 cũ (cần vai trò trong tổ chức). |
| Chủ đề Phòng Live (bổ sung 24/12, chủ dự án chốt) | Thêm vào v1.1 bộ 19 chủ đề cho Phòng Live theo bốn mùa, ngày lễ Việt Nam và quốc tế, cùng nhóm dùng quanh năm; mỗi chủ đề có bộ màu và icon nền riêng. Chủ phòng chọn ở sảnh chờ, mặc định tự động theo ngày (mục 7.11). Mã mới: BR-45, RB-139 đến RB-141, AC-74 đến AC-76, Q20. Sửa nội dung: mục 5.4, BR-43, RB-97, RB-132, DR-03. Phạm vi v1.0 không đổi; tới khi các task của mục 7.11 merge, Phòng Live chỉ có giao diện Biển đêm. |
| Một giao diện cho tài khoản thường (bổ sung 24/12, chủ dự án chốt) | Tài khoản thường vừa dạy vừa học được nên không còn hai giao diện Giảng viên, Người học để chọn; làm theo ba bước. Bước 1 (trước buổi demo 26/12): đầu trang của trang chủ và các trang công khai có tab Trang chủ, Cộng đồng và một nút Vào làm việc thay cho hai nút Giảng viên, Người học; trang Khám phá đổi tên thành Cộng đồng, địa chỉ `/explore` giữ nguyên. Bước 2: đầu trang có năm mục (Trang chủ, Cộng đồng, Lớp học, Quiz của tôi, Hoạt động), Trang chủ và Lớp học gộp phần dạy với phần học. Bước 3: gộp Hoạt động với Lịch sử, bỏ thanh bên và phần chuyển giao diện. Khu quản trị tổ chức vẫn riêng (RB-43). Bình luận, theo dõi tác giả ở Cộng đồng vẫn ngoài phạm vi. Sửa nội dung: định nghĩa Quiz công khai, Cộng đồng, BR-GST-06, RB-45, RB-46. |
| Nhóm (bổ sung 25/12, chủ dự án chốt) | Lớp học thành **nhóm** có vai trò riêng ở từng nhóm: Chủ nhóm, Admin, Thành viên; một trang nhóm cho mọi vai trò (mục 7.12). Loại nhóm chọn lúc tạo và không đổi được, hiện chỉ mở loại Lớp học. Nhóm Công khai vào được ngay, nhóm Riêng tư phải được duyệt hoặc có mã. Trang Cộng đồng liệt kê nhóm; quiz công khai chuyển vào trang Quiz, mục Thư viện. Nhóm có bảng tin do Chủ nhóm và Admin viết. Người vào sau làm được bài còn mở. Thay bước 2 và 3 của dòng "Một giao diện" ở trên: năm mục trên đầu trang là Trang chủ, Cộng đồng, Nhóm, Quiz, Hoạt động. Mã mới: BR-46 đến BR-49, RB-142 đến RB-149, DR-38 đến DR-40, AC-77 đến AC-84, Q21, RISK-20. Sửa nội dung: định nghĩa Lớp, Quiz công khai, Cộng đồng, mục 5.4, 7.9, 6.3, 12, BR-15, BR-22, BR-39, BR-41, BR-42, BR-CLS-03, BR-GST-06, RB-19, RB-21, RB-22, RB-23, RB-45, RB-46, RB-67, RB-68, RB-69, RB-98, RB-99, RB-105, RB-106, RB-123 đến RB-127, RB-134, DR-10, DR-36, AC-62, RISK-09. Phạm vi v1.0 không đổi. |
| Nền mẫu ảnh bìa quiz (bổ sung 26/12, chủ dự án duyệt) | Chủ quiz chưa có ảnh riêng chọn được một trong 10 nền mẫu làm ảnh bìa; nền đã chọn lưu như ảnh tự tải nên không đổi API hay dữ liệu. Sửa BR-22, RB-101. |
| Ảnh đại diện tài khoản (bổ sung 27/12, chủ dự án yêu cầu 26/12) | Tài khoản có ảnh đại diện thay cho chữ cái đầu của tên: ảnh Google hoặc Microsoft lấy khi đăng nhập, ảnh có sẵn của Classail, hoặc ảnh tự tải lên. Quiz chỉ hiện tên tác giả, không kèm ảnh (28/12). Mức "nên có": không xong trước 09/01/2027 thì chuyển sang sau v1.0. Phòng live không đổi, người chơi vẫn dùng nhân vật. Chính sách quyền riêng tư thêm phần ảnh đại diện và lên phiên bản 1.1, mọi người dùng đồng ý lại một lần (RB-62). Mã mới: BR-50, RB-150, RB-151, DR-41, AC-85, AC-86. Sửa RB-35, RB-45, RB-64, RB-66. |
| Quét phiếu trên web (bổ sung 28/12, chủ dự án chốt) | Giảng viên quét phiếu trắc nghiệm ngay trên web, không cần cài app: chụp liên tục bằng camera của trình duyệt, tải nhiều ảnh hoặc PDF, xem lại phiếu chờ. App giảng viên để sau, cho các tính năng nâng cao. Bài kiểm tra giấy vẫn ẩn sau cờ tới khi chủ dự án bật; bài tự luận trên web làm ở đợt sau. Sửa nội dung: BR-13, BR-16, RB-71 đến RB-74, NFR-13, AC-26, mục 5.4. |
| Địa chỉ trang tự chơi theo tên quiz (bổ sung 28/12, chủ dự án yêu cầu) | Link trang tự chơi dùng tên quiz thay cho mã dài, ví dụ `/practice/cay-avl-va-cay-do-den`. Link dạng mã đã gửi trước đó vẫn mở được. Mã mới: RB-152, AC-87. Sửa nội dung: BR-GST-06, DR-02. |
| Hạn nộp và ảnh trong câu hỏi (bổ sung 30/12, chủ dự án duyệt) | Hai mục của lộ trình v1.1 kéo vào v1.0. **Hạn nộp:** bài tự làm có hạn nộp tuỳ chọn, tới hạn thì tự đóng và công bố kết quả; sửa được khi bài đang mở. **Ảnh trong câu hỏi:** mỗi câu có một ảnh, câu Một đáp án và Nhiều đáp án có thêm ảnh ở từng lựa chọn. Mã mới: BR-51, BR-52, RB-153 đến RB-157, DR-42, AC-88 đến AC-91. Sửa nội dung: mục 5.2, 5.4, 7.12, RB-12, RB-15, RB-105, RB-109, DR-02. |
| Bốn trường hợp biên của Nhóm (bổ sung 31/12, chủ dự án chốt) | **Chuyển sang Công khai:** người ngoài chỉ thấy mục bảng tin có từ lúc chuyển, thành viên được báo. **Người từng bị loại dùng mã hoặc link:** phải chờ duyệt, không vào ngay như trước. **Lưu trữ nhóm còn người chờ duyệt:** mọi yêu cầu tự đóng, người xin được báo. **Chuyển Chủ nhóm:** mời người khác nhận và chờ họ đồng ý, làm sau v1.0. Mã mới: RB-158, RB-159, AC-92 đến AC-94. Sửa nội dung: mục 5.4, 7.12, RB-21, RB-24, RB-124, RB-142, RB-144, RB-145, DR-10, DR-38, DR-39, Q21. |

## **2.5 Thay đổi ở phiên bản 0.9 (so với 0.8)**

| Mục | Thay đổi (21/11/2026, chủ sản phẩm quyết định, SCRUM-162) |
| :---: | :---- |
| Phạm vi | App giảng viên chấm bài giấy, phiếu tự luận viết tay và chấm tự luận bằng AI chuyển từ lộ trình vào bản phát hành v1.0 (chủ sản phẩm kéo Epic E13 lên Sprint 1). Mục 5.1, 5.2, 5.4 sửa theo. |
| App giảng viên | App di động (iOS, Android) chỉ cho giảng viên: quét phiếu trắc nghiệm hàng loạt, hàng đợi khi mất mạng, xem lại phiếu, chụp phiếu tự luận, duyệt điểm (BR-16, RB-71 đến RB-74, NFR-13, AC-26). |
| Tự luận và AI | Bài kiểm tra tự luận trên giấy: câu, điểm tối đa, đáp án mẫu, rubric; phiếu tự luận có QR và khung từng câu; AI chép chữ viết tay và gợi ý điểm theo rubric, giảng viên duyệt rồi mới công bố (BR-17, BR-TEA-15, RB-75 đến RB-82, DR-20 đến DR-22, NFR-14, NFR-15, AC-27, AC-28). |
| Ảnh phiếu | RB-53 sửa: vùng câu trả lời tự luận được gửi tới nhà cung cấp AI theo RB-80; chốt thời hạn giữ ảnh 30 ngày sau khi công bố. |
| Đã chốt | RB-51: bảng điểm lớp dùng thang 10 (làm tròn hai chữ số). RB-53: xoá ảnh phiếu 30 ngày sau khi công bố, giữ kết quả. |
| Cần chốt | Nhà cung cấp và mô hình AI (F29 thử 2 đến 3 mô hình, ghi ADR); hạn mức chi phí AI mỗi bài và mỗi tháng (RB-81, mặc định trong `AI_GRADING_LIMITS` khi có hợp đồng); ngưỡng độ tin cậy để đánh dấu chấm tay (RB-79, mặc định 0,7); ngưỡng chất lượng NFR-15. |
| Mã mới | BR-16, BR-17, BR-TEA-15, RB-71 đến RB-82, DR-20 đến DR-22, NFR-13 đến NFR-15, AC-26 đến AC-28, RISK-10 đến RISK-12. Sửa nghĩa: RB-51, RB-53 (đã chốt mục cần chốt), BR-13 (thêm tự luận). Mọi mã khác giữ nguyên nghĩa. |

## **2.6 Thay đổi ở phiên bản 0.8 (so với 0.7)**

| Mục | Thay đổi (21/11/2026, chủ sản phẩm quyết định, SCRUM-171) |
| :---: | :---- |
| Phạm vi | Từ MVP sang bản phát hành v1.0 ngày 25/12/2026 cho giảng viên và sinh viên dùng thật. Giữ toàn bộ yêu cầu của v0.7; viết lại mục 5.1, 5.2, thêm mục 5.4 Lộ trình sau v1.0. |
| Quyền dữ liệu cá nhân | Điều khoản sử dụng và chính sách quyền riêng tư có phiên bản, đồng ý trước khi dùng; tự xoá tài khoản; tải dữ liệu của tôi (BR-14, RB-62 đến RB-66, DR-17, NFR-12, AC-23). |
| Nội dung công khai | Báo cáo quiz công khai vi phạm, ẩn quiz khỏi trang chủ (BR-15, RB-67, RB-68, DR-18, AC-24). |
| Vận hành | Nhật ký thao tác quan trọng lên ưu tiên Cao (NFR-07, RB-69, DR-19); giới hạn tần suất và CAPTCHA (NFR-10, RB-70); theo dõi lỗi và cảnh báo (NFR-11); AC-25. |
| Lộ trình | App giảng viên chấm bài giấy và tự luận viết tay chấm bằng AI, hình ảnh trong câu hỏi, hạn nộp tự động chuyển sang v1.1 (mục 5.4); chưa có mã BR, thêm khi đặc tả. |
| Cần chốt | Giữ hay xoá MSSV trong danh sách lớp khi sinh viên xoá tài khoản (RB-64, cần hỏi nhà trường); thời hạn giữ nhật ký thao tác (RB-69, mặc định 12 tháng); ngưỡng giới hạn tần suất (RB-70, mặc định ghi ở `RATE_LIMITS` trong `@classail/contracts`). Code dựng theo mặc định đề xuất. |
| Mã mới | BR-14, BR-15, RB-62 đến RB-70, DR-17 đến DR-19, NFR-10 đến NFR-12, AC-23 đến AC-25. Sửa nghĩa: DR-08 (chi tiết nhật ký ở DR-19), NFR-07 (ưu tiên Cao). Mọi mã khác giữ nguyên nghĩa. |

## **2.7 Thay đổi ở phiên bản 0.7 (so với 0.6)**

| Mục | Thay đổi (21/11/2026, chủ sản phẩm quyết định, SCRUM-152) |
| :---: | :---- |
| Dạng câu hỏi | Ngoài trắc nghiệm một đáp án, quiz có thêm nhiều đáp án, Đúng/Sai, điền đáp án, sắp xếp thứ tự, ghép cặp, khảo sát, trả lời mở (BR-02, BR-TEA-03, RB-02, RB-02a đến RB-02h, RB-17a, DR-02, DR-06). Câu đã có giữ nguyên là trắc nghiệm một đáp án; hoạt động đã mở không đổi (RB-04). |
| Kiểm tra giấy | Giảng viên tạo bài kiểm tra trên giấy từ quiz, in đề theo mã đề và phiếu tô, quét ảnh phiếu để chấm, xem lại phiếu chưa chắc chắn và công bố điểm vào bảng điểm lớp (BR-13, BR-TEA-10, RB-47 đến RB-53, DR-13 đến DR-15, AC-19, AC-20). OMR bỏ khỏi mục ngoài phạm vi (5.2). |
| Môn học và lớp theo học kỳ | Giảng viên quản lý môn học (mã môn CSC…), lớp thuộc môn và học kỳ, kho quiz theo môn (BR-TEA-11, RB-54, RB-55, DR-16, DR-09 sửa). SCRUM-143. |
| Danh sách lớp do giảng viên nhập | Giảng viên nhập sinh viên từ file; sinh viên chưa có tài khoản được tạo tài khoản chờ kích hoạt và kích hoạt bằng link gửi tới đúng email (BR-TEA-12, RB-56, RB-57; sửa BR-09, RB-21, RB-46). Nhập roster CSV bỏ khỏi mục ngoài phạm vi. SCRUM-143. |
| Live ở lớp không cần đăng nhập | Vào bằng PIN hoặc QR và form thông tin; kết quả gắn vào sinh viên khi mã định danh khớp MSSV, không khớp thì "Ngoài danh sách" và giảng viên ghép tay (sửa BR-LRN-08, BR-TEA-05, RB-22, RB-24; thêm RB-58, DR-04 sửa). Quyết định 14/11/2026. SCRUM-143. |
| Bài về nhà và bảng điểm | Bài về nhà vẫn bắt buộc tài khoản (RB-11), giao cả sinh viên chưa kích hoạt (RB-59); bảng điểm lớp và trang điểm của sinh viên (BR-TEA-13, BR-LRN-09, RB-60). Nhập câu hỏi từ file JSON, CSV, Excel (BR-TEA-14, RB-61). SCRUM-143. |
| Chưa đổi | AI, tự luận viết tay và app di động vẫn ngoài phạm vi; đưa vào ở bản sau cùng NFR về ảnh phiếu và quy tắc dùng AI. |
| Cần chốt | Giới hạn số lựa chọn, số mục từng dạng (RB-02a đến RB-02h, đang theo `QUESTION_LIMITS` ở `@classail/contracts`); thời hạn giữ ảnh phiếu (RB-53); điểm thang 10 hay thang 100 khi đưa vào bảng điểm lớp (RB-51). Mặc định đề xuất ghi ngay trong từng quy tắc; code dựng theo mặc định đó. |
| Mã mới | BR-13, BR-TEA-10 đến BR-TEA-14, BR-LRN-09, RB-02a đến RB-02h, RB-17a, RB-47 đến RB-61, DR-13 đến DR-16, AC-19 đến AC-22. Sửa nghĩa: BR-02, BR-09, BR-TEA-03, BR-TEA-05, BR-LRN-08, RB-02, RB-21, RB-22, RB-24, RB-46, DR-02, DR-04, DR-06, DR-09. Mọi mã khác giữ nguyên nghĩa. |

## **2.8 Thay đổi ở phiên bản 0.6 (so với 0.5)**

| Mục | Thay đổi (10/11/2026, chủ sản phẩm quyết định) |
| :---: | :---- |
| Chốt Q01–Q13 | Giữ toàn bộ mặc định đề xuất của Q01, Q02, Q03, Q05, Q06, Q07, Q08; xác nhận lại Q04, Q09 (đã chốt 03/11 và 06/11) và Q10 đến Q13 (đã chốt 04/11). Không có quy tắc nghiệp vụ nào đổi; code đang dựng theo các mặc định này. Bảng chốt và câu hỏi đã xem xét: `docs/brd/q01-q13-decision-review.md`. |
| Q05 | Giữ tải pilot một lớp theo mục 10. Lớp, lịch pilot và chính sách lưu giữ, xoá, truy cập dữ liệu chốt trong chính sách dữ liệu pilot (`docs/operations/data-policy.md`) trước khi dùng dữ liệu thật. |
| Thông tin đề tài | Điền tên nhóm, thành viên, giảng viên hướng dẫn và người duyệt phạm vi ở mục 1. |
| Ràng buộc | CON-03: stack đã chốt ở ADR-0001 đến ADR-0003 (NestJS, Next.js, Supabase Postgres qua Prisma, Socket.IO). CON-05: thành viên đã chốt, lịch MVP 09/11 đến 13/11/2026. |
| Mã | Không thêm, không bỏ mã nào; mọi mã BR, RB, DR, NFR, AC giữ nguyên nghĩa so với v0.5. |

## **2.9 Thay đổi ở phiên bản 0.5 (so với 0.4)**

| Mục | Thay đổi (04/11/2026, chủ sản phẩm quyết định) |
| :---: | :---- |
| Hướng hình ảnh | Chọn phong cách **Chibi / Playful 3D-Tactile** (nút như đồ chơi, viền đậm, bóng cứng) cho toàn sản phẩm; nguồn sự thật là DESIGN.md. CON-04 được sửa cho phù hợp (xem Q10). |
| Nhân vật | Người tham gia live **chọn nhân vật** khi vào sảnh (con vật, màu, phụ kiện lấy từ danh mục cố định); nhân vật hiện ở sảnh, màn chờ và leaderboard. Đưa vào MVP, không còn là phần ngoài phạm vi. |
| Vào phòng | Màn chiếu của giáo viên có mã QR chứa link vào phòng (kèm PIN và link sao chép). Có trang nhập mã PIN trên web cho người dùng máy tính, cạnh bản di động. |
| Vào lớp bằng mã QR | Trang chi tiết lớp của giáo viên có nút Chiếu mã QR, mở hộp mã QR cỡ lớn chứa link vào lớp để cả lớp quét. Khi chiếu, thông tin phía sau (tên, email người học) được làm mờ vì là dữ liệu cá nhân. Đổi mã lớp thì mã QR đổi theo và mã cũ không nhận người mới (RB-21). |
| Chế độ chuyển câu | Giáo viên chọn khi tạo phiên live: **giáo viên chuyển câu** (như trước) hoặc **tự động theo người tham gia**, trong đó mỗi người chọn xong là sang câu tiếp ngay, không chờ giáo viên bấm. |
| Rà soát với màn hình | 04/11/2026: làm rõ RB-08, mục 2.3, 5.1, 6.3, BR-LIV-01, Q01, Q06 cho chế độ tự động; BR-LIV-03 nâng lên Cao, nhân vật tách khỏi AC-02 sang AC-16; thêm RB-40, RB-41, BR-LRN-08; bổ sung BR-TEA-01, 02, 04, 05, 06, 08 và BR-LRN-02. |
| Tài khoản quản trị riêng | 06/11/2026: quản trị tổ chức dùng **tài khoản riêng**, tách khỏi giảng viên và người học. Tài khoản quản trị chỉ dùng cổng quản trị; tài khoản thường không vào được cổng quản trị. Một người vừa quản trị vừa dạy dùng hai tài khoản với hai email. Sửa mục 2.3, 5.1, 5.3, 6.3, 7.6, BR-01, BR-12, BR-TEA-01, BR-ORG-01..03, RB-31, DR-01, Q04, Q09; thêm RB-43, RB-44, AC-17. |
| Quiz công khai và phạm vi tổ chức | 06/11/2026: trang chủ có **quiz công khai** để mọi người tự chơi; khi xuất bản, chủ sở hữu bật Công khai (mặc định riêng tư); tài khoản soạn quiz nhân bản được quiz công khai về thư viện. **Lớp, giao bài và giao diện Người học chỉ có trong tổ chức**: tài khoản ngoài tổ chức vẫn soạn quiz, xuất bản và mở live bằng PIN, nhưng không tạo lớp, không giao bài, không vào lớp bằng mã. Sửa mục 2.3, 5.1, 5.2, 7.6, BR-01, BR-09, BR-TEA-01, BR-TEA-07, RB-21, DR-02, AC-11, Q09; thêm BR-TEA-09, BR-GST-06, RB-45, RB-46, AC-18. |
| Mã mới | BR-TEA-09, BR-GST-06, RB-45, RB-46, AC-18 (06/11/2026); RB-43, RB-44, AC-17 (06/11/2026); BR-LRN-08, RB-40, RB-41, RB-42, AC-16, Q13 và các mục sửa ở dòng trên; BR-GST-05, BR-LIV-03, RB-35 đến RB-39, DR-03 và DR-04 (sửa), BR-LIV-02, RB-25, RB-26 và RB-29 (sửa), CON-04 (sửa), AC-15, Q10 (đã chốt), Q11, Q12. |

## **2.10 Thay đổi ở phiên bản 0.4 (so với 0.3)**

| Mục | Thay đổi (03/11/2026, chủ sản phẩm quyết định) |
| :---: | :---- |
| Tài khoản | Mọi người đăng ký **tài khoản bình thường**, không chọn vai trò khi đăng ký. Một tài khoản dùng cho cả soạn quiz, tổ chức lớp lẫn làm bài; **không có ràng buộc** nào buộc phải thuộc tổ chức mới được soạn quiz. |
| Tổ chức | Thêm **tổ chức (gói Enterprise)**: người đại diện trường/đơn vị đăng ký và trở thành quản trị viên; quản trị viên mời thành viên và gán vai trò trong tổ chức. |
| Lời mời | TH1 email đã có tài khoản: nhận lời mời trong thông báo của ứng dụng (không gửi email, RB-95), chấp nhận hoặc từ chối. TH2 email chưa có tài khoản: hệ thống tạo tài khoản, người nhận kích hoạt (đặt tên hiển thị, mật khẩu) rồi chấp nhận hoặc từ chối lời mời. |
| Mã mới | BR-12, BR-ORG-01..04, RB-31..34, DR-11, DR-12, Q04 (sửa), Q09. |

# **3** **Bối cảnh và cơ hội kinh doanh**

## **3.1 Bối cảnh**

Hoạt động ôn tập có thể diễn ra ngay trong lớp hoặc ngoài giờ học. Giáo viên cần chuẩn bị nội dung, tổ chức cho người học trả lời và xem kết quả để lựa chọn nội dung cần giải thích lại. Một bộ quiz có thể được dùng trong cả hai hoàn cảnh nếu nội dung được tách khỏi từng lần tổ chức.

Wayground có tài liệu chính thức cho phiên live, giao bài không đồng bộ và báo cáo theo người học, câu hỏi \[R1-R3\]. Quiz.com thể hiện cách vào chơi bằng PIN và điểm vào công cụ tạo quiz trên trang công khai \[R4\]. Đây là nguồn tham khảo giải ph	áp; chưa đủ để kết luận nhu cầu hoặc khả năng trả phí của nhóm người dùng mục tiêu.

## **3.2 Vấn đề hiện tại**

Giả thuyết nghiệp vụ là giáo viên có thể phải dùng nhiều công cụ để soạn câu hỏi, tổ chức buổi học và tổng hợp bài tự làm. Khi nội dung và kết quả không được liên kết, việc sử dụng lại quiz và tìm câu cả nhóm gặp khó khăn trở nên tốn thao tác. Cần kiểm chứng giả thuyết qua quan sát người dùng trước khi mở rộng sản phẩm.

Workspace hiện có QForge phục vụ demo luồng trực tiếp. Bản demo không được xem là bằng chứng rằng sản phẩm mới đã hỗ trợ tài khoản người học, bài được giao hoặc lưu tiến độ nhiều thiết bị.

## **3.3 Cơ hội**

Cơ hội của MVP là cung cấp một vòng công việc ngắn: tạo quiz, chọn cách tổ chức, thu câu trả lời và xem báo cáo. Giá trị cần kiểm chứng nằm ở khả năng dùng lại nội dung và giúp giáo viên nhìn được tình hình trả lời và người còn thiếu bài theo lớp.

Chưa chốt mô hình doanh thu hoặc kế hoạch thương mại hóa. MVP ưu tiên học cách người dùng vận hành hai chế độ; thanh toán, marketplace và tính năng doanh nghiệp được xem xét sau khi có bằng chứng sử dụng.

# **4** **Mục tiêu nghiệp vụ**

## **4.1 Mục tiêu tổng quát**

Xây dựng nền tảng web giúp giáo viên tạo quiz một lần, tổ chức live có timer/leaderboard hoặc giao bài theo lớp, rồi xem kết quả và tình trạng hoàn thành.

## **4.2 Mục tiêu cụ thể**

| Mã | Mục tiêu | Biểu hiện cần đạt |
| :---: | :---- | :---- |
| **OBJ-01** | Chuẩn bị nội dung | Giáo viên tự tạo, lưu nháp, xuất bản và dùng lại quiz. |
| **OBJ-02** | Tổ chức trực tiếp | Khách hoặc thành viên lớp vào bằng PIN; có timer, tiến độ và leaderboard cuối phiên. |
| **OBJ-03** | Hỗ trợ tự làm | Người học có tài khoản lưu tiến độ, tiếp tục và nộp bài. |
| **OBJ-04** | Bảo đảm kết quả đúng | Gửi lặp, mất mạng và đóng bài không gây chấm trùng hoặc sai điểm. |
| **OBJ-05** | Theo dõi lớp học | Quản lý danh sách lớp, xem người còn thiếu bài, kết quả cá nhân và tỷ lệ đúng từng câu. |
| **OBJ-06** | Kiểm chứng khả năng dùng | Quan sát giáo viên và người học hoàn thành các luồng trước pilot. |

## **4.3 Mục tiêu học tập**

Nhóm thể hiện năng lực khảo sát vấn đề, phân biệt yêu cầu và giải pháp, xác định vòng đời dữ liệu, thiết kế phân quyền, xây dựng luồng có nhiều người dùng và kiểm thử tình huống đồng thời. Mỗi quyết định triển khai cần truy ngược được về mục tiêu hoặc yêu cầu nghiệp vụ.

Mục tiêu học tập được đánh giá bằng chất lượng lập luận, tài liệu và bằng chứng chạy hệ thống. Chưa có căn cứ khẳng định sản phẩm cải thiện thành tích học tập; đánh giá tác động đó cần một nghiên cứu riêng.

# **5** **Phạm vi và các bên liên quan**

## **5.1 Phạm vi trong dự án**

Bản phát hành v1.0 (25/12/2026) bao gồm tài khoản; môn học, lớp theo học kỳ và danh sách lớp nhập từ file hoặc thêm từng sinh viên (BR-27); thư viện/editor quiz với tám dạng câu (RB-02a đến RB-02h), giải thích đáp án (BR-24) và nhập câu hỏi từ file; xuất bản và dùng lại nội dung; quiz công khai ở trang chủ để tự chơi, mở phòng live chơi cùng bạn bè (BR-42), nhân bản và đánh giá sao, mỗi quiz có ảnh bìa (BR-22, BR-23); live bằng PIN có timer và nhân vật người tham gia, live lớp không cần đăng nhập; bài tự làm qua link hoặc giao lớp, sửa tên và mở lại bài đã giao (BR-26); lưu tiến độ, giới hạn thời gian có đếm ngược (BR-29) và chống gian lận khi làm bài (BR-28); chấm điểm, thêm đáp án chấp nhận cho câu điền rồi chấm lại (BR-25); điểm theo tốc độ tuỳ chọn trong live (BR-30); leaderboard cuối live, báo cáo và bảng điểm lớp; AI kiểm duyệt quiz trước khi công khai (BR-21). Kiểm tra giấy, phiếu tự luận chấm có AI gợi ý và app giảng viên (BR-13, BR-16, BR-17) làm sau release v1.0 (quyết định 05/12/2026, mục 5.4). Từ v0.8 thêm các yêu cầu để người dùng thật sử dụng: quyền dữ liệu cá nhân (BR-14), báo cáo nội dung công khai (BR-15), nhật ký thao tác (NFR-07), chống lạm dụng và giám sát (NFR-10, NFR-11).

Chi tiết đề xuất: live mở cho khách hoặc live lớp nhận diện bằng tài khoản; timer theo câu, giáo viên chuyển câu hoặc tự động chuyển theo người tham gia; leaderboard cuối live. Bài tự làm một lượt/tài khoản, mở/đóng thủ công, giới hạn thời gian tuỳ chọn (RB-109). Các mặc định này đã chốt ở mục 11.2. Làm trên nhánh riêng, không chặn phát hành: giải đấu nhiều vòng (BR-31) và cổng quản trị là trang web riêng (BR-32).

## **5.2 Ngoài phạm vi**

Ngoài phạm vi v1.0: AI sinh câu hỏi hay chấm điểm không qua giảng viên duyệt, nhập PDF/DOCX; điền đáp án viết tay trên phiếu trắc nghiệm, đọc tên viết tay; âm thanh và video trong câu hỏi; app cho người học; thư viện cộng đồng đầy đủ (bình luận, gắn thẻ, theo dõi tác giả; v1.0 có danh sách quiz công khai kèm ảnh bìa, tự chơi, nhân bản, đánh giá sao (BR-23) và báo cáo vi phạm); LMS/SIS, đồng giảng viên; thi lại, lịch mở bài tự động; leaderboard giữa câu/dài hạn; thanh toán; giám sát thi chính thức (camera, khoá trình duyệt, chặn chụp màn hình tuyệt đối; v1.0 chỉ có biện pháp ở RB-107); tự khai báo Moodle và LMS khác qua LTI 1.3 (thuộc gói Cá nhân Pro, mục 7.9; bản v1.0 chỉ có LMS do đội vận hành khai báo để demo). Các mục đã lên kế hoạch cho bản sau ghi ở mục 5.4; công cụ lớp học và phòng thi (mục 7.7) thuộc bản v1.1.

## **5.3 Bên liên quan**

| Bên liên quan | Vai trò và lợi ích |
| :---: | :---- |
| **Giáo viên và giảng viên** | Tạo nội dung, điều hành hoạt động, đọc báo cáo để chọn nội dung ôn tập. |
| **Người học có tài khoản** | Tham gia lớp, làm bài/live theo lớp, lưu tiến độ và xem kết quả của mình. |
| **Khách tham gia live** | Vào bằng PIN, tên hiển thị và nhân vật tự chọn; trả lời trong buổi học. |
| **Chủ sản phẩm** | Chốt phạm vi, ưu tiên và nghiệm thu giá trị. |
| **Nhóm phát triển và kiểm thử** | Thiết kế, triển khai, vận hành thí điểm và thu bằng chứng nghiệm thu. |
| **Giảng viên hướng dẫn** | Góp ý và đánh giá nếu đề tài dùng trong học phần hoặc đồ án. |
| **Quản trị viên tổ chức** | Người đại diện trường/đơn vị đăng ký gói Enterprise bằng tài khoản quản trị riêng; mời thành viên, gán vai trò, theo dõi trạng thái lời mời. Không soạn quiz hay dạy bằng tài khoản này (RB-43). |

Khách là hình thức tham gia live, không phải vai trò quản trị. MVP có một cổng quản trị tổ chức tối thiểu: thành viên, lời mời, vai trò. Cổng này chỉ mở cho tài khoản quản trị tổ chức, và tài khoản quản trị chỉ dùng cổng này (RB-43). Từ 23/12/2026 cổng này ẩn và để phát triển sau. Tài khoản thường không cần thuộc tổ chức nào vẫn soạn quiz, tạo lớp, giao bài và làm bài; tính năng của lớp theo gói của người tạo (RB-46, RB-134).

## **5.4 Lộ trình sau v1.0**

Các mục dưới đây chưa có mã BR; đặc tả và gán mã khi đưa vào sprint. Thứ tự có thể đổi theo phản hồi của người dùng sau release.

| Bản | Nội dung | Ghi chú |
| :---: | :---- | :---- |
| Sau v1.0 (quyết định 05/12/2026, đổi thứ tự 28/12/2026) | Bài kiểm tra giấy trên web: quét phiếu trắc nghiệm trước, bài tự luận và AI gợi ý điểm sau; rồi tới app giảng viên với các tính năng nâng cao | Đã đặc tả: BR-13, BR-16, BR-17; code đã có, ẩn sau cờ trên web |
| v1.1 | Tích hợp Moodle và LMS khác qua LTI 1.3 (mở bài từ LMS, đẩy điểm về sổ điểm), người dùng gói Cá nhân Pro tự khai báo | Đã đặc tả: BR-44, RB-136 đến RB-138 (mục 7.9); luồng LTI đã có, ADR-0013, ADR-0015 |
| v1.1 (từ 28/12/2026) | Điền đáp án viết tay trên phiếu, chấm phiếu giảng viên tự in, đọc tên viết tay (mốc M4 của app giảng viên) | Đặc tả khi có bộ ảnh thử đủ lớn (F31) |
| v1.1 | Trò chơi lớp học trình chiếu: Ô chữ từ khoá, Lật tranh | Đã đặc tả: BR-18, BR-TEA-16, BR-TEA-17, RB-83 đến RB-86 |
| v1.1 | Phòng thi: sơ đồ phòng, xếp chỗ, mã đề theo chỗ, coi thi, đối chiếu bài nộp | Đã đặc tả: BR-19, BR-TEA-19 đến BR-TEA-21, RB-87 đến RB-92 |
| v1.1 | Đồng hồ phòng thi, chọn người trả lời, chia nhóm | Đã đặc tả: BR-TEA-22, BR-TEA-23, RB-93, RB-94 |
| v1.1 | Chủ đề Phòng Live theo mùa và ngày lễ | Đã đặc tả: BR-45, RB-139 đến RB-141 (mục 7.11) |
| v1.1 | Lớp và nhóm học cho mọi tài khoản, gói Miễn phí và Cá nhân Pro, bỏ phụ thuộc vai trò tổ chức | Đã đặc tả: BR-39 đến BR-41, RB-46, RB-122 đến RB-127, RB-134, RB-135 (mục 7.9) |
| v1.1 | Nhóm có vai trò Chủ nhóm, Admin, Thành viên; nhóm Công khai và Riêng tư; Cộng đồng liệt kê nhóm; bảng tin nhóm | Đã đặc tả: BR-46 đến BR-49, RB-142 đến RB-149, RB-158, RB-159 (mục 7.12) |
| v1.2 | Trò chơi lớp học qua PIN: sinh viên trả lời và đoán từ khoá trên máy, máy chủ chấm và mở ô | BR-TEA-18; đặc tả và gán RB khi đưa vào sprint (dùng lại phòng live, ADR-0003) |
| Sau v1.0 (chốt 31/12/2026) | Chuyển Chủ nhóm: Chủ nhóm mời người khác nhận nhóm, người đó đồng ý thì mới chuyển | Đặc tả và gán mã khi đưa vào sprint (mục 7.12). Trước đó Chủ nhóm muốn dừng thì lưu trữ nhóm (RB-24) |
| v1.2 | Loại nhóm khác Lớp học: nhóm tự học (mọi thành viên cùng soạn quiz, giao bài cho nhau), câu lạc bộ; thanh toán trực tuyến | Đặc tả theo phản hồi sau v1.1 (mục 7.9, 7.12) |
| Chưa xếp bản | Tổ chức cho trường, khoa: đăng ký, mời thành viên, quản trị tổ chức, giải đấu cấp tổ chức | Code đã có, ẩn sau cờ (mục 7.6); chỉ thêm quản lý tập trung cho nhiều giảng viên, không là điều kiện của tính năng khác (RB-46) |

# **6** **Hiện trạng và nghiệp vụ đề xuất**

## **6.1 Hiện trạng**

Nhóm đã có nguồn nghiên cứu và bản demo QForge. Sản phẩm mới đang ở bước xác định yêu cầu; stack, kiến trúc và mức kế thừa code chưa chốt. Chưa có số liệu quan sát người dùng hoặc kết quả thí điểm để dùng làm baseline.

## **6.2 Nghiệp vụ đề xuất**

Giáo viên quản lý quiz trong không gian cá nhân. Khi xuất bản, quiz đủ điều kiện để mở một hoạt động. Mỗi hoạt động giữ nội dung ổn định tại thời điểm mở; giáo viên vẫn có thể chuẩn bị bản sửa cho lần tổ chức tiếp theo mà không làm thay đổi bài đang làm.

Giáo viên tạo lớp, chia sẻ mã để người học đăng nhập tham gia và quản lý roster. Hoạt động lớp có danh sách được giao để biết ai chưa làm. Live mở vẫn cho khách; live lớp chỉ nhận tài khoản được giao. Hai chế độ dùng chung nội dung và cách chấm.

## **6.3 Luồng nghiệp vụ tổng quát**

## **Tổ chức và lời mời**

Người đại diện dùng một tài khoản chưa soạn quiz, dạy hay học (thường là email riêng cho việc quản trị) đăng ký tổ chức (gói Enterprise) → tài khoản thành tài khoản quản trị tổ chức → nhập email và vai trò để mời → email đã có tài khoản nhận lời mời (chấp nhận/từ chối); email chưa có tài khoản được tạo tài khoản, kích hoạt rồi chấp nhận/từ chối → thành viên và vai trò xuất hiện trong danh sách tổ chức.

## **Chuẩn bị quiz**

Đăng nhập → tạo quiz → thêm câu hỏi → lưu nháp → kiểm tra hợp lệ → xuất bản → chọn tổ chức trực tiếp hoặc giao bài.

## **Quiz trực tiếp**

Chọn quiz, thời lượng và đối tượng → mở phòng CHỜ → chia sẻ PIN → khách nhập tên và chọn nhân vật hoặc thành viên đăng nhập → bắt đầu/mở câu → đếm ngược/khóa khi hết giờ → giáo viên chuyển câu, hoặc ở chế độ tự động mỗi người chọn xong là sang câu tiếp → kết thúc → leaderboard, kết quả và báo cáo.

## **Chơi quiz công khai**

Trang Quiz, mục Thư viện → chọn thẻ quiz → bấm **Tự chơi** để chơi một mình, hoặc bấm **Chơi** → đã đăng nhập: mở phòng live bằng PIN, người bấm là chủ phòng → sảnh chờ: chia sẻ PIN, link, QR; chỉnh cài đặt; bấm "Tham gia trên thiết bị này" nếu muốn chơi cùng → bắt đầu → như quiz trực tiếp. Chưa đăng nhập: popup nhắc đăng nhập → Đăng nhập hoặc Đăng ký rồi quay lại sảnh chờ, hoặc **Tiếp tục với tư cách khách** để tự chơi một mình (RB-128 đến RB-130).

## **Bài tự làm**

Chọn quiz, giao một lớp hoặc mở link → người học đăng nhập/kiểm tra quyền → bắt đầu/tiếp tục → lưu và sửa → nộp → chờ công bố → giáo viên đóng/chốt → kết quả và báo cáo, gồm người chưa làm theo danh sách được giao.

Khi mất kết nối, hệ thống phân biệt dữ liệu đã được nhận với thao tác chưa xác nhận. Khi kết nối trở lại, người dùng nhận trạng thái đang có hiệu lực; không tự tạo thêm người tham gia hoặc lượt làm.

# **7** **Danh mục yêu cầu nghiệp vụ**

## **7.1 Yêu cầu nghiệp vụ mức tổng thể**

Cao là yêu cầu cần có để hoàn thành MVP hai chế độ. Trung bình là yêu cầu hỗ trợ có thể làm sau luồng cốt lõi, nhưng phải hoàn thành trước khi pilot nếu được giữ trong phạm vi duyệt.

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-01** | Tài khoản và quyền | Tài khoản thường không chọn vai trò khi đăng ký; mọi tài khoản thường soạn quiz, xuất bản, mở live bằng PIN, tạo lớp, giao bài và làm bài được giao, tính năng của lớp theo gói của người tạo (RB-46, RB-134); tài khoản quản trị tổ chức tách riêng, chỉ dùng cổng quản trị (RB-43). Quản lý truy cập của người dùng có tài khoản và khách live; bảo vệ dữ liệu đúng phạm vi. | Cao |
| **BR-02** | Nội dung quiz | Cho phép tạo, lưu nháp, kiểm tra, xuất bản và dùng lại quiz cá nhân; mỗi câu thuộc một dạng (RB-02a đến RB-02h). | Cao |
| **BR-03** | Quiz trực tiếp | Hỗ trợ PIN, sảnh chờ, điều khiển câu hỏi, timer và kết thúc phiên. | Cao |
| **BR-04** | Bài tự làm | Hỗ trợ giao link, nhận diện tài khoản, lưu tiến độ, nộp và đóng bài. | Cao |
| **BR-05** | Chấm và công bố | Tính điểm theo quy tắc chung; công bố đúng thời điểm cho từng chế độ. | Cao |
| **BR-06** | Kết quả và báo cáo | Cung cấp kết quả cá nhân và tổng hợp theo người tham gia, từng câu. | Cao |
| **BR-07** | Dữ liệu ổn định | Bảo vệ nội dung hoạt động và kết quả trước sửa quiz, gửi lặp hoặc thao tác đồng thời. | Cao |
| **BR-08** | Khả năng tiếp tục | Khôi phục trạng thái và thời gian còn lại; không tạo lượt trùng hoặc đặt lại timer. | Cao |
| **BR-09** | Lớp và roster | Tạo/quản lý lớp theo môn học và học kỳ; danh sách lớp do giảng viên nhập từ file (MSSV, họ tên, email), sinh viên kích hoạt tài khoản qua email; mọi tài khoản thường tạo được lớp, môn học và nhập danh sách từ file thuộc gói Cá nhân Pro (RB-21, RB-46, RB-134). | Cao |
| **BR-10** | Giao và theo dõi lớp | Giao hoạt động một lớp, kiểm tra quyền và xác định ai chưa hoàn thành. | Cao |
| **BR-11** | Leaderboard | Xếp hạng cuối live theo điểm, hỗ trợ đồng hạng và giới hạn hiển thị. | Cao |
| **BR-12** | Tổ chức và lời mời | Đăng ký tổ chức gói Enterprise bằng tài khoản quản trị riêng; quản trị viên mời thành viên theo email, gán vai trò; xử lý hai trường hợp đã có và chưa có tài khoản. Để phát triển sau (23/12/2026, mục 7.6). | Thấp |
| **BR-13** | Kiểm tra giấy | Tạo bài kiểm tra trên giấy (trắc nghiệm từ quiz, hoặc tự luận theo rubric) cho một lớp, in đề theo mã đề và phiếu tô, chấm bằng ảnh phiếu chụp bằng camera trên web hoặc tải lên, xem lại phiếu chưa chắc chắn, công bố điểm vào bảng điểm lớp (RB-47 đến RB-53, RB-72 đến RB-74). | Cao |
| **BR-14** | Quyền dữ liệu cá nhân | Người dùng đọc điều khoản sử dụng và chính sách quyền riêng tư, đồng ý trước khi dùng; tự xoá tài khoản và tải dữ liệu của mình (RB-62 đến RB-66). | Cao |
| **BR-15** | Nội dung công khai an toàn | Người dùng đã đăng nhập báo cáo quiz công khai vi phạm; quiz bị ẩn không còn ở Thư viện và không bật công khai lại được (RB-67, RB-68). | Cao |
| **BR-16** | App giảng viên | Giảng viên dùng app trên điện thoại để quét phiếu hàng loạt kể cả khi mạng yếu, xem điểm, xử lý phiếu chưa chắc chắn và duyệt điểm tự luận; nhận dạng và chấm chạy ở máy chủ như web (RB-71 đến RB-74). Làm sau phần quét trên web. | Cao |
| **BR-17** | Tự luận chấm có AI gợi ý | Giảng viên soạn bài tự luận có rubric, in phiếu tự luận, chụp bài làm; AI chép chữ viết tay và gợi ý điểm từng tiêu chí; giảng viên sửa, duyệt và công bố vào bảng điểm lớp (RB-75 đến RB-82). | Cao |
| **BR-18** | Trò chơi lớp học (v1.1) | Giảng viên soạn trò chơi từ câu hỏi và đáp án ngắn (Ô chữ từ khoá, Lật tranh), chiếu lên màn hình lớp và điều khiển lượt chơi theo đội; kết quả trò chơi không vào bảng điểm (RB-83 đến RB-86). | Trung bình |
| **BR-20** | Ngôn ngữ và giao diện | Người dùng chọn tiếng Việt hoặc tiếng Anh và chế độ Sáng, Tối hoặc Theo máy; chưa chọn thì theo trình duyệt; lựa chọn giữ theo tài khoản (RB-96, RB-97). | Trung bình |
| **BR-21** | Kiểm duyệt quiz công khai | AI kiểm tra nội dung quiz trước khi công khai; quiz bị nghi ngờ chờ quản trị nền tảng duyệt; quản trị nền tảng xử lý báo cáo vi phạm và ẩn quiz (RB-67, RB-68, RB-98, RB-99). | Cao |
| **BR-19** | Hỗ trợ phòng thi (v1.1) | Giảng viên dựng sơ đồ phòng theo cấu trúc thật, xếp sinh viên của lớp vào chỗ, gán mã đề theo chỗ ngồi, điểm danh và ghi vi phạm trong buổi thi, xuất danh sách ký tên và biên bản, đối chiếu người có mặt với phiếu đã quét (RB-87 đến RB-92). | Trung bình |
| **BR-22** | Ảnh bìa quiz | Chủ quiz tải lên một ảnh bìa hoặc chọn một nền mẫu cho mỗi quiz, thay hoặc gỡ được; ảnh hiện ở mục Của tôi, Thư viện và trang tự chơi; nhân bản giữ ảnh bìa (RB-101). | Trung bình |
| **BR-23** | Đánh giá sao quiz công khai | Tài khoản đã tự chơi hết một quiz công khai chấm từ 1 đến 5 sao, đổi hoặc gỡ được; thẻ quiz hiện trung bình và số lượt đánh giá để người khác chọn quiz (RB-102). | Trung bình |
| **BR-24** | Giải thích đáp án | Chủ quiz ghi giải thích cho từng câu khi soạn; người học đọc giải thích cạnh đáp án đúng sau khi kết quả được công bố: kết quả bài tự làm, kết quả live sau khi kết thúc, trang tự chơi quiz công khai lúc hiện đáp án (RB-103). | Trung bình |
| **BR-25** | Thêm đáp án chấp nhận rồi chấm lại | Giảng viên thấy câu trả lời hợp lý bị chấm sai ở câu điền thì thêm đáp án chấp nhận cho hoạt động đó; hệ thống chấm lại mọi bài làm, cập nhật điểm, báo cáo, bảng điểm lớp và báo người có điểm tăng (RB-104). | Cao |
| **BR-26** | Sửa bài đã giao | Giảng viên đổi tên bài đã giao và mở lại bài đã đóng để người chưa làm kịp làm tiếp; không đổi câu hỏi hay lớp được giao (RB-105). | Trung bình |
| **BR-27** | Thêm một sinh viên vào lớp | Giảng viên thêm một sinh viên bằng MSSV, họ tên, email mà không cần tệp; kiểm tra và xử lý tài khoản như nhập danh sách lớp (RB-56, RB-106). | Trung bình |
| **BR-28** | Chống gian lận khi làm bài | Giảng viên bật từng biện pháp khi giao bài tự làm; hệ thống ghi nhận vi phạm theo giờ máy chủ, cảnh báo người học, tự chốt lượt khi vượt giới hạn; giảng viên thấy số lần vi phạm của từng người ở trang theo dõi, báo cáo và tệp Excel (RB-107, RB-108). | Cao |
| **BR-29** | Giới hạn thời gian bài tự làm | Giảng viên đặt số phút khi giao bài; người học thấy đồng hồ đếm ngược tính từ lúc bắt đầu lượt; hết giờ máy chủ chốt lượt với các câu đã lưu (RB-109). | Cao |
| **BR-30** | Điểm theo tốc độ trong live | Giảng viên bật khi tạo phiên (mặc định tắt); câu đúng trả lời nhanh được nhiều điểm hơn; bảng xếp hạng dùng điểm này, bảng điểm lớp vẫn theo số câu đúng (RB-110). | Cao |
| **BR-31** | Giải đấu nhiều vòng trong tổ chức, lớp (nhánh riêng) | Chủ lớp tạo và dẫn giải cho người học của lớp mình. Giải cấp tổ chức (quản trị tổ chức tạo, chọn người dẫn giải) để phát triển sau (mục 7.6). Thành viên vào bằng nút Vào giải hoặc mã giải; không có giải công khai, người ngoài phạm vi không vào được. Mỗi vòng là một phiên live hoặc bài tự làm; điểm cộng dồn qua các vòng; tuỳ chọn chỉ giữ top N sau mỗi vòng (RB-111 đến RB-113). | Trung bình |
| **BR-32** | Cổng quản trị nền tảng riêng (nhánh riêng) | Quản trị nền tảng (đội vận hành Classail) dùng một trang web riêng có đăng nhập riêng, tách khỏi trang của giảng viên, người học và quản trị tổ chức; cùng tài khoản và cùng API (RB-114, ADR-0009). | Trung bình |
| **BR-50** | Ảnh đại diện | Tài khoản thường và tài khoản quản trị có ảnh đại diện: ảnh từ Google hoặc Microsoft, ảnh có sẵn của Classail, hoặc ảnh tự tải lên; đổi và gỡ được bất cứ lúc nào. Ảnh hiện ở hồ sơ của mình, danh sách thành viên và bảng điểm; quiz chỉ hiện tên tác giả (RB-150, RB-151). | Trung bình |
| **BR-51** | Hạn nộp của bài tự làm | Người giao đặt ngày giờ hết hạn khi giao bài, sửa được khi bài còn mở và lúc mở lại. Tới hạn máy chủ tự đóng bài, chốt lượt đang làm và công bố kết quả; người học thấy hạn và thời gian còn lại ở mọi nơi có bài (RB-153, RB-154). | Cao |
| **BR-52** | Ảnh trong câu hỏi | Chủ quiz thêm một ảnh cho câu và một ảnh cho từng lựa chọn của câu Một đáp án, Nhiều đáp án, kèm mô tả ảnh. Người làm bấm phóng to để xem kỹ; ảnh lỗi thì vẫn trả lời được (RB-155 đến RB-157). | Cao |

Yêu cầu chi tiết ở 7.2-7.5 phân bổ trách nhiệm theo người dùng. Không coi một màn hình xuất hiện là đủ nghiệm thu; cần chứng minh quy trình và các tình huống lỗi liên quan.

## **7.2 Yêu cầu nghiệp vụ cho giáo viên**

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-TEA-01** | Tài khoản | Đăng ký email, xác minh, đăng nhập, đăng xuất, đổi tên hiển thị và khôi phục mật khẩu theo chính sách được duyệt; người thuộc nhiều tổ chức chọn được tổ chức đang làm việc (RB-31). Không chọn vai trò; mọi tài khoản thường đều soạn quiz, xuất bản và mở live bằng PIN; tạo lớp và giao bài không cần vai trò, tính năng theo gói (RB-46, RB-134); tài khoản quản trị tổ chức không soạn quiz (RB-43). | Cao |
| **BR-TEA-02** | Thư viện cá nhân | Xem danh sách và mở quiz thuộc sở hữu; thấy trạng thái nháp hoặc đã xuất bản; nhân bản một quiz để dùng lại. | Cao |
| **BR-TEA-03** | Soạn quiz | Nhập tên, mô tả, câu hỏi; chọn dạng từng câu và nhập lựa chọn, đáp án theo dạng (RB-02a đến RB-02h) và giải thích đáp án tuỳ chọn (RB-103); thêm, xóa, đổi thứ tự câu; lưu và mở lại bản nháp. | Cao |
| **BR-TEA-04** | Xuất bản và cập nhật | Chỉ xuất bản quiz hợp lệ; tạo bản sửa từ quiz đã xuất bản và xuất bản lại mà không đổi nội dung các hoạt động đã mở (RB-04). | Cao |
| **BR-TEA-05** | Tổ chức live | Chọn live mở hoặc lớp, thời lượng, chế độ chuyển câu; live lớp dùng form thông tin của lớp hoặc form riêng của phiên (trường mã định danh, trường tên hiển thị) và sau phiên ghép tay người "Ngoài danh sách" với sinh viên (RB-58); chia sẻ PIN, link hoặc mã QR để người dùng điện thoại quét vào thẳng phòng, quản lý sảnh gồm loại người tham gia khỏi sảnh (RB-41) và chỉnh cài đặt phòng khi còn CHỜ (RB-132), bắt đầu/chuyển câu/kết thúc. | Cao |
| **BR-TEA-06** | Theo dõi live | Xem danh sách người tham gia và số người đã trả lời câu hiện tại; ở chế độ tự động xem tiến độ (số câu đã qua) của từng người; đồng bộ đúng tiến trình. | Cao |
| **BR-TEA-07** | Giao và đóng bài | Giao một lớp hoặc mở link; xem người chưa làm/đang làm/đã nộp; đóng và công bố; đổi tên, mở lại bài đã đóng (RB-105). Chủ lớp giao bài cho lớp của mình, mọi gói (RB-46, RB-134). | Cao |
| **BR-TEA-08** | Báo cáo hoạt động | Mở lại báo cáo của mình; xem từng lượt làm và thống kê từng câu sau kết thúc hoặc đóng bài; báo cáo và danh sách hoạt động cho biết chế độ chuyển câu của phiên live. | Cao |
| **BR-TEA-09** | Quiz công khai | Khi xuất bản, chủ sở hữu bật hoặc tắt Công khai (mặc định riêng tư); thư viện đánh dấu quiz đang công khai; nhân bản quiz công khai của người khác về thư viện của mình thành bản nháp riêng tư (RB-45). | Trung bình |
| **BR-TEA-10** | Kiểm tra giấy | Chọn quiz và lớp, bố cục phiếu (20, 40 hoặc 60 câu) và 1 đến 4 mã đề có trộn câu, trộn lựa chọn; in đề, phiếu trống hoặc phiếu in sẵn tên cả lớp; chụp hoặc tải ảnh phiếu đã làm; xem lại và sửa phiếu chưa chắc chắn; sửa đáp án và chấm lại; xem kết quả, thống kê từng câu, xuất Excel; công bố điểm (RB-47 đến RB-53). | Cao |
| **BR-TEA-11** | Môn học | Tạo, sửa, lưu trữ môn học (mã môn, tên môn); trang môn xếp các lớp theo học kỳ, năm học và có kho quiz của môn; tạo lớp mới từ trang môn, sao chép form live của lớp cũ cùng môn; giao bài hoặc mở live từ trang môn (RB-54, RB-55). | Cao |
| **BR-TEA-12** | Nhập danh sách lớp | Nhập sinh viên từ file .csv hoặc .xlsx (MSSV, họ tên, email, tối đa 500 dòng) có xem trước và báo lỗi từng dòng, hoặc thêm từng sinh viên không cần tệp (RB-106); thấy trạng thái Đã kích hoạt, Chưa kích hoạt; gửi lại email kích hoạt cho một người hoặc mọi người chưa kích hoạt; xoá sinh viên khỏi lớp giữ lịch sử (RB-23, RB-56, RB-57). | Cao |
| **BR-TEA-13** | Bảng điểm lớp | Mỗi lớp một bảng điểm: dòng là sinh viên (MSSV, họ tên, trạng thái kích hoạt), cột là hoạt động đã công bố (bài về nhà, live lớp, kiểm tra giấy), cột trung bình; xuất Excel giữ MSSV dạng chữ (RB-60). | Cao |
| **BR-TEA-14** | Nhập câu hỏi từ file | Nhập câu hỏi từ .json, .csv (UTF-8) hoặc .xlsx vào quiz nháp mới hoặc cuối quiz nháp đang mở; có file mẫu, xem trước và báo lỗi từng dòng; nhập tất cả hoặc không nhập (RB-61). | Cao |
| **BR-TEA-15** | Tự luận trên giấy | Tạo bài tự luận cho một lớp: các câu, điểm tối đa, đáp án mẫu và rubric (tiêu chí, điểm từng tiêu chí); in phiếu tự luận trống hoặc in sẵn tên cả lớp; chụp bài làm bằng app; xem chữ AI chép cạnh ảnh từng câu, sửa điểm, duyệt từng bài hoặc hàng loạt; công bố điểm và nhận xét (RB-75 đến RB-82). | Cao |
| **BR-TEA-16** | Trò chơi Ô chữ từ khoá (v1.1) | Soạn từ khoá chính và mỗi chữ cái của từ khoá một hàng (câu hỏi, đáp án chứa chữ cái đó); chiếu bảng ô chữ, chọn hàng, mở đáp án khi lớp trả lời đúng; mở từ khoá khi có đội đoán đúng (RB-83, RB-84, RB-86). | Trung bình |
| **BR-TEA-17** | Trò chơi Lật tranh (v1.1) | Tải một ảnh, chọn lưới ô che ảnh, mỗi ô một câu hỏi; trả lời đúng thì lật ô đó; đoán đúng từ khoá của bức tranh thì lật toàn bộ (RB-83, RB-85, RB-86). | Trung bình |
| **BR-TEA-18** | Trò chơi qua PIN (v1.2) | Sinh viên vào trò chơi bằng PIN như live, trả lời và đoán từ khoá trên máy; máy chủ chấm, mở ô và xếp hạng đội. Đặc tả khi đưa vào sprint. | Thấp |
| **BR-TEA-19** | Sơ đồ phòng thi (v1.1) | Dựng sơ đồ phòng dạng lưới theo cấu trúc từng phòng: ghế, lối đi, ô trống, ghế không dùng, hướng bảng; đặt tên phòng và dùng lại cho nhiều buổi thi (RB-87). | Trung bình |
| **BR-TEA-20** | Xếp chỗ và mã đề (v1.1) | Tạo buổi thi cho một lớp trên một sơ đồ phòng, có thể gắn bài kiểm tra giấy của lớp; xếp sinh viên ngẫu nhiên, theo MSSV hoặc theo tên, có giãn cách; kéo thả đổi chỗ; gán mã đề để người ngồi kề không trùng đề; in sơ đồ và danh sách theo chỗ (RB-88 đến RB-90). | Trung bình |
| **BR-TEA-21** | Coi thi và đối chiếu (v1.1) | Trong buổi thi đánh dấu có mặt, vắng, đổi chỗ; ghi vi phạm; kết thúc buổi để chốt; xuất danh sách ký tên và biên bản phòng thi; đối chiếu người có mặt với phiếu kiểm tra giấy đã quét (RB-91, RB-92). | Trung bình |
| **BR-TEA-22** | Đồng hồ phòng thi (v1.1) | Chiếu tên bài, phòng, giờ bắt đầu, thời lượng, giờ hiện tại và thời gian còn lại; nhắc ở các mốc; cộng thêm giờ (RB-93). | Thấp |
| **BR-TEA-23** | Chọn người và chia nhóm (v1.1) | Chọn ngẫu nhiên một sinh viên của lớp để trả lời, không lặp người đến khi hết lượt; chia lớp thành nhóm ngẫu nhiên đều số người; dùng nhóm làm đội trong trò chơi (RB-94). | Thấp |
| **BR-TEA-24** | Đăng nhập xã hội | Đăng nhập và đăng ký bằng Google hoặc Microsoft, gắn vào tài khoản cùng email, trở lại trang đã yêu cầu sau callback; quản trị tổ chức chỉ đăng nhập bằng email và mật khẩu (RB-133). | Cao |

Giáo viên không được xem hoặc thao tác quiz, bài làm và báo cáo của giáo viên khác chỉ bằng cách thay đường dẫn hoặc mã hoạt động. Bài tự làm chưa đóng chỉ cần hiển thị tiến độ bắt đầu và nộp.

## **7.3 Yêu cầu nghiệp vụ cho người học có tài khoản**

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-LRN-01** | Tài khoản người học | Đăng ký, xác minh, đăng nhập, đăng xuất và khôi phục mật khẩu. | Cao |
| **BR-LRN-02** | Vào bài được giao | Mở link/hoạt động lớp; đăng nhập và kiểm tra danh sách được giao; quay lại đúng bài hoặc đúng lớp sau đăng nhập, kể cả khi vào bằng link hoặc mã QR; mã lớp từ QR được điền sẵn. | Cao |
| **BR-LRN-03** | Bắt đầu hoặc tiếp tục | Bài đang mở cho phép bắt đầu; mở lại cùng bài và tài khoản tiếp tục đúng lượt, kể cả thiết bị khác. | Cao |
| **BR-LRN-04** | Làm bài và lưu tiến độ | Chọn câu theo thứ tự tùy ý; sửa trước nộp; thấy trạng thái lưu và khôi phục đáp án đã được nhận. | Cao |
| **BR-LRN-05** | Nộp bài | Xác nhận nộp, thấy cảnh báo câu trống; nộp xong bị khóa sửa, không tạo lượt mới khi gửi lặp. | Cao |
| **BR-LRN-06** | Theo dõi trạng thái | Phân biệt đang làm, đã nộp chờ công bố và đã chốt; khi giáo viên đóng bài thì không tiếp tục trả lời. | Cao |
| **BR-LRN-07** | Lịch sử và kết quả | Xem các bài tự làm đã tham gia và kết quả cá nhân sau công bố; không truy cập lượt làm người khác. | Cao |
| **BR-LRN-08** | Vào live lớp | Sinh viên vào live lớp bằng PIN hoặc mã QR, không cần tài khoản: điền form thông tin của phiên (đang đăng nhập thì điền sẵn từ hồ sơ); kết quả gắn vào sinh viên khi mã định danh khớp MSSV trong danh sách lớp (RB-22, RB-58). | Cao |
| **BR-LRN-09** | Điểm của tôi | Xem điểm đã công bố của mình ở mọi lớp, theo từng hoạt động; không xem được điểm người khác (RB-60). | Cao |

Tài khoản dùng cho lớp, bài tự làm và live lớp; lịch sử các hoạt động này gắn đúng người. Live mở vẫn cho khách; không gán lịch sử khách vào tài khoản hoặc roster dựa trên tên.

Một tài khoản mở cùng bài trên nhiều tab hoặc thiết bị vẫn chỉ có một lượt làm. Thay đổi xung đột phải được thông báo và đồng bộ lại; hệ thống không âm thầm ghi đè dữ liệu mới hơn.

## **7.4 Yêu cầu nghiệp vụ cho khách tham gia live**

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-GST-01** | Vào bằng PIN | Nhập PIN hợp lệ và tên hiển thị hợp lệ (RB-40) để vào sảnh, không cần đăng ký tài khoản. | Cao |
| **BR-GST-02** | Trả lời trực tiếp | Nhận câu đang mở và thời gian còn lại; gửi một lựa chọn trước hạn, biết đã được nhận hay chưa. | Cao |
| **BR-GST-03** | Kết nối trở lại | Refresh hoặc nối lại trong cùng phiên trình duyệt khôi phục đúng danh tính khi thông tin truy cập còn hợp lệ. | Cao |
| **BR-GST-04** | Xem kết quả cá nhân | Sau live, xem leaderboard, hạng mình và kết quả cá nhân; không có điểm/thứ hạng khi phiên còn chạy. | Cao |
| **BR-GST-05** | Chọn nhân vật | Khi vào sảnh, người tham gia chọn con vật, màu và phụ kiện hoặc bấm ngẫu nhiên; xem trước ngay; không chọn thì hệ thống gán một nhân vật ngẫu nhiên. Sửa được trong lúc phòng còn ở trạng thái CHỜ. | Trung bình |
| **BR-GST-06** | Tự chơi quiz công khai | Mục Thư viện của trang Quiz liệt kê quiz công khai (ảnh bìa, tên, tác giả, số câu, lượt chơi, đánh giá sao theo RB-101, RB-102), tìm theo tên hoặc tác giả; ai cũng tự chơi được, kể cả khách; đáp án đúng hiện sau mỗi câu, cuối bài có số câu đúng, điểm và tỷ lệ đúng; kết quả không lưu (RB-45). Link trang tự chơi dùng tên quiz (RB-152). Thẻ quiz có thêm nút Chơi để mở phòng live chơi cùng bạn bè; khách bấm Chơi được nhắc đăng nhập và vẫn chọn tự chơi được (BR-42, RB-129). | Trung bình |

## **Phạm vi truy cập tối thiểu**

| Chủ thể | Được phép | Không được cấp mặc định |
| :---: | :---- | :---- |
| **Giáo viên** | Lớp, quiz và hoạt động của mình; báo cáo nhóm mình. | Lớp/bài làm/báo cáo giáo viên khác. |
| **Người học** | Lớp mình, hoạt động được giao, lượt và kết quả cá nhân. | Roster đầy đủ, lượt người khác; đáp án trước công bố. |
| **Khách live** | Câu/timer live mở; leaderboard cuối phiên và kết quả cá nhân. | Live lớp, báo cáo nhóm; khôi phục bằng tên. |

PIN và link dùng để tìm hoạt động, không thay thế quyền đọc dữ liệu cá nhân. Tên hiển thị có thể trùng; hệ thống phải phân biệt được những người tham gia đó. Người vận hành chỉ được tiếp cận dữ liệu hỗ trợ theo chính sách được chốt trước pilot.

## **7.5 Yêu cầu về lớp timer và leaderboard**

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-CLS-01** | Quản lý lớp | Giáo viên tạo/sửa tên, mô tả, lưu trữ lớp của mình và mở lại lớp đã lưu trữ. | Cao |
| **BR-CLS-02** | Thành viên | Người học đăng nhập vào bằng mã hoặc quét mã QR do giáo viên hiển thị; giáo viên xem roster, đổi mã và loại thành viên. | Cao |
| **BR-CLS-03** | Giao hoạt động | Giao một lớp; lập danh sách được giao, thành viên vào sau được thêm khi bài còn mở (RB-146). Người ngoài không vào được chỉ bằng link/PIN. | Cao |
| **BR-CLS-04** | Theo dõi hoàn thành | Xem ai chưa bắt đầu/chưa tham gia, đang làm, đã nộp hoặc bị chốt. | Cao |
| **BR-CLS-05** | Truy cập của người học | Xem lớp mình và hoạt động được giao, kết quả cá nhân sau công bố; không xem roster đầy đủ. | Cao |
| **BR-LIV-01** | Timer câu hỏi | Cấu hình thời lượng trước mở live; đồng bộ đếm ngược; hết giờ khóa nhận; sau đó giáo viên chuyển câu hoặc hệ thống tự sang câu tiếp tùy chế độ (BR-LIV-03). | Cao |
| **BR-LIV-02** | Xếp hạng cuối live | Sau kết thúc hiển thị điểm giảm dần, đồng hạng, top 10 và hạng bản thân kèm nhân vật; không hiện email. | Cao |
| **BR-LIV-03** | Chế độ chuyển câu | Giáo viên chọn trước khi mở phòng: giáo viên chuyển câu (mặc định) hoặc tự động theo người tham gia. Ở chế độ tự động, người tham gia chọn xong thì sang câu tiếp ngay; giáo viên theo dõi tiến độ từng người và có thể kết thúc phiên. | Cao |

Danh sách được giao chốt tại lúc mở hoạt động. Đổi thành viên sau đó chỉ tác động hoạt động mới; không sửa quyền hoặc kết quả cũ. Lưu trữ lớp chặn người/hoạt động mới, vẫn giữ lịch sử và hoạt động đang mở.

Leaderboard chỉ ở cuối live (và bảng điểm giải đấu sau mỗi vòng, RB-113); không có xếp hạng dài hạn. Từ 05/12/2026 bài tự làm có giới hạn thời gian tuỳ chọn (RB-109) và live có điểm tốc độ tuỳ chọn, mặc định tắt (RB-110); xem Q06, Q12, Q16.

## **7.6 Yêu cầu nghiệp vụ cho quản trị viên tổ chức**

**Để phát triển sau (chủ dự án chốt 23/12/2026).** Các yêu cầu dưới đây giữ nguyên làm đặc tả, code đã có nhưng ẩn trên web. Tổ chức chỉ thêm việc quản lý tập trung cho trường, khoa có nhiều giảng viên; không chức năng nào ở các mục khác được đòi tổ chức hay vai trò trong tổ chức (RB-46).

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-ORG-01** | Đăng ký tổ chức | Người đại diện đăng ký tổ chức gói Enterprise (tên tổ chức, tên miền email tuỳ chọn) bằng một tài khoản chưa dùng để soạn quiz, dạy hay học; tài khoản đó thành tài khoản quản trị tổ chức và là quản trị viên đầu tiên (RB-44). Tên tổ chức không trùng tên tổ chức đã có, so không phân biệt hoa thường và khoảng trắng thừa; đổi tên tổ chức cũng theo quy tắc này. | Cao |
| **BR-ORG-02** | Mời thành viên | Nhập một hoặc nhiều email, chọn vai trò trong tổ chức (Quản trị, Giảng viên, Người học); hệ thống cho biết email nào đã có tài khoản trước khi gửi, và chặn email không hợp vai trò theo RB-44. | Cao |
| **BR-ORG-03** | Theo dõi lời mời | Xem trạng thái từng thành viên: đã tham gia, chờ chấp nhận, chưa kích hoạt, đã từ chối; gửi lại hoặc mời lại; đổi vai trò giữa Giảng viên và Người học; loại khỏi tổ chức. | Cao |
| **BR-ORG-04** | Phía người được mời | Email đã có tài khoản: nhận thông báo lời mời trong ứng dụng, chấp nhận hoặc từ chối (không gửi email). Email chưa có tài khoản: tài khoản được tạo, người nhận kích hoạt bằng liên kết rồi chấp nhận hoặc từ chối. | Cao |

Tài khoản thường không thuộc tổ chức nào dùng được mọi tính năng cá nhân: soạn quiz, xuất bản (kể cả công khai), live, tạo lớp, giao bài và làm bài, theo gói của mình (RB-46, RB-134). Vai trò Quản trị thuộc về tài khoản quản trị tổ chức, tài khoản chỉ dùng cổng quản trị (RB-43, RB-44).

## **7.7 Công cụ lớp học và phòng thi (v1.1)**

Nhóm này dành cho tài khoản gói Cá nhân Pro (RB-134), dùng trên lớp và trong phòng thi; không thay đổi cách chấm điểm, bảng điểm hay quyền của các nhóm khác. Trò chơi lớp học không có điểm trong bảng điểm lớp. Sơ đồ phòng và buổi thi là công cụ tổ chức thi của giảng viên, không thay hệ thống quản lý thi của trường.

| Nhóm | Yêu cầu | Quy tắc |
| :---: | :---- | :---- |
| Trò chơi lớp học | BR-18, BR-TEA-16, BR-TEA-17, BR-TEA-18 | RB-83 đến RB-86 |
| Phòng thi | BR-19, BR-TEA-19, BR-TEA-20, BR-TEA-21 | RB-87 đến RB-92 |
| Công cụ trên lớp | BR-TEA-22, BR-TEA-23 | RB-93, RB-94 |

# **8** **Quy tắc nghiệp vụ**

| Mã | Nội dung |
| :---: | :---- |
| **RB-01** | Quiz nháp được phép chưa đầy đủ; muốn xuất bản phải có tên và từ 1 đến 100 câu. |
| **RB-02** | Mỗi câu có nội dung không trống (tối đa 500 ký tự) và thuộc một dạng; lựa chọn, mục và đáp án theo dạng ở RB-02a đến RB-02h. Câu tạo trước v0.7 là trắc nghiệm một đáp án. |
| **RB-02a** | Trắc nghiệm một đáp án: đúng 4 lựa chọn, mỗi lựa chọn có chữ hoặc có ảnh (RB-155), đúng 1 đáp án đúng. |
| **RB-02b** | Nhiều đáp án: đúng 4 lựa chọn, mỗi lựa chọn có chữ hoặc có ảnh (RB-155), ít nhất 1 đáp án đúng. Đúng khi chọn đủ các đáp án đúng và không chọn thừa; không có điểm từng phần. |
| **RB-02c** | Đúng/Sai: hai lựa chọn cố định Đúng, Sai; một đáp án đúng. |
| **RB-02d** | Điền đáp án: 1 đến 10 đáp án chấp nhận, mỗi đáp án tối đa 100 ký tự. Đúng khi khớp một đáp án chấp nhận. Giảng viên chọn có phân biệt chữ hoa hay không (mặc định không), có bỏ dấu tiếng Việt khi so hay không (mặc định không), có bỏ mọi khoảng trắng hay không (mặc định chỉ gộp khoảng trắng liền nhau và bỏ ở hai đầu); đáp án số so theo giá trị, chấp nhận dấu phẩy hoặc dấu chấm thập phân. |
| **RB-02e** | Sắp xếp thứ tự: 3 đến 6 mục không trống, giảng viên nhập theo thứ tự đúng; người làm thấy các mục đã trộn. Đúng khi đúng toàn bộ thứ tự. |
| **RB-02f** | Ghép cặp: 3 đến 6 cặp, hai vế không trống; người làm thấy vế phải đã trộn. Đúng khi mọi cặp đều đúng. |
| **RB-02g** | Khảo sát: 2 đến 6 lựa chọn không trống, không có đáp án đúng. |
| **RB-02h** | Trả lời mở: người làm nhập chữ, tối đa 500 ký tự mặc định (giảng viên đặt đến 2000); không có đáp án đúng. |
| **RB-03** | Chỉ quiz đã xuất bản hợp lệ mới mở được phiên live hoặc bài được giao. |
| **RB-04** | Mỗi hoạt động giữ nguyên bộ nội dung tại thời điểm mở, gồm cả giải thích đáp án (RB-103); sửa quiz không đổi bài đang làm hoặc báo cáo cũ. Ngoại lệ duy nhất với nội dung: chủ hoạt động thêm đáp án chấp nhận cho câu điền của chính hoạt động đó (RB-104), quiz gốc không đổi. Tên hoạt động sửa được (RB-105). |
| **RB-05** | Phiên live có vòng đời CHỜ → ĐANG CHẠY → KẾT THÚC; không quay ngược hoặc mở lại trong MVP. |
| **RB-06** | PIN gồm 6 chữ số, không trùng giữa các phòng đang mở; phòng kết thúc không nhận người mới. |
| **RB-07** | Chỉ nhận khách mới khi live còn CHỜ. Người đã vào được nối lại khi phiên chạy nếu quyền truy cập còn hợp lệ. |
| **RB-08** | Giáo viên chỉ bắt đầu live khi có ít nhất một người tham gia. Ở chế độ giáo viên chuyển câu, giáo viên điều khiển chuyển câu và hệ thống không tự chuyển; ở chế độ tự động theo RB-38. Cả hai chế độ chỉ tính điểm tốc độ khi giảng viên bật lúc tạo phiên (RB-110). |
| **RB-09** | Mỗi người chỉ có một lượt/phiên: live lớp theo tài khoản, live mở theo danh tính khách. Chỉ nhận câu đang mở, trước hạn; không đổi lựa chọn đã nhận. |
| **RB-10** | Gửi lặp cùng câu và lựa chọn không tạo thêm đáp án hoặc điểm, kể cả khi phiên vừa chuyển câu hoặc kết thúc. |

## **7.8 Quản trị hệ thống cho đội vận hành (E16)**

Đội vận hành Classail (tài khoản có cờ quản trị nền tảng, RB-98) dùng app quản trị riêng để theo dõi và vận hành toàn nền tảng. Mục này không đổi quyền của quản trị tổ chức (mục 7.6): quản trị tổ chức vẫn chỉ quản lý trong tổ chức của mình. Quản trị nền tảng chỉ thấy số đếm tổng hợp, không thấy bài làm, điểm hay đáp án của người học. Thanh toán chưa qua hệ thống: đội vận hành ghi tay việc gán, gia hạn gói.

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-33** | Tổng quan hệ thống | Xem số tài khoản, tổ chức, quiz, lượt live, lượt làm bài, người hoạt động, hàng chờ kiểm duyệt và báo cáo, tổ chức sắp hết hạn gói, ngân sách AI và tình trạng dịch vụ trên một trang; xem xu hướng theo ngày (RB-115). | Cao |
| **BR-34** | Quản lý tổ chức | Tìm, lọc tổ chức theo tên, tên miền, gói, trạng thái; xem chi tiết bằng số đếm; tạm khoá kèm lý do và mở khoá (RB-116). | Cao |
| **BR-35** | Gói dịch vụ và hạn mức | Quản lý danh mục gói (hạn mức thành viên, lớp, live lớp đồng thời, lượt AI mỗi tháng); gán, gia hạn, đổi gói cho tổ chức kèm ghi chú thanh toán; hệ thống áp hạn mức và xử lý khi hết hạn (RB-117). | Cao |
| **BR-36** | Quản lý tài khoản | Tra cứu tài khoản theo email, tên; xem tổ chức, vai trò, số quiz công khai, số báo cáo; khoá kèm lý do và mở khoá (RB-118). | Cao |
| **BR-37** | Chi phí AI | Xem lượt gọi AI, token, chi phí, tỉ lệ lỗi theo ngày, mô hình, tính năng; tổ chức và tài khoản dùng nhiều nhất; cảnh báo khi gần chạm ngân sách tháng (RB-119). | Trung bình |
| **BR-38** | Thông báo hệ thống | Tạo dải thông báo bảo trì, sự cố bằng tiếng Việt và tiếng Anh, có giờ bắt đầu, kết thúc, cho mọi người hoặc một tổ chức (RB-120). | Trung bình |

| Mã | Nội dung |
| :---: | :---- |
| **RB-115** | Tổng quan chỉ gồm số tổng hợp: tài khoản (chưa xoá), tổ chức, quiz công khai và riêng tư, lượt live, lượt làm bài; tài khoản hoạt động 7 và 30 ngày (có soạn quiz, làm bài, vào hoặc mở live); tài khoản, tổ chức mới trong tuần (từ 00:00 thứ Hai giờ Việt Nam); số quiz chờ duyệt và quiz có báo cáo chưa xử lý; số tổ chức theo trạng thái gói (RB-117); chi phí AI tháng này so với ngân sách; database và Redis còn chạy không, phiên bản API. Xu hướng theo ngày giờ Việt Nam, 1 đến 90 ngày. |
| **RB-116** | Quản trị nền tảng tạm khoá tổ chức kèm lý do (1–500 ký tự). Khi khoá, thành viên không dùng được tính năng của tổ chức (lớp, môn, bài giao, live lớp, quản trị tổ chức) và thấy thông báo "Tổ chức đang bị tạm khoá"; tài khoản cá nhân, quiz riêng và live bằng PIN tự do vẫn dùng. Dữ liệu không bị xoá; mở khoá thì dùng lại như trước. Chi tiết tổ chức chỉ có số đếm (thành viên theo vai trò, lớp, môn, hoạt động 30 ngày), gói, mức đã dùng, lịch sử gói và các thao tác của quản trị nền tảng với tổ chức. |
| **RB-117** | Mỗi gói có mã (duy nhất, không đổi), tên, hạn mức thành viên, lớp, live lớp đồng thời, lượt AI mỗi tháng và ghi chú giá. Có sẵn ba gói: Dùng thử, Tiêu chuẩn, Mở rộng. Tổ chức chưa gán gói dùng hạn mức gói Tiêu chuẩn; gói của tài khoản cá nhân theo RB-125, RB-126, RB-134. Gán gói ghi một dòng lịch sử (gói, ngày bắt đầu, ngày hết hạn hoặc không hết hạn, ghi chú, người gán). Còn 7 ngày trở xuống: "sắp hết hạn", quản trị tổ chức thấy cảnh báo. Hết hạn: 7 ngày ân hạn vẫn dùng bình thường; sau đó tổ chức chỉ đọc: không tạo lớp, giao bài, mở live lớp, mời thành viên; xem dữ liệu, bảng điểm, xuất file vẫn được. Vượt hạn mức thì không tạo thêm, thông báo nêu hạn mức của gói; hạ hạn mức không xoá dữ liệu đã có. Hết lượt AI của tháng thì tính năng AI của tổ chức chuyển chấm tay như khi chạm ngân sách. Gói ngừng bán không gán mới được; tổ chức đang dùng giữ nguyên. |
| **RB-118** | Quản trị nền tảng khoá tài khoản kèm lý do (1–500 ký tự): tài khoản không đăng nhập được, phiên đang mở bị từ chối, quiz công khai của tài khoản thôi hiện ở trang công khai tới khi mở khoá. Không khoá được quản trị nền tảng hay chính mình. Quản trị nền tảng không đổi vai trò trong tổ chức, không cấp cờ quản trị nền tảng (RB-98) và không xoá tài khoản (RB-63). Chi tiết tài khoản chỉ có tổ chức và vai trò, số quiz công khai, số báo cáo vi phạm, lần đăng nhập gần nhất. |
| **RB-119** | Mỗi lượt gọi AI ghi tính năng (chấm tự luận, kiểm duyệt quiz), mô hình, tổ chức, tài khoản, token vào, token ra, chi phí, thời gian phản hồi, kết quả (thành công hay lỗi); không lưu nội dung gửi tới AI ở bảng này. Báo cáo theo khoảng tối đa 92 ngày. Cảnh báo khi chi phí tháng (giờ Việt Nam) đạt 80% ngân sách. |
| **RB-120** | Thông báo hệ thống có mức Thông tin hoặc Cảnh báo, nội dung tiếng Việt và tiếng Anh (mỗi bản 1–300 ký tự), giờ bắt đầu, giờ kết thúc, phạm vi mọi người hoặc một tổ chức. Web hiện dải thông báo ở đầu trang theo ngôn ngữ người dùng, không hiện ở màn live; thông báo Thông tin người dùng ẩn được, Cảnh báo hiện tới hết giờ. Gỡ thông báo thì thôi hiện ngay và giữ lịch sử. Không gửi email hay thông báo đẩy. |
| **RB-121** | Mọi thao tác khoá, mở khoá, gán gói, sửa gói, tạo, sửa, gỡ thông báo của quản trị nền tảng ghi nhật ký thao tác (RB-69). |

| Mã | Dữ liệu | Thuộc tính chính |
| :---: | :---- | :---- |
| **DR-33** | Gói dịch vụ và lịch sử gói | Gói: mã, tên, mô tả, bốn hạn mức, ghi chú giá, đang bán. Lịch sử gói của tổ chức: gói, ngày bắt đầu, ngày hết hạn, ghi chú, người gán. Tổ chức lưu gói hiện tại, ngày hết hạn, thời điểm và lý do tạm khoá (RB-116, RB-117). |
| **DR-34** | Thông báo hệ thống | Mức, nội dung tiếng Việt và tiếng Anh, giờ bắt đầu, kết thúc, tổ chức (tuỳ chọn), người tạo, thời điểm gỡ (RB-120). |
| **DR-35** | Lượt gọi AI mở rộng, khoá tài khoản | Lượt gọi AI thêm tính năng, tổ chức, tài khoản, token, thời gian phản hồi (RB-119). Tài khoản lưu thời điểm và lý do khoá (RB-118). |

| Mã | Tiêu chí | Quy tắc |
| :---: | :---- | :---- |
| **AC-52** | Quản trị nền tảng mở trang tổng quan thấy số tài khoản, tổ chức, hàng chờ, chi phí AI tháng khớp dữ liệu; giảng viên gọi cùng API nhận lỗi không có quyền. | RB-115 |
| **AC-53** | Tạm khoá tổ chức ĐH KHTN: giảng viên của tổ chức mở lớp thấy "Tổ chức đang bị tạm khoá", vẫn soạn quiz riêng và mở live PIN; mở khoá thì lớp dùng lại bình thường. | RB-116 |
| **AC-54** | Gán gói Dùng thử (10 lớp) hết hạn hôm qua: tổ chức vẫn tạo lớp; 8 ngày sau, tạo lớp bị chặn với thông báo gói đã hết hạn, bảng điểm vẫn xem và xuất được. Tổ chức có 10 lớp tạo lớp thứ 11 nhận thông báo nêu hạn mức. | RB-117 |
| **AC-55** | Khoá tài khoản giảng viên: đăng nhập lại bị từ chối, phiên đang mở nhận lỗi tài khoản bị khoá, quiz công khai của người đó biến khỏi Thư viện, nhóm của người đó biến khỏi Cộng đồng; mở khoá thì trở lại như cũ. | RB-118 |
| **AC-56** | Chấm thử một bài tự luận bằng AI: trang chi phí AI tăng một lượt ở tính năng chấm tự luận, đúng tổ chức, có token và chi phí. | RB-119 |
| **AC-57** | Tạo thông báo Cảnh báo cho mọi người từ 08:00: người dùng web thấy dải thông báo đúng ngôn ngữ trong giờ hiệu lực, không thấy ở màn live; gỡ thông báo thì dải biến mất. | RB-120 |
| **AC-58** | Phiên live chế độ giáo viên chuyển câu, ba câu (một đáp án, khảo sát, Đúng/Sai), màn chiếu và hai điện thoại. Câu 1: A chọn đúng, B chọn sai; trước khi hết giờ không điện thoại nào thấy đúng sai, kể cả trong dữ liệu trả về; hết giờ thì A thấy "Đúng", B thấy "Sai" kèm đáp án đúng, không ai thấy điểm, hạng hay giải thích. Câu 2 (khảo sát) hết giờ chỉ hiện "Đã ghi nhận". Câu 3 B không trả lời: hết giờ thấy "Sai" kèm đáp án đúng. Phiên chế độ tự động cùng quiz: không điện thoại nào thấy đúng sai trước khi phiên kết thúc. | BR-GST-04; RB-16; RB-39 |

Các quy tắc ở mục 8 là baseline chi tiết. Các mặc định ở mục 11.2 đã chốt ngày 10/11/2026: giữ nguyên baseline.

## **7.9 Lớp, nhóm học và tích hợp LMS theo gói cá nhân (v1.1, E17)**

Bản đầu của mục này (08/12/2026) cho chủ không gian cá nhân đủ quyền Giảng viên. Chủ dự án sửa lại ngày 23/12/2026: ai cũng tạo được lớp hoặc nhóm học, nhưng **gói của người tạo** quyết định lớp đó có tính năng gì. Gói Miễn phí đủ để lập nhóm cùng ôn tập; gói Cá nhân Pro dành cho giảng viên, gia sư cần quản lý lớp, chống gian lận và nối LMS của trường. Người học không phải trả tiền.

Về dữ liệu, mỗi tài khoản có lớp được cấp một không gian cá nhân để chứa môn học, lớp và danh sách sinh viên. Không gian này là chi tiết bên trong hệ thống, không hiện trên giao diện và không phải tổ chức mà người dùng phải đăng ký hay được mời vào. Thanh toán vẫn ghi tay như mục 7.8.

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-39** | Lớp cho mọi tài khoản | Tài khoản thường tạo lớp và giao bài ngay, không cần tổ chức hay vai trò được cấp. Người học vào bằng mã, link, nút Tham gia hoặc được duyệt (RB-144); chủ lớp gói Cá nhân Pro nhập được danh sách từ file (RB-46, RB-122 đến RB-124). | Cao |
| **BR-40** | Gói cá nhân | Mỗi tài khoản dùng gói Miễn phí hoặc Cá nhân Pro. Gói quyết định tính năng (RB-134) và hạn mức (RB-125). Đội vận hành gán, gia hạn gói và ghi tay thanh toán; hệ thống xử lý khi hết hạn (RB-126). | Cao |
| **BR-41** | Loại nhóm | Người tạo chọn loại nhóm lúc tạo. Loại quyết định nhóm có chức năng gì và không đổi được về sau; hiện chỉ có loại Lớp học, các loại khác hiện "Đang được phát triển" (RB-127). | Trung bình |
| **BR-44** | Tự nối LMS qua LTI 1.3 | Tài khoản gói Cá nhân Pro tự khai báo Moodle, Canvas hay LMS khác hỗ trợ LTI 1.3 ngay trong Classail và dùng được luôn, không chờ duyệt: chọn bài của mình cho hoạt động trên LMS, sinh viên mở bài từ LMS, điểm về sổ điểm LMS (RB-136 đến RB-138). | Cao |

| Mã | Nội dung |
| :---: | :---- |
| **RB-122** | Mỗi tài khoản thường có tối đa một không gian cá nhân, hệ thống tự tạo khi tài khoản đó tạo lớp hoặc môn học lần đầu; không tạo sẵn lúc đăng ký, không hỏi tên. Về dữ liệu là tổ chức loại Cá nhân; giao diện không nhắc tới không gian hay tổ chức. Lớp mới luôn nằm trong không gian cá nhân của người tạo. Tài khoản quản trị tổ chức không có không gian cá nhân (RB-43). |
| **RB-123** | Người tạo là Chủ nhóm, mỗi nhóm một chủ. Chủ nhóm mời người cùng dạy bằng vai trò Admin (RB-142, sửa 25/12/2026). Chủ nhóm và Admin không mang vai trò Giảng viên hay Quản trị của tổ chức nào. Quyền trên lớp chỉ dựa vào hai điều: vai trò trong lớp và gói của Chủ nhóm có tính năng đó (RB-134). Người học là Thành viên của lớp; không cần vai trò Người học. Một tài khoản vừa làm chủ lớp này vừa học lớp khác được; Chủ nhóm và Admin không làm bài trong chính lớp đó. |
| **RB-124** | Chủ xoá tài khoản (RB-63) thì các lớp chuyển lưu trữ, không nhận người mới, không giao bài mới, yêu cầu đang chờ tự đóng (RB-144); người học vẫn xem kết quả của mình, Admin vẫn xem được nhóm nhưng không thành chủ. Quản trị nền tảng tạm khoá được không gian cá nhân (RB-116); khi bị khoá, chủ vẫn soạn quiz và mở live bằng PIN. |
| **RB-125** | Hạn mức tính theo chủ. Miễn phí: 3 lớp chưa lưu trữ, 50 người học (đếm mỗi người một lần trên mọi lớp của chủ, gồm cả Admin), 1 Admin mỗi nhóm, không hết hạn. Cá nhân Pro: 30 lớp, 500 người học, 10 Admin mỗi nhóm, 3 live lớp đồng thời, 500 lượt AI mỗi tháng, 3 LMS. [Cần chốt] giá gói Cá nhân Pro. Tài khoản chưa được gán gói dùng Miễn phí. Vượt hạn mức thì chặn việc tạo thêm và nêu hạn mức; người vào bằng mã, bấm Tham gia hoặc xin vào khi lớp hết chỗ thấy thông báo báo cho chủ lớp; duyệt người xin vào khi hết chỗ cũng bị chặn. Đội vận hành gán Cá nhân Pro kèm ngày hết hạn (hoặc không hết hạn, kể cả gán miễn phí để dùng thử); gán, gia hạn ghi lịch sử gói và nhật ký như RB-117, RB-121. |
| **RB-126** | Cá nhân Pro hết hạn: còn 7 ngày trở xuống thì chủ thấy cảnh báo; 7 ngày ân hạn dùng bình thường; sau đó về Miễn phí. Khi đó dữ liệu giữ nguyên, bảng điểm đã có vẫn xem và xuất được (chỉ đọc), tính năng Pro khoá lại, tạo lớp và thêm người học theo hạn mức Miễn phí. Lớp cũ vượt hạn mức vẫn dùng được tính năng Miễn phí. Admin đang có giữ nguyên, không đặt thêm khi đã quá số của gói Miễn phí. Bài đang mở giữ nguyên cài đặt (kể cả chống gian lận, gửi điểm về LMS) tới khi đóng. Nâng lại Pro thì mọi thứ mở lại như cũ. |
| **RB-127** | Mỗi nhóm có một loại, chọn lúc tạo, bắt buộc và không đổi được. Loại quyết định nhóm có những chức năng nào, gói của Chủ nhóm quyết định chức năng nào đang dùng được (RB-134). Hiện chỉ chọn được **Lớp học**; Câu lạc bộ và Nhóm tự học hiện trong danh sách kèm nhãn "Đang được phát triển", máy chủ từ chối nếu gửi loại chưa mở. Mọi lớp và nhóm học đã có trở thành loại Lớp học, tên, mã, thành viên và chức năng giữ nguyên. Sửa 25/12/2026, thay quy tắc cũ coi loại chỉ là tên gọi. |
| **RB-134** | Tính năng của lớp theo gói của chủ lớp, máy chủ kiểm ở từng thao tác. **Mọi gói:** tạo lớp, mã và link vào lớp, Công khai hoặc Riêng tư, bảng tin, đặt Admin theo hạn mức, giao bài cho lớp hoặc bằng link, giới hạn thời gian làm bài, xem kết quả từng bài, mở live bằng PIN, giải đấu cấp lớp khi tính năng này được bật. **Chỉ Cá nhân Pro:** môn học và học kỳ; nhập danh sách và thêm sinh viên theo MSSV; live lớp ghép kết quả theo MSSV (RB-58); bảng điểm lớp và xuất file; chống gian lận khi làm bài (RB-107); tích hợp LMS (BR-44); kiểm tra giấy, AI gợi ý điểm, trò chơi lớp học và phòng thi khi các tính năng này được bật. Gọi tính năng Pro khi không có gói thì máy chủ từ chối với mã lỗi riêng; giao diện vẫn cho thấy tính năng kèm nhãn Pro và lối xem gói, không ẩn im lặng. Gói chỉ xét ở chủ lớp, không xét ở Admin hay người học. |
| **RB-135** | Dữ liệu tạo trước khi bỏ vai trò tổ chức: lớp, môn học đang nằm trong một tổ chức giữ nguyên chỗ; chủ lớp và người học của lớp dùng tiếp như trước mà không cần vai trò trong tổ chức, tính năng Pro theo gói của tổ chức đó. Không tự chuyển lớp cũ sang không gian cá nhân. |
| **RB-136** | Khai báo LMS: tài khoản gói Cá nhân Pro thêm, sửa, tắt, xoá LMS của mình (tối đa 3) bằng các giá trị chuẩn LTI 1.3; lưu xong dùng ngay. Chỉ người khai báo thấy và sửa LMS đó. Một cặp Platform ID và Client ID chỉ khai báo một lần trên toàn hệ thống. Địa chỉ của LMS phải là https và là địa chỉ công khai trên Internet; máy chủ kiểm lúc lưu và mỗi lần gọi, không đi theo chuyển hướng. Đội vận hành thấy mọi LMS, tắt được từng LMS và giữ công tắc chung; thêm, sửa, tắt, xoá ghi nhật ký. |
| **RB-137** | Nhận diện người dùng từ LMS: **LMS tự khai báo** không được Classail tin về danh tính, vì người giữ LMS có thể tự ghi email bất kỳ. Người mở bài phải đăng nhập Classail bằng tài khoản của chính mình trên trình duyệt đó; lần đầu xác nhận nối tài khoản với LMS, các lần sau còn phiên đăng nhập thì vào thẳng. LMS tự khai báo không tạo tài khoản, không cấp phiên đăng nhập và không ghép tài khoản theo email. **LMS đã xác minh** là LMS được đội vận hành xác nhận thuộc trường, kèm tên miền email: sinh viên được đăng nhập và tạo tài khoản tự động theo email thuộc tên miền đó như ADR-0013. Xác minh chỉ làm việc đăng nhập thuận tiện hơn, không phải điều kiện để dùng LTI. |
| **RB-138** | Bài và điểm qua LMS: chỉ mở và chọn được bài do người khai báo LMS đó làm chủ; với LMS đã xác minh do đội vận hành khai báo, giảng viên chọn bài của mình nếu có gói Cá nhân Pro. Sinh viên mở bài giao cho lớp thì được thêm vào lớp và danh sách được giao khi bài còn mở, tính vào hạn mức người học. Khi bài đóng, điểm thang 10 gửi về cột điểm của hoạt động đó; điểm trên LMS lệch thì lấy điểm trên Classail làm gốc. Gói Pro của chủ bài hết hạn (sau ân hạn): không khai báo LMS, không chọn bài mới; hoạt động có bài đang mở vẫn chạy và gửi điểm tới khi bài đóng. |

| Mã | Dữ liệu | Thuộc tính chính |
| :---: | :---- | :---- |
| **DR-36** | Loại tổ chức, chủ không gian, loại gói, loại nhóm | Tổ chức thêm loại (Enterprise, Cá nhân) và chủ (chỉ với loại Cá nhân; mỗi tài khoản tối đa một). Gói thêm loại (Tổ chức, Cá nhân) và danh sách tính năng (RB-134). Lớp thêm loại nhóm (RB-127); giá trị Nhóm học cũ chuyển thành Lớp học. Mở rộng DR-11, DR-33 (RB-122, RB-125, RB-127). |
| **DR-37** | LMS của người dùng | LMS thêm tài khoản khai báo và trạng thái (Tự khai báo, Đã xác minh, thời điểm và người xác minh); tên miền email chỉ có ở LMS đã xác minh. Mỗi người khai báo có một khoá ký riêng của Classail cho các LMS của họ; phần bí mật của khoá chỉ lưu ở dạng mã hoá, không hiện ở API, giao diện hay nhật ký, và xoá cùng tài khoản. Không lưu khoá riêng của LMS hay id_token (RB-136, RB-137). |

| Mã | Tiêu chí | Quy tắc |
| :---: | :---- | :---- |
| **AC-59** | Tài khoản mới `gv.doclap@hcmus.edu.vn`, không thuộc tổ chức nào, bấm "Tạo lớp": tạo được nhóm CSC10001 ngay; tạo nhóm thứ hai dùng lại cùng không gian. Không màn nào hỏi hay nhắc tới tổ chức. | RB-46, RB-122, RB-123 |
| **AC-60** | Tài khoản mới khác vào CSC10001 bằng mã, làm bài được giao và thấy điểm sau khi công bố; chủ xem kết quả từng bài. Chủ gói Miễn phí mở bảng điểm lớp hoặc bật chống gian lận thì bị chặn và thấy lối xem gói Cá nhân Pro. | RB-123, RB-134 |
| **AC-61** | Gói Miễn phí đã có 3 lớp: tạo lớp thứ 4 bị chặn, thông báo nêu hạn mức 3 lớp. Đội vận hành gán Cá nhân Pro: tạo được lớp thứ 4, bảng điểm và nhập danh sách mở ra ở cả các lớp cũ. Pro hết hạn quá 7 ngày: tạo lớp thứ 5 bị chặn, bảng điểm chỉ xem và xuất, lớp cũ vẫn giao bài thường. | RB-125, RB-126, RB-134 |
| **AC-62** | Mở "Tạo nhóm": chỉ chọn được Lớp học, Câu lạc bộ và Nhóm tự học ghi "Đang được phát triển"; gọi thẳng API với loại chưa mở bị từ chối. Tạo xong, Cài đặt nhóm hiện loại nhưng không có cách đổi. Một "Nhóm học" có từ trước mở ra là loại Lớp học, đủ thành viên, bài và điểm cũ. | RB-127 |
| **AC-69** | Giảng viên gói Cá nhân Pro tự khai báo Moodle, chọn một bài của mình cho hoạt động; sinh viên mở từ Moodle, đăng nhập Classail lần đầu, làm bài; đóng bài thì điểm hiện ở sổ điểm Moodle. Không bước nào cần đội vận hành hay tổ chức. | BR-44, RB-136, RB-138 |
| **AC-70** | Tài khoản gói Miễn phí mở mục Tích hợp LMS thấy giới thiệu và lối xem gói; gọi thẳng API khai báo LMS bị từ chối. | RB-134, RB-136 |
| **AC-71** | LMS tự khai báo gửi email `sv01@hcmus.edu.vn` của người khác: Classail không đăng nhập vào tài khoản đó, chỉ yêu cầu đăng nhập; mở bằng `sub` đã nối với tài khoản khác tài khoản đang đăng nhập thì bị từ chối. | RB-137 |
| **AC-72** | Khai báo LMS với địa chỉ `http://`, `localhost`, địa chỉ mạng nội bộ, hoặc địa chỉ công khai chuyển hướng về mạng nội bộ: bị từ chối, máy chủ không gọi tới đích nội bộ. | RB-136 |
| **AC-73** | Giảng viên có lớp trong tổ chức cũ bị gỡ vai trò: vẫn mở, giao bài và xem bảng điểm lớp đó; tạo lớp mới thì lớp nằm trong không gian cá nhân. | RB-46, RB-135 |

Ngoài phạm vi v1.1: loại nhóm khác Lớp học (nhóm tự học mà mọi thành viên cùng soạn quiz và giao bài cho nhau, câu lạc bộ), thanh toán trực tuyến, tổ chức cho trường (mục 5.4, 7.6). Mời người cùng dạy và phạm vi hiển thị của nhóm ở mục 7.12.

## **7.10 Chơi quiz công khai cùng bạn bè (v1.0)**

Trước 13/12/2026, quiz công khai chỉ tự chơi một mình và chỉ chủ quiz mở được live từ quiz đó. Từ bản này, ai có tài khoản cũng mở được một phòng live bằng PIN từ quiz công khai để chơi cùng bạn bè, như mở live từ quiz của mình. Khách vẫn tự chơi mà không cần tài khoản; mở phòng cần tài khoản để giữ phiên, bảng xếp hạng và báo cáo cho người mở (BR-01). Sảnh chờ được làm lại cho mọi phiên live, gồm cả live của giảng viên.

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-42** | Chơi quiz công khai cùng bạn bè | Thẻ quiz công khai (trang Quiz, mục Thư viện) có nút **Chơi** và lối **Tự chơi**. Người đã đăng nhập bấm Chơi thì mở ngay một phòng live bằng PIN từ quiz đó và làm chủ phòng; người chưa đăng nhập được nhắc đăng nhập, vẫn chọn tự chơi với tư cách khách được; chủ phòng chơi cùng trên chính thiết bị của mình (RB-128 đến RB-130). | Trung bình |
| **BR-43** | Sảnh chờ của chủ phòng | Sảnh chờ của mọi phiên live có khung tham gia (địa chỉ vào, PIN lớn, sao chép link, ẩn mã, mã QR), thông tin quiz, danh sách người vào, nút Bắt đầu và cột cài đặt phòng; chủ phòng chỉnh cách chuyển câu, thời gian mỗi câu, điểm tốc độ khi phòng còn CHỜ (RB-131, RB-132). Từ v1.1 chủ phòng chọn thêm chủ đề của phòng (BR-45). | Trung bình |

| Mã | Nội dung |
| :---: | :---- |
| **RB-128** | Mở phòng từ quiz công khai: tài khoản thường đã đăng nhập mở được phiên live mở bằng PIN từ quiz công khai của người khác, như từ quiz của mình. Không mở được: tài khoản quản trị tổ chức (RB-43), tài khoản bị khoá (RB-118). Quiz phải đang công khai, không chờ duyệt, không bị ẩn (RB-68) và tác giả không bị khoá; nếu không thì báo "Quiz không còn công khai" và không tạo phòng. Chỉ live mở: live lớp vẫn chỉ mở từ quiz của chính mình. Phiên chụp nội dung quiz lúc mở (RB-04); quiz thôi công khai hay bị ẩn sau đó không dừng phòng đã mở. Người mở là chủ phiên: phiên, bảng xếp hạng và báo cáo thuộc người đó; tác giả quiz không thấy phiên và báo cáo. Phòng mở theo mặc định giáo viên chuyển câu (RB-37), 30 giây mỗi câu (RB-25), điểm tốc độ tắt (RB-110); chủ phòng đổi trong sảnh (RB-132). Phòng không tăng số lượt chơi của quiz và không tính "đã tự chơi hết" để đánh giá sao (RB-45, RB-102). Mở phòng có giới hạn tần suất theo tài khoản (RB-70). |
| **RB-129** | Nút Chơi: trên thẻ quiz công khai, **Chơi** là nút chính, **Tự chơi** là lối phụ tới trang tự chơi (BR-GST-06). Bấm Chơi khi (a) đã đăng nhập bằng tài khoản thường: mở phòng theo RB-128 rồi vào sảnh chờ. Tài khoản đang có phòng CHỜ mở từ cùng quiz thì vào lại phòng đó, không tạo phòng mới; tải lại sảnh không tạo phòng mới. (b) chưa đăng nhập hoặc phiên đăng nhập đã hết: popup "Đăng nhập để mở phòng chơi cùng bạn bè" kèm một câu lý do (phòng cần tài khoản để giữ bảng xếp hạng và báo cáo; khách vẫn tự chơi được) và ba lựa chọn: **Đăng nhập** (nút chính) tới trang đăng nhập, xong thì quay lại và mở phòng như (a); **Đăng ký** tới trang đăng ký, xác minh xong quay lại như (a); **Tiếp tục với tư cách khách** tới trang tự chơi quiz đó, kết quả không lưu (RB-45). Đóng popup (nút đóng, phím Esc, bấm ra ngoài) thì ở lại trang. (c) tài khoản quản trị tổ chức: popup báo tài khoản này không mở phòng live (RB-43), không có nút Đăng nhập. |
| **RB-130** | Tham gia trên thiết bị này: trong sảnh của phiên live mở khi phòng còn CHỜ, chủ phòng bấm nút này để vào chính phòng đó như một người chơi. Màn người chơi mở ở tab mới của cùng trình duyệt, PIN điền sẵn, tên hiển thị điền sẵn tên tài khoản (sửa được, RB-40), chọn nhân vật như khách (RB-35); tab cũ giữ màn chủ phòng để chiếu và điều khiển. Chủ phòng khi chơi là một người tham gia của live mở như khách (RB-09): tính vào giới hạn 120 người (RB-100), có trong bảng xếp hạng, không gắn kết quả vào tài khoản. Màn chủ phòng không hiện đáp án trước khi câu khoá (RB-16), nên chủ phòng không biết đáp án sớm hơn người khác. Đã tham gia trên trình duyệt đó thì nút đổi thành "Mở màn người chơi". Live lớp không có nút này. |
| **RB-131** | Sảnh chờ của chủ phòng (mọi phiên live): khung tham gia gồm địa chỉ trang Vào phòng, PIN 6 chữ số cỡ lớn, nút Sao chép link vào thẳng phòng, nút Ẩn mã và mã QR; thông tin quiz (ảnh bìa, tên, số câu); vùng chờ hiện "Đang chờ người chơi…" khi chưa có ai, có người thì hiện danh sách kèm nhân vật (RB-42), nút loại người (RB-41) và số người trên 120 (RB-100); nút Bắt đầu (cần ít nhất một người, RB-08); cột cài đặt (RB-132). Ẩn mã che PIN và QR trên màn chủ phòng (ví dụ khi đang chia sẻ màn hình), chỉ đổi ở trình duyệt chủ phòng; người đã có PIN vẫn vào được. Màn hẹp thì cột cài đặt nằm dưới vùng chờ. |
| **RB-132** | Cột cài đặt sảnh chờ gồm ba nhóm. Lối chơi: cách chuyển câu (RB-37), thời gian mỗi câu 10 đến 300 giây (RB-25), điểm theo tốc độ (RB-110); lưu ở máy chủ, chủ phòng đổi được khi phòng còn CHỜ, khoá từ lúc bắt đầu (đổi sau đó bị chặn); phòng đã bắt đầu thì cột chỉ hiện giá trị. Hiển thị: hiện nhân vật, ẩn bảng xếp hạng cuối phiên trên màn chiếu (RB-42), từ v1.1 có thêm chủ đề của phòng (RB-139). Âm thanh: bật, tắt và âm lượng trên máy chủ phòng. Không có ở v1.0: chế độ đội, tắt tiếng máy người chơi, chỉ tên an toàn (vẫn không lọc tên tự động, Q13). |

| Mã | Tiêu chí | Quy tắc |
| :---: | :---- | :---- |
| **AC-63** | Tài khoản `sv.minhanh@hcmus.edu.vn`, không phải tác giả, bấm Chơi trên thẻ quiz công khai "CSC10001 Nhập môn lập trình" ở Thư viện: vào sảnh chờ của phòng mới có PIN, QR, chế độ giáo viên chuyển câu, 30 giây mỗi câu, điểm tốc độ tắt. Tải lại sảnh vẫn cùng PIN; quay lại Thư viện bấm Chơi lần nữa thì vào lại phòng đó. Tác giả quiz không thấy phiên này; số lượt chơi của quiz không đổi. | RB-128, RB-129 |
| **AC-64** | Chưa đăng nhập bấm Chơi: thấy popup với Đăng nhập, Đăng ký, Tiếp tục với tư cách khách. Chọn khách thì vào trang tự chơi quiz đó; chọn Đăng nhập, đăng nhập xong thì vào sảnh chờ của phòng mới cho quiz đó; phím Esc đóng popup và ở lại trang. Tài khoản quản trị tổ chức bấm Chơi thấy thông báo không mở được phòng; gọi API mở phòng nhận lỗi không có quyền. | RB-129, RB-43 |
| **AC-65** | Chủ phòng bấm "Tham gia trên thiết bị này", vào bằng tên điền sẵn; hai khách vào bằng điện thoại. Bắt đầu, chủ phòng trả lời ở tab người chơi và điều khiển ở tab chủ phòng; màn chủ phòng không hiện đáp án trước khi câu khoá; bảng xếp hạng cuối có ba người, chủ phòng có hạng. Phiên live lớp không có nút này. | RB-130 |
| **AC-66** | Trong sảnh, chủ phòng đổi sang chế độ tự động, 20 giây mỗi câu, bật điểm tốc độ rồi bắt đầu: phiên chạy đúng các giá trị đó, báo cáo ghi chế độ tự động. Sau khi bắt đầu, gọi API đổi thời gian mỗi câu bị chặn với lỗi trạng thái. Bấm Ẩn mã thì PIN và QR bị che trên màn chủ phòng, khách vẫn vào bằng PIN. | RB-131, RB-132 |
| **AC-67** | Quiz bị quản trị nền tảng ẩn sau khi trang Thư viện đã tải: bấm Chơi báo quiz không còn công khai, không tạo phòng; phòng mở từ quiz đó trước khi ẩn vẫn chạy tới khi kết thúc. Mở phòng liên tục vượt ngưỡng thì nhận "Bạn thao tác quá nhanh, thử lại sau N giây". | RB-128, RB-70 |
| **AC-68** | Trên staging, đăng ký/đăng nhập bằng Google và Microsoft; email có tài khoản (kể cả chờ kích hoạt) vào đúng tài khoản cũ; người có lời mời tổ chức thấy lời mời PENDING; sinh viên do giảng viên nhập được kích hoạt; tài khoản quản trị bị từ chối OAuth và vẫn đăng nhập email/mật khẩu được. | BR-TEA-24, RB-57, RB-133 |

## **7.11 Chủ đề Phòng Live theo mùa và ngày lễ (v1.1)**

Phòng Live hiện chỉ có một giao diện là Sân khấu biển đêm. Từ v1.1, giao diện này thành một trong 19 chủ đề. Mỗi chủ đề có bộ màu riêng và bộ icon nền chìm trượt chậm từ trên xuống. Thiết kế duyệt ngày 24/12/2026.

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-45** | Chủ đề Phòng Live | Mỗi phiên live có một chủ đề, dùng chung cho màn chiếu và màn của mọi người tham gia. Chủ phòng chọn một chủ đề hoặc để tự động đổi theo mùa và ngày lễ (RB-139 đến RB-141). | Trung bình |

Danh sách chủ đề và thời gian tự bật, tính cả ngày đầu và ngày cuối:

| Nhóm | Chủ đề | Thời gian tự bật |
| :---- | :---- | :---- |
| Bốn mùa | Xuân | Tháng 2 đến tháng 4 |
| Bốn mùa | Hạ | Tháng 5 đến tháng 7 |
| Bốn mùa | Thu | Tháng 8 đến tháng 10 |
| Bốn mùa | Đông | Tháng 11 đến tháng 1 |
| Ngày lễ Việt Nam | Tết Nguyên đán | 23 tháng Chạp đến mùng 7 tháng Giêng (âm lịch) |
| Ngày lễ Việt Nam | Giỗ Tổ Hùng Vương | 8/3 đến 10/3 âm lịch |
| Ngày lễ Việt Nam | Mừng đại lễ | 28/4 đến 2/5 và 31/8 đến 3/9 |
| Ngày lễ Việt Nam | Tết Trung thu | 8/8 đến 15/8 âm lịch |
| Ngày lễ Việt Nam | Nhà giáo Việt Nam | 13/11 đến 20/11 |
| Ngày lễ quốc tế | Giáng sinh | 15/12 đến 26/12 |
| Ngày lễ quốc tế | Năm mới | 27/12 đến 3/1 |
| Ngày lễ quốc tế | Ngày của phụ nữ | 6/3 đến 8/3 và 18/10 đến 20/10 |
| Ngày lễ quốc tế | Quốc tế Thiếu nhi | 30/5 đến 1/6 |
| Ngày lễ quốc tế | Halloween | 25/10 đến 31/10 |
| Quanh năm | Biển đêm, Vũ trụ, Rừng đêm, Phòng thí nghiệm, Bảng đen | Không tự bật, chỉ dùng khi chủ phòng chọn |

| Mã | Nội dung |
| :---: | :---- |
| **RB-139** | Chọn chủ đề: ở nhóm Hiển thị của cột cài đặt sảnh chờ (RB-132), chủ phòng chọn "Tự động theo ngày" hoặc một chủ đề cụ thể. Phiên mới luôn bắt đầu bằng "Tự động theo ngày". Lựa chọn lưu ở máy chủ, đổi được khi phòng còn CHỜ, khoá từ lúc bắt đầu; người đang ở sảnh thấy chủ đề mới mà không phải tải lại trang. Người tham gia không tự đổi chủ đề. Áp dụng cho mọi phiên live: live mở, live lớp, vòng live của giải đấu. Tự chơi, bài tự làm, trò chơi lớp học và đồng hồ phòng thi không đổi theo chủ đề. |
| **RB-140** | Tự động theo ngày: máy chủ tính theo ngày hiện tại ở Việt Nam (UTC+7), không theo giờ của máy người dùng. Đang trong thời gian của một ngày lễ thì dùng chủ đề của ngày lễ đó, ngoài ra dùng chủ đề của mùa. Hai ngày lễ trùng thời gian thì dùng ngày lễ bắt đầu trước cho tới khi hết. Ngày lễ âm lịch tính theo lịch Việt Nam; năm chưa có dữ liệu âm lịch thì bỏ qua các ngày lễ âm lịch. Ngày lễ có chủ đề chưa phát hành thì dùng chủ đề của mùa. Khi phòng còn CHỜ, chủ đề tính theo ngày đang xem; lúc bắt đầu thì chốt lại và giữ nguyên tới khi phiên kết thúc, kể cả khi phiên chạy qua nửa đêm. |
| **RB-141** | Trình bày: chủ đề chỉ đổi màu nền, thẻ, chữ, màu nhấn và icon nền; không đổi bố cục, nội dung hay cách chơi. Màu và chữ cái của bốn đáp án A–D giống nhau ở mọi chủ đề. Chữ đạt tương phản tối thiểu 4.5:1 trên nền và trên thẻ. Icon nền nằm dưới nội dung, không nhận thao tác, trình đọc màn hình bỏ qua, và đứng yên khi thiết bị bật giảm chuyển động. |

| Mã | Tiêu chí | Quy tắc |
| :---: | :---- | :---- |
| **AC-74** | Giảng viên mở phòng ngày 24/12, không đổi gì: màn chủ phòng và điện thoại của `sv.minhanh@hcmus.edu.vn` đều dùng chủ đề Giáng sinh. Giảng viên chọn Vũ trụ khi phòng còn CHỜ: hai màn cùng đổi mà không tải lại trang. Sau khi bắt đầu, gọi API đổi chủ đề bị chặn với lỗi trạng thái. | BR-45, RB-139, RB-140 |
| **AC-75** | Để tự động, chủ đề đúng theo ngày: 26/12/2026 là Giáng sinh, 27/12/2026 là Năm mới, 4/1/2027 là Đông, 30/1/2027 và 12/2/2027 là Tết Nguyên đán, 13/2/2027 là Xuân. Ngày 28/4/2034 (10/3 âm lịch) là Giỗ Tổ Hùng Vương, 29/4/2034 là Mừng đại lễ. Phiên bắt đầu lúc 23:50 ngày 26/12 giữ Giáng sinh tới khi kết thúc. Máy người dùng đặt sai ngày thì chủ đề không đổi. | RB-140 |
| **AC-76** | Ở từng chủ đề, màn câu hỏi trên máy tính và điện thoại 360px có bốn màu đáp án như nhau, chữ đạt tương phản 4.5:1. Bật giảm chuyển động trên thiết bị thì icon nền đứng yên. | RB-141, NFR-05 |

## **7.12 Nhóm: vai trò, Công khai và Riêng tư, bảng tin (v1.1)**

Trước 25/12/2026, lớp chỉ có một người quản lý và người học, phần dạy và phần học ở hai giao diện khác nhau. Từ mục này, lớp là một **nhóm**: mỗi người có vai trò riêng ở từng nhóm và mọi người dùng chung một trang nhóm, tab và nút hiện theo vai trò. Thiết kế duyệt ngày 25/12/2026, màn NH-01 đến NH-16.

Làm theo bốn đợt, mỗi đợt dùng được ngay: (1) gộp giao diện Trang chủ, Nhóm, Quiz và trang nhóm; (2) vai trò Admin, người vào sau làm được bài còn mở; (3) Công khai, Riêng tư, xin vào, Cộng đồng liệt kê nhóm, báo cáo nhóm; (4) bảng tin, gộp Hoạt động, bỏ thanh bên. Tới khi đợt tương ứng được merge, hệ thống giữ cách làm cũ: chỉ chủ lớp quản lý, danh sách được giao chốt lúc giao, trang Cộng đồng liệt kê quiz công khai.

| Mã | Tên yêu cầu | Mô tả nghiệp vụ | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **BR-46** | Vai trò trong nhóm | Chủ nhóm đặt một số thành viên làm Admin để cùng dạy: giao bài, mở live, xem bảng điểm, quản lý thành viên. Mỗi người thấy trang nhóm theo vai trò của mình (RB-142, RB-143, RB-149). | Cao |
| **BR-47** | Nhóm Công khai và Riêng tư | Chủ nhóm chọn ai vào được nhóm. Công khai: ai cũng xem và tham gia ngay. Riêng tư: người ngoài chỉ thấy phần giới thiệu, vào nhóm phải được duyệt hoặc có mã (RB-144, RB-145). | Cao |
| **BR-48** | Cộng đồng liệt kê nhóm | Trang Cộng đồng để tìm nhóm, xem giới thiệu, tham gia hoặc xin vào; khách xem được, đăng nhập khi muốn vào nhóm. Người đã đăng nhập báo cáo được nhóm vi phạm (RB-145, RB-148). | Cao |
| **BR-49** | Bảng tin nhóm | Mỗi nhóm có bảng tin gồm thông báo của Chủ nhóm, Admin và các mốc bài mới, live, công bố kết quả. Thành viên chỉ đọc (RB-147). | Trung bình |

Bảng quyền theo vai trò, máy chủ kiểm ở từng thao tác (RB-142):

| Việc | Chủ nhóm | Admin | Thành viên |
| :---- | :---: | :---: | :---: |
| Đổi tên, mô tả, Công khai hay Riêng tư, lưu trữ, mở lại nhóm | Có | Không | Không |
| Đặt hoặc thôi Admin | Có | Không | Không |
| Xem, đổi mã tham gia; duyệt, thêm, loại Thành viên | Có | Có | Không |
| Viết thông báo; sửa, xoá thông báo của mình | Có | Có | Không |
| Xoá thông báo của người khác | Có | Không | Không |
| Giao bài và mở live lớp từ quiz của mình | Có | Có | Không |
| Theo dõi, xem báo cáo mọi bài và bảng điểm của nhóm | Có | Có | Không |
| Sửa, đóng, mở lại, công bố, chấm lại một bài hay phiên | Mọi bài | Bài mình giao | Không |
| Tạo giải đấu cấp lớp; nối LMS với bài của nhóm | Có | Không | Không |
| Làm bài, vào live, xem điểm của mình | Không | Không | Có |
| Xem danh sách thành viên | Có | Có | Không, chỉ thấy Chủ nhóm và Admin |
| Rời nhóm | Không | Có | Có |

| Mã | Nội dung |
| :---: | :---- |
| **RB-142** | Vai trò tính riêng ở từng nhóm. Mỗi nhóm có đúng một Chủ nhóm là người tạo; chuyển chủ làm sau v1.0 (mục 5.4). Chủ nhóm đặt Admin từ Thành viên đã kích hoạt tài khoản, tối đa theo gói (RB-125); người được đặt nhận thông báo và có quyền ngay. Admin không đặt hay thôi Admin, không loại Admin khác hay Chủ nhóm. Tính năng Pro xét theo gói của Chủ nhóm, kể cả khi Admin thao tác (RB-134). Thành viên lên Admin thì kết quả cũ giữ nguyên, lượt đang làm dở của bài đang mở được chốt với phần đã lưu, không nhận bài mới. Thôi làm Admin thì trở lại Thành viên và chỉ làm được bài giao từ lúc đó, vì đã xem được đáp án của bài trước. |
| **RB-143** | Bài và phiên live của nhóm: Admin chỉ dùng quiz của chính mình; không ai sửa được quiz của người khác. Người giao bài và Chủ nhóm quản lý bài đó; Admin khác chỉ xem. Người điều khiển một phiên live là người mở phiên. Admin rời nhóm, bị loại, thôi vai trò hoặc xoá tài khoản thì bài và kết quả ở lại nhóm, Chủ nhóm quản lý tiếp; phiên live họ đang mở thì Chủ nhóm kết thúc được. |
| **RB-144** | Cách vào nhóm. **Công khai:** tài khoản thường bấm Tham gia là vào ngay. **Riêng tư:** bấm Xin vào nhóm, kèm lời nhắn tuỳ chọn tối đa 200 ký tự, rồi chờ Chủ nhóm hoặc Admin duyệt; mỗi người một yêu cầu đang chờ cho mỗi nhóm, tự huỷ được; bị từ chối thì gửi lại được sau 24 giờ. Ở cả hai loại, có mã hoặc link tham gia thì vào ngay, trừ người từng bị loại (RB-159); yêu cầu đang chờ của người vào ngay tự đóng. Yêu cầu mới báo cho Chủ nhóm và Admin, kết quả báo cho người xin; đều là thông báo trong ứng dụng. Nhóm mới mặc định Riêng tư; Chủ nhóm đổi lúc nào cũng được. Đổi sang Công khai phải xác nhận sau khi thấy những gì người ngoài sẽ xem được, các yêu cầu đang chờ được duyệt hết trong hạn mức; đổi sang Riêng tư thì thành viên giữ nguyên. Lưu trữ nhóm thì mọi yêu cầu đang chờ tự đóng, người xin được báo là nhóm đã lưu trữ; đóng kiểu này không tính là bị từ chối. Tài khoản quản trị tổ chức không vào nhóm (RB-43). |
| **RB-145** | Người ngoài thấy gì. **Mọi nhóm trong Cộng đồng:** tên, mô tả, loại, Công khai hay Riêng tư, tên hiển thị của Chủ nhóm, số thành viên. **Công khai thêm:** bảng tin (nhóm từng Riêng tư thì chỉ các mục từ lúc chuyển, RB-158), danh sách bài (tên, số câu, thời gian, trạng thái, số người đã làm), Admin. Người ngoài không bao giờ thấy câu hỏi, đáp án, PIN và nút vào phòng live, bài làm, điểm, danh sách thành viên, email. Nhóm riêng tư trả về cùng một câu trả lời cho mọi nội dung bị ẩn, không lộ có bao nhiêu bài. Cộng đồng tìm theo tên, mô tả, tên Chủ nhóm và lọc theo Công khai, Riêng tư; không hiện nhóm đã lưu trữ, bị ẩn, có chủ bị khoá (RB-118) hoặc chỗ chứa bị tạm khoá (RB-116). Nhóm công khai luôn hiện; nhóm riêng tư có công tắc "Hiện trong Cộng đồng", bật sẵn với nhóm mới. Lớp có trước khi có quy tắc này là Riêng tư và chưa hiện tới khi Chủ nhóm bật. |
| **RB-146** | Người vào sau: thành viên mới, vào bằng bất kỳ cách nào, làm được mọi bài đang mở của lớp như người có sẵn; giới hạn thời gian tính từ lúc họ bắt đầu (RB-109). Bài đã đóng trước khi họ vào thì không có lượt, ô trong bảng điểm để trống, không tính 0 (RB-60). Bài được mở lại (RB-105) thì cũng nhận họ. "Còn mở" nghĩa là Chủ nhóm hay người giao chưa đóng và chưa tới hạn nộp; người vào sau theo hạn chung của bài (RB-153). Báo cáo đếm số người được giao theo danh sách hiện tại của bài. |
| **RB-147** | Bảng tin: Chủ nhóm và Admin viết thông báo chỉ có chữ, từ 1 đến 2000 ký tự; địa chỉ web hiện thành liên kết; người viết sửa được và bài có nhãn "Đã sửa". Hệ thống tự thêm một mục khi giao bài, mở live lớp và công bố kết quả; đóng, mở lại hay kết thúc thì mục đó đổi trạng thái, không thêm mục mới. Người giao kèm được một câu nhắn vào mục giao bài. Mục mới nhất ở trên. Thành viên thấy nút làm bài, vào phòng, xem kết quả của chính mình trong mục. Không có bình luận, cảm xúc, tệp đính kèm hay ảnh. Thông báo mới báo cho thành viên trong ứng dụng. |
| **RB-148** | Báo cáo và ẩn nhóm: tài khoản đã đăng nhập báo cáo nhóm không phải của mình với lý do và ghi chú như RB-67, mỗi người một lần mỗi nhóm; Chủ nhóm không biết ai báo cáo. Quản trị nền tảng xem tên, mô tả, bảng tin của nhóm bị báo cáo, rồi bỏ qua báo cáo hoặc ẩn nhóm kèm lý do; không xem bài làm và điểm. Nhóm bị ẩn không hiện trong Cộng đồng, người ngoài mở link thấy "Không có nhóm này", không nhận người mới và không bật hiện lại được; người trong nhóm vẫn học tiếp. Chủ nhóm nhận thông báo kèm lý do. Ẩn, bỏ ẩn ghi nhật ký (RB-69). |
| **RB-149** | Một giao diện: tài khoản thường có năm mục trên đầu trang là Trang chủ, Cộng đồng, Nhóm, Quiz, Hoạt động; điện thoại dùng menu ☰. Khách thấy Trang chủ và Cộng đồng; khách có đường dẫn vẫn mở được Thư viện, tự chơi quiz công khai và vào live bằng PIN. Đăng nhập xong vào Trang chủ: bài cần làm, việc đang quản lý (gồm người chờ duyệt), nhóm của bạn. Mục Nhóm chia theo nhóm bạn quản lý và nhóm bạn tham gia. Mục Quiz có hai phần Của tôi và Thư viện (quiz công khai để tự chơi, chơi cùng bạn bè, nhân bản). Đường dẫn cũ của khu dạy và khu học tự chuyển sang trang mới. Mỗi nhóm có một cờ hiệu do hệ thống gán làm ảnh đại diện, không tải ảnh lên. |
| **RB-158** | Chuyển nhóm từ Riêng tư sang Công khai: người ngoài chỉ thấy các mục bảng tin tạo từ lúc chuyển, gồm cả thông báo lẫn mục hệ thống tự thêm; mục có trước đó chỉ người trong nhóm xem được, kể cả khi được sửa hay đổi trạng thái sau lúc chuyển. Danh sách bài và Admin vẫn hiện như RB-145. Hộp xác nhận nói rõ điều này. Chuyển xong thì mọi thành viên, gồm cả Admin, nhận thông báo trong ứng dụng rằng người ngoài sẽ xem được bảng tin từ nay. Chuyển đi chuyển lại nhiều lần thì tính theo lần chuyển sang Công khai gần nhất. Nhóm Công khai từ lúc tạo thì hiện mọi mục. |
| **RB-159** | Người từng bị loại: người bị Chủ nhóm hoặc Admin loại mà muốn vào lại, bằng mã, link hay nút Tham gia, ở cả nhóm Công khai lẫn Riêng tư, thì tạo yêu cầu chờ duyệt theo RB-144, gồm cả mốc 24 giờ sau khi bị từ chối; màn hình báo đang chờ duyệt. Người tự rời nhóm thì vào lại như người mới. Được duyệt, hoặc được Chủ nhóm, Admin thêm hay nhập từ file, thì trở lại Thành viên bình thường. Bài còn mở nhận họ từ lúc vào lại (RB-146), không phải từ lúc nhập mã. |

| Mã | Dữ liệu | Thuộc tính chính |
| :---: | :---- | :---- |
| **DR-38** | Nhóm và vai trò | Lớp (DR-09) thêm mô tả, Công khai hay Riêng tư, thời điểm chuyển sang Công khai gần nhất (RB-158), công tắc hiện trong Cộng đồng, thời điểm và lý do bị ẩn. Thành viên (DR-10) thêm vai trò Admin hay Thành viên và thời điểm đặt vai trò; Chủ nhóm lấy từ chủ của lớp, không lưu thành dòng thành viên (RB-142, RB-144, RB-145). |
| **DR-39** | Yêu cầu vào nhóm | Nhóm, tài khoản, lời nhắn, trạng thái (chờ, đã duyệt, từ chối, đã huỷ, đã đóng khi nhóm lưu trữ), thời điểm gửi và xử lý, người xử lý. Tối đa một yêu cầu đang chờ cho mỗi người và nhóm. Xoá tài khoản hay nhóm thì xoá theo (RB-144). |
| **DR-40** | Bảng tin và báo cáo nhóm | Mục bảng tin: nhóm, người viết, loại (thông báo, giao bài, live, công bố kết quả), nội dung chữ, hoạt động gắn kèm, thời điểm tạo và sửa (RB-147). Báo cáo: nhóm, người báo cáo, lý do, ghi chú, thời điểm, thời điểm xử lý (RB-148). |

| Mã | Tiêu chí | Quy tắc |
| :---: | :---- | :---- |
| **AC-77** | Chủ nhóm CSC10001 đặt `huy.pg@hcmus.edu.vn` làm Admin: Admin giao được bài từ quiz của mình, thấy báo cáo mọi bài và duyệt người xin vào; không thấy mục Cài đặt, gọi thẳng API đổi tên, lưu trữ, đặt Admin, loại Admin khác, đóng bài của Chủ nhóm đều bị từ chối. Chủ gói Miễn phí đặt Admin thứ hai: bị chặn và thấy lối xem gói. | RB-125, RB-142, RB-143 |
| **AC-78** | Admin đã giao một bài rồi bị loại khỏi nhóm: không mở được nhóm nữa; bài vẫn nhận bài làm, Chủ nhóm đóng và công bố được, bảng điểm giữ cột đó. | RB-143 |
| **AC-79** | Thành viên có lượt đang làm dở được đặt làm Admin: lượt được chốt với phần đã lưu, người đó xem được báo cáo nhưng không vào làm bài nào của nhóm. Thôi làm Admin: không làm được bài đang mở từ trước, làm được bài giao sau đó. | RB-142 |
| **AC-80** | `sv.minhanh@hcmus.edu.vn` bấm Tham gia một nhóm công khai: vào ngay và làm được bài còn mở; bài đã đóng để trống trong bảng điểm, trung bình không giảm. | RB-144, RB-146 |
| **AC-81** | Người ngoài mở nhóm riêng tư, kể cả gọi thẳng API: chỉ nhận tên, mô tả, loại, tên Chủ nhóm, số thành viên. Xin vào, chờ duyệt, được duyệt thì thấy bảng tin và bài. Người khác nhập mã thì vào ngay. Khách mở được trang giới thiệu, bấm Xin vào thì phải đăng nhập rồi quay lại đúng nhóm. | RB-144, RB-145 |
| **AC-82** | Người ngoài xem nhóm công khai đang có live lớp và bài mở: phản hồi của máy chủ không chứa PIN, câu hỏi, đáp án, tên thành viên, điểm hay email nào. | RB-145 |
| **AC-83** | Lớp có từ trước không xuất hiện ở Cộng đồng, dù tìm đúng tên, tới khi Chủ nhóm bật "Hiện trong Cộng đồng". Chủ nhóm đổi sang Công khai: thấy danh sách những gì sẽ lộ ra và phải xác nhận. | RB-144, RB-145 |
| **AC-84** | Quản trị nền tảng ẩn một nhóm bị báo cáo: nhóm biến khỏi Cộng đồng, người ngoài mở link thấy "Không có nhóm này", mã tham gia bị từ chối, thành viên vẫn làm bài; Chủ nhóm nhận lý do, không biết ai báo cáo. Bỏ ẩn thì trở lại như trước. | RB-148 |
| **AC-92** | Nhóm CSC10001 đang Riêng tư, có hai thông báo và một bài đã giao. Chủ nhóm chuyển sang Công khai rồi viết thông báo thứ ba: người ngoài, kể cả gọi thẳng API, chỉ nhận thông báo thứ ba trong bảng tin; thành viên thấy cả bốn mục và nhận thông báo nhóm đã Công khai. | RB-158 |
| **AC-93** | `sv.minhanh@hcmus.edu.vn` bị loại khỏi nhóm rồi nhập lại mã cũ: chưa vào được, thấy đang chờ duyệt, chưa có bài nào của nhóm; Admin duyệt thì vào và nhận bài còn mở. Một sinh viên tự rời nhóm rồi nhập mã: vào ngay. | RB-146, RB-159 |
| **AC-94** | Nhóm có hai người đang chờ duyệt, Chủ nhóm lưu trữ nhóm: danh sách chờ trống, cả hai nhận thông báo yêu cầu đã đóng vì nhóm lưu trữ. Mở lại nhóm: yêu cầu cũ không tự hiện lại, cả hai gửi yêu cầu mới được ngay, không phải chờ 24 giờ. | RB-24, RB-144 |

Ngoài phạm vi: loại nhóm khác Lớp học, chuyển Chủ nhóm (sau v1.0, mục 5.4), vai trò Trợ giảng, bình luận và đăng bài của Thành viên, tệp và ảnh trong bảng tin, AI kiểm duyệt tên nhóm và bảng tin, gợi ý nhóm theo sở thích.

## **8 Quy tắc nghiệp vụ tiếp theo**

| Mã | Nội dung |
| :---: | :---- |
| **RB-11** | Bài tự làm bắt buộc tài khoản; mỗi tài khoản có một lượt trong mỗi bài được giao. Giao lại cùng quiz tạo hoạt động độc lập. |
| **RB-12** | Bài được giao có vòng đời MỞ → ĐÓNG; giáo viên mở lại được bài đã đóng (ĐÓNG → MỞ, RB-105). Giáo viên mở và đóng thủ công, hoặc đặt hạn nộp để bài tự đóng (RB-153, RB-154); chưa có lịch mở tự động. Giới hạn thời gian (RB-109) chỉ chốt từng lượt, không đóng bài. |
| **RB-13** | Trước nộp khi bài còn mở, người học được sửa lựa chọn và tiếp tục dữ liệu đã lưu trên thiết bị khác. |
| **RB-14** | Nộp bài phải xác nhận; nộp xong không sửa hoặc làm lại. Nộp lặp chỉ trả về cùng trạng thái, không tạo lượt thứ hai. |
| **RB-15** | Đóng bài chốt lượt đã bắt đầu theo đáp án đã lưu; phân biệt tự nộp với bị chốt, và lý do chốt: đóng bài, tới hạn nộp (RB-154), hết giờ (RB-109) hay vượt số lần vi phạm (RB-108). Người chưa bắt đầu không bị tạo lượt điểm 0\. |
| **RB-16** | Kết quả được công bố khi live kết thúc hoặc bài tự làm đóng. Không tiết lộ đáp án đúng, giải thích đáp án (RB-103) hay tín hiệu suy ra đúng/sai cho người học trước đó. Bài tự làm được mở lại (RB-105) thì kết quả đã công bố ẩn lại cho tới khi đóng lần nữa. Ngoại lệ duy nhất: live ở chế độ giáo viên chuyển câu, sau khi câu hiện tại khoá (hết giờ, RB-26) mà giáo viên chưa chuyển câu, máy người học thấy mình đúng hay sai ở câu đó (chưa trả lời tính là sai) và đáp án đúng, như màn chiếu đã hiện cho cả phòng. Câu không chấm điểm (khảo sát, câu mở, RB-17a) chỉ báo "đã ghi nhận". Không báo điểm hay hạng giữa chừng (RB-28, RB-29); không có giải thích đáp án (RB-103); trước khi câu khoá không dữ liệu nào trả cho người học nói đúng sai. Chế độ tự động không có ngoại lệ này (RB-39). |
| **RB-17** | Mỗi câu đúng được 100 điểm; sai hoặc chưa trả lời được 0\. Ngoại lệ: live bật điểm tốc độ thì câu đúng được điểm theo RB-110. Độ chính xác, số đúng và bảng điểm lớp luôn tính theo số câu đúng. Độ chính xác bằng số đúng chia tổng số câu, nhân 100 và làm tròn hai chữ số thập phân. |
| **RB-17a** | Khảo sát và trả lời mở không chấm: không tính vào tổng điểm, số câu, số đúng/sai/chưa trả lời và độ chính xác; báo cáo vẫn hiện tỷ lệ chọn từng lựa chọn (khảo sát) và danh sách câu trả lời (trả lời mở). Thứ tự trộn của sắp xếp và ghép cặp chốt một lần khi mở hoạt động; mọi người cùng hoạt động thấy cùng thứ tự. |
| **RB-18** | Kết thúc live sớm vẫn dùng tổng số câu của quiz để tính độ chính xác. Sai và chưa trả lời là hai số liệu tách riêng. |
| **RB-19** | Quyền gắn chủ sở hữu, vai trò trong nhóm (RB-142), lượt làm hoặc danh sách được giao; ID, PIN, link, mã lớp hay tên không cấp quyền dữ liệu người khác. |
| **RB-20** | Khi lưu, nộp hoặc chuyển câu trùng lúc đóng/kết thúc, hệ thống xác định một thứ tự hiệu lực; không nhận đáp án mới sau thời điểm đã đóng. |

Ví dụ: quiz 5 câu, đúng 3, sai 1 và chưa trả lời 1 cho kết quả 300 điểm, độ chính xác 60%. Với báo cáo từng câu, mẫu số là tổng lượt đã được chốt trong hoạt động; không có lượt thì hiển thị chưa có dữ liệu.

## **8 Quy tắc lớp timer và leaderboard**

| Mã | Nội dung |
| :---: | :---- |
| **RB-21** | Mỗi lớp do một giáo viên sở hữu; thành viên là tài khoản vào bằng mã, link, nút Tham gia, được duyệt (RB-144) hoặc do Chủ nhóm, Admin nhập từ file (RB-46, RB-56). Nhập lặp hay vào mã lớp lặp không tạo thành viên trùng; mã đổi hoặc lớp lưu trữ không nhận người mới; người từng bị loại nhập mã thì phải chờ duyệt (RB-159). Giữ mã lớp và QR cho người học tự vào (chốt 23/12/2026). |
| **RB-22** | Hoạt động lớp gắn với một lớp, có danh sách được giao lập khi mở. Bài về nhà: thành viên vào sau được thêm vào danh sách khi bài còn mở (RB-146); người ngoài lớp không vào được bằng link. Live lớp: ai có PIN hoặc QR cũng vào được bằng form thông tin; chỉ người khớp danh sách lớp được gắn kết quả (RB-58). |
| **RB-23** | Thêm thành viên thì bài đang mở của lớp nhận thêm người đó (RB-146); bài đã đóng và live đã kết thúc không đổi. Xoá thành viên chỉ ảnh hưởng hoạt động mới: quyền và kết quả ở hoạt động đã giao giữ nguyên. Chưa có thao tác chỉnh tay danh sách được giao. |
| **RB-24** | Lưu trữ lớp chặn thành viên/hoạt động mới và đóng mọi yêu cầu vào nhóm đang chờ (RB-144); hoạt động đã mở tiếp tục và lịch sử được giữ. Chủ lớp mở lại lớp đã lưu trữ thì lớp nhận thành viên (bằng mã lớp hiện tại) và hoạt động mới như trước khi lưu trữ; danh sách lớp và lịch sử giữ nguyên. Không gán người tham gia vào danh sách lớp theo tên: chỉ theo MSSV (mã định danh của form) hoặc giảng viên ghép tay (RB-58). |
| **RB-25** | Live chọn khi tạo phiên một thời lượng chung cho mọi câu, chủ phòng đổi được trong sảnh khi phòng còn CHỜ (RB-132) (ở chế độ tự động, đếm riêng cho từng người, xem RB-38), đề xuất 30 giây trong khoảng 10-300 giây. Mỗi câu đếm từ lúc máy chủ mở. |
| **RB-26** | Tại hoặc sau mốc hết giờ, chặn câu trả lời mới; ở chế độ giáo viên chuyển câu thì hết giờ không tự chuyển câu. Nối lại/refresh không đặt lại timer; chưa pause/gia hạn. |
| **RB-27** | Retry đáp án đã nhận trước hạn vẫn hợp lệ và không cộng điểm lặp. Giáo viên chuyển sớm/kết thúc sau xác nhận sẽ khóa nhận; điểm tốc độ (nếu bật) tính theo lúc máy chủ nhận đáp án đầu tiên, gửi lại hay chuyển sớm không đổi điểm đã nhận (RB-110). |
| **RB-28** | Leaderboard chỉ công bố sau live kết thúc: điểm giảm dần (gồm điểm tốc độ nếu phiên bật, RB-110), đồng hạng 1,1,3. Không dùng thời gian trả lời phá hòa. |
| **RB-29** | Người tham gia thấy tối đa 10 người và hạng mình; giáo viên thấy toàn bộ. Không hiện email, không cấp quyền người ngoài phiên; phân biệt tên trùng; mỗi dòng hiện kèm nhân vật (RB-35). |
| **RB-30** | Lớp phân biệt chưa bắt đầu/chưa tham gia, đang làm, đã nộp, bị chốt (kèm lý do chốt, RB-15). Hoàn tất \= lượt chốt/danh sách được giao; tỷ lệ đúng câu dùng lượt chốt. Không tạo điểm 0 cho người chưa bắt đầu. |
| **RB-31** | Một tài khoản có thể thuộc nhiều tổ chức, mỗi tổ chức một vai trò. Vai trò do quản trị viên gán khi mời và đổi được sau trong phạm vi RB-44; không có vai trò toàn hệ thống. |
| **RB-32** | Lời mời gắn với email, có hạn (đề xuất 7 ngày). Email đã có tài khoản thì không tạo tài khoản mới; email chưa có thì tạo tài khoản ở trạng thái chưa kích hoạt. Hết hạn thì quản trị viên gửi lại. |
| **RB-33** | Người được mời có quyền từ chối; từ chối hoặc hết hạn không thay đổi tài khoản của họ. Tài khoản chưa kích hoạt mà lời mời hết hạn thì không đăng nhập được cho đến khi được mời lại. |
| **RB-34** | Loại thành viên khỏi tổ chức không xoá quiz, lớp hay kết quả do người đó tạo; chỉ gỡ vai trò trong tổ chức. |
| **RB-35** | Nhân vật gồm ba thuộc tính chọn từ danh mục cố định của hệ thống (đề xuất 5 con vật, 6 màu, 6 phụ kiện); không tải ảnh hoặc nhập nội dung tự do. Mỗi lựa chọn có tên chữ, không chỉ phân biệt bằng màu hay hình. Người tham gia không chọn thì được gán ngẫu nhiên. Ảnh đại diện của tài khoản (RB-150) không dùng trong phòng live. |
| **RB-36** | Nhân vật chỉ để nhận ra nhau trong một phiên live; không là định danh, không cấp quyền, không thay thế việc phân biệt tên trùng. Chỉ sửa được khi phòng ở trạng thái CHỜ; sau khi bắt đầu thì giữ nguyên đến hết phiên. Nhân vật không lưu vào hồ sơ tài khoản trong MVP. |
| **RB-37** | Chế độ chuyển câu được chọn khi tạo phiên, chủ phòng đổi được trong sảnh khi phòng còn CHỜ (RB-132) và không đổi sau khi phòng bắt đầu. Mặc định là giáo viên chuyển câu (Q01). |
| **RB-38** | Chế độ tự động: mỗi người có tiến độ riêng. Khi máy chủ nhận lựa chọn đầu tiên cho câu hiện tại, người đó sang câu tiếp ngay và không sửa lại được. Thời gian mỗi câu đếm riêng từ lúc máy chủ giao câu cho người đó; hết giờ mà chưa chọn thì câu tính là chưa trả lời và tự sang câu tiếp. Trả lời cho câu đã qua bị chặn. Refresh hoặc nối lại khôi phục đúng câu hiện tại và thời gian còn lại, không đặt lại timer. |
| **RB-39** | Chế độ tự động vẫn theo RB-16 và không áp dụng ngoại lệ báo đúng sai từng câu của chế độ giáo viên chuyển câu: không báo đúng/sai hay điểm cho người tham gia khi phiên còn chạy, vì mỗi người làm một nhịp và người làm trước có thể nhắc người làm sau. Giáo viên chỉ thấy tiến độ (số câu đã qua của từng người), không điều khiển câu. Phiên kết thúc khi mọi người tham gia làm hết câu hoặc khi giáo viên bấm kết thúc; câu chưa làm tính là chưa trả lời (RB-18). Bảng xếp hạng theo RB-28 và RB-29. |
| **RB-40** | Tên hiển thị của người tham gia live gồm 1 đến 16 ký tự, không chỉ toàn khoảng trắng. Tên trùng trong cùng phòng được đánh số (ví dụ "Minh Anh", "Minh Anh (2)") nhưng vẫn là hai người riêng. Hệ thống không lọc từ ngữ tự động trong MVP; giáo viên xử lý bằng RB-41 (Q13). |
| **RB-41** | Khi phòng ở trạng thái CHỜ, giáo viên được loại một người tham gia khỏi phòng (ví dụ tên không phù hợp); người đó thấy thông báo và có thể vào lại bằng tên khác. Sau khi phòng bắt đầu không loại người tham gia, chỉ kết thúc phiên; kết quả đã có giữ nguyên. |
| **RB-42** | Giáo viên có công tắc ẩn hoặc hiện nhân vật trên màn chiếu (sảnh chờ và bảng xếp hạng của giáo viên); mặc định hiện. Công tắc không ảnh hưởng màn hình điện thoại của người tham gia và không đổi dữ liệu nhân vật. Giáo viên cũng có công tắc ẩn hoặc hiện bảng xếp hạng cuối phiên trên màn chiếu, mặc định hiện; công tắc chỉ đổi hiển thị ở trình duyệt của giáo viên (khi ẩn, màn chiếu hiện thông điệp trung tính), không đổi bảng xếp hạng của người tham gia (RB-28) và báo cáo sau phiên (RB-29). |
| **RB-43** | Quản trị tổ chức dùng tài khoản riêng. Tài khoản quản trị tổ chức chỉ dùng cổng quản trị (thành viên, lời mời, vai trò) và trang tài khoản của mình; không soạn quiz, không tổ chức live hay giao bài, không tạo hay tham gia lớp, không làm bài. Ngoại lệ duy nhất: tạo giải đấu cấp tổ chức, chọn người dẫn giải, loại người chơi khi giải còn đăng ký và kết thúc giải (RB-111, RB-113); tài khoản quản trị vẫn không chơi giải. Tài khoản thường không vào được cổng quản trị. Máy chủ chặn theo loại tài khoản; truy cập sai loại nhận trang không có quyền, không redirect im lặng. |
| **RB-44** | Tài khoản đã soạn quiz, tạo hay tham gia lớp, có lượt làm hoặc có vai trò Giảng viên/Người học ở bất kỳ tổ chức nào thì không đăng ký tổ chức và không nhận lời mời vai trò Quản trị; người đó dùng email khác. Tài khoản quản trị không nhận lời mời vai trò Giảng viên/Người học. Không đổi vai trò giữa Quản trị và Giảng viên/Người học; muốn đổi thì loại khỏi tổ chức rồi mời tài khoản phù hợp. Tổ chức luôn còn ít nhất một quản trị viên đã tham gia. |
| **RB-45** | Chỉ quiz đã xuất bản mới công khai được; chỉ chủ sở hữu bật hoặc tắt, tắt thì quiz biến khỏi Thư viện ngay. Quiz công khai chỉ hiện tên hiển thị của tác giả, không hiện ảnh đại diện (RB-150) hay email. Tự chơi không phải hoạt động: không tạo lượt làm, không vào báo cáo hay bảng xếp hạng, không ảnh hưởng hoạt động đang mở; chỉ tăng số lượt chơi. Phòng live mở từ quiz công khai (RB-128) là hoạt động của người mở phòng, theo quy tắc của live mở, không tăng số lượt chơi. Đáp án đúng chỉ hiện trong tự chơi, không lộ ở live hay bài được giao dùng cùng quiz (RB-16 giữ nguyên). Nhân bản tạo bản nháp riêng tư thuộc người nhân bản, không liên kết với bản gốc. Bật Công khai khi quiz đang dùng cho hoạt động đang mở (bài tự làm đang mở, live chưa kết thúc) thì web cảnh báo trang tự chơi hiện đáp án, không chặn; chủ quiz vẫn bật được. |
| **RB-46** | Quyền không phụ thuộc vai trò trong tổ chức (sửa 23/12/2026). Mọi tài khoản thường soạn quiz, xuất bản, mở live bằng PIN, tạo lớp, giao bài, vào lớp bằng mã và làm bài được giao. Quản lý một lớp cần là Chủ nhóm hoặc Admin của lớp đó, theo bảng quyền ở RB-142; dùng tính năng Pro cần gói của chủ lớp có tính năng đó (RB-134); đọc lớp và làm bài của lớp cần là thành viên lớp hoặc người được giao. Live lớp không cần tài khoản (RB-58). Thêm người học không cần quản trị viên mời. Tài khoản thường có một giao diện, không chọn vai trò; trang nhóm hiện khác nhau theo vai trò trong nhóm đó (RB-149, sửa 25/12/2026). Tài khoản quản trị tổ chức vẫn tách riêng (RB-43). Không đủ quyền thì nhận trang giải thích, không redirect im lặng. |
| **RB-47** | Bài kiểm tra giấy chỉ in được câu trắc nghiệm một đáp án, nhiều đáp án và Đúng/Sai; câu dạng khác của quiz bị loại và liệt kê cho giảng viên thấy. Quiz phải đã xuất bản; bài chụp nội dung lúc tạo như RB-04. Số câu không vượt sức chứa bố cục phiếu (20, 40 hoặc 60). |
| **RB-48** | Bài kiểm tra giấy có vòng đời NHÁP → ĐANG NHẬN PHIẾU → ĐÃ CÔNG BỐ. Khi còn nháp được đổi bố cục, số mã đề (1 đến 4) và cách trộn; chốt đề rồi không đổi mã đề nữa vì phiếu đã in theo mã đề. Mỗi mã đề có thứ tự câu và thứ tự lựa chọn riêng; Đúng/Sai không trộn lựa chọn. Chỉ chủ bài xem và thao tác (RB-19), cần gói Cá nhân Pro (RB-134). |
| **RB-49** | Phiếu gắn với sinh viên khi MSSV đọc được (8 chữ số) khớp MSSV của sinh viên đang trong danh sách lớp; không khớp hoặc hai phiếu cùng MSSV thì chờ giảng viên xử lý. |
| **RB-50** | Phiếu phải chờ giảng viên xem lại khi: không đọc được MSSV hoặc mã đề, MSSV ngoài danh sách hoặc trùng, có ô tô mờ, câu một đáp án hoặc Đúng/Sai tô từ hai ô, hoặc phiếu thuộc bài khác. Câu tô nhiều ô ở dạng một đáp án tính sai; ô trống tính chưa trả lời. Giảng viên sửa MSSV, mã đề, ô tô rồi xác nhận hoặc loại phiếu. |
| **RB-51** | Chấm phiếu theo đáp án của mã đề đọc được, cùng cách chấm RB-17 (số đúng, sai, chưa trả lời, điểm 100 mỗi câu đúng, độ chính xác) và thêm điểm thang 10 làm tròn hai chữ số. Chỉ phiếu đã xác nhận được tính vào kết quả và đưa vào bảng điểm lớp khi công bố; còn phiếu chờ xem lại thì chưa công bố được. Bảng điểm lớp dùng thang 10 (đã chốt ở v0.9). |
| **RB-52** | Giảng viên sửa đáp án đúng của một câu khi bài đang nhận phiếu thì mọi phiếu được chấm lại ngay. Sau khi công bố không sửa đáp án hay phiếu. |
| **RB-53** | Ảnh phiếu có MSSV và chữ viết của sinh viên: lưu ở kho riêng tư, chỉ chủ bài xem qua đường dẫn có hạn, không công khai. Không gửi ra bên ngoài, trừ vùng câu trả lời của phiếu tự luận gửi tới nhà cung cấp AI theo RB-80. Xoá ảnh 30 ngày sau khi công bố, giữ kết quả chấm (đã chốt ở v0.9). |
| **RB-54** | Môn học do một tài khoản gói Cá nhân Pro sở hữu (RB-134); mã môn không trùng giữa các môn của cùng giảng viên. Lưu trữ môn không xoá lớp hay quiz. Lớp chưa chọn môn hiện ở nhóm "Chưa phân loại". |
| **RB-55** | Lớp thuộc tối đa một môn, có học kỳ (HK1, HK2, HK3 là học kỳ hè) và năm học (ví dụ 2026-2027). Một quiz gắn được vào nhiều môn; kho quiz của môn chỉ gồm quiz của chính giảng viên. |
| **RB-56** | Nhập danh sách lớp: mỗi dòng có MSSV (8 chữ số), họ tên, email; thuộc gói Cá nhân Pro (RB-134); MSSV duy nhất trong các lớp của cùng chủ lớp, cùng MSSV khác email thì báo lỗi. Email chưa có tài khoản: tạo tài khoản chờ kích hoạt, thêm vào lớp và gửi email kích hoạt qua Supabase Auth (RB-95). Email đã có tài khoản: thêm vào lớp và gửi thông báo trong ứng dụng. Một sinh viên ở nhiều lớp, nhiều giảng viên vẫn chỉ một tài khoản và chỉ kích hoạt một lần. |
| **RB-57** | Tài khoản do giảng viên nhập kích hoạt bằng liên kết một lần gửi tới đúng email, hạn 7 ngày (RB-32); không kích hoạt bằng MSSV, mã nhập tay hay do giảng viên làm hộ. Có thể kích hoạt bằng đăng nhập Google/Microsoft khi nhà cung cấp xác minh đúng email: tài khoản cũ được dùng lại và dòng Người học có MSSV chuyển JOINED; lời mời tổ chức không tự chấp nhận, chuyển INACTIVE thành PENDING. Liên kết hết hạn hoặc đã dùng thì được gửi lại; gửi lại tối đa 5 lần mỗi giờ cho một người. |
| **RB-133** | Google/Microsoft dùng Supabase Auth và địa chỉ callback được cho phép. Email đã xác minh tự liên kết với tài khoản hiện có, không tạo trùng; phiên OAuth được dùng như kích hoạt. Dòng lời mời tổ chức chỉ chuyển INACTIVE thành PENDING; lời mời hết hạn không đổi. Tài khoản ORG_ADMIN chỉ được xác thực bằng email/mật khẩu: API từ chối JWT có phương thức OAuth, kể cả khi email trùng. |
| **RB-58** | Người tham gia live lớp được gắn vào sinh viên khi mã định danh của form khớp MSSV của sinh viên đang trong danh sách lớp; không khớp thì vẫn chơi và đánh dấu "Ngoài danh sách". Một MSSV chỉ vào một lần mỗi phiên; vào lần hai từ thiết bị khác bị chặn cho tới khi giảng viên cho vào lại. Sau phiên, giảng viên ghép tay người "Ngoài danh sách" với một sinh viên chưa có kết quả trong phiên, hoặc bỏ qua. |
| **RB-59** | Giao bài về nhà cho lớp chốt cả sinh viên chưa kích hoạt; họ làm được khi đã kích hoạt và bài còn mở. Bài đóng trước khi họ kích hoạt thì không có lượt, không có điểm 0 (RB-15). |
| **RB-60** | Bảng điểm lớp gom hoạt động đã công bố của lớp: bài về nhà đã đóng, live lớp đã kết thúc (chỉ người đã gắn), kiểm tra giấy đã công bố. Ô của hoạt động sinh viên không tham gia để trống, không tính 0; trung bình theo thang 10 của các ô có điểm (RB-51). Sinh viên đã rời lớp mà có ít nhất một điểm vẫn giữ dòng, ghi nhãn "Đã rời lớp" và xếp cuối; không có điểm nào thì không hiện. Sinh viên chỉ xem dòng của mình. |
| **RB-61** | Nhập câu hỏi từ file: tối đa 2 MB và 200 câu mỗi lần; cột tối thiểu là dạng câu, nội dung, các lựa chọn, đáp án đúng; đọc và kiểm tra ở máy chủ; file có dòng lỗi thì không nhập câu nào. |
| **RB-62** | Điều khoản sử dụng và chính sách quyền riêng tư có phiên bản. Người dùng có tài khoản phải đồng ý phiên bản hiện hành trước khi dùng các chức năng sau đăng nhập: sau khi đăng ký, sau khi kích hoạt tài khoản do giảng viên nhập, và khi điều khoản đổi phiên bản. Hệ thống lưu phiên bản và thời điểm đồng ý. Khách live thấy liên kết chính sách ở màn vào phòng; không thu thêm dữ liệu ngoài form thông tin (DR-04). |
| **RB-63** | Chỉ chính người dùng xoá được tài khoản của mình, xác nhận bằng cách nhập lại đúng email; không ai xoá hộ, không hoàn tác. Sau khi xoá không đăng nhập được; email dùng lại được để đăng ký tài khoản mới (không nhận lại dữ liệu cũ). |
| **RB-64** | Khi xoá tài khoản: xoá họ tên, email, ảnh đại diện (RB-151) và thông tin đăng nhập; kết quả đã nộp, điểm trong bảng điểm và phiếu kiểm tra giấy giữ lại dưới tên "Tài khoản đã xoá" để báo cáo và bảng điểm của giảng viên không đổi. Quiz của người dùng bị gỡ khỏi danh sách công khai; hoạt động đã mở giữ nguyên bản chụp (RB-04). [Cần chốt] MSSV trong danh sách lớp do giảng viên nhập là dữ liệu của tổ chức: mặc định giữ lại để đối chiếu điểm. |
| **RB-65** | Chặn xoá tài khoản và báo rõ lý do khi: là tài khoản quản trị tổ chức mà tổ chức còn thành viên khác; đang chủ trì phiên live chưa kết thúc; có bài giao hoặc bài kiểm tra giấy đang mở. |
| **RB-66** | Tải dữ liệu của tôi: một tệp JSON gồm hồ sơ kèm ảnh đại diện, tổ chức và vai trò, lớp đã tham gia, lượt làm bài và điểm đã công bố, lượt tham gia live gắn với tài khoản, điểm kiểm tra giấy đã công bố, quiz mình sở hữu (tên, trạng thái). Không gồm dữ liệu của người khác hay đáp án đúng chưa công bố. |
| **RB-67** | Báo cáo quiz công khai vi phạm: chỉ tài khoản đã đăng nhập, không báo cáo quiz của chính mình; chọn một lý do (spam, nội dung không phù hợp, vi phạm bản quyền, sai kiến thức, khác) và ghi chú tuỳ chọn tối đa 500 ký tự; mỗi tài khoản báo cáo một quiz một lần. Báo cáo nhóm theo RB-148. Báo cáo vào hàng chờ của quản trị nền tảng (RB-98), không gửi tới quản trị tổ chức; chủ quiz không biết ai báo cáo. |
| **RB-68** | Quản trị nền tảng quyết định ẩn quiz sau khi xem báo cáo hoặc khi từ chối ở bước duyệt (RB-99). Quiz bị ẩn không hiện ở Thư viện, không chơi thử hay nhân bản qua link công khai; chủ quiz vẫn dùng quiz cho lớp và live của mình nhưng không bật Công khai lại được (báo lỗi rõ). Ẩn và bỏ ẩn ghi nhật ký (RB-69) và một dòng lịch sử kiểm duyệt của quiz có người làm, thời điểm, lý do ẩn (DR-28). |
| **RB-69** | Nhật ký thao tác ghi chủ thể, hành động, đối tượng, tổ chức và thời điểm cho: mời, gửi lại lời mời, chấp nhận, từ chối, đổi vai trò, loại thành viên, kích hoạt tài khoản; xuất bản, bật hoặc tắt công khai, xoá quiz; tạo lớp, đổi mã lớp, lưu trữ lớp, mở lại lớp, loại người học, nhập danh sách lớp, thêm một sinh viên; đặt hoặc thôi Admin, đổi Công khai và Riêng tư, duyệt hoặc từ chối người xin vào nhóm, xoá thông báo của người khác, ẩn hoặc bỏ ẩn nhóm (RB-142 đến RB-148); giao, sửa, mở lại và đóng bài; lượt bị chốt vì vượt số lần vi phạm (RB-108); tạo giải đấu, thêm vòng, loại người chơi theo top N, kết thúc giải (RB-111 đến RB-113); thêm đáp án chấp nhận rồi chấm lại (bài giao, live); tạo, bắt đầu, kết thúc phiên live và loại người tham gia; công bố kiểm tra giấy; xoá tài khoản, ẩn quiz. Không ghi email, tên, đáp án hay token. Chỉ người trực vận hành xem. [Cần chốt] thời hạn giữ, mặc định 12 tháng. |
| **RB-70** | Máy chủ giới hạn tần suất các thao tác dễ bị lạm dụng: vào phòng bằng PIN, mở phòng live (theo tài khoản), nhập file, tải ảnh phiếu, gửi lại email, báo cáo vi phạm, tải dữ liệu của tôi. Vượt ngưỡng thì báo "Bạn thao tác quá nhanh, thử lại sau N giây"; không đổi dữ liệu và không cho biết tài khoản hay email có tồn tại hay không. Đăng ký và quên mật khẩu có CAPTCHA. |
| **RB-71** | App giảng viên cho tài khoản gói Cá nhân Pro (RB-134); tài khoản quản trị tổ chức không dùng app (RB-43). App thấy đúng lớp, bài kiểm tra giấy mà giảng viên thấy trên web; mọi kiểm tra quyền ở máy chủ. |
| **RB-72** | Quét phiếu trắc nghiệm bằng camera, trên web hoặc app: tự chụp khi thấy đủ bốn mốc góc và ảnh đủ nét, chụp liên tục nhiều phiếu; mỗi ảnh gửi lên máy chủ nhận dạng và chấm như ảnh tải lên web (RB-49, RB-50), hiện ngay MSSV, mã đề, điểm hoặc lý do chờ xem lại. Tờ vừa chụp còn nằm trong khung thì không chụp lại; ảnh mờ thì hỏi giữ hay chụp lại. Có nút chụp tay; không mở được camera trong trang thì dùng ứng dụng camera của máy hoặc tải ảnh. |
| **RB-73** | Mất mạng thì ảnh vào hàng đợi trên máy, tự tải lên khi có mạng; tắt app hay đóng trang không mất ảnh. Ảnh trên máy nằm trong vùng riêng của app, hoặc bộ nhớ của trình duyệt với web và chỉ gửi bằng đúng tài khoản đã chụp; xoá ngay khi tải lên thành công và xoá sau 7 ngày nếu chưa tải được (báo giảng viên trước khi xoá; web nói rõ thời hạn này khi còn ảnh chờ, và xoá ở lần đăng nhập mở web kế tiếp). Web nhắc người dùng máy chung chờ gửi xong hoặc xoá ảnh trước khi rời máy. Gửi lặp cùng một ảnh không tạo hai phiếu. |
| **RB-74** | Web và app hiện danh sách phiếu đã quét của bài, phiếu chờ xem lại và số sinh viên trong danh sách lớp chưa có phiếu; giảng viên sửa MSSV, mã đề, ô tô và xác nhận ngay tại đó, bên cạnh ảnh phiếu. |
| **RB-75** | Bài tự luận thuộc một lớp, có 1 đến 10 câu; mỗi câu có nội dung, điểm tối đa (tổng quy về thang 10), đáp án mẫu và rubric gồm 1 đến 6 tiêu chí, mỗi tiêu chí có mô tả và điểm. Vòng đời NHÁP → ĐANG NHẬN BÀI → ĐÃ CÔNG BỐ như RB-48; chốt đề rồi không sửa câu, điểm tối đa; rubric sửa được tới khi công bố và các bài đã chấm được gợi ý lại. |
| **RB-76** | Phiếu tự luận in theo bài: mỗi trang có QR chứa mã bài, mã sinh viên (nếu in sẵn tên) và số trang, ô tô MSSV, bốn mốc góc và khung trả lời của từng câu, có thể nhiều trang. Máy chủ gom các trang của cùng sinh viên theo QR hoặc MSSV và tách vùng từng câu theo mốc góc. |
| **RB-77** | Trang không đọc được QR và MSSV, trang thuộc bài khác, hoặc thiếu trang so với số trang in thì chờ giảng viên xử lý như RB-50. |
| **RB-78** | AI chỉ gợi ý: với mỗi câu trả về chữ chép lại, điểm từng tiêu chí, nhận xét ngắn và độ tin cậy từ 0 đến 1. Điểm chính thức là điểm giảng viên đã duyệt; chưa duyệt thì không công bố được. Sinh viên thấy điểm và nhận xét giảng viên đã duyệt, không thấy độ tin cậy. |
| **RB-79** | Câu có độ tin cậy dưới ngưỡng ([Cần chốt], mặc định 0,7), chữ không đọc được, hoặc AI lỗi thì đánh dấu "Cần chấm tay". Duyệt hàng loạt chỉ áp dụng cho bài mà mọi câu đều trên ngưỡng; bài có câu cần chấm tay phải duyệt từng bài. |
| **RB-80** | Gửi tới nhà cung cấp AI chỉ ảnh vùng câu trả lời, nội dung câu, đáp án mẫu và rubric (chấm tự luận), hoặc tên, mô tả, câu hỏi và lựa chọn của quiz (kiểm duyệt, RB-99); không gửi họ tên, MSSV, email hay ảnh cả trang. Chỉ dùng nhà cung cấp cam kết không dùng dữ liệu để huấn luyện mô hình. Khoá AI chỉ ở máy chủ. |
| **RB-81** | Mỗi lần gọi AI ghi nhật ký: bài, câu, mô hình, số token hoặc ảnh, chi phí ước tính, thời điểm, kết quả thành công hay lỗi; không ghi ảnh hay chữ của sinh viên vào nhật ký. Có hạn mức chi phí mỗi bài và mỗi tháng ([Cần chốt]); chạm hạn mức thì dừng gợi ý, báo giảng viên và các câu còn lại chuyển "Cần chấm tay". |
| **RB-82** | Lưu lịch sử điểm của từng câu: điểm AI gợi ý, điểm giảng viên chốt, người duyệt và thời điểm. Công bố thì thêm cột vào bảng điểm lớp (RB-60) theo thang 10; sau công bố không sửa điểm. |
| **RB-83** | Trò chơi lớp học (Ô chữ từ khoá, Lật tranh) do tài khoản gói Cá nhân Pro tạo (RB-134) và chỉ chủ trò chơi xem, sửa, xoá, trình chiếu. Trò chơi có tên (1 đến 120 ký tự) và các câu; mỗi câu có nội dung (1 đến 500 ký tự) và một đáp án ngắn. Đáp án và từ khoá so khớp sau chuẩn hoá: viết hoa, bỏ dấu tiếng Việt (Đ thành D), bỏ khoảng trắng và ký tự không phải chữ hay số. Sửa trò chơi không ảnh hưởng lượt đang trình chiếu đã mở trước đó. |
| **RB-84** | Ô chữ từ khoá: từ khoá chính 3 đến 15 ký tự sau chuẩn hoá; số hàng bằng số ký tự của từ khoá. Hàng thứ i có câu hỏi và đáp án 2 đến 20 ký tự sau chuẩn hoá, đáp án phải chứa ký tự thứ i của từ khoá; giảng viên chọn vị trí của ký tự đó trong đáp án khi ký tự xuất hiện nhiều lần (mặc định lần đầu). Bảng căn các hàng để ký tự từ khoá nằm cùng một cột (cột từ khoá); mỗi hàng hiện số ô bằng độ dài đáp án. Từ khoá có thể kèm gợi ý (tối đa 200 ký tự). |
| **RB-85** | Lật tranh: một ảnh JPEG hoặc PNG tối đa 5 MB, lưu ở kho riêng tư như ảnh phiếu (RB-53), chỉ chủ trò chơi xem bằng đường dẫn có hạn; lưới từ 2×2 đến 5×5 ô, mỗi ô một câu (số câu bằng số ô). Từ khoá của bức tranh 1 đến 60 ký tự, có thể kèm tối đa 5 cách viết khác được chấp nhận. Ô chưa lật che kín phần ảnh tương ứng; trước khi lật hết, bảng không để lộ ảnh qua đường dẫn hay kích thước tệp khác với ảnh gốc. |
| **RB-86** | Trình chiếu trò chơi: chỉ trò chơi hợp lệ theo RB-84, RB-85 mới trình chiếu được. Giảng viên chọn hàng hoặc ô, câu hỏi hiện lên (có đếm giờ tuỳ chọn 10 đến 120 giây); bấm Đúng thì mở đáp án hàng hoặc lật ô, bấm Sai hay Bỏ qua thì hàng hoặc ô bị đánh dấu chưa mở và chọn lại được về sau. Có thể chơi theo 2 đến 8 đội ([Cần chốt] số đội tối đa): trả lời đúng một câu cộng điểm cho đội trả lời ([Cần chốt], mặc định 10), đoán đúng từ khoá cộng điểm lớn hơn khi còn nhiều hàng hoặc ô chưa mở ([Cần chốt], mặc định 10 × số chưa mở + 20). Đoán từ khoá được bất kỳ lúc nào; đoán đúng thì mở toàn bộ và kết thúc lượt. Tiến độ lượt chơi lưu trên máy trình chiếu, không ghi lên máy chủ, không vào bảng điểm; đóng rồi mở lại trên cùng máy thì tiếp tục được. |
| **RB-87** | Sơ đồ phòng: tài khoản gói Cá nhân Pro tạo sơ đồ phòng (RB-134), thuộc chủ sơ đồ. Sơ đồ có tên phòng (1 đến 60 ký tự, ví dụ "I.42"), lưới 1 đến 30 hàng × 1 đến 30 cột; mỗi ô là ghế, lối đi, ô trống hoặc ghế không dùng (hỏng, chỗ giám thị); hướng bảng ở trên hoặc dưới sơ đồ. Ghế đánh số tự động theo hàng từ phía bảng và từ trái qua phải (A1, A2…, B1…), giảng viên đổi được nhãn từng ghế (1 đến 8 ký tự, không trùng trong phòng). Sơ đồ có ít nhất một ghế. Sửa hay xoá sơ đồ không đổi các buổi thi đã tạo (RB-88). |
| **RB-88** | Buổi thi: chủ lớp tạo buổi thi cho một lớp của mình trên một sơ đồ phòng; buổi thi chụp bản sao sơ đồ lúc tạo. Có thể gắn một bài kiểm tra giấy của cùng lớp. Danh sách dự thi lấy từ danh sách lớp lúc tạo (sinh viên chưa bị loại, RB-23); giảng viên bỏ bớt người (thi phòng khác) hay thêm lại người của lớp. Một lớp chia nhiều phòng thì tạo nhiều buổi; khi các buổi cùng gắn một bài kiểm tra giấy, một sinh viên chỉ được xếp ở một buổi (máy chủ chặn). Tên buổi 1 đến 120 ký tự, thời điểm bắt đầu và thời lượng (5 đến 300 phút) tuỳ chọn. |
| **RB-89** | Xếp chỗ: theo thứ tự ngẫu nhiên, theo MSSV tăng dần, hoặc theo tên tiếng Việt (tên, rồi họ đệm); giãn cách mọi ghế, cách một ghế (so le như bàn cờ) hoặc cách một hàng; ghế không dùng không được xếp. Ghế dùng được ít hơn số người dự thi thì báo thiếu bao nhiêu ghế và không xếp. Xếp lại thay toàn bộ chỗ cũ. Giảng viên kéo thả để đổi chỗ hai người hay chuyển một người sang ghế trống; máy chủ kiểm tra mỗi người một ghế, mỗi ghế một người. Thứ tự ngẫu nhiên do máy chủ tạo. Buổi thi đã kết thúc (RB-91) thì không xếp hay đổi chỗ được nữa. |
| **RB-90** | Mã đề theo chỗ: buổi thi gắn bài kiểm tra giấy có từ hai mã đề thì gán mã đề cho từng người theo ghế sao cho hai ghế kề nhau (trên, dưới, trái, phải trong lưới, không cách lối đi hay ô trống) không cùng mã nếu sắp xếp được; không được thì báo số cặp kề trùng mã. Đổi chỗ hay xếp lại thì gán lại. Danh sách theo chỗ (ghế, MSSV, họ tên, mã đề) và sơ đồ in được (PDF) để dán cửa phòng và phát đề; phiếu tô in sẵn tên của bài gắn buổi thi ghi thêm ghế và mã đề được gán. |
| **RB-91** | Coi thi: trong buổi thi, chủ buổi đánh dấu từng người có mặt, vắng hoặc đến muộn (kèm giờ), chuyển người sang ghế trống, ghi vi phạm (người, giờ, hành vi, cách xử lý: nhắc nhở, lập biên bản, đình chỉ, khác) và ghi chú chung của phòng. Kết thúc buổi thi thì chốt điểm danh và vi phạm; mở lại được trong 24 giờ, mỗi lần kết thúc hay mở lại đều ghi nhật ký thao tác (RB-69). Xuất danh sách ký tên (ghế, MSSV, họ tên, mã đề, cột ký tên) và biên bản phòng thi (số dự thi, có mặt, vắng, danh sách vi phạm, ghi chú; [Cần chốt] mẫu theo quy chế của trường) dạng PDF. |
| **RB-92** | Đối chiếu bài nộp: buổi thi gắn bài kiểm tra giấy thì so điểm danh với phiếu đã xác nhận của bài theo MSSV: có mặt mà chưa có phiếu, vắng mà có phiếu, phiếu có MSSV không thuộc buổi thi nào của bài, phiếu có mã đề khác mã đề được gán theo ghế. Chỉ báo để giảng viên xử lý, không tự sửa phiếu hay điểm. |
| **RB-93** | Đồng hồ phòng thi: màn hình chiếu tên bài, phòng, giờ bắt đầu, thời lượng, giờ hiện tại, thời gian còn lại và giờ thu bài; nhắc bằng chữ lớn ở các mốc (mặc định còn 15 và 5 phút, giảng viên đổi được); cộng thêm giờ; tạm dừng không có. Chạy theo đồng hồ máy trình chiếu, không ghi lên máy chủ, không dùng làm căn cứ hạn nộp của hoạt động nào. Mở từ buổi thi thì lấy sẵn tên, phòng, giờ bắt đầu và thời lượng. |
| **RB-94** | Chọn người và chia nhóm: dùng danh sách lớp (sinh viên chưa bị loại) của lớp giảng viên sở hữu. Chọn người: mỗi lần chọn ngẫu nhiên một người chưa được chọn trong lượt; hết người thì báo và bắt đầu lượt mới; giảng viên bỏ được người vắng khỏi lượt. Chia nhóm: theo số nhóm (2 đến 20) hoặc số người mỗi nhóm (2 đến 20), số người giữa các nhóm chênh nhau tối đa 1; đặt tên nhóm và dùng các nhóm làm đội cho trò chơi trình chiếu (RB-86). Không lưu lên máy chủ, không ảnh hưởng điểm hay danh sách lớp. |
| **RB-95** | Email của hệ thống do Supabase Auth gửi theo mẫu tiếng Việt cấu hình trên Supabase: xác minh đăng ký, đặt lại mật khẩu, mời người dùng (kích hoạt tài khoản do giảng viên nhập, RB-56, RB-57). API không tự gửi email. Lời mời vào tổ chức, được thêm vào lớp và các thông báo khác cho người đã có tài khoản hiện ở mục Thông báo trong ứng dụng; người được mời bằng email chưa có tài khoản nhận email mời của Supabase rồi thấy lời mời sau khi đăng nhập. |
| **RB-96** | Ngôn ngữ: tiếng Việt và tiếng Anh cho mọi chữ trên web, kể cả thông báo lỗi (dịch theo mã lỗi của máy chủ), tên trạng thái và email xem trước. Chưa chọn thì theo ngôn ngữ của trình duyệt: tiếng Việt khi trình duyệt ưu tiên tiếng Việt, tiếng Anh khi ưu tiên tiếng Anh hoặc một ngôn ngữ khác. Khách không có nút đổi ngôn ngữ, giao diện ở trang công khai; người đã đăng nhập chọn trong Cài đặt (web) hoặc menu tài khoản (trang quản trị), lưu theo tài khoản. Tự đăng ký thì tài khoản nhận ngôn ngữ đang hiển thị; tài khoản do tổ chức hay lớp tạo hộ mặc định tiếng Việt. Nội dung do người dùng nhập (quiz, tên, câu trả lời) và email của Supabase không dịch. |
| **RB-97** | Giao diện: Sáng, Tối hoặc Theo máy (mặc định Theo máy) cho khu làm việc và trang công khai; lưu như RB-96. Màn live và màn chiếu luôn dùng Sân khấu; từ v1.1 Sân khấu của Phòng Live có nhiều chủ đề (RB-139), không phụ thuộc Sáng hay Tối. Chế độ Tối giữ tương phản chữ tối thiểu 4.5:1 và không đổi màu vai trò hay nhãn trạng thái về nghĩa (NFR-05). |
| **RB-98** | Quản trị nền tảng là cờ trên tài khoản do đội vận hành đặt trực tiếp trong database (không có màn tự đăng ký hay cấp quyền); tài khoản này vẫn dùng được như tài khoản thường. Quản trị nền tảng xem hàng chờ duyệt (RB-99) và hàng báo cáo vi phạm (RB-67): xem nội dung quiz, lý do AI hoặc lý do báo cáo; duyệt cho công khai, từ chối kèm lý do gửi chủ quiz, ẩn hoặc bỏ ẩn quiz (RB-68); với nhóm bị báo cáo thì ẩn hoặc bỏ ẩn nhóm (RB-148). Mọi quyết định ghi nhật ký (RB-69). Quản trị tổ chức không thấy hai hàng chờ này. Quản trị nền tảng còn vận hành hệ thống ở app quản trị riêng: tổng quan, tổ chức, gói dịch vụ, tài khoản, chi phí AI, thông báo hệ thống (RB-115 đến RB-121). |
| **RB-99** | Kiểm duyệt bằng AI: khi chủ quiz bật Công khai, hoặc xuất bản bản sửa của quiz đang công khai, máy chủ gửi tên, mô tả, câu hỏi và lựa chọn tới AI để phân loại (an toàn; nghi ngờ kèm nhóm: bạo lực, thù ghét, tình dục, tự hại, chất cấm, lừa đảo hay spam, thông tin cá nhân, khác). An toàn: công khai ngay. Nghi ngờ hoặc AI lỗi, hết hạn mức: quiz ở trạng thái "Chờ duyệt", chưa hiện ở Thư viện; chủ quiz thấy trạng thái này, tắt Công khai được. Quản trị nền tảng duyệt thì công khai; từ chối thì quiz về không công khai kèm lý do, chủ quiz sửa rồi bật lại để kiểm lần nữa. AI không tự ẩn quiz đang công khai. |
| **RB-100** | Một phòng live có tối đa 120 người tham gia chưa bị loại (khách và sinh viên). Người thứ 121 không vào được và được báo "Phòng đã đủ 120 người"; người bị loại nhường chỗ. Người đã vào mà vào lại (cùng tài khoản hoặc được giảng viên cho vào lại) không tính thêm. |
| **RB-101** | Ảnh bìa quiz: mỗi quiz có tối đa một ảnh bìa do chủ quiz tải lên (JPEG, PNG, WebP hoặc HEIC của iPhone, tối đa 15 MB) hoặc chọn từ nền mẫu của Classail; web đổi ảnh HEIC và ảnh trên 2 MB thành JPEG thu nhỏ trước khi gửi, máy chủ chỉ nhận JPEG, PNG, WebP tối đa 2 MB; chọn nền mẫu thì lưu và xử lý như ảnh tự tải; tải ảnh mới thay và xoá ảnh cũ, chủ quiz gỡ được ảnh. Máy chủ xoay ảnh theo hướng chụp, thu nhỏ, bỏ thông tin kèm ảnh (vị trí, thiết bị) rồi lưu ở kho riêng tư; người xem nhận đường dẫn có hạn. Đổi ảnh bìa không cần bản sửa (RB-04), không ảnh hưởng hoạt động đã mở và không qua AI kiểm duyệt (RB-99 chỉ xét chữ); ảnh vi phạm xử lý qua báo cáo và ẩn quiz (RB-67, RB-68). Bản sửa dùng ảnh bìa của quiz gốc. Nhân bản (RB-45) chép ảnh bìa sang bản sao; xoá quiz thì xoá ảnh bìa. Quiz bị ẩn hay không còn công khai thì ảnh bìa không hiện ở trang công khai. |
| **RB-102** | Đánh giá sao quiz công khai: chỉ tài khoản đã đăng nhập và đã tự chơi hết quiz đó mới chấm, từ 1 đến 5 sao; khách, chủ quiz và tài khoản quản trị tổ chức (RB-43) không chấm. Mỗi tài khoản một đánh giá cho mỗi quiz, đổi số sao hoặc gỡ được. Quiz không còn công khai, đang chờ duyệt hay bị ẩn (RB-68) không nhận đánh giá mới; đánh giá cũ giữ nguyên và người chấm vẫn gỡ được. Thẻ quiz hiện trung bình làm tròn 1 chữ số thập phân và số lượt; dưới 3 lượt thì hiện "Chưa đủ đánh giá". Không ai thấy tài khoản nào chấm bao nhiêu sao, kể cả chủ quiz; nhân bản không chép đánh giá; v1.0 chưa sắp danh sách theo đánh giá. "Đã tự chơi hết" nghĩa là tài khoản đang đăng nhập khi chơi tới câu cuối: hệ thống ghi một bản ghi cho mỗi tài khoản và quiz, cập nhật thời điểm ở các lần sau (DR-30); lượt chơi lúc còn là khách không tính. Tự chơi vẫn không tạo lượt làm, không lưu điểm (RB-45). Xoá tài khoản thì xoá lượt chơi và đánh giá của tài khoản đó. |
| **RB-103** | Giải thích đáp án: mỗi câu có một giải thích tuỳ chọn, tối đa 1000 ký tự, cho mọi dạng câu. Chủ quiz luôn thấy và sửa khi soạn (bản nháp, bản sửa); nhân bản và xuất bản bản sửa giữ giải thích. Khi mở hoạt động, giải thích được chụp cùng câu (RB-04). Người học chỉ thấy sau khi kết quả được công bố (RB-16): kết quả bài tự làm sau khi đóng, kết quả live sau khi kết thúc, và trang tự chơi quiz công khai lúc hiện đáp án đúng của câu vừa trả lời (RB-45); trước đó mọi phản hồi gửi người học không chứa giải thích. Giải thích không phải đáp án: không ảnh hưởng điều kiện xuất bản và không tính điểm. Nhập, xuất giải thích qua tệp câu hỏi chưa có ở v1.0 (RB-61). |
| **RB-104** | Thêm đáp án chấp nhận rồi chấm lại: chủ hoạt động thêm một đáp án chấp nhận cho một câu điền (RB-02d) của một hoạt động: bài tự làm (đang mở hoặc đã đóng, kể cả đã công bố) hoặc live đã kết thúc. Chỉ sửa bản chụp của hoạt động đó, không sửa quiz gốc hay hoạt động khác. Chỉ được thêm, không xoá hay sửa đáp án đã có, nên điểm chỉ có thể tăng. Đáp án trùng với đáp án đã có theo cách so của câu (hoa thường, dấu, khoảng trắng, số) bị từ chối; mỗi câu tối đa 10 đáp án. Hệ thống chấm lại mọi bài làm của hoạt động với đáp án mới; điểm, thứ hạng, báo cáo và bảng điểm lớp đổi theo. Người học có điểm tăng ở kết quả đã công bố nhận thông báo trong ứng dụng "Điểm đã được cập nhật"; khách live không có tài khoản thì không nhận. Mỗi lần thêm ghi nhật ký (RB-69), không ghi nội dung đáp án. |
| **RB-105** | Sửa bài đã giao: người giao bài và Chủ nhóm (RB-143) đổi được tên hoạt động ở mọi trạng thái, đổi hạn nộp khi bài đang mở (RB-153) và mở lại bài đã đóng (ĐÓNG → MỞ), đặt hạn mới hoặc không đặt hạn. Mở lại: lượt đã nộp hoặc bị chốt giữ nguyên, không mở cho làm tiếp; người chưa bắt đầu, kể cả người vào lớp sau khi giao (RB-146), được bắt đầu; kết quả đã công bố bị ẩn lại cho tới khi đóng lần nữa (RB-16), bảng điểm lớp tạm bỏ cột của bài; đóng lần nữa thì công bố lại và báo người học như lần đóng đầu. Không đổi được câu hỏi (RB-04), lớp (RB-22) hay tự chỉnh danh sách được giao (RB-23); số lượt vẫn là một lượt mỗi tài khoản (RB-11). Bài giao cho lớp đã lưu trữ không mở lại được. Sửa tên và mở lại đều ghi nhật ký (RB-69). |
| **RB-106** | Thêm một sinh viên vào lớp: Chủ nhóm hoặc Admin nhập MSSV, họ tên, email của một sinh viên; kiểm tra như một dòng của nhập danh sách lớp (RB-56): MSSV đúng 8 chữ số và duy nhất trong các lớp của cùng chủ lớp, cùng MSSV khác email (hoặc email đã gắn MSSV khác) thì báo lỗi, sinh viên đang trong lớp thì báo lỗi. Email chưa có tài khoản: tạo tài khoản chờ kích hoạt, thêm vào lớp và gửi email kích hoạt (RB-95). Email đã có tài khoản: thêm vào lớp và gửi thông báo trong ứng dụng. Người đã bị loại khỏi lớp thêm lại được. Bài đang mở của lớp nhận thêm sinh viên này; hoạt động đã đóng không đổi (RB-23, RB-146). |
| **RB-107** | Chống gian lận, cài đặt: khi giao bài tự làm, giảng viên bật từng mục, mặc định tắt hết: (a) ghi nhận rời trang (chuyển tab, thu nhỏ, cửa sổ mất focus); (b) yêu cầu toàn màn hình trên máy tính (trình duyệt không hỗ trợ, như Safari trên iPhone, thì chỉ áp dụng (a)); (c) chặn sao chép, cắt, dán và chuột phải trong đề; (d) làm mờ đề khi rời trang hoặc mất focus; (e) hình mờ họ tên và MSSV của người làm trên đề; (f) số lần vi phạm tối đa từ 1 đến 20 rồi tự chốt lượt, để trống là chỉ ghi nhận. Cài đặt chốt lúc giao, không sửa sau (kể cả khi mở lại, RB-105). Trước khi bắt đầu lượt, người học thấy danh sách biện pháp đang bật và giới hạn. Màn cài đặt ghi rõ: trình duyệt không chặn được mọi cách chụp màn hình, nhất là trên điện thoại; hệ thống chỉ phát hiện, làm mờ và truy vết. |
| **RB-108** | Chống gian lận, vi phạm: trình duyệt báo sự kiện lên máy chủ khi lượt đang làm; máy chủ ghi loại và thời điểm theo giờ máy chủ, kèm giờ thiết bị để tham khảo. Loại tính vào giới hạn: rời trang, thoát toàn màn hình, phím chụp màn hình (Print Screen) trên máy tính; sự kiện cùng loại cách nhau dưới 2 giây tính một lần. Loại chỉ ghi nhận: sao chép, dán, chuột phải bị chặn. Sau mỗi vi phạm tính giới hạn, người học thấy số lần còn lại; vượt giới hạn thì máy chủ chốt lượt với các câu đã lưu, lý do "vượt số lần vi phạm" (RB-15). Máy chủ không nhận số đếm do trình duyệt gửi và không nhận sự kiện của lượt đã nộp hay đã chốt. Mất mạng thì trình duyệt gửi lại khi có mạng; mỗi sự kiện có mã riêng để gửi lặp không đếm hai lần. Giảng viên thấy số lần vi phạm theo loại của từng người ở trang theo dõi, báo cáo hoạt động và tệp Excel; người học chỉ thấy số của mình. |
| **RB-109** | Giới hạn thời gian bài tự làm: giảng viên đặt từ 1 đến 300 phút khi giao bài, để trống là không giới hạn; không sửa sau khi giao. Đồng hồ tính từ lúc máy chủ tạo lượt và vẫn chạy khi người học thoát ra; hạn của lượt bằng lúc bắt đầu cộng giới hạn, hoặc bằng hạn nộp của bài nếu hạn nộp tới trước (RB-154). Người học thấy đếm ngược theo giờ máy chủ, được nhắc khi còn 5 phút và 1 phút. Tại hoặc sau hạn, máy chủ không nhận lưu đáp án mới và chốt lượt với các câu đã lưu, lý do "hết giờ" (RB-15); lượt hết giờ được chốt khi có bất kỳ yêu cầu nào chạm tới (người học mở lại, giảng viên xem theo dõi, đóng bài), nên trạng thái hiện đúng dù người học không quay lại. Đóng bài trước hạn thì chốt như RB-15. Mở lại bài (RB-105) không gia hạn lượt đã hết giờ; người chưa bắt đầu được đủ thời gian, trừ khi hạn nộp mới tới trước. Live giữ timer theo câu như cũ (RB-25). |
| **RB-110** | Điểm theo tốc độ trong live: công tắc khi tạo phiên, mặc định tắt, chủ phòng đổi được trong sảnh khi phòng còn CHỜ (RB-132), không đổi sau khi phòng bắt đầu. Khi bật, câu đúng được round(100 × (1 − 0,5 × t / T)) điểm, tức từ 50 đến 100; t là khoảng từ lúc máy chủ mở câu cho người đó (RB-25, RB-38) tới lúc máy chủ nhận đáp án đầu tiên, kẹp trong [0, T]; T là thời lượng câu. Sai, chưa trả lời, khảo sát và trả lời mở được 0 như RB-17, RB-17a. Ví dụ: T = 30 giây, trả lời đúng ở giây thứ 6 được 90 điểm, ở giây thứ 30 được 50 điểm. Bảng xếp hạng (RB-28), kết quả của người chơi và báo cáo cột "Điểm" dùng điểm này; độ chính xác, số đúng và bảng điểm lớp thang 10 vẫn tính theo số câu đúng. Thêm đáp án chấp nhận sau khi kết thúc (RB-104) thì câu được tính đúng nhận điểm theo t của lần trả lời đã lưu. |
| **RB-111** | Giải đấu, phạm vi, tạo và tham gia: mỗi giải thuộc đúng một phạm vi là một lớp đang hoạt động (mọi gói, RB-134) hoặc một tổ chức; giải cấp tổ chức để phát triển sau (mục 7.6). Không có giải công khai cho mọi người. Chỉ người quản lý phạm vi tạo giải: tài khoản quản trị tổ chức tạo giải cấp tổ chức và chọn một hoặc vài giảng viên của tổ chức làm người dẫn giải; giảng viên phụ trách lớp tạo giải cấp lớp và là người dẫn giải. Giải có tên (1 đến 120 ký tự) và mô tả tuỳ chọn; hệ thống cấp mã giải 6 ký tự (chữ in hoa và số, bỏ ký tự dễ nhầm), không trùng giữa các giải chưa kết thúc. Vòng đời ĐĂNG KÝ → ĐANG DIỄN RA → KẾT THÚC. Người chơi là thành viên đã đăng nhập của phạm vi: thành viên tổ chức có vai trò Giảng viên hoặc Người học với giải cấp tổ chức, người học của lớp với giải cấp lớp. Thành viên thấy giải của phạm vi mình trong danh sách giải và vào bằng nút Vào giải hoặc bằng mã, khi giải còn ĐĂNG KÝ, tối đa 120 người (RB-100); khách và tài khoản ngoài phạm vi không vào được kể cả khi có mã. Vào lặp không tạo người chơi trùng; tên hiển thị trong giải theo RB-40. Người dẫn giải không chơi trong giải mình dẫn; tài khoản quản trị tổ chức không chơi (RB-43). Người tạo hoặc người dẫn giải loại được người chơi khi giải còn ĐĂNG KÝ. |
| **RB-112** | Giải đấu, vòng: người dẫn giải thêm vòng theo thứ tự, mở vòng và điều khiển phiên live của vòng; mỗi vòng chọn một quiz đã xuất bản của chính người dẫn đó và hình thức: phiên live (theo RB-25 đến RB-29, RB-38, tuỳ chọn điểm tốc độ RB-110) hoặc bài tự làm (theo RB-11 đến RB-16, tuỳ chọn RB-107, RB-109). Mỗi lúc chỉ một vòng đang chạy; bắt đầu vòng đầu chuyển giải sang ĐANG DIỄN RA. Chỉ người chơi còn trong giải vào được vòng: live của vòng chỉ nhận họ (bằng tài khoản), bài tự làm của vòng giao cho đúng danh sách người chơi còn lại lúc mở vòng. Điểm vòng: live là điểm của phiên (có tốc độ nếu bật), bài tự làm là số câu đúng × 100; người không tham gia vòng được 0. |
| **RB-113** | Giải đấu, xếp hạng và loại: điểm giải bằng tổng điểm các vòng đã kết thúc; xếp hạng giảm dần, đồng hạng 1,1,3, không phá hoà bằng thời gian. Bảng điểm giải công bố cho người chơi sau khi mỗi vòng kết thúc (RB-16), hiện tối đa 10 người và hạng mình như RB-29; người tạo và người dẫn giải thấy toàn bộ. Sau khi một vòng kết thúc, người dẫn giải tuỳ chọn chỉ giữ top N (N ≥ 1); người đồng hạng ở vị trí N đều được giữ; người bị loại vẫn thấy bảng điểm nhưng không vào được vòng sau. Người tạo hoặc người dẫn giải kết thúc giải bất cứ lúc nào không có vòng đang chạy; giải kết thúc thì bảng điểm chốt. Kết quả giải không vào bảng điểm lớp. |
| **RB-114** | Cổng quản trị nền tảng riêng: chức năng của quản trị nền tảng (hàng chờ duyệt, báo cáo vi phạm, ẩn và bỏ ẩn quiz, nhật ký) nằm ở một trang web riêng có màn đăng nhập riêng, dùng chung tài khoản và API với trang chính. Tài khoản không có cờ quản trị nền tảng, kể cả quản trị tổ chức, đăng nhập cổng này thấy trang "Không có quyền truy cập", không thấy dữ liệu. Chức năng của quản trị tổ chức (thành viên, lời mời, vai trò) vẫn ở trang chính (RB-43). Trang chính không có lối vào, liên kết hay chuyển hướng sang cổng này. Mọi kiểm tra quyền vẫn ở API (RB-19, RB-98). |
| **RB-150** | Ảnh đại diện, thứ tự hiện: ảnh người dùng tự chọn (tải lên hoặc có sẵn), rồi ảnh Google hoặc Microsoft, rồi chữ cái đầu của tên. Đăng nhập lại không ghi đè ảnh đã chọn. Người dùng gỡ ảnh thì luôn hiện chữ cái đầu, kể cả khi có ảnh Google hoặc Microsoft, tới khi tự chọn lại. Người xem được tên ở danh sách thành viên, bảng điểm thì xem được ảnh. Thư viện, thẻ quiz và quiz công khai chỉ hiện tên tác giả, không kèm ảnh, để không tốn thêm lượt đọc kho tệp (chốt 28/12/2026). Kho ảnh lỗi thì hiện chữ cái đầu, trang vẫn dùng được. |
| **RB-151** | Ảnh đại diện, nhận và lưu: người dùng chọn ảnh JPEG, PNG, WebP hoặc HEIC của iPhone, tối đa 15 MB; web cắt khung, đổi thành JPEG hoặc PNG rồi mới gửi. Máy chủ chỉ nhận JPEG, PNG, WebP tối đa 2 MB và kiểm định dạng thật của tệp; cắt vuông ở giữa 512 px, bỏ thông tin kèm ảnh (vị trí, thiết bị), lưu ở kho riêng tư, người xem nhận đường dẫn có hạn. Thay ảnh thì xoá ảnh cũ. Mỗi tài khoản tải lên tối đa 20 lần mỗi giờ. Ảnh Google chép về một lần sau khi đồng ý điều khoản từ phiên bản 1.1, chỉ từ máy chủ ảnh của Google; ảnh Microsoft do trình duyệt lấy sau khi đăng nhập rồi gửi lên, máy chủ không nhận mã truy cập Microsoft. Nhà cung cấp không có ảnh hoặc trường học chặn thì hiện chữ cái đầu. |
| **RB-152** | Địa chỉ trang tự chơi: đặt theo tên quiz khi quiz Công khai lần đầu, bỏ dấu, viết thường, nối bằng gạch ngang, tối đa 60 ký tự; tên không có chữ cái Latinh hay chữ số thì dùng "quiz". Trùng địa chỉ đã có thì thêm số (`-2`, `-3`, ...). Sau đó địa chỉ không đổi, kể cả khi đổi tên quiz hay tắt rồi bật lại Công khai, để link đã gửi không hỏng. Link dạng mã vẫn mở được và tự đổi sang địa chỉ theo tên. Quiz riêng tư, chờ duyệt hay bị ẩn: mở bằng tên hay bằng mã đều báo như quiz không tồn tại. |
| **RB-153** | Hạn nộp của bài tự làm: người giao đặt ngày và giờ khi giao, để trống là không có hạn và bài mở đến khi bấm Đóng bài. Chọn ngày mà không chọn giờ thì lấy 23:59. Hạn phải sau giờ máy chủ ít nhất 5 phút. Khi bài đang mở, người giao và Chủ nhóm (RB-143) lùi, rút ngắn hay bỏ hạn được; mở lại bài (RB-105) thì đặt hạn mới hoặc để trống. Đổi hạn thì hạn của mọi lượt đang làm tính lại theo hạn mới. Mỗi bài một hạn chung, người vào nhóm sau (RB-146) cũng theo hạn đó. Lưu theo giờ máy chủ (NFR-09), hiện theo múi giờ của người xem. Đặt, đổi, bỏ hạn đều ghi nhật ký (RB-69). |
| **RB-154** | Tới hạn nộp: máy chủ đóng bài như khi người giao bấm Đóng bài, gồm chốt lượt đang làm với các câu đã lưu, công bố kết quả (RB-16) và báo người học; lý do chốt là "tới hạn nộp" (RB-15). Việc đóng không chờ ai mở trang; từ đúng hạn, máy chủ không nhận bắt đầu lượt hay lưu đáp án nữa dù bài chưa kịp chuyển trạng thái. Người giao vẫn đóng sớm được. Lượt có giới hạn thời gian (RB-109) dừng ở mốc tới trước; trước khi bắt đầu, người học được báo số phút thật sự còn lại nếu hạn nộp tới trước. Lúc làm bài, lượt dừng ở hạn nộp thì hiện giờ của hạn và chuyển sang đếm ngược khi còn dưới 60 phút; lượt dừng ở giới hạn thời gian luôn đếm ngược như RB-109. Cả hai nhắc ở mốc 5 phút và 1 phút. Người chưa nộp nhận thông báo nhắc trong ứng dụng một lần, khi còn 24 giờ; bài giao với hạn dưới 24 giờ thì không nhắc. |
| **RB-155** | Ảnh trong câu hỏi: mỗi câu có tối đa một ảnh, mọi dạng; câu Một đáp án và Nhiều đáp án có thêm tối đa một ảnh cho mỗi lựa chọn. Lựa chọn có ảnh được để trống chữ; câu vẫn phải có nội dung chữ (RB-02). Người soạn chọn JPEG, PNG, WebP hoặc HEIC tối đa 15 MB; web đổi và thu nhỏ trước khi gửi, máy chủ chỉ nhận JPEG, PNG, WebP tối đa 2 MB, xoay theo hướng chụp, bỏ thông tin kèm ảnh rồi lưu ở kho riêng tư, như ảnh bìa (RB-101). Ảnh câu hỏi không qua AI kiểm duyệt (RB-99 chỉ xét chữ); ảnh vi phạm xử lý qua báo cáo và ẩn quiz. Nhập, xuất câu hỏi qua tệp không kèm ảnh. |
| **RB-156** | Mô tả ảnh: tuỳ chọn, tối đa 200 ký tự, đọc cho người dùng trình đọc màn hình và hiện khi ảnh không tải được. Thiếu mô tả thì editor nhắc, không chặn xuất bản. Chạm vào ô lựa chọn là chọn đáp án; phóng to là nút riêng. Ảnh tải lỗi thì có nút tải lại và vẫn trả lời được; thời gian làm bài không dừng. |
| **RB-157** | Ảnh và bản chụp: mở hoạt động thì ảnh được chụp cùng câu (RB-04), nên đổi, gỡ ảnh hay xoá quiz gốc không đổi hoạt động đã mở; tệp ảnh chỉ bị xoá khi không quiz hay hoạt động nào còn dùng. Bản sửa, nhân bản giữ ảnh. Người xem nhận đường dẫn có hạn; đường dẫn không chứa tên tệp gốc, số câu, vị trí lựa chọn hay dấu hiệu đáp án đúng (RB-16). Ảnh của một hoạt động chỉ gửi cho người xem được câu đó. |

Ví dụ: giao 30 người, 20 lượt đã chốt cho tỷ lệ hoàn tất 66,67%. Hai người 500 điểm cùng hạng 1, người 400 điểm tiếp theo hạng 3\. Live mở không có roster nên không suy ra người vắng.

# **9** **Yêu cầu dữ liệu nghiệp vụ**

Những nhóm dưới đây mô tả thông tin nghiệp vụ cần giữ, không phải thiết kế bảng cơ sở dữ liệu. Dữ liệu lịch sử phải đủ để giải thích kết quả kể cả khi quiz gốc có bản sửa.

| Mã | Nhóm dữ liệu | Thông tin cần quản lý |
| :---: | :---- | :---- |
| **DR-01** | Tài khoản | Danh tính đăng nhập, email, tên hiển thị, trạng thái xác minh/kích hoạt và thông tin kiểm soát phiên đăng nhập. Loại tài khoản: thường hoặc quản trị tổ chức (RB-43). Không có trường vai trò toàn hệ thống; quyền theo RB-46 và gói ở DR-36; vai trò trong tổ chức (để sau) nằm ở DR-11. |
| **DR-02** | Quiz và nội dung | Chủ sở hữu, tên, mô tả, bản nháp, bản xuất bản; thứ tự câu, dạng câu, lựa chọn hoặc mục và đáp án theo dạng (RB-02a đến RB-02h); trạng thái công khai và số lượt tự chơi (RB-45), địa chỉ trang tự chơi (RB-152); ảnh bìa (RB-101); giải thích đáp án từng câu (RB-103); ảnh của câu và của lựa chọn kèm mô tả (RB-155). |
| **DR-03** | Hoạt động học tập | Loại live/tự làm, đối tượng mở/lớp, chế độ chuyển câu (giáo viên hoặc tự động), nội dung ổn định (gồm giải thích đáp án, RB-103; đáp án chấp nhận thêm sau cho câu điền, RB-104), trạng thái, thời lượng và mốc đóng câu để đồng bộ timer; từ v1.1 phiên live lưu thêm chủ đề đã chọn; chủ đề đang dùng tính từ lựa chọn này và mốc bắt đầu (RB-139, RB-140). |
| **DR-04** | Tham gia live | Phiên, tài khoản hoặc danh tính khách, giá trị form thông tin và mã định danh, sinh viên được gắn (tự động hoặc ghép tay, RB-58), tên hiển thị, nhân vật (con vật, màu, phụ kiện), trạng thái, quyền khôi phục và, ở chế độ tự động, câu hiện tại cùng mốc hết giờ của từng người. |
| **DR-05** | Lượt làm tự làm | Bài được giao, tài khoản, thời điểm bắt đầu/nộp/chốt, tiến độ và lý do kết thúc lượt. |
| **DR-06** | Câu trả lời | Lượt làm, câu hỏi, câu trả lời theo dạng câu (lựa chọn, các lựa chọn, chữ, thứ tự, các cặp ghép), thông tin cập nhật và trạng thái chốt cần để xử lý gửi lặp/xung đột. |
| **DR-07** | Kết quả và báo cáo | Tổng câu, số đúng/sai/chưa trả lời, điểm, độ chính xác; dữ liệu đủ để tổng hợp từng người và từng câu. |
| **DR-08** | Dấu vết và chính sách | Các mốc mở/bắt đầu/hết giờ/chuyển/nộp/đóng; chủ thể, thời điểm, sao lưu và giữ/xóa. Nhật ký thao tác quan trọng ở DR-19. |
| **DR-09** | Lớp học | Giáo viên sở hữu, môn học, học kỳ, năm học, tên/mô tả, mã tham gia, form thông tin live và trạng thái hoạt động/lưu trữ. |
| **DR-10** | Thành viên và người được giao | Tài khoản, lớp, thời điểm tham gia/loại, tự rời hay bị loại (RB-159); danh sách được giao của từng hoạt động, nhận thêm người vào sau khi bài còn mở (RB-146), và trạng thái hoàn thành. |
| **DR-11** | Tổ chức và thành viên tổ chức | Tên tổ chức, tên miền email, gói, quản trị viên; thành viên gồm tài khoản, vai trò trong tổ chức, thời điểm tham gia/loại. |
| **DR-12** | Lời mời | Tổ chức, email, vai trò đề xuất, người mời, thời điểm gửi/hết hạn, trạng thái (chờ, chấp nhận, từ chối, hết hạn), liên kết kích hoạt nếu tài khoản mới. |
| **DR-13** | Bài kiểm tra giấy | Chủ bài, lớp, quiz nguồn, tên, bố cục phiếu, số mã đề, cách trộn, bản chụp câu in được và câu bị loại, trạng thái, mốc chốt đề và công bố. |
| **DR-14** | Mã đề | Bài, mã 3 chữ số, thứ tự câu và thứ tự lựa chọn của từng câu. |
| **DR-15** | Phiếu đã quét | Bài, mã đề đọc được, MSSV, sinh viên khớp, nguồn (chụp hoặc tải lên), đường dẫn ảnh, kết quả nhận dạng thô, ô đã chốt, kết quả chấm, lý do cần xem lại, trạng thái, người và mốc xem lại. |
| **DR-16** | Môn học | Chủ sở hữu, không gian chứa (RB-122), mã môn, tên môn, trạng thái lưu trữ; các quiz trong kho của môn. |
| **DR-17** | Đồng ý và xoá tài khoản | Phiên bản điều khoản đã đồng ý và thời điểm đồng ý; thời điểm xoá tài khoản. |
| **DR-18** | Báo cáo vi phạm | Quiz, người báo cáo, lý do, ghi chú, thời điểm; thời điểm quiz bị ẩn khỏi danh sách công khai. |
| **DR-19** | Nhật ký thao tác | Chủ thể, hành động, đối tượng, tổ chức, thời điểm (RB-69). Không chứa email, tên, đáp án hay token. |
| **DR-20** | Bài tự luận | Chủ bài, lớp, tên, các câu (nội dung, điểm tối đa, đáp án mẫu), rubric từng câu (tiêu chí, mô tả, điểm), trạng thái, mốc chốt đề và công bố. |
| **DR-21** | Bài làm tự luận đã quét | Bài, sinh viên khớp, các trang (ảnh, số trang, nguồn), vùng từng câu, chữ AI chép, điểm AI gợi ý từng tiêu chí, nhận xét, độ tin cậy, cờ cần chấm tay, điểm chốt, người duyệt, thời điểm. |
| **DR-22** | Nhật ký gọi AI | Bài, câu, mô hình, lượng dùng, chi phí ước tính, thời điểm, kết quả (RB-81). Không chứa ảnh, chữ viết hay danh tính sinh viên. |
| **DR-23** | Trò chơi lớp học | Chủ trò chơi, loại (Ô chữ từ khoá, Lật tranh), tên, các câu (nội dung, đáp án), từ khoá và gợi ý, vị trí chữ của từ khoá trong từng đáp án; với Lật tranh: ảnh (đường dẫn kho riêng tư), lưới, các cách viết khác của từ khoá. Không lưu tiến độ lượt chơi (RB-86). |
| **DR-24** | Sơ đồ phòng | Chủ sơ đồ, tên phòng, số hàng, số cột, loại từng ô (ghế, lối đi, trống, không dùng), nhãn ghế, hướng bảng. |
| **DR-25** | Buổi thi và chỗ ngồi | Chủ buổi, lớp, bài kiểm tra giấy gắn kèm, bản sao sơ đồ, tên, giờ bắt đầu, thời lượng, cách xếp, danh sách dự thi; mỗi người: ghế, mã đề được gán, điểm danh (có mặt, vắng, đến muộn, giờ), lần đổi chỗ; trạng thái và thời điểm kết thúc. |
| **DR-26** | Biên bản phòng thi | Buổi thi, các vi phạm (sinh viên, giờ, hành vi, cách xử lý, người ghi) và ghi chú chung. |
| **DR-27** | Quản trị nền tảng và lựa chọn cá nhân | Cờ quản trị nền tảng trên tài khoản; ngôn ngữ và giao diện người dùng chọn (RB-96 đến RB-98). |
| **DR-28** | Kiểm duyệt quiz công khai | Quiz, phiên bản nội dung được kiểm, kết quả AI (an toàn hay nghi ngờ, nhóm, lý do ngắn), mô hình, thời điểm; quyết định của quản trị nền tảng (duyệt, từ chối, lý do, người quyết, thời điểm); thao tác ẩn, bỏ ẩn quiz (người làm, thời điểm, lý do ẩn, RB-68). Giữ cùng vòng đời quiz (RB-99). |
| **DR-29** | Đánh giá quiz công khai | Quiz, tài khoản, số sao (1 đến 5), thời điểm chấm và sửa; một đánh giá cho mỗi tài khoản và quiz (RB-102). Xoá quiz thì xoá đánh giá. |
| **DR-30** | Lượt tự chơi theo tài khoản | Quiz, tài khoản, thời điểm chơi xong lần đầu và gần nhất; một bản ghi cho mỗi tài khoản và quiz, không có điểm hay câu trả lời (RB-45, RB-102). Xoá quiz thì xoá theo. |
| **DR-31** | Chống gian lận và thời gian làm bài | Cài đặt chống gian lận và giới hạn thời gian của bài giao (chụp lúc giao, RB-107, RB-109); với mỗi lượt: hạn làm bài, lý do chốt (đóng bài, hết giờ, vượt số lần vi phạm), số vi phạm tính giới hạn; mỗi vi phạm: loại, mã sự kiện, giờ máy chủ, giờ thiết bị. Không lưu ảnh màn hình hay nội dung đã sao chép. Xoá lượt thì xoá theo. |
| **DR-32** | Giải đấu | Phạm vi (tổ chức hoặc lớp), người tạo, người dẫn giải, tên, mô tả, mã giải, trạng thái, thời điểm; người chơi (tài khoản, tên hiển thị, thời điểm vào, bị loại sau vòng nào); vòng (thứ tự, hình thức, quiz, phiên live hoặc bài giao gắn kèm, trạng thái, số N nếu có). Điểm vòng lấy từ phiên live và bài giao, không lưu trùng (RB-111 đến RB-113). |
| **DR-41** | Ảnh đại diện | Loại ảnh đang chọn (Google hoặc Microsoft, có sẵn, tự tải lên, đã gỡ), mã ảnh có sẵn, ảnh tự tải lên, bản chép ảnh Google hoặc Microsoft, lần gần nhất thử chép (RB-150, RB-151). |
| **DR-42** | Hạn nộp và ảnh câu hỏi | Bài giao thêm hạn nộp và cờ đóng do tới hạn; lượt thêm lý do chốt "tới hạn nộp" (RB-153, RB-154). Ảnh câu hỏi: quiz, đường dẫn trong kho riêng tư, kích thước, thời điểm tải lên; câu hỏi và bản chụp giữ mã ảnh và mô tả (RB-155, RB-157). |

Không coi tên hiển thị là định danh duy nhất. Không lưu mật khẩu dưới dạng đọc được; không ghi token truy cập vào log. Chính sách lưu giữ, xóa và truy cập hỗ trợ phải được thống nhất trước pilot với dữ liệu thật.

# **10** **Yêu cầu phi chức năng mức nghiệp vụ**

Các ngưỡng là mục tiêu nghiệm thu đề xuất trong môi trường pilot được ghi lại, chưa phải kết quả đo. Phạm vi tải gồm một phòng live 1 giáo viên và 30 khách, quiz 10 câu; thử riêng live lớp 30 tài khoản và bài tự làm 30 tài khoản đồng thời.

| Mã | Nhóm | Tiêu chí cần đạt | Ưu tiên |
| :---: | :---- | :---- | :---: |
| **NFR-01** | Hiệu năng | Với mạng ổn định, p95 lưu/gửi/nộp không quá 2 giây; p95 cập nhật câu live không quá 3 giây. | Cao |
| **NFR-02** | Bảo mật và quyền | Kiểm soát phía máy chủ; không lộ đáp án trước công bố; không vượt quyền/roster bằng ID, PIN, link hoặc mã lớp; leaderboard không hiện email. | Cao |
| **NFR-03** | Nhất quán | Không mất đáp án đã xác nhận hoặc chấm trùng; trạng thái cuối đúng khi gửi lặp và thao tác đồng thời. | Cao |
| **NFR-04** | Khôi phục kết nối | Mất mạng 30 giây rồi nối lại: đồng bộ trạng thái trong 15 giây, không tạo người/lượt trùng hoặc đặt lại timer. | Cao |
| **NFR-05** | Khả năng sử dụng | Người học dùng được ở bề ngang 360px và trên máy tính (từ 1024px); điều khiển chính có nhãn và dùng bằng bàn phím; lỗi không chỉ thể hiện bằng màu. | Cao |
| **NFR-06** | An toàn dữ liệu | Không log mật khẩu/token; sao lưu và thử khôi phục thành công trước pilot dữ liệu thật. | Cao |
| **NFR-07** | Truy vết vận hành | Ghi được chủ thể, hoạt động và thời điểm của thao tác quan trọng để điều tra sai lệch; giới hạn người xem log. | Cao |
| **NFR-08** | Bàn giao và phát triển | Có hướng dẫn dựng môi trường, cấu hình mẫu không chứa bí mật và kiểm tra tự động cho luồng quan trọng. | Cao |
| **NFR-09** | Thời gian hiệu lực | Máy khách lệch giờ ±5 phút, refresh/reconnect qua mốc hết giờ vẫn bị máy chủ chặn đúng hạn; không lấy giờ máy khách để chấm. | Cao |
| **NFR-10** | Chống lạm dụng | Giới hạn tần suất ở máy chủ theo IP và theo tài khoản (RB-70); CAPTCHA cho đăng ký và quên mật khẩu; vượt ngưỡng không làm hỏng dữ liệu hay lộ thông tin tài khoản. | Cao |
| **NFR-11** | Giám sát | Lỗi ở web và API được ghi vào công cụ theo dõi, không kèm email, tên, đáp án hay token; kiểm tra sức khoẻ API định kỳ và báo người trực khi lỗi kéo dài quá 5 phút. | Cao |
| **NFR-12** | Quyền riêng tư | Chỉ thu dữ liệu cần cho chức năng; chính sách dữ liệu tuân thủ quy định bảo vệ dữ liệu cá nhân hiện hành của Việt Nam, được chủ sản phẩm duyệt và giảng viên hướng dẫn xem lại trước release. | Cao |
| **NFR-13** | Quét phiếu | App: chạy trên iOS và Android còn được hãng hỗ trợ; quét 30 phiếu trắc nghiệm trong dưới 5 phút với mạng ổn định; mất mạng hoặc tắt app giữa chừng không mất ảnh đã chụp (RB-73); phiên đăng nhập lưu trong kho bảo mật của hệ điều hành. Web: quét được trên Chrome và Safari bản mới của điện thoại; cùng yêu cầu về số phiếu và không mất ảnh; trang phải chạy HTTPS thì trình duyệt mới cho mở camera. | Cao |
| **NFR-14** | Dữ liệu gửi AI | Tuân thủ RB-80, RB-81; có thể chứng minh bằng nhật ký rằng không có họ tên, MSSV hay ảnh cả trang được gửi đi; tắt được AI cho từng bài, khi đó giảng viên chấm tay toàn bộ. | Cao |
| **NFR-15** | Chất lượng gợi ý AI | [Cần chốt ngưỡng] Trên bộ ảnh thử (F31), điểm AI gợi ý lệch chấm tay không quá 1 điểm (thang 10) ở ít nhất 80% bài, và mọi bài lệch nhiều hơn đều có câu bị đánh dấu "Cần chấm tay"; gợi ý cho bài 20 phiếu xong trong 10 phút. | Cao |
| **NFR-16** | Trình chiếu trong lớp | Màn trò chơi và đồng hồ phòng thi đọc được từ cuối phòng học 60 chỗ trên máy chiếu 1280×720 (chữ câu hỏi tối thiểu 32 px, số đồng hồ tối thiểu 120 px); điều khiển được hoàn toàn bằng bàn phím; không gọi máy chủ trong lúc chơi hay đếm giờ, mất mạng giữa chừng vẫn chạy tiếp. |
| **NFR-17** | Tải đồng thời | Hệ thống phục vụ 1000 người dùng cùng lúc (nhiều phòng live, mỗi phòng tối đa 120 người theo RB-100, và người làm bài về nhà) mà vẫn giữ NFR-01; đo trên môi trường release trước khi phát hành (F7). | Cao |

p95 nghĩa là ít nhất 95% mẫu quan sát đáp ứng ngưỡng. Biên bản đo phải nêu số mẫu, cấu hình triển khai, số người đồng thời và điều kiện mạng; không dùng một lần bấm thành công để kết luận đạt.

# **11** **Giả định ràng buộc và rủi ro**

## **11.1 Giả định**

| Mã | Nội dung và cách xác nhận |
| :---: | :---- |
| **ASM-01** | Mục đích ban đầu là ôn tập/đánh giá thường xuyên. Chủ sản phẩm xác nhận tình huống pilot trước khi mời người dùng. |
| **ASM-02** | Giáo viên chuẩn bị nội dung hợp pháp và kiểm tra đáp án; nhóm dùng câu hỏi mẫu do mình tạo cho kiểm thử. |
| **ASM-03** | Người tham gia có trình duyệt hiện đại và Internet. Cần ghi lại môi trường thử và kiểm tra mất mạng. |
| **ASM-04** | Có thể tiếp cận 3 giáo viên và 5 người học để thử khả năng dùng; đây là mẫu dự kiến, chưa có người cam kết. |
| **ASM-05** | Có môi trường staging, dịch vụ email phục vụ xác minh/khôi phục và nơi lưu dữ liệu; tech lead đánh giá chi phí và khả năng cấp trước build. |

## **11.2 Ràng buộc**

| Mã | Nội dung |
| :---: | :---- |
| **CON-01** | MVP phải có cả live và bài tự làm; không thay một chế độ bằng mock để tuyên bố hoàn thành. |
| **CON-02** | Live cho khách; bài tự làm và giải đấu yêu cầu tài khoản. Bản v1.0 chỉ dùng AI để kiểm duyệt quiz công khai (RB-99); AI chấm tự luận làm sau v1.0. |
| **CON-03** | Repo mới, không kế thừa code demo. Stack đã chốt ở ADR-0001 đến ADR-0003: NestJS là backend và nơi đặt mọi quy tắc nghiệp vụ, Next.js chỉ là giao diện, Supabase Postgres qua Prisma, realtime bằng Socket.IO. |
| **CON-04** | Nhóm thiết kế giải pháp và dữ liệu phù hợp với nghiệp vụ giáo dục; không sao chép nội dung, tài sản nhận diện hay giao diện nguyên mẫu của sản phẩm tham khảo (Wayground, Kahoot, Quiz.com), gồm nhân vật, meme, tên màu đáp án và hiệu ứng đặc trưng của họ. Phong cách hình ảnh riêng của IAP (Chibi, nhân vật tự vẽ) được phép. |
| **CON-05** | Thành viên đã chốt (mục 1); MVP hoàn thiện trong 09/11 đến 13/11/2026; hạ tầng dùng gói miễn phí, ngân sách phát sinh (gói không ngủ trong ngày đo tải và pilot) do chủ sản phẩm duyệt. |

## **Các lựa chọn chi tiết đã review**

| Mã | Mặc định đề xuất | Người quyết định |
| :---: | :---- | :---- |
| **Q01** | Chế độ mặc định: live do giáo viên chuyển câu (chế độ tự động theo Q12); 4 lựa chọn, 1 đáp án đúng; đúng \+100 điểm. | Chủ sản phẩm (đã chốt 10/11/2026: giữ) |
| **Q02** | Một lượt/tài khoản/bài được giao; được sửa trước nộp và tiếp tục nhiều thiết bị. | Chủ sản phẩm (đã chốt 10/11/2026: giữ) |
| **Q03** | Bài tự làm đóng thủ công; chỉ công bố khi đóng; chốt cả lượt chưa nộp. | Chủ sản phẩm (đã chốt 10/11/2026: giữ) |
| **Q04** | Email/mật khẩu có xác minh và đăng nhập Google/Microsoft; **không chọn vai trò khi đăng ký**; quyền theo gói, không theo vai trò (RB-46, RB-134, sửa 23/12/2026); quản trị tổ chức là tài khoản riêng, chỉ dùng email/mật khẩu (RB-43, RB-133). Đăng nhập xã hội chốt 09/12/2026. | Chủ sản phẩm |
| **Q05** | Tải pilot một lớp theo mục 10; chính sách dữ liệu và lịch pilot cần chốt riêng. | Chủ sản phẩm và tech lead (đã chốt 10/11/2026: giữ; chi tiết pilot ở chính sách dữ liệu) |
| **Q06** | Timer live chung mọi câu: 30 giây, 10-300 giây; hết giờ khóa nhận, giáo viên chuyển câu hoặc tự sang câu tiếp ở chế độ tự động; chưa timer tự làm. Sửa 05/12/2026: bài tự làm có giới hạn thời gian tuỳ chọn (RB-109). | Chủ sản phẩm (đã chốt 10/11/2026: giữ; sửa 05/12/2026) |
| **Q07** | Một giáo viên/lớp; vào bằng mã; giao một lớp và chốt roster lúc mở; thay thành viên chỉ ảnh hưởng hoạt động mới. | Chủ sản phẩm (đã chốt 10/11/2026: giữ) |
| **Q08** | Leaderboard cuối live, top 10 và hạng mình, đồng hạng theo điểm; chưa BXH bài tự làm/giữa câu/dài hạn. | Chủ sản phẩm (đã chốt 10/11/2026: giữ) |
| **Q09** | Tổ chức gói Enterprise: đăng ký tự phục vụ, không cần duyệt; lời mời hạn 7 ngày; vai trò Quản trị/Giảng viên/Người học; tài khoản thường ngoài tổ chức vẫn soạn quiz. Đã chốt 06/11/2026: quản trị viên dùng tài khoản riêng, chỉ dùng cổng quản trị (RB-43, RB-44); lớp, giao bài và giao diện Người học không còn cần tổ chức (RB-46, sửa 23/12/2026), phần tổ chức để phát triển sau (mục 7.6); có quiz công khai để tự chơi và nhân bản (RB-45). | Chủ sản phẩm (đã chốt 03/11/2026) |
| **Q10** | Hướng hình ảnh Chibi / Playful 3D-Tactile cho toàn sản phẩm; sửa CON-04 theo hướng chỉ cấm sao chép tài sản nhận diện của sản phẩm khác; giữ tùy biến nhân vật trong MVP (BR-GST-05, RB-35/36). Prototype: `docs/design/prototypes/chibi-buttons/LobbyJoin.tsx`. | Chủ sản phẩm (đã chốt 04/11/2026) |
| **Q11** | Nhân vật chỉ áp dụng cho phiên live, không lưu theo tài khoản; danh mục 5 con vật × 6 màu × 6 phụ kiện; sửa được đến khi giáo viên bắt đầu; ưu tiên Trung bình (không chặn bàn giao pilot nếu các yêu cầu Cao đã đạt). Đã chốt 04/11/2026: giáo viên có công tắc ẩn nhân vật trên màn chiếu (RB-42). | Chủ sản phẩm (đã chốt 04/11/2026) |
| **Q12** | Chế độ tự động chuyển câu: vẫn dùng thời gian mỗi câu (mặc định 30 giây, đếm riêng từng người), không có điểm tốc độ trừ khi giảng viên bật (RB-110, sửa 05/12/2026), phiên tự kết thúc khi mọi người làm xong, người đến sau khi phòng đã chạy vẫn không vào được (RB-06). Đã chốt 04/11/2026: áp dụng cho cả live mở và live lớp. Chưa làm xáo thứ tự câu cho từng người. | Chủ sản phẩm (đã chốt 04/11/2026) |
| **Q13** | Ưu tiên: BR-LIV-03 (chế độ tự động) là Cao và nằm trong Core; BR-GST-05 (nhân vật) là Trung bình, nghiệm thu bằng AC-16 ngoài Core. Đã chốt 04/11/2026: giữ hai mức ưu tiên này; không lọc tên tự động, giáo viên tự loại người tham gia (RB-41); giáo viên chỉ dùng máy tính từ 1024px, chưa có bản máy tính bảng. | Chủ sản phẩm (đã chốt 04/11/2026) |
| **G9** | Sinh viên đã rời lớp mà có điểm: giữ dòng trên bảng điểm với nhãn "Đã rời lớp". | Chủ sản phẩm (đã chốt 22/11/2026) |
| **Q15** | Quản trị tổ chức chỉ quản lý trong phạm vi tổ chức, không nhận báo cáo quiz công khai; quiz công khai do quản trị nền tảng quản lý, có AI kiểm duyệt (RB-98, RB-99). | Chủ sản phẩm (đã chốt 22/11/2026) |
| **Q16** | Điểm tốc độ trong live mặc định tắt, giảng viên bật cho từng phiên; công thức 100 × (1 − 0,5 × t / T), từ 50 đến 100 điểm; bảng điểm lớp thang 10 và độ chính xác không tính tốc độ. Lý do mặc định tắt: trang Research có 23 góp ý muốn chấm theo độ chính xác (C13). | Chủ sản phẩm (đã chốt 05/12/2026) |
| **Q17** | Bấm Chơi trên quiz công khai mở phòng live bằng PIN, người bấm làm chủ phòng và chơi cùng được trên thiết bị của mình; mở phòng cần tài khoản, khách chọn "Tiếp tục với tư cách khách" thì tự chơi một mình; cột cài đặt sảnh v1.0 chỉ gom cài đặt đã có; thẻ giữ hai lối Chơi và Tự chơi; làm trong Sprint 2 (BR-42, BR-43). | Chủ sản phẩm (đã chốt 13/12/2026) |
| **Q18** | Giải đấu chỉ trong một tổ chức hoặc một lớp, không có giải công khai; người quản lý phạm vi tạo giải (quản trị tổ chức chọn giảng viên làm người dẫn, giảng viên lớp tự dẫn); thành viên vào bằng nút Vào giải hoặc mã giải; chơi cá nhân như RB-112, RB-113; "tổ chức tự phát" là Nhóm học (RB-127). Giải cấp tổ chức để phát triển sau (23/12/2026). | Chủ dự án (đã chốt 13/12/2026) |
| **Q19** | Bán tính năng theo gói, không bán vai trò: Miễn phí và Cá nhân Pro (RB-125, RB-134). LTI thuộc gói Cá nhân Pro, tự khai báo và dùng ngay (RB-136). Tổ chức phát triển sau, không chức năng nào phụ thuộc (RB-46). | Chủ dự án (đã chốt 23/12/2026) |
| **Q20** | Phòng Live có 19 chủ đề theo mùa và ngày lễ Việt Nam, quốc tế; mặc định tự động theo ngày, chủ phòng chọn lại được ở sảnh chờ (RB-139, RB-140). | Chủ dự án (đã chốt 24/12/2026) |
| **Q21** | Nhóm có ba vai trò Chủ nhóm, Admin, Thành viên, không có Trợ giảng; bảng tin chỉ Chủ nhóm và Admin viết, không bình luận; loại nhóm chọn lúc tạo, trước mắt chỉ Lớp học; Công khai vào ngay, Riêng tư phải duyệt; có mã hoặc link thì vào ngay, trừ người từng bị loại (RB-159); Cộng đồng liệt kê nhóm, quiz công khai nằm ở Thư viện (mục 7.12). | Chủ dự án (đã chốt 25/12/2026, bổ sung 31/12/2026) |

Chủ sản phẩm đã yêu cầu lớp học/danh sách lớp, timer và leaderboard. Q06-Q08 chỉ review cách vận hành chi tiết. Toàn bộ Q01–Q13 đã chốt ngày 10/11/2026, giữ mặc định đề xuất. Hạn nộp tự động, làm lại sau khi nộp, đồng giảng một lớp, timer riêng từng câu và leaderboard giữa câu nằm ngoài MVP.

## **11.3 Rủi ro**

| Mã | Rủi ro | Cách xử lý đề xuất |
| :---: | :---- | :---- |
| **RISK-01** | Phạm vi hai chế độ kéo dài lịch. | Build từng lát cắt có demo; bảo vệ danh sách ngoài phạm vi. |
| **RISK-02** | Sửa quiz làm đổi lịch sử. | Kiểm thử nội dung hoạt động ổn định; chọn cơ chế bảo vệ ở bước thiết kế. |
| **RISK-03** | Gửi lặp hoặc đóng đồng thời làm sai điểm. | Kiểm thử cạnh tranh và xác nhận chỉ một kết quả cuối. |
| **RISK-04** | Lộ bài làm hoặc đáp án trước công bố. | Kiểm tra quyền, dữ liệu trả về và luồng realtime cho từng chủ thể. |
| **RISK-05** | Khách mất danh tính hoặc nhập tên giả. | Giải thích giới hạn khôi phục; không dùng kết quả live như xác minh danh tính. |
| **RISK-06** | Người dùng không thấy giá trị hoặc khó thao tác. | Quan sát thử sớm, ghi bước mắc kẹt và điều chỉnh trước mở rộng. |
| **RISK-07** | Email, hosting hoặc mạng không ổn định. | Dựng staging sớm; thử lỗi, khôi phục và cách quay lại bản ổn định. |
| **RISK-08** | Đồng hồ khách lệch hoặc reconnect kéo dài thời gian. | Máy chủ quyết định hạn; thử biên hết giờ, lệch đồng hồ và gửi lặp. |
| **RISK-09** | Roster đổi làm sai báo cáo hoặc quyền cũ. | Bài còn mở nhận thêm người vào sau, bài đã đóng không đổi (RB-146); thử thêm/xóa thành viên, lưu trữ lớp và truy cập ngoài danh sách. |
| **RISK-10** | AI chấm sai hoặc thiên lệch với chữ viết tay tiếng Việt. | AI chỉ gợi ý, giảng viên duyệt (RB-78); đo trên bộ ảnh thử trước khi dùng thật (NFR-15); ngưỡng tin cậy đẩy câu khó sang chấm tay (RB-79). |
| **RISK-11** | Lộ dữ liệu sinh viên qua nhà cung cấp AI. | Chỉ gửi vùng câu trả lời, không danh tính (RB-80); chọn nhà cung cấp không huấn luyện bằng dữ liệu; nhật ký gọi AI (RB-81). |
| **RISK-12** | Chi phí AI vượt dự tính hoặc không có tài khoản phát hành app (Apple, Google). | Hạn mức chi phí (RB-81); bản thử phát hành nội bộ qua EAS, TestFlight, APK trước khi lên cửa hàng. |
| **RISK-13** | Sơ đồ phòng và xếp chỗ làm lộ hay sai danh sách dự thi (in nhầm buổi, xếp trùng người giữa hai phòng). | Buổi thi chụp danh sách lớp lúc tạo; máy chủ chặn một người ở hai buổi của cùng bài (RB-88); bản in ghi tên buổi, phòng và giờ tạo. |
| **RISK-14** | AI kiểm duyệt bỏ sót nội dung xấu hoặc chặn nhầm quiz bình thường; gói miễn phí của nhà cung cấp AI dùng dữ liệu để huấn luyện. | Nghi ngờ thì chờ người duyệt chứ không tự ẩn; vẫn giữ báo cáo vi phạm (RB-67); chỉ dùng gói trả phí (RB-80, ADR-0007); AI lỗi thì chờ duyệt. |
| **RISK-15** | Tự chốt nhầm lượt làm bài: thông báo hệ thống làm mất focus, mất mạng qua mốc hết giờ, hết giờ đúng lúc đang lưu. | Gộp sự kiện cùng loại dưới 2 giây và mặc định chỉ ghi nhận (RB-108); cảnh báo số lần còn lại và nhắc trước khi hết giờ (RB-109); luôn giữ câu đã lưu; thử ở buổi thử 14–16/12/2026. |
| **RISK-16** | Giảng viên kỳ vọng chống gian lận chặn được mọi cách chụp màn hình hay tra cứu. | Ghi giới hạn trên màn cài đặt và trong RB-107; tập trung phát hiện và truy vết; giám sát thi chính thức nằm ngoài phạm vi (mục 5.2). |
| **RISK-17** | Lạm dụng gói Cá nhân miễn phí (mở nhiều tài khoản để vượt hạn mức) hoặc nhiều giảng viên dùng chung một tài khoản Cá nhân Pro. | Mỗi tài khoản một không gian, hạn mức miễn phí nhỏ (RB-125); đội vận hành theo dõi trên tổng quan (RB-115) và tạm khoá khi vi phạm (RB-116). |
| **RISK-18** | Mở phòng từ quiz công khai bị lạm dụng: tạo phòng hàng loạt giữ PIN, phát tán quiz bị ẩn qua phòng đã mở. | Mở phòng cần tài khoản (RB-128); giới hạn tần suất theo tài khoản (RB-70); bấm Chơi lại thì vào phòng CHỜ cũ của cùng quiz (RB-129); quiz bị ẩn không mở phòng mới; quản trị nền tảng khoá tài khoản vi phạm (RB-118). |
| **RISK-19** | Người dùng tự khai báo một LMS do mình kiểm soát để giả danh người khác, ghi điểm giả vào LMS của trường khác dưới tên Classail, hoặc khiến máy chủ Classail gọi vào mạng nội bộ. | LMS tự khai báo không cấp phiên, không ghép tài khoản theo email (RB-137); mỗi người khai báo một khoá ký riêng, không dùng chung với LMS của trường (DR-37); chỉ nhận địa chỉ https công khai, kiểm mỗi lần gọi (RB-136); đội vận hành tắt được từng LMS; có test cho AC-71, AC-72. |
| **RISK-20** | Nhóm công khai bị lạm dụng: đặt tên hay viết bảng tin có nội dung xấu, mạo danh lớp của trường, thêm người ồ ạt; hoặc chủ nhóm đổi sang Công khai mà quên bảng tin cũ có thông tin riêng. | Báo cáo nhóm và quyền ẩn nhóm của quản trị nền tảng (RB-148); giới hạn tần suất tạo nhóm, xin vào, tham gia (RB-70) và hạn mức người học (RB-125); nhóm mới mặc định Riêng tư, đổi sang Công khai phải xác nhận sau khi thấy những gì sẽ lộ ra (RB-144); bảng tin và danh sách bài cho người ngoài không có email, điểm, tên thành viên hay PIN (RB-145). |

# **12** **Chỉ số thành công và tiêu chí nghiệm thu**

## **12.1 Chỉ số thành công**

Baseline hiện chưa đo. KPI-01 đến KPI-03 là điều kiện chức năng; KPI-04 đến KPI-06 kiểm chứng khả năng sử dụng và giá trị ở mẫu nhỏ. Không diễn giải kết quả đó thành bằng chứng thị trường hoặc cải thiện điểm học tập.

| Mã | Chỉ số | Mức kỳ vọng đề xuất | Thời điểm |
| :---: | :---- | :---- | :---: |
| **KPI-01** | Hoàn tất hai chế độ | Tạo lớp/quiz → live có timer → leaderboard; giao lớp → tự làm → đóng → kết quả và người chưa làm. | Trước pilot |
| **KPI-02** | Điểm và trạng thái đúng | 100% bộ tình huống điểm, gửi lặp, đóng đồng thời và lịch sử đã định nghĩa đạt. | Trước pilot |
| **KPI-03** | Quyền và khôi phục | Qua kiểm tra truy cập chéo, giấu đáp án, reconnect và resume theo NFR. | Trước pilot |
| **KPI-04** | Giáo viên tự vận hành | Ít nhất 2/3 giáo viên tạo lớp/quiz, host live có timer, đọc leaderboard và giao bài lớp không cần trợ giúp trực tiếp. | Buổi thử |
| **KPI-05** | Người học hoàn thành | Ít nhất 4/5 người thử hoàn thành luồng ở mỗi chế độ; ghi riêng lỗi vào phòng, đăng nhập và nộp. | Buổi thử |
| **KPI-06** | Dùng lại nội dung có ích | Ít nhất 2/3 giáo viên dùng cùng quiz cho cả hai chế độ và phản hồi về báo cáo. | Hai tuần pilot |

Chủ sản phẩm phụ trách ghi nhận KPI người dùng; nhóm phát triển và kiểm thử thu bằng chứng chức năng/chất lượng. Mốc lịch thực tế và danh sách người tham gia phải được lập trước pilot. Nếu chưa đủ người thử thì báo chưa đánh giá, không thay bằng số liệu giả định.

## **12.2 Tiêu chí nghiệm thu**

| Mã | Tình huống và kết quả mong đợi | Đối chiếu |
| :---: | :---- | :---- |
| **AC-01** | Giáo viên xuất bản quiz hợp lệ; bản thiếu nội dung hoặc không đủ 4 lựa chọn/1 đáp án bị chặn và chỉ rõ lỗi. | BR-02; RB-01-03 |
| **AC-02** | Một giáo viên và ít nhất hai khách hoàn thành live bằng PIN. Chuyển câu đồng bộ, kết thúc có kết quả và báo cáo. Sảnh chờ của khách hiển thị đúng trạng thái đã vào phòng. | BR-03; BR-GST-01-04; RB-07 |
| **AC-03** | Gửi lặp cùng đáp án không tăng điểm; đáp án lần đầu cho câu đã đóng bị chặn; bấm chuyển lặp không bỏ qua câu. | RB-09-10; NFR-03 |
| **AC-04** | Người học vào link, đăng nhập rồi quay lại bài; lưu, mở lại ở thiết bị khác vẫn có đúng một lượt và đáp án đã nhận. | BR-04; BR-LRN-02-04 |
| **AC-05** | Nộp khóa sửa và chờ công bố. Giáo viên đóng bài chốt lượt còn mở; không tạo điểm 0 cho người chưa bắt đầu. | RB-11-16 |
| **AC-06** | Lưu/nộp đồng thời với đóng có trạng thái cuối nhất quán; không nhận thêm đáp án sau đóng. | RB-20; NFR-03 |
| **AC-07** | Quiz 5 câu với 3 đúng, 1 sai, 1 trống cho 300 điểm và 60%; báo cáo từng câu đúng mẫu số. | BR-05-06; RB-17-18 |
| **AC-08** | Sửa/xuất bản lại quiz không đổi nội dung hoạt động đã mở; thay ID, PIN hoặc link không đọc được dữ liệu người khác. | BR-07; RB-04/19 |
| **AC-09** | Không lộ đáp án trước công bố; refresh/mất mạng khôi phục đúng danh tính và trạng thái; đo đủ ngưỡng pilot. | BR-08; NFR-01-05 |
| **AC-10** | Có dữ liệu mẫu, bằng chứng kiểm thử, sao lưu/khôi phục, hướng dẫn cài đặt và chính sách dữ liệu cho pilot thật. | NFR-06-08; mục 13 |

Dữ liệu nghiệm thu tối thiểu: 2 giáo viên để thử truy cập chéo; 30 tài khoản người học; quiz 10 câu và quiz 5 câu có kết quả tính trước; bài mở/đóng, lượt tự nộp/bị chốt và phòng đang chờ/đang chạy/kết thúc. Bộ tải live dùng 30 khách riêng.

Điều kiện bàn giao pilot: toàn bộ yêu cầu Cao và các yêu cầu hỗ trợ đã được duyệt có bằng chứng đạt; không còn lỗi chặn luồng, lộ dữ liệu hoặc chấm sai. Một chế độ chưa đạt thì MVP chưa hoàn thành.

## **12.3 Nghiệm thu core bổ sung**

| Mã | Tình huống và kết quả mong đợi | Đối chiếu |
| :---: | :---- | :---- |
| **AC-11** | Tài khoản thường tạo lớp; tài khoản khác vào bằng mã không cần vai trò; join lặp không trùng. Đổi mã chặn mã cũ; người ngoài lớp và chủ lớp khác không đọc roster. | BR-09; RB-21; RB-46 |
| **AC-12** | Giao lớp có 30 người, 20 lượt chốt cho tỷ lệ 66,67%; 10 người chưa bắt đầu không có điểm 0\. Loại thành viên, lưu trữ hoặc thêm người không sửa bài đã đóng; người thêm vào khi bài còn mở làm được bài đó (RB-146). | BR-10; RB-22-24/30 |
| **AC-13** | Timer 30 giây khóa đúng hạn: gửi mới tại/sau mốc bị chặn; retry đáp án đã nhận không tăng điểm. Refresh, lệch giờ và reconnect không đặt lại timer. | BR-LIV-01; RB-25-27; NFR-09 |
| **AC-14** | Leaderboard chỉ hiện sau live; điểm bằng nhau đồng hạng 1,1,3. Thử hơn 10 người, tên trùng, hạng mình và chặn người ngoài; không lộ email. | BR-11; RB-28-29 |
| **AC-15** | Phiên chế độ tự động: người tham gia chọn xong sang câu tiếp ngay, hết giờ tự sang câu, không sửa đáp án đã gửi; refresh giữa chừng khôi phục đúng câu và thời gian còn lại; giáo viên thấy tiến độ nhưng không thấy đúng/sai; phiên tự kết thúc khi cả phòng xong. | BR-LIV-03; RB-38-39; RB-16 |
| **AC-16** | Nhân vật (yêu cầu hỗ trợ, ngoài điều kiện Core): mỗi người tham gia chọn hoặc được gán nhân vật từ danh mục cố định; sửa được khi phòng CHỜ, khóa sau khi bắt đầu; hiện ở sảnh giáo viên, sảnh khách và leaderboard; không lưu vào tài khoản; không thay việc phân biệt tên trùng. | BR-GST-05; RB-35-36 |
| **AC-17** | Tài khoản mới đăng ký tổ chức và thành tài khoản quản trị; mời một email đã có tài khoản và một email mới, cả hai chấp nhận được. Tài khoản quản trị mở trang soạn quiz, lớp hoặc làm bài nhận trang không có quyền; tài khoản giảng viên mở cổng quản trị cũng vậy. Mời vai trò Quản trị cho email đang là giảng viên bị chặn; không đổi được vai trò Giảng viên sang Quản trị; không loại được quản trị viên cuối cùng. | BR-12; BR-ORG-01..04; RB-31-34, RB-43-44 |
| **AC-18** | Chủ sở hữu bật Công khai khi xuất bản, quiz hiện ở Thư viện với tên tác giả, không có email; khách chơi thử 4 câu, thấy đáp án sau mỗi câu và kết quả cuối, không có lượt làm hay báo cáo mới; tài khoản khác nhân bản được thành bản nháp riêng tư; tắt Công khai thì quiz biến khỏi Thư viện và link tự chơi báo không còn công khai. Tài khoản ngoài tổ chức không thấy Lớp và không chọn được Giao bài. | BR-TEA-09; BR-GST-06; RB-45, RB-46 |
| **AC-19** | Quiz có đủ 8 dạng câu: soạn, kiểm tra, xuất bản; chơi live và làm bài tự làm với từng dạng; nhiều đáp án chọn thiếu một đáp án đúng là sai; điền "ha noi" khớp "Hà Nội" khi bật bỏ dấu; sắp xếp và ghép cặp sai một vị trí là sai; khảo sát và trả lời mở không vào tổng số câu hay độ chính xác. Hoạt động mở trước v0.7 vẫn xem được báo cáo. | BR-02; RB-02a..h, RB-17a, RB-04 |
| **AC-20** | Bài kiểm tra giấy 30 phiếu, 2 mã đề, in trên A4 bằng máy in thường: quét bằng điện thoại, điểm khớp chấm tay; phiếu MSSV sai, tô hai ô ở câu một đáp án hoặc ô mờ đều vào hàng chờ; sửa đáp án một câu thì điểm cả bài đổi theo; công bố xong điểm hiện ở bảng điểm lớp; giảng viên khác không mở được bài hay ảnh phiếu. | BR-13, BR-TEA-10; RB-47..53 |
| **AC-21** | Giảng viên tạo môn CSC10004, hai lớp ở HK1 và HK2, giao cùng một quiz cho cả hai lớp; nhập file 100 sinh viên, nhập lại không trùng; sinh viên mới nhận email, kích hoạt, thấy mọi lớp đã được thêm; link dùng lần hai bị từ chối; giảng viên khác không xem được môn hay lớp. | BR-09, BR-TEA-11, BR-TEA-12; RB-54..57 |
| **AC-22** | Live lớp 30 người không đăng nhập: người nhập đúng MSSV có điểm trong bảng điểm lớp, người nhập sai hiện "Ngoài danh sách" và ghép tay được; bài về nhà giao cả người chưa kích hoạt, họ kích hoạt rồi nộp được; bảng điểm và file Excel khớp báo cáo từng hoạt động; sinh viên chỉ thấy điểm của mình. | BR-LRN-08, BR-LRN-09, BR-TEA-13; RB-22, RB-24, RB-58..60 |
| **AC-23** | Tài khoản mới phải đồng ý điều khoản trước khi vào trang làm việc; đổi phiên bản điều khoản thì được hỏi lại. Sinh viên xoá tài khoản: không đăng nhập được, bảng điểm của giảng viên vẫn đủ điểm dưới tên "Tài khoản đã xoá". Tài khoản quản trị tổ chức còn thành viên bị chặn xoá. Tệp tải dữ liệu chỉ có dữ liệu của chính người tải. | BR-14; RB-62–66; NFR-12 |
| **AC-24** | Hai tài khoản báo cáo cùng một quiz công khai; báo cáo lặp bị chặn; chủ quiz không tự báo cáo được. Quiz bị ẩn biến khỏi Thư viện, link chơi thử báo không tồn tại, chủ quiz không bật Công khai lại được. | BR-15; RB-67, RB-68 |
| **AC-25** | Vượt ngưỡng vào phòng bằng PIN bị chặn tạm thời với thông báo rõ; một lỗi cố ý ở web và ở API xuất hiện trong công cụ theo dõi; nhật ký có dòng cho mời thành viên, xuất bản quiz, đóng bài, kết thúc live, xoá tài khoản và không chứa email hay đáp án. | NFR-07, NFR-10, NFR-11; RB-69, RB-70 |
| **AC-26** | Giảng viên mở web trên điện thoại (hoặc app khi phát hành), chọn lớp và bài kiểm tra giấy, quét 30 phiếu in thử của một lớp HCMUS trong dưới 5 phút; phiếu đọc sai đều vào hàng chờ và xử lý được tại đó; tắt mạng giữa chừng rồi bật lại không mất phiếu, không tạo phiếu trùng. Tài khoản Người học hay quản trị tổ chức không vào được app. | BR-13, BR-16; RB-71–74; NFR-13 |
| **AC-27** | Bài tự luận 3 câu có rubric, 20 sinh viên, mỗi bài 2 trang: in phiếu, chụp bằng app, các trang gom đúng sinh viên; AI gợi ý điểm; giảng viên sửa một câu, duyệt và công bố; điểm và nhận xét hiện ở trang điểm của sinh viên và bảng điểm lớp. | BR-17, BR-TEA-15; RB-75–79, RB-82 |
| **AC-28** | Nhật ký gọi AI có đủ dòng cho mỗi câu đã gợi ý và không chứa họ tên, MSSV; chạm hạn mức chi phí thì dừng gợi ý và câu còn lại chuyển "Cần chấm tay"; tắt AI cho một bài thì không có lần gọi nào. | NFR-14; RB-80, RB-81 |
| **AC-29** | Giảng viên tạo Ô chữ từ khoá "HASHMAP" (7 hàng); hàng có đáp án không chứa chữ cái tương ứng bị báo lỗi tại chỗ. Trình chiếu trên máy chiếu 1280×720 với 3 đội: các hàng căn đúng cột từ khoá, mở hàng khi bấm Đúng, đoán từ khoá giữa chừng cộng điểm theo RB-86; tải lại trang vẫn giữ tiến độ. | BR-18, BR-TEA-16; RB-83, RB-84, RB-86; NFR-16 |
| **AC-30** | Giảng viên tạo Lật tranh lưới 3×3 với một ảnh 2 MB; người khác mở đường dẫn ảnh hay gọi API trò chơi bị chặn. Trình chiếu: ô chưa lật che kín ảnh, lật từng ô khi bấm Đúng, đoán đúng từ khoá lật toàn bộ. | BR-TEA-17; RB-83, RB-85, RB-86 |
| **AC-31** | Giảng viên dựng sơ đồ phòng I.42 8 hàng × 10 cột có lối đi giữa và 2 ghế không dùng; tạo buổi thi cho lớp CSC10004 40 sinh viên, xếp ngẫu nhiên cách một ghế khi không đủ ghế thì báo thiếu; đủ ghế thì mỗi người một ghế, kéo thả đổi chỗ đúng; in sơ đồ và danh sách theo chỗ. | BR-19, BR-TEA-19, BR-TEA-20; RB-87 đến RB-89 |
| **AC-32** | Buổi thi gắn bài kiểm tra giấy 2 mã đề: hai ghế kề nhau không cùng mã; phiếu in sẵn tên có ghế và mã đề; chia lớp hai phòng, xếp một sinh viên vào cả hai buổi bị chặn. | BR-TEA-20; RB-88, RB-90 |
| **AC-33** | Trong buổi thi: đánh dấu 2 vắng, 1 đến muộn, ghi 1 vi phạm, chuyển 1 người sang ghế trống; kết thúc buổi thì không sửa được, mở lại trong 24 giờ được; xuất danh sách ký tên và biên bản đúng số liệu. Sau khi quét phiếu: báo người có mặt chưa có phiếu và phiếu sai mã đề so với ghế. | BR-TEA-21; RB-91, RB-92 |
| **AC-34** | Đồng hồ phòng thi chạy đúng từ giờ bắt đầu, nhắc ở mốc 15 và 5 phút, cộng thêm 10 phút; ngắt mạng vẫn chạy. Chọn người 30 lần trong lớp 30 sinh viên không lặp ai; chia 30 người thành 4 nhóm có 8, 8, 7, 7 người. | BR-TEA-22, BR-TEA-23; RB-93, RB-94; NFR-16 |
| **AC-35** | Giảng viên nhập 3 sinh viên chưa có tài khoản: mỗi người nhận email mời của Supabase; mở link, đặt mật khẩu, đồng ý điều khoản và vào thẳng lớp. Sinh viên đã có tài khoản thấy thông báo "được thêm vào lớp" trong ứng dụng, không có email. | RB-56, RB-57, RB-95 |
| **AC-36** | Loại khỏi lớp một sinh viên đã có điểm bài về nhà: bảng điểm vẫn có dòng của người đó với nhãn "Đã rời lớp", xếp cuối; sinh viên rời lớp không có điểm thì không hiện. | RB-60 |
| **AC-37** | Đổi sang tiếng Anh ở trang Tài khoản: khung, đăng nhập, live, làm bài và thông báo lỗi hiện tiếng Anh, đăng nhập máy khác vẫn giữ; chọn Tối thì khu làm việc chuyển nền tối, màn live không đổi; Theo máy đổi theo hệ điều hành. | RB-96, RB-97 |
| **AC-38** | Bật Công khai một quiz có câu chứa nội dung thù ghét: quiz ở "Chờ duyệt", không hiện ở Thư viện; quản trị nền tảng từ chối kèm lý do thì chủ quiz thấy lý do và quiz không công khai; quiz bình thường công khai ngay. Quản trị tổ chức không thấy hàng chờ. | RB-98, RB-99 |
| **AC-39** | Đo tải 9 phòng live chạy cùng lúc, mỗi phòng 112 người (1008 người): không lỗi, p95 thấy câu mới không quá 3 giây và p95 gửi đáp án không quá 2 giây; người thứ 121 vào một phòng nhận "Phòng đã đủ 120 người" (NFR-17, RB-100). | NFR-01; NFR-17; RB-100 |
| **AC-40** | Chủ quiz tải ảnh PNG 1,5 MB làm ảnh bìa: mục Của tôi, Thư viện và trang tự chơi hiện ảnh; ảnh HEIC chụp bằng iPhone và ảnh JPEG 3 MB cũng lưu được; ảnh trên 15 MB hay tệp PDF đổi đuôi thành .jpg bị từ chối kèm thông báo rõ; tải ảnh khác thì ảnh cũ bị xoá khỏi kho; gỡ ảnh thì thẻ về mặc định; nhân bản quiz giữ ảnh bìa; tài khoản khác không đổi được ảnh bìa. | BR-22; RB-101 |
| **AC-41** | Ba tài khoản đã chơi hết một quiz công khai chấm 5, 4, 4 sao: thẻ hiện 4,3 và 3 lượt; khi mới có hai lượt thì hiện "Chưa đủ đánh giá". Một tài khoản chấm lại 3 sao thì trung bình đổi, số lượt giữ nguyên; gỡ đánh giá thì số lượt giảm. Khách, chủ quiz và tài khoản chưa chơi hết không chấm được; quiz bị ẩn không nhận đánh giá mới. | BR-23; RB-102 |
| **AC-42** | Chủ quiz ghi giải thích cho hai câu rồi giao bài và mở live: trong lúc làm bài và lúc live đang chạy, người học không thấy giải thích (kể cả trong dữ liệu trả về); sau khi đóng bài, kết quả hiện giải thích cạnh đáp án đúng; sau khi live kết thúc, kết quả hiện giải thích; trang tự chơi quiz công khai hiện giải thích cùng đáp án đúng của câu vừa trả lời. Giải thích quá 1000 ký tự bị từ chối. Sửa giải thích ở quiz sau khi giao không đổi bài đã giao. | BR-24; RB-103; RB-16 |
| **AC-43** | Bài đã đóng có câu điền đáp án "Hà Nội"; ba sinh viên trả lời "Thủ đô Hà Nội" bị chấm sai. Giảng viên thêm "Thủ đô Hà Nội": cả ba được tính đúng, điểm, báo cáo và bảng điểm lớp tăng, ba người nhận "Điểm đã được cập nhật"; quiz gốc vẫn một đáp án. Thêm "ha noi" khi câu bỏ dấu và không phân biệt hoa thường thì báo đã có; thêm cho câu trắc nghiệm hay live chưa kết thúc thì bị từ chối; không có thao tác xoá đáp án. | BR-25; RB-104 |
| **AC-44** | Giảng viên đổi tên bài đã giao: danh sách bài, trang theo dõi, trang của người học hiện tên mới; quiz gốc giữ tên. Mở lại bài đã đóng: người đã nộp vẫn ở trạng thái đã nộp, người chưa làm bắt đầu được, trang kết quả báo chưa công bố và bảng điểm lớp tạm bỏ cột; đóng lại thì kết quả hiện lại và người học được báo. Không có cách đổi câu hỏi hay lớp của bài đã giao. | BR-26; RB-105 |
| **AC-45** | Quiz đang dùng cho một bài tự làm đang mở: chủ quiz bật Công khai thì thấy cảnh báo trang tự chơi hiện đáp án, vẫn bật được; quiz không có hoạt động đang mở thì không cảnh báo. Trang tự chơi vẫn hiện đáp án như cũ. | RB-45 |
| **AC-46** | Chủ lớp thêm sinh viên "22120001", "Trần Minh Khoa", khoa.tm@hcmus.edu.vn chưa có tài khoản: sinh viên vào lớp ở trạng thái Chưa kích hoạt và nhận email kích hoạt. Thêm sinh viên đã có tài khoản: vào lớp và nhận thông báo trong ứng dụng. MSSV 7 chữ số, MSSV đã thuộc email khác trong các lớp của cùng chủ lớp, sinh viên đã ở trong lớp: bị từ chối kèm thông báo rõ. | BR-27; RB-56; RB-106 |
| **AC-47** | Giảng viên giao bài bật ghi nhận rời trang, toàn màn hình, chặn sao chép, hình mờ và tối đa 3 vi phạm. Sinh viên thấy danh sách biện pháp trước khi bắt đầu; Ctrl+C trong đề không sao chép được; đề có hình mờ họ tên và MSSV. Chuyển tab hai lần: mỗi lần thấy số lần còn lại, trang theo dõi của giảng viên hiện 2. Lần thứ tư: lượt bị chốt "vượt số lần vi phạm" với các câu đã lưu. Gửi lặp cùng sự kiện không tăng số đếm; sự kiện sau khi nộp bị bỏ qua. Bài không bật chống gian lận không ghi gì. | BR-28; RB-107; RB-108 |
| **AC-48** | Bài giao giới hạn 10 phút: sinh viên bắt đầu lúc 9:00 thấy đếm ngược 10:00; đóng trình duyệt lúc 9:03, mở lại lúc 9:05 thấy còn 5 phút (đổi giờ máy ±5 phút không đổi số còn lại); lưu đáp án lúc 9:10:01 bị từ chối; giảng viên xem theo dõi lúc 9:12 thấy lượt "Bị chốt: hết giờ" với các câu đã lưu. Sinh viên khác bắt đầu lúc 9:20 vẫn có đủ 10 phút. Bài không giới hạn không có đồng hồ. | BR-29; RB-109; RB-15 |
| **AC-49** | Phiên live 30 giây mỗi câu bật điểm tốc độ: người trả lời đúng ở giây 6 được 90 điểm, ở giây 30 được 50, trả lời sai được 0; bảng xếp hạng dùng tổng điểm này; bảng điểm lớp và độ chính xác giống hệt phiên tắt điểm tốc độ với cùng câu trả lời. Phiên tạo mặc định không bật; không đổi được công tắc sau khi bắt đầu. | BR-30; RB-110; RB-17; RB-28 |
| **AC-50** | Giảng viên phụ trách lớp CSC10001 tạo giải cấp lớp; ba sinh viên của lớp vào giải (A bấm Vào giải trong danh sách, B và C nhập mã); sinh viên lớp khác nhập đúng mã bị từ chối, khách không vào được. Vòng 1 là live (A 300, B 200, C 100), giữ top 2: C bị loại, không vào được vòng 2. Vòng 2 là bài tự làm (A 100, B 300): bảng điểm giải B 500 hạng 1, A 400 hạng 2; người chơi chỉ thấy bảng điểm sau khi vòng kết thúc. Kết thúc giải thì bảng điểm chốt, bảng điểm lớp không đổi. Quản trị tổ chức tạo giải cấp tổ chức và chọn một giảng viên làm người dẫn: mọi thành viên tổ chức thấy giải trong danh sách, người dẫn thêm vòng bằng quiz của mình, tài khoản quản trị không vào chơi được. | BR-31; RB-43; RB-111; RB-112; RB-113 |
| **AC-51** | Quản trị nền tảng đăng nhập cổng quản trị nền tảng và duyệt quiz trong hàng chờ ở cổng này. Tài khoản quản trị tổ chức hay giảng viên đăng nhập cổng này thấy "Không có quyền truy cập"; quản trị tổ chức vẫn mời và đổi vai trò thành viên ở trang chính như trước. Trang chính không còn mục quản trị nền tảng. | BR-32; RB-114 |
| **AC-85** | Đăng nhập Google lần đầu và đồng ý điều khoản: hồ sơ hiện ảnh Google. Đổi sang ảnh có sẵn, đăng xuất rồi đăng nhập lại: vẫn là ảnh có sẵn. Gỡ ảnh: hiện chữ cái đầu của tên; chọn lại ảnh Google được. Tài khoản Microsoft không có ảnh thì hiện chữ cái đầu. | BR-50; RB-150 |
| **AC-86** | Tải ảnh JPEG 1,5 MB chụp từ điện thoại: ảnh hiện ở hồ sơ, danh sách thành viên, bảng điểm, không còn vị trí chụp; tệp PDF đổi đuôi thành .jpg hay ảnh 3 MB bị từ chối kèm thông báo rõ; tải ảnh khác thì ảnh cũ bị xoá khỏi kho; xoá tài khoản thì mọi ảnh của tài khoản bị xoá khỏi kho. | BR-50; RB-64; RB-151 |
| **AC-87** | Hai quiz cùng tên "Cây AVL và cây đỏ-đen" lần lượt được công khai: trang tự chơi có địa chỉ `/practice/cay-avl-va-cay-do-den` và `/practice/cay-avl-va-cay-do-den-2`. Mở link dạng mã của quiz thứ nhất: vào đúng quiz, thanh địa chỉ đổi sang dạng tên. Đổi tên quiz bằng bản sửa: link cũ vẫn mở được. Tắt Công khai: link báo không còn công khai. | RB-152 |
| **AC-88** | Giảng viên giao bài hạn 23:59 hôm nay, giới hạn 20 phút. Sinh viên mở bài lúc 23:47 được báo chỉ còn 12 phút; đang làm tới 23:59 thì lượt được chốt với các câu đã lưu, bài sang Đã đóng và kết quả công bố dù không ai mở trang theo dõi. Bắt đầu hay lưu đáp án sau 23:59 bị từ chối. | BR-51; RB-153, RB-154 |
| **AC-89** | Đặt hạn 3 phút sau: bị từ chối, bài chưa được giao. Lùi hạn thêm 3 ngày khi có người đang làm: đồng hồ của họ theo hạn mới. Mở lại bài đã đóng vì tới hạn mà để trống hạn: bài mở đến khi bấm Đóng bài. | BR-51; RB-153 |
| **AC-90** | Câu Một đáp án có ảnh ở cả bốn lựa chọn, lựa chọn C để trống chữ: xuất bản được; phòng live, tự chơi, bài tự làm và báo cáo đều hiện đúng ảnh. Chủ quiz đổi ảnh sau khi giao bài: bài đã giao giữ ảnh cũ. | BR-52; RB-155, RB-157 |
| **AC-91** | Người học dùng trình đọc màn hình nghe được mô tả của từng ảnh. Chặn tải ảnh: thấy mô tả và nút tải lại, vẫn chọn và lưu được đáp án. Phản hồi gửi người học trước khi công bố không có gì cho biết ảnh nào là đáp án đúng. | BR-52; RB-156, RB-157; RB-16 |

## **Dữ liệu và kịch bản bổ sung**

Tạo hai lớp thuộc hai giáo viên; một tài khoản ngoài lớp; người chưa làm, đang làm, tự nộp và bị chốt; hai người trùng tên; hơn 10 kết quả có điểm hòa. Thử live mở cho khách và live lớp yêu cầu tài khoản riêng.

Sau giao, thêm một người và loại một người: người mới làm được bài còn mở, không có trong bài đã đóng (RB-146); người bị loại giữ quyền và kết quả ở bài cũ (RB-23). Lưu trữ lớp chặn tham gia và giao mới, không mất lịch sử hoặc chặn nộp bài đang mở.

Timer thử trước hạn, đúng hạn và sau hạn; lệch đồng hồ khách ±5 phút; mất mạng qua mốc hết giờ; lặp chuyển câu, chuyển sớm và kết thúc. Hết giờ chỉ khóa nhận, không tự chuyển câu hoặc nhận bù khi reconnect.

Core hoàn thành khi cả AC-01-AC-15, AC-17 cùng ngưỡng NFR đạt. AC-18 (quiz công khai, Trung bình) cần đạt trước pilot nếu BR-TEA-09 và BR-GST-06 được giữ, không chặn Core. AC-16 thuộc yêu cầu hỗ trợ (Trung bình): cần đạt trước pilot nếu BR-GST-05 được giữ, nhưng không chặn việc tuyên bố Core. Không bỏ lớp, timer hoặc leaderboard để chỉ nghiệm thu luồng demo cũ. Bản phát hành v1.0 cần đạt thêm AC-16 đến AC-28 (trừ phần kiểm tra giấy, app giảng viên và AI chấm tự luận chuyển sau v1.0, quyết định 05/12/2026) và AC-47 đến AC-49. AC-50, AC-51 nghiệm thu khi nhánh riêng của BR-31, BR-32 được merge.

# **13** **Sản phẩm bàn giao và định hướng tiếp theo**

## **13.1 Sản phẩm bàn giao**

* BRD được review cùng danh sách quyết định và thay đổi phạm vi; wireframe của hai luồng và trạng thái lỗi.  
* Repo nguồn, cấu hình mẫu, hướng dẫn cài đặt và triển khai; script chuẩn bị dữ liệu và bộ dữ liệu mẫu.  
* Ứng dụng staging chạy cả live và tự làm; kế hoạch kiểm thử, bằng chứng nghiệm thu, số đo chất lượng và hướng dẫn vận hành.  
* Kịch bản demo và slide trình bày; video nếu nhóm hoặc đơn vị đánh giá yêu cầu.

## **13.2 Tài liệu chuyển tiếp**

Sau khi review Q01-Q13, nhóm phác thảo hai luồng, đánh giá repo/stack và chia issue theo lát cắt. Chỉ viết SRS hoặc use case chi tiết, hợp đồng API và thiết kế dữ liệu cho phần sắp build. ADR được ghi khi có đánh đổi quan trọng cần giữ lý do.

Thứ tự đề xuất: nền repo/CI → tài khoản/quiz → lớp/roster → giao bài → live/timer/leaderboard → báo cáo và pilot. Mỗi lát cắt có owner, reviewer, acceptance criteria và demo; không mặc định lịch sprint khi chưa biết nguồn lực.

## **13.3 Kết luận**

Bản phát hành v1.0 hoàn thiện vòng công việc của giảng viên: soạn quiz nhiều dạng câu, tổ chức live, giao bài về nhà, kiểm tra giấy trắc nghiệm và tự luận có AI gợi ý, app chấm bài trên điện thoại và bảng điểm lớp, cùng các yêu cầu để người dùng thật sử dụng an toàn (quyền dữ liệu cá nhân, báo cáo vi phạm, nhật ký, giám sát). Sau release, nhóm sửa lỗi từ người dùng thật và làm các mục ở 5.4; AI và các tích hợp chỉ đưa vào khi có nhu cầu cụ thể.

## **13.4 Tài liệu tham khảo**

\[T0\] FIT HCMUS EC Project Assignment 2026 v1.0, tháng 03/2026. Tài liệu đầu vào tham khảo cấu trúc BRD.

[\[R1\] Wayground Live Session Modes](https://help.wayground.com/support/solutions/articles/158000404918-live-session-modes-on-wayground)

[\[R2\] Wayground Start or Assign Assessment](https://help.wayground.com/support/solutions/articles/158000404066-assessment-start-a-live-session-or-assign-a-session-as-homework)

[\[R3\] Wayground Reports](https://help.wayground.com/support/solutions/articles/158000404058-reports-on-wayground)

[\[R4\] Quiz.com Trang chủ](https://quiz.com/)

Nguồn sản phẩm được khảo sát ngày 28/10/2026.
