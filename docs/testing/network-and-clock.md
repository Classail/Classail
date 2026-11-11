# Kiểm thử mất mạng, kết nối lại và lệch đồng hồ

Biên bản thủ công cho SCRUM-55 (NFR-04, NFR-09, AC-09, AC-13). Phần máy chủ (chặn đúng hạn, gửi lặp, kết nối lại không tạo người trùng) đã có kiểm tra tự động trong `apps/api-e2e/src/live/timer-reconnect.spec.ts` ([e2e.md](e2e.md)). Tài liệu này phủ phần cần trình duyệt thật: mất mạng, refresh, đổi giờ máy.

Chạy khi frontend đã gọi API thật (hiện `apps/web` còn dùng dữ liệu mẫu), trên staging hoặc trên máy với `nx serve api` và `nx dev @aquora/web`.

## 1. Chuẩn bị

- Máy giáo viên (màn host) và ít nhất hai thiết bị người tham gia: một máy tính (Chrome) và một điện thoại.
- Quiz ít nhất 4 câu, thời lượng 30 giây mỗi câu. Dữ liệu HCMUS, ví dụ quiz "Ôn tập C++ cơ bản" của seed.
- Ghi lại mã commit đang chạy (`GET /api/v1/health` hoặc trang Actions) và giờ máy chủ lúc bắt đầu.
- Công cụ:
  - Mất mạng: Chrome DevTools → Network → **Offline**; điện thoại bật chế độ máy bay.
  - Lệch giờ: macOS **System Settings → General → Date & Time**, tắt tự động rồi chỉnh tay; Android, iOS chỉnh trong Cài đặt. Nhớ bật lại giờ tự động sau buổi thử.
  - Đồng hồ bấm giờ riêng để đo thời gian đồng bộ lại.

## 2. Kịch bản

| Mã    | Thao tác                                                                        | Kết quả mong đợi                                                                                               |
| ----- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| NC-01 | Trả lời ở giây 25 của câu 30 giây                                               | Được ghi nhận                                                                                                  |
| NC-02 | Chờ đúng hết giờ (đồng hồ host về 0) rồi bấm đáp án                             | Bị chặn, giao diện báo hết giờ; host không thấy thêm câu trả lời                                               |
| NC-03 | Máy người tham gia lùi giờ 5 phút, vào phòng, trả lời sau khi hết giờ trên host | Bị chặn như NC-02; đồng hồ trên máy đó vẫn khớp host (tính theo `serverTime`), không dài thêm 5 phút           |
| NC-04 | Máy người tham gia tiến giờ 5 phút, vào phòng khi câu còn 20 giây               | Đồng hồ vẫn còn khoảng 20 giây, không báo hết giờ ngay; trả lời được                                           |
| NC-05 | Đang ở câu còn 20 giây, tắt mạng 30 giây (qua mốc hết giờ), bật lại             | Trong 15 giây sau khi có mạng: thấy đúng câu và trạng thái hiện tại, không trả lời bù được câu đã hết giờ      |
| NC-06 | Tắt mạng, host chuyển câu trong lúc đó, bật lại sau 30 giây                     | Trong 15 giây: thấy câu mới, đồng hồ câu mới tính từ lúc host chuyển, không đặt lại từ đầu                     |
| NC-07 | Refresh trang khi câu còn 15 giây                                               | Vẫn là cùng người tham gia (cùng tên, nhân vật, điểm), đồng hồ còn khoảng 15 giây; host không thấy người trùng |
| NC-08 | Bấm cùng một đáp án liên tục 5 lần khi mạng chậm (DevTools → Slow 3G)           | Chỉ một câu trả lời được ghi nhận, điểm không tăng thêm                                                        |
| NC-09 | Host bấm "Câu tiếp" hai lần liên tiếp thật nhanh                                | Chỉ chuyển một câu                                                                                             |
| NC-10 | Host chuyển câu sớm khi chưa hết giờ, người tham gia đang chọn dở               | Người tham gia sang câu mới; đáp án gửi muộn cho câu cũ bị chặn                                                |
| NC-11 | Host kết thúc phiên khi một người tham gia đang mất mạng; người đó có mạng lại  | Thấy phiên đã kết thúc và kết quả của mình, không vào lại câu nào                                              |
| NC-12 | Người tham gia mất mạng 2 phút rồi có lại                                       | Vẫn là người cũ (không cần vào lại bằng PIN), host không thấy người trùng                                      |

Đạt khi mọi kịch bản đúng mong đợi, đồng bộ lại trong 15 giây (NFR-04), và máy chủ chặn đúng hạn bất kể giờ máy khách (NFR-09).

## 3. Phiếu ghi

Mỗi lần chạy chép bảng sau vào một comment trên SCRUM-55 (hoặc tệp đính kèm), kèm ảnh hoặc video cho kịch bản không đạt.

| Mục                     | Ghi                                                   |
| ----------------------- | ----------------------------------------------------- |
| Ngày, người chạy        |                                                       |
| Môi trường, mã commit   | staging hay máy; `sha` của API và web                 |
| Thiết bị, trình duyệt   | ví dụ MacBook Chrome 142, iPhone Safari 26            |
| Kết quả NC-01 đến NC-12 | Đạt / Không đạt, thời gian đồng bộ lại đo được (giây) |
| Lỗi đã ghi              | mã Bug Jira (nhãn `live`)                             |

Kịch bản không đạt thì ghi Bug theo `docs/bug-workflow.md`, kèm bước tái hiện từ bảng trên.
