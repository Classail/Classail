# Kiểm thử mất mạng, kết nối lại và lệch đồng hồ

Biên bản thủ công cho SCRUM-55 (NFR-04, NFR-09, AC-09, AC-13). Phần máy chủ (chặn đúng hạn, gửi lặp, kết nối lại không tạo người trùng) đã có kiểm tra tự động trong `apps/api-e2e/src/live/timer-reconnect.spec.ts` ([e2e.md](e2e.md)). Tài liệu này phủ phần cần trình duyệt thật: mất mạng, refresh, đổi giờ máy.

Các màn live (vào phòng, phòng chờ, câu hỏi, kết thúc) đã gọi API thật. Chạy trên staging với thiết bị thật, hoặc trên máy với `nx serve api` và `nx dev @classail/web` (mục 4). Kết quả các lần chạy ở mục 5.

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

## 4. Chạy trên một máy, không có điện thoại

Dùng khi chưa có staging hay thiết bị thật. Cách này kiểm được logic đồng bộ của máy khách và máy chủ, nhưng không thay được lần chạy trên thiết bị thật (mục 5 ghi rõ giới hạn).

1. **Database tạm:** Postgres Docker như [e2e.md](e2e.md) mục 2, một database riêng (ví dụ `classail_nc`), chạy `api:db-migrate` và `api:db-seed`. Không dùng Supabase dev dùng chung.
2. **API:** `pnpm nx build api`, rồi chạy `apps/api/dist/main.js` với `DATABASE_URL`, `DIRECT_URL` trỏ vào database tạm, `AUTH_DEV_BYPASS=true`, `WEB_ORIGIN=http://localhost:3000,http://127.0.0.1:3000`.
3. **Web:** `NEXT_PUBLIC_API_URL=http://localhost:3333/api/v1 NEXT_PUBLIC_AUTH_DEV_BYPASS=true pnpm nx dev @classail/web`.
4. **Giáo viên:** gọi API bằng header `X-Dev-Account-Id` của tài khoản seed Hà (`apps/api/http/live.http`): tạo phiên `OPEN` với quiz "Ôn tập C++ cơ bản", bắt đầu, chuyển câu, kết thúc.
5. **Hai người tham gia:** một tab mở `http://localhost:3000/join?pin=…`, một tab mở `http://127.0.0.1:3000/join?pin=…`. Hai origin khác nhau nên token người tham gia (lưu trong `localStorage`) không dùng chung.
6. **Mô phỏng trong console của tab:**
   - **Mất mạng:** dùng chế độ Offline của trình duyệt hoặc tắt mạng thiết bị để chặn cả REST và Socket.IO. Chỉ bọc `window.fetch` để ném lỗi thì mới mô phỏng lỗi REST, socket đang mở vẫn có thể nhận tín hiệu; không dùng cách đó làm bằng chứng mất mạng đầy đủ cho F34.
   - **Mạng chậm:** chèn `await new Promise(r => setTimeout(r, 2500))` trước các request tới `/answers/`.
   - **Lệch giờ:** thay `window.Date` bằng lớp con có `now()` cộng hoặc trừ 5 phút. Cách này đổi giờ mà trang nhìn thấy, không đổi giờ hệ điều hành.

## 5. Kết quả

### Lần 1: 13/11/2026, trên máy

| Mục                   | Ghi                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Người chạy            | Claude Code, theo yêu cầu của NamDinh                                                                               |
| Môi trường, mã commit | Máy macOS, API và web cùng commit `81799bb` (`main`), Postgres 17 Docker, seed HCMUS                                |
| Thiết bị, trình duyệt | Trình duyệt Chromium tích hợp trong ứng dụng Claude, hai tab hai origin; giáo viên thao tác qua API                 |
| Cách mô phỏng         | Mục 4: chặn `fetch` để mất mạng, trì hoãn request trả lời để mạng chậm, ghi đè `Date` để lệch giờ                   |
| Phiên                 | Phiên 1: 4 câu, 30 giây mỗi câu. Phiên 2: 4 câu, 60 giây mỗi câu (đủ thời gian cho các kịch bản cần nhiều thao tác) |

| Mã    | Kết quả   | Ghi nhận                                                                                                                                                                                                                                                                                      |
| ----- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NC-01 | Đạt       | Trả lời khi còn 5 giây: được ghi nhận, giáo viên thấy 1/2 đã trả lời                                                                                                                                                                                                                          |
| NC-02 | Đạt       | Hết giờ: giao diện hiện "Hết giờ, đã khóa nhận đáp án", 4 nút bị khoá; gửi thẳng lên API bằng token người tham gia vẫn bị chặn `409 ANSWER_LOCKED`                                                                                                                                            |
| NC-03 | Đạt       | Lùi giờ 5 phút: đồng hồ hiện "Còn 24 giây" khi máy chủ còn 23,8 giây; sau hạn bị chặn như NC-02 (máy chủ không dùng giờ máy khách)                                                                                                                                                            |
| NC-04 | Đạt       | Tiến giờ 5 phút: đồng hồ hiện "Còn 53 giây" sau 8 giây của câu 60 giây, không báo hết giờ; trả lời được                                                                                                                                                                                       |
| NC-05 | Đạt       | Mất mạng 30 giây từ lúc còn 21 giây: đồng hồ trên máy tự về 0 và khoá câu; có mạng lại thì 1,5 giây sau đúng trạng thái; gửi bù đáp án bị `409`                                                                                                                                               |
| NC-06 | Đạt       | Mất mạng 30 giây, giáo viên chuyển câu ở giây thứ 2: có mạng lại thì 0,25 giây sau thấy câu 2, đồng hồ còn 3 giây (tính từ lúc chuyển, không đặt lại 30 giây)                                                                                                                                 |
| NC-07 | Đạt       | Refresh khi còn 15 giây: vẫn là người cũ (token giữ nguyên), đồng hồ khớp máy chủ (8 giây so với 7,75 giây), giáo viên vẫn thấy 2 người                                                                                                                                                       |
| NC-08 | Đạt       | Mạng chậm 2,5 giây, bấm cùng đáp án 5 lần trong 0,5 giây: chỉ 1 request được gửi, database có 1 câu trả lời, 100 điểm                                                                                                                                                                         |
| NC-09 | Đạt       | Hai lệnh "Câu tiếp" cùng `fromIndex` gửi cùng lúc: chỉ chuyển một câu (câu 3 sang câu 4). Màn giáo viên còn khoá nút khi đang gửi (`busyRef` ở `RealHostLive.tsx`)                                                                                                                            |
| NC-10 | Đạt       | Người tham gia bấm đáp án (request chậm 4 giây), giáo viên chuyển câu ngay: đáp án tới sau bị `409`, database không lưu, người tham gia sang câu 2                                                                                                                                            |
| NC-11 | Không đạt | Mất mạng, giáo viên kết thúc phiên: có mạng lại thì 1,8 giây sau thấy "Phiên đã kết thúc · Cảm ơn Minh A đã tham gia.", nhưng **không thấy kết quả của mình**. API bảng xếp hạng cho khách (`GET /live-sessions/{id}/leaderboard`) trả đúng hạng và điểm; màn `RealRoom.tsx` chưa gọi API này |
| NC-12 | Đạt       | Mất mạng 2 phút qua lúc chuyển câu và kết thúc phiên: có mạng lại vẫn là người cũ, không cần nhập lại PIN, giáo viên không thấy người trùng                                                                                                                                                   |

**Đánh giá:** đồng bộ lại chậm nhất 1,8 giây (NFR-04 yêu cầu ≤ 15 giây); không tạo người hay lượt trùng, không đặt lại đồng hồ; máy chủ chặn đúng hạn bất kể giờ máy khách (NFR-09). Còn NC-11: màn kết thúc của người tham gia chưa hiện kết quả.

**Giới hạn của lần này:** mất mạng và lệch giờ là mô phỏng trong trang, không tắt mạng thật hay đổi giờ hệ điều hành; chưa chạy trên điện thoại; màn giáo viên không được mở (giáo viên thao tác qua API). Cần chạy lại trên staging với một máy tính và một điện thoại thật trước pilot (runbook mục 6).

## Kiểm tra tự động F34 (25/11/2026)

Test `apps/api-e2e/src/live/class-join.spec.ts` chạy `pnpm nx run api-e2e:e2e --testNamePattern=F34` với API cổng 3357 và Postgres Docker riêng (`classail_scrum172_isolated`), `E2E_STRICT=true`: ngắt socket 30 giây trong lúc host bắt đầu phiên, nối lại bằng token cũ, kiểm tra đúng `participantId`, chỉ có một người chơi và đồng bộ trong ngưỡng 15 giây; phần đo chuyển câu (gồm cửa sổ gộp 200 ms và lần GET REST) đạt dưới 1 giây.

Web dùng `useLiveSync` trong `apps/web/src/screens/live/common.tsx`: socket ổn thì chỉ lấy REST theo sự kiện (gộp tín hiệu và rải nhẹ 100–300 ms; từ ADR-0016 tín hiệu kèm trạng thái thì đổi màn ngay và chỉ đối chiếu REST ở nền), socket lỗi quá 5 giây thì dự phòng mỗi 3 giây (trước 25/12/2026 là 10 giây), khi nối lại lấy ngay, và đóng kết nối khi phiên `ENDED`. Đồng hồ dùng mốc máy chủ cộng thời gian đơn điệu `performance.now()`. Host chế độ `AUTO` vẫn đọc tiến độ mỗi 5 giây khi socket nối để máy chủ xử lý người hết giờ dù không có tín hiệu. Còn cần chạy lại các kịch bản NC trên staging và điện thoại thật.
