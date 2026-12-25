# ADR-0016: Tín hiệu live kèm trạng thái công khai, REST vẫn là nguồn sự thật

- Ngày: 25/12/2026
- Trạng thái: **đề xuất** (chờ chủ dự án duyệt). Sửa mục 2 và mục 5 của [ADR-0003](0003-realtime-live.md); thay dòng "Đẩy dữ liệu qua socket thay cho gọi lại REST" ở phần Phương án đã loại của [ADR-0008](0008-redis-realtime.md).
- Căn cứ: BRD v1.0 NFR-01, NFR-04, NFR-09, NFR-17; RB-16, RB-19, RB-26 đến RB-29, RB-38, RB-39, RB-41, RB-110; RISK-04. Bản rà soát: [Rà soát kiến trúc, design pattern và realtime (25/12/2026)](../architecture/review-realtime-2026-12-25.md).
- Hợp đồng: `LiveSignal`, `LiveSignalState`, `LiveSignalAnswered`, `LiveAnswerResponse.state` ở `libs/shared/contracts/src/lib/live.ts`.

## Bối cảnh

ADR-0003 chọn socket chỉ báo hiệu: tín hiệu `live.changed` mang `{ sessionId, reason, serverTime }`, máy khách nhận xong thì gọi lại REST. Cách này giữ phần lọc dữ liệu theo vai trò ở một chỗ (RISK-04) và tự hồi phục khi mất tin. Cái giá là độ trễ người dùng thấy ở mọi lần chuyển câu. Đo ngày 25/12/2026, một phòng 120 người, API, Postgres và Redis trên cùng máy (`apps/api-e2e/load/live-load.mjs`):

| Chặng                                             | Trước (p50 / p95)       |
| ------------------------------------------------- | ----------------------- |
| Chủ phiên bấm tới lúc tín hiệu tới máy người chơi | khoảng 10 ms / 15 ms    |
| Tới lúc người chơi có câu mới qua REST            | 206–224 ms / 295–321 ms |

Tín hiệu tới nơi sau khoảng 15 ms, nhưng màn hình chỉ đổi sau 200–300 ms: 100–300 ms rải ngẫu nhiên ở máy khách để cả phòng không dồn request, rồi một lượt REST. Trên mạng thật còn cộng một lượt preflight CORS ở mỗi request (web và API khác origin, xem mục 6) và độ trễ mạng của hai lượt đi về: đo trên Chromium với RTT 80 ms là 528–646 ms. Trong khoảng đó người chơi vẫn bấm được câu cũ đã khoá (RB-27), và ở chế độ tính điểm theo tốc độ (RB-110) thời gian chờ bị trừ vào thời gian làm bài.

Phần câu hỏi mà người chơi nhận lúc câu vừa mở giống hệt nhau cho cả phòng: `toQuestionForPlayer` chỉ phụ thuộc bản chụp và chỉ số câu (thứ tự hiển thị của câu sắp xếp, ghép cặp nằm trong bản chụp), còn `myChoice`, `myResponse`, `lastResult` đều `null`. Mọi kết nối trong phòng `live:{sessionId}` đã qua bắt tay và đều được đọc đúng dữ liệu đó qua `GET …/participants/me`.

## Quyết định

### 1. Tín hiệu được mang bản sao sớm của trạng thái mà người nhận đằng nào cũng đọc được

`LiveSignal` thêm hai trường tuỳ chọn:

| Trường     | Có ở lý do                                            | Người nhận    | Nội dung                                                                                           |
| ---------- | ----------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------- |
| `state`    | `session.started`, `question.opened`, `session.ended` | Cả phòng      | `status`, câu vừa mở ở dạng người chơi (`AnyQuestionForPlayer`, không có đáp án), `questionEndsAt` |
| `answered` | `answer.received` ở chế độ giáo viên chuyển câu       | Chỉ chủ phiên | `{ questionIndex, count }`: số người chưa bị loại đã trả lời câu đang mở                           |

Ranh giới (RB-16, RB-29, RISK-04):

- Câu hỏi trong `state` do đúng mapper của REST dựng (`toOpenedSignalState` gọi `toQuestionForPlayer`). Không bao giờ có `correctIndex`, đáp án đúng, đáp án chấp nhận, giải thích, đúng sai, điểm, hạng, lựa chọn hay tên của người khác.
- Chế độ tự động (RB-38): chỉ `session.started` có câu hỏi, vì mọi người cùng bắt đầu câu 0 một mốc. Sau đó mỗi người một nhịp nên không có tín hiệu cả phòng; câu kế tiếp đi theo response của `PUT` đáp án (mục 3).
- Gateway lọc lại theo lý do (`signalExtras`): `state` chỉ đi với ba lý do cả phòng, `answered` chỉ đi với `answer.received`. Service gọi nhầm cũng không đưa được dữ liệu sang phòng khác.
- Quyền không được kiểm lại ở từng tin như REST, nên phải bảo đảm kết nối hết quyền không ở lại phòng:
  - Người bị loại bị ngắt kết nối ngay tại instance đang giữ kết nối (`local.disconnectSockets`), trước khi lệnh ngắt toàn cụm đi qua Redis. Sau khi phiên bắt đầu không loại được người (RB-41).
  - Vé bị thay (live lớp cho vào lại từ thiết bị khác, kể cả khi phiên đang chạy; hoặc cùng tài khoản vào lại phòng): service phát `EVENTS.liveParticipantToken`, Gateway ngắt mọi kết nối của người đó đã bắt tay bằng vé khác. Kết nối giữ bản băm của vé, không giữ vé (NFR-06).
  - Bắt tay kiểm quyền trước khi vào phòng, nên Gateway kiểm lại ngay sau khi kết nối vào phòng (`recheckParticipant`): một lượt bắt tay đang dở đúng lúc bị loại hay bị thay vé không lọt được.
  - Khe còn lại: giữa lúc vào phòng và lúc lượt kiểm lại trả về (một truy vấn theo khoá chính), một tín hiệu kèm `state` vẫn tới được kết nối đó. Không đổi thứ tự (kiểm xong mới cho vào phòng), vì khi đó người chơi hợp lệ lỡ tín hiệu phát trong khe và kẹt ở màn cũ.

### 2. REST vẫn là nguồn sự thật

- Máy khách áp `state` để đổi màn ngay, rồi đối chiếu lại bằng `GET …/participants/me` ở nền, rải 1–3 giây (không ai chờ lượt này nên không cần gấp, và 120 request rải trong 2 giây nhẹ hơn nhiều so với dồn trong 200 ms). Người chơi gửi đáp án trước khi tới lượt đối chiếu thì lượt đó được huỷ: response của `PUT` đã mang trạng thái mới hơn.
- Nối lại, lần mở màn đầu tiên, mốc hết giờ (lấy `lastResult`) và mọi trường hợp không áp được `state` vẫn đi qua REST như ADR-0003 mục 2 và mục 5 (NFR-04).
- Máy khách cũ không hiểu hai trường mới thì bỏ qua và gọi lại REST như trước. Máy chủ cũ không gửi `state` thì máy khách mới cũng gọi lại REST. Thứ tự phát hành không quan trọng.

### 3. Thao tác ghi trả luôn trạng thái sau khi ghi

- `PUT …/participants/me/answers/{questionIndex}` trả thêm `state` (`ParticipantStateView`). Chế độ giáo viên ghi lần đầu: dựng từ dữ liệu vừa đọc cộng đáp án vừa ghi, bằng đúng mapper và strategy của `getMyState`, không đọc lại database. Chế độ tự động và gửi lặp: gọi `getMyState` sau khi ghi. Máy khách không gọi thêm `GET`; chế độ tự động nhận luôn câu kế tiếp, bớt một lượt đi về mỗi câu. Đáp án đã ghi rồi nên đọc trạng thái lỗi thì bỏ `state` và ghi log, không làm hỏng response.
- Màn chủ phiên dùng `LiveHostView` mà `start`, `next-question`, `end` và `PATCH` cài đặt đã trả sẵn, thay vì bỏ đi rồi gọi lại hai `GET`.

### 4. Thứ tự theo `serverTime`

Máy khách bỏ mọi phản hồi có `serverTime` cũ hơn bản đang hiển thị, kể cả so với tín hiệu đã áp. Để quy tắc này đúng khi tín hiệu mang trạng thái:

- `getMyState` và `getHostView` lấy `serverTime = clock.now()` **trước** mọi lượt đọc. Dữ liệu trong phản hồi không bao giờ cũ hơn `serverTime` của nó, nên một phản hồi đọc trước lần chuyển câu luôn có `serverTime` nhỏ hơn tín hiệu của lần chuyển câu đó (tín hiệu phát sau khi ghi và tăng phiên bản cache).
- `serverTime` của tín hiệu lấy lúc phát, không phải lúc ghi, nên thứ tự tín hiệu không chắc là thứ tự ghi: hai đáp án ghi sát nhau có thể tới với `answered.count` 2 rồi 1. Quy tắc cho mọi máy khách (web đã làm ở `signalState.ts`, app sau này cũng phải theo): số đã trả lời chỉ nhận giá trị lớn hơn; đã `ENDED` thì không quay lại; không lùi về câu có chỉ số nhỏ hơn câu đang hiển thị.
- Giả định: một instance, hoặc các instance lệch đồng hồ không đáng kể. Khi chạy nhiều instance thật sự (ADR-0008 mục 4) thì thay `serverTime` bằng số phiên bản trạng thái (đã có `live:session:<id>:ver` ở Redis) và ghi vào ADR này.

### 5. Lịch đồng bộ ở máy khách (thay ADR-0003 mục 2 dòng "200 ms" và mục 5)

| Trường hợp                                                           | Lịch                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| Tín hiệu đã áp `state` tại chỗ                                       | Đổi màn ngay; đối chiếu REST rải 1–3 giây            |
| Người chơi, tín hiệu cả phòng không kèm `state`                      | Gọi REST sau 100–300 ms rải ngẫu nhiên (như trước)   |
| Người chơi, tín hiệu riêng mình (`participant.left`)                 | Gọi REST ngay                                        |
| Chủ phiên                                                            | Gọi REST gần như ngay, gộp tín hiệu trong 250 ms     |
| Chủ phiên, `answer.received` kèm `answered`, cột người tham gia đóng | Tăng số tại chỗ, không gọi REST                      |
| Lượt REST lỗi tạm thời khi socket còn nối                            | Tự thử lại sau 1, 2, 4 giây                          |
| Vừa rớt socket                                                       | Người chơi gọi REST một lần, rải 0,25–2 giây         |
| Mất socket quá 5 giây                                                | Gọi REST mỗi 3 giây; lúc này màn mới báo mất kết nối |
| Máy chủ từ chối bắt tay vì lỗi tạm thời                              | Tự nối lại sau 1, 2, 5, 10 giây; bị loại thì không   |

Heartbeat của Socket.IO đặt `pingInterval` 10 giây, `pingTimeout` 10 giây (mặc định 25 và 20): kết nối chết ngầm bị phát hiện trong tối đa 20 giây thay vì 45 giây.

### 6. Preflight CORS

Web và API khác origin nên request nào có `X-Participant-Token`, `Authorization` hay thân JSON cũng có preflight. Hai việc phải đi cùng nhau thì trình duyệt mới nhớ được preflight:

- API gửi `Access-Control-Max-Age: 86400` (trước đó không gửi, Chromium chỉ nhớ 5 giây).
- Web không gọi `fetch` với `cache: 'no-store'` nữa. Đo trên Chromium: ở chế độ `no-store` (và `no-cache`) trình duyệt bỏ qua luôn cache preflight, nên request nào cũng tốn một lượt `OPTIONS` dù đã có `Access-Control-Max-Age` (166 ms mỗi request ở RTT 80 ms, so với 85 ms khi preflight được nhớ). Thay vào đó API gửi `Cache-Control: no-store` ở mọi response, nên response vẫn không bị lưu.

Thay đổi này áp cho mọi lời gọi API của web và trang quản trị, không riêng phòng live. Trình duyệt nhớ preflight theo từng URL: `PUT …/answers/{questionIndex}` vẫn có một lượt `OPTIONS` cho mỗi câu.

## Kết quả đo (25/12/2026)

Máy Linux 4 vCPU; API (`node dist/main.js`, một instance), Postgres 16, Redis 7.0 và máy tạo tải cùng một máy, không có độ trễ mạng. Trước: `main` tại `2b8fbbf` với `MODE=web`, mô phỏng web trước thay đổi này (rải 100–300 ms rồi gọi REST, `GET` sau `PUT`, kết thúc thì `GET` trạng thái rồi mới tải bảng xếp hạng). Sau: nhánh này với `MODE=push`. Phiên giáo viên chuyển câu. Mỗi bên ba lượt chạy xen kẽ; số trong bảng là khoảng giữa các lượt, đơn vị ms.

Một phòng 120 người (`live-load.mjs 120`):

| Số đo                                                   | Trước             | Sau               |
| ------------------------------------------------------- | ----------------- | ----------------- |
| Người chơi thấy câu mới, p50                            | 206–224           | 8–17              |
| Người chơi thấy câu mới, p95                            | 295–321           | 10–18             |
| `PUT` đáp án (lúc màn hiện "đã ghi nhận"), p50 / p95    | 7–8 / 14–28       | 8–9 / 11–16       |
| Nút gửi còn bị khoá sau khi bấm, p95                    | 17–46             | 11–16             |
| Số `GET …/participants/me` theo tín hiệu trong hai câu  | 240               | 81–95             |
| `GET …/participants/me`, p50 / p95                      | 6–8 / 15–28       | 3 / 4–5           |
| Số `GET` của màn chủ phiên trong hai câu                | 29                | 3–4               |
| Người cuối gửi đáp án tới lúc màn chủ phiên hiện đủ số  | 67–213            | 7–14              |
| Kết thúc tới lúc người chơi có bảng xếp hạng, p50 / p95 | 509–679 / 685–997 | 190–250 / 211–321 |

Chín phòng, 1008 người (`live-load-rooms.mjs 9 112`), p95 lớn nhất giữa các phòng:

| Số đo                                        | Trước     | Sau       |
| -------------------------------------------- | --------- | --------- |
| Người chơi thấy câu mới                      | 2643–3343 | 54–76     |
| `PUT` đáp án                                 | 766–826   | 87–294    |
| Nút gửi còn bị khoá sau khi bấm              | 1105–1169 | 87–294    |
| `GET …/participants/me`                      | 2178–2989 | 26–106    |
| `GET` của màn chủ phiên                      | 2145–2443 | 274–1090  |
| Kết thúc tới lúc người chơi có bảng xếp hạng | 4212–5085 | 1820–2193 |
| Vào phòng (không sửa)                        | 2541–3546 | 2188–3800 |

- `PUT` đáp án không nhanh hơn ở một phòng: dòng "đã ghi nhận" vốn hiện ngay khi `PUT` về. Cái đổi là nút gửi được nhả ngay (không chờ thêm `GET`) và, ở chế độ tự động, câu kế tiếp về cùng response thay vì sau một lượt `GET` nữa (kịch bản chưa đo chế độ tự động). Ở 1008 người `PUT` nhanh hơn vì máy chủ bớt tải.
- Đợt bảng xếp hạng lúc kết thúc giờ là hai lượt đọc nối tiếp cho cả phòng (lượt đang chạy và một lượt dùng chung) thay vì mỗi người một lượt.

Trên Chromium thật (Playwright), qua một proxy thêm 40 ms mỗi chiều (RTT 80 ms) cho cả HTTP lẫn WebSocket, một chủ phiên và bốn người chơi, bốn câu, hai lượt mỗi bên. Đo từ lúc chủ phiên bấm tới lúc chữ "Câu n / 4" hiện trên màn (ms):

| Số đo                                            | Trước   | Sau, lần đầu dùng URL | Sau, các lần kế |
| ------------------------------------------------ | ------- | --------------------- | --------------- |
| Chủ phiên bấm tới lúc người chơi thấy câu mới    | 528–646 | 182–215               | 93–101          |
| Chủ phiên bấm tới lúc màn chủ phiên hiện câu mới | 351–369 | 184–224               | 101–109         |

Trước là `main`: `POST` của chủ phiên (preflight rồi mới tới request), tín hiệu, 100–300 ms rải ngẫu nhiên, preflight, `GET`. Sau, khi preflight đã được nhớ: một chiều lên, xử lý ở máy chủ, một chiều xuống, tức gần sát sàn của mạng. "Lần đầu dùng URL" còn một lượt preflight của chính `POST start` hay `POST next-question`.

Máy đo yếu hơn máy của ADR-0008 và ở 1008 người thì máy tạo tải tranh CPU với API, nên số tuyệt đối không so được với các bảng cũ; chỉ so trước và sau trong cùng lượt đo. Hai bảng đầu không có độ trễ mạng và không có preflight (kịch bản chạy bằng Node), nên phần tiết kiệm thật lớn hơn; bảng Chromium mới là số sát với web thật. Số đo nghiệm thu vẫn phải làm trên staging (`docs/testing/load-test.md` mục 5).

## Hệ quả

- Tín hiệu `question.opened` lớn hơn (0,3–2 KB tuỳ câu, gửi cho tối đa 120 kết nối); không đáng kể so với 120 phản hồi REST cùng nội dung trước đây.
- Mỗi đáp án ở chế độ giáo viên thêm một truy vấn đếm và response chờ truy vấn đó (một lượt đi về database), để tín hiệu luôn phát trước khi response về; đổi lại màn chủ phiên không còn gọi hai endpoint cho mỗi đáp án và người chơi bớt một lượt `GET`.
- Câu chữ "tín hiệu không kèm dữ liệu nghiệp vụ" ở ADR-0003 mục 2 và mục 7 đổi thành ranh giới ở mục 1 của ADR này. Test khẳng định ranh giới: `live.gateway.spec.ts` (lọc theo lý do, người chơi không nhận `answered`), `live.service.spec.ts` (không có đáp án trong `state` với mọi dạng câu), `apps/api-e2e/src/realtime/live-socket.spec.ts`.
- Máy khách có thêm một đường dựng trạng thái (`applySignalToParticipant`); đường này có unit test và luôn được REST đối chiếu lại.
- Hạn chế đã biết: `start` dựng `questionEndsAt` của tín hiệu từ dòng phiên đọc trước khi ghi. Một tab chủ phiên khác đổi thời lượng câu đúng giữa hai bước đó thì mốc trong tín hiệu lệch với REST tới lượt đối chiếu (1–3 giây). Màn chủ phiên chờ lưu xong cài đặt rồi mới gọi `start`, nên chỉ xảy ra khi có hai tab cùng thao tác.
- Khi chạy nhiều instance: người bị loại đang nối ở instance khác chỉ bị ngắt sau khi lệnh đi qua Redis (vài ms). Loại người chỉ làm được khi phòng còn CHỜ, nên trong khe đó họ chỉ có thể nhận câu 0 không có đáp án nếu chủ phiên bấm Bắt đầu đúng lúc.

## Phương án đã cân nhắc

| Phương án                                                               | Lý do không chọn                                                                                                                                          |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ nguyên, chỉ bỏ rải ngẫu nhiên và thêm cache preflight               | Vẫn còn một lượt REST của cả phòng trước khi màn hình đổi; đợt 120 request dồn vào cùng lúc khi không rải                                                 |
| Tín hiệu chỉ kèm chỉ số câu và mốc thời gian, không kèm câu hỏi         | Máy khách khoá được câu cũ và chạy đồng hồ ngay, nhưng vẫn phải chờ REST mới có nội dung câu để hiện                                                      |
| Đẩy trạng thái riêng từng người vào phòng `live:{id}:p:{participantId}` | N lần phát cho mỗi thay đổi và phải viết lại phần lọc theo vai trò cho socket (RISK-04); phần riêng của người chơi lúc câu vừa mở suy ra được ở máy khách |
| Máy khách gửi thao tác qua socket                                       | ADR-0003 đã loại: trùng kiểm tra quyền và validate với REST, khó giữ idempotent                                                                           |
| Số phiên bản trạng thái thay cho `serverTime` ngay bây giờ              | Cần thêm cột hoặc đọc Redis trên mọi đường; v1.0 chạy một instance nên `serverTime` lấy trước lượt đọc là đủ. Làm khi chạy nhiều instance                 |
| Tính năng tự khôi phục (connection state recovery) của Socket.IO        | Không chạy với Redis adapter (ADR-0003 mục 2); nối lại thì gọi REST lấy trạng thái đầy đủ                                                                 |
