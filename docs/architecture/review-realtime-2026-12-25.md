# Rà soát kiến trúc, design pattern và realtime (25/12/2026)

Lượt rà soát theo yêu cầu của chủ dự án: xem lại kiến trúc và design pattern, tập trung vào realtime của phiên live, và giảm độ trễ người dùng thấy tới mức thấp nhất. Làm trên `main` tại `2b8fbbf`.

Cách làm: tám mảng rà soát song song, chỉ đọc code (realtime phía máy chủ, phía người chơi, phía chủ phiên, đường nóng REST, mạng và triển khai, kiến trúc và pattern, các màn ngoài phòng live, đo lường). Mỗi phát hiện phải dẫn tệp và dòng. Sau đó mỗi mảng có một lượt phản biện độc lập đọc lại code để bác từng phát hiện. Kết quả: 88 phát hiện, 38 được xác nhận nguyên vẹn, 50 được xác nhận sau khi chỉnh tác động hoặc cách sửa, không phát hiện nào bị bác; lượt phản biện thêm 22 mục bị sót. Danh sách đầy đủ ở mục 8.

Phần đã sửa nằm trong nhánh của lượt rà soát này, kèm [ADR-0016](../adr/0016-tin-hieu-kem-trang-thai.md) (đề xuất, chờ chủ dự án duyệt). Phần chưa sửa xếp theo thứ tự ở mục 6.

## 1. Kết luận ngắn

- **Kiến trúc đúng hướng và được áp dụng nhất quán.** Khung backend của ADR-0002 (repository qua token, policy, mapper, `ClockService`, bảng chuyển trạng thái, lỗi theo RFC 9457) có ở mọi mô-đun đã đọc. Chuỗi realtime đúng và tự hồi phục nhờ REST idempotent và timer tính lười.
- **Độ trễ không nằm ở Socket.IO.** Tín hiệu tới máy người chơi sau khoảng 15 ms, nhưng màn hình chỉ đổi sau 200–300 ms trên máy đo, và 530–650 ms trên Chromium với RTT 80 ms. Thời gian mất ở lớp điều phối phía web và các đường nối: rải ngẫu nhiên 100–300 ms, một lượt REST của cả phòng, preflight CORS không được cache, màn chủ phiên bỏ response của thao tác rồi tải lại.
- **Sau khi sửa** (cùng máy, cùng kịch bản): một phòng 120 người thấy câu mới p95 từ 295–321 ms còn 10–18 ms; 1008 người ở 9 phòng từ 2,6–3,3 giây còn 54–76 ms. Trên Chromium thật với RTT 80 ms: từ lúc chủ phiên bấm tới lúc người chơi thấy câu mới giảm từ 528–646 ms còn khoảng 100 ms. Bảng đầy đủ ở mục 4.
- **Một phát hiện chỉ lộ ra khi đo trên trình duyệt:** lớp gọi API của web đặt `cache: 'no-store'` cho mọi `fetch`, và ở chế độ đó Chromium bỏ qua cache preflight. Mọi lời gọi API của web và trang quản trị, không riêng phòng live, đang tốn gấp đôi số lượt đi về. Chỉ thêm `Access-Control-Max-Age` như tám mảng rà soát đề xuất thì không có tác dụng; phải bỏ cả `cache: 'no-store'` (đã sửa, mục 5).
- **Rủi ro lớn nhất còn lại là thiếu số đo trên hạ tầng thật.** Mọi số đo của dự án, kể cả của lượt này, đều chạy trên một máy, không có độ trễ mạng. NFR-01 và NFR-17 chưa có bằng chứng trên staging (MEA-1).

## 2. Kiến trúc và design pattern

### Điểm mạnh (đã kiểm trong code)

| Mảng             | Nhận xét                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phân lớp backend | controller → service → policy → repository → mapper áp dụng đều; repository qua token nên service test được bằng giả lập; không trả thẳng bản ghi Prisma ra ngoài |
| Domain event     | `emit` đồng bộ nhưng listener được bọc `try/catch`, `AuditListener` chạy bất đồng bộ; listener không ném vào request và không làm chậm response                   |
| Thời gian        | Service không dùng `new Date()`; mọi mốc qua `ClockService`; hết giờ tính lười theo mốc trong database nên khởi động lại không sai điểm hay timer                 |
| Hợp đồng         | DTO `implements` kiểu ở `@classail/contracts`; thiếu mã lỗi là lỗi biên dịch; có e2e so route Swagger với `rest-api.md`                                           |
| Realtime         | Tín hiệu phát sau khi ghi và sau khi tăng phiên bản cache; phòng do máy chủ gán sau bắt tay; `signalRooms` là `switch` phủ hết lý do                              |
| Cache phiên      | Cache theo phiên bản đúng với lượt đọc chậm bắt đầu trước lượt ghi                                                                                                |

### Điểm yếu

| Mã     | Vấn đề                                                                                                                      | Hướng xử lý                                                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ARC-7  | Màn người chơi và màn chủ phiên tự viết hai bản đồng bộ lệch nhau, mỗi tệp hơn 1000 dòng, trước lượt này không có unit test | Lượt này tách phần tính toán ra `signalState.ts` và viết test cho `useLiveSync`. Còn lại: tách `useServerClock`, `useDeadline`, một kho trạng thái chung cho hai màn       |
| ARC-9  | `live.service.ts` gần 1900 dòng gộp sáu trách nhiệm; mọi thao tác ghi đọc lại phiên để dựng response                        | Cần chủ dự án đồng ý tách tệp trong `apps/api/src`. Việc có lợi cho độ trễ: hàm ghi trả dòng phiên sau khi ghi và ghi luôn vào cache phiên bản mới trước khi phát tín hiệu |
| ARC-8  | Quy tắc khoá câu viết ở ba nơi (strategy, repository, kiểm tra thống kê); repository tự quyết nghiệp vụ                     | Repository nhận hàm kiểm do service dựng từ `ADVANCE_STRATEGIES`                                                                                                           |
| ARC-11 | `useApiQuery` không có cache, gộp request, huỷ request hay thử lại, lệch ADR-0002 mục 4 (ghi TanStack Query nhưng chưa làm) | Chủ dự án chọn: đưa TanStack Query vào `@classail/web-core`, hoặc bổ sung tối thiểu cho `query.ts` (mục 6)                                                                 |
| ARC-12 | Guard xác thực chạy 2 truy vấn cho mỗi request có đăng nhập                                                                 | Sau lượt này màn chủ phiên gọi ít request hơn nhiều; chỉ cache thêm nếu số đo staging cho thấy cần                                                                         |
| ARC-4  | Không có số đo trên chuỗi realtime: không `Server-Timing`, không log thời lượng, không mốc phía máy khách                   | Mục 7                                                                                                                                                                      |

Lệch tài liệu thấy trong lúc đọc: `docs/architecture/README.md` còn ghi `src/lib/api.ts`; `apps/api/README.md` ghi 17 mô-đun trong khi có 20; ADR-0003 mục 5 ghi hỏi lại mỗi 3 giây trong khi web hỏi lại mỗi 10 giây (lượt này sửa web cho đúng ADR).

## 3. Chuỗi độ trễ của một lần chuyển câu

Chế độ giáo viên chuyển câu, từ lúc chủ phiên bấm tới lúc người chơi thấy câu mới.

| Chặng                                                          | Trước                                                                                                  | Sau                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `POST next-question`: ghi, tăng phiên bản cache, phát tín hiệu | 2 lượt database, 3 lệnh Redis                                                                          | Như trước                                                                          |
| Tín hiệu tới máy người chơi                                    | Một chiều mạng                                                                                         | Như trước, nhưng tín hiệu đã mang câu hỏi                                          |
| Rải ngẫu nhiên ở máy khách                                     | 100–300 ms                                                                                             | Không còn: màn hình đổi ngay khi nhận tín hiệu                                     |
| Preflight CORS của `GET …/participants/me`                     | Một lượt đi về ở mọi lần gọi (`fetch` đặt `cache: 'no-store'` nên Chromium không dùng cache preflight) | Không còn trên đường này; các request khác chỉ có preflight ở lần đầu dùng mỗi URL |
| `GET …/participants/me` của cả phòng                           | Một lượt đi về, 120 request dồn trong 200 ms                                                           | Chỉ còn là đối chiếu ở nền, rải 1–3 giây, và được huỷ nếu người chơi đã gửi đáp án |
| Màn chủ phiên sau khi bấm                                      | 1 `POST` + 4 `GET`                                                                                     | 1 `POST` + 1 `GET` danh sách người ở nền                                           |

Các chuỗi khác:

| Chuỗi                                 | Trước                                                                                          | Sau                                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Gửi đáp án                            | `PUT` rồi `GET`, nút khoá tới khi cả hai xong                                                  | `PUT` trả luôn trạng thái; chế độ tự động nhận luôn câu kế tiếp                             |
| Màn chủ phiên thấy số đã trả lời      | Mỗi đáp án kéo 2 `GET` (một cái tải cả phòng kèm mọi đáp án), rải 100–300 ms                   | Số đi kèm tín hiệu, không gọi REST                                                          |
| Kết thúc phiên                        | Rải 100–300 ms, `GET` trạng thái, rồi mới tải bảng xếp hạng; 121 lượt đọc và chấm lại cả phòng | Tín hiệu mang trạng thái kết thúc, tải bảng xếp hạng ngay; cả phòng còn tối đa hai lượt đọc |
| Kết nối chết ngầm (đổi Wi-Fi sang 4G) | Tới 45 giây mới phát hiện, trong lúc đó không có dự phòng                                      | Tối đa 20 giây                                                                              |
| Mất socket                            | Hỏi lại REST mỗi 10 giây                                                                       | Mỗi 3 giây sau 5 giây, đúng ADR-0003 mục 5                                                  |
| Một lượt `GET` lỗi khi socket còn nối | Khoá ô trả lời tới tín hiệu kế tiếp                                                            | Tự thử lại sau 1, 2, 4 giây                                                                 |

## 4. Số đo trước và sau

Đo ngày 25/12/2026 bằng `apps/api-e2e/load/live-load.mjs` và `live-load-rooms.mjs`. Máy Linux 4 vCPU; API (`node dist/main.js`, một instance), Postgres 16, Redis 7.0 và máy tạo tải cùng một máy, không có độ trễ mạng. Trước: `main` tại `2b8fbbf` với `MODE=web`, mô phỏng web trước thay đổi này (rải 100–300 ms rồi gọi REST, `GET` sau `PUT`, kết thúc thì `GET` trạng thái rồi mới tải bảng xếp hạng). Sau: nhánh này với `MODE=push`. Phiên giáo viên chuyển câu. Mỗi bên ba lượt chạy xen kẽ; số trong bảng là khoảng giữa các lượt, đơn vị ms.

Một phòng 120 người:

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

Chín phòng, 1008 người, p95 lớn nhất giữa các phòng:

| Số đo                                        | Trước     | Sau       |
| -------------------------------------------- | --------- | --------- |
| Người chơi thấy câu mới                      | 2643–3343 | 54–76     |
| `PUT` đáp án                                 | 766–826   | 87–294    |
| Nút gửi còn bị khoá sau khi bấm              | 1105–1169 | 87–294    |
| `GET …/participants/me`                      | 2178–2989 | 26–106    |
| `GET` của màn chủ phiên                      | 2145–2443 | 274–1090  |
| Kết thúc tới lúc người chơi có bảng xếp hạng | 4212–5085 | 1820–2193 |
| Vào phòng (không sửa)                        | 2541–3546 | 2188–3800 |

Trên Chromium thật (Playwright), qua một proxy thêm 40 ms mỗi chiều cho cả HTTP lẫn WebSocket (RTT 80 ms), một chủ phiên và bốn người chơi, quiz bốn câu, hai lượt mỗi bên. Đo từ lúc chủ phiên bấm tới lúc chữ "Câu n / 4" hiện trên màn:

| Số đo                                            | Trước   | Sau, lần đầu dùng URL | Sau, các lần kế |
| ------------------------------------------------ | ------- | --------------------- | --------------- |
| Chủ phiên bấm tới lúc người chơi thấy câu mới    | 528–646 | 182–215               | 93–101          |
| Chủ phiên bấm tới lúc màn chủ phiên hiện câu mới | 351–369 | 184–224               | 101–109         |

"Lần đầu dùng URL" là `POST start` và lần `POST next-question` đầu tiên: còn một lượt preflight. Từ lần sau, đường đi chỉ còn một chiều lên, xử lý ở máy chủ và một chiều xuống.

Đọc các số này thế nào:

- Máy đo yếu hơn máy của các lần đo trước (ADR-0008 đo trên M4 10 nhân), và ở 1008 người thì máy tạo tải tranh CPU với API. Số tuyệt đối không so được với các bảng cũ; chỉ so trước và sau trong cùng lượt đo.
- Hai bảng đầu chạy bằng Node: không có độ trễ mạng, không có preflight CORS, không vẽ giao diện. Bảng Chromium mới là số sát với web thật, và trên mạng chậm hơn RTT 80 ms thì khoảng cách trước, sau còn lớn hơn (mỗi lượt đi về bị bỏ là 50–250 ms trên Wi-Fi lớp đông hay 4G).
- `PUT` đáp án không nhanh hơn ở một phòng: dòng "đã ghi nhận" vốn hiện ngay khi `PUT` về. Cái đổi là nút gửi được nhả ngay (không chờ thêm `GET`) và, ở chế độ tự động, câu kế tiếp về cùng response thay vì sau một lượt `GET` nữa (kịch bản chưa đo chế độ tự động). Ở 1008 người `PUT` nhanh hơn vì máy chủ bớt tải.
- Đợt bảng xếp hạng lúc kết thúc giờ là hai lượt đọc nối tiếp cho cả phòng (lượt đang chạy và một lượt dùng chung) thay vì mỗi người một lượt.

## 5. Đã làm trong nhánh này

| Thay đổi                                                                                                                                                                                                              | Phát hiện                                       | Tệp chính                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Tín hiệu cả phòng kèm trạng thái chung (câu vừa mở ở dạng người chơi, mốc khoá câu); người chơi đổi màn ngay, đối chiếu REST ở nền                                                                                    | RTS-1, RTP-2, RTP-7, ARC-2, ARC-5               | `contracts/live.ts`, `live.service.ts`, `live.mapper.ts`, `live.gateway.ts`, `signalState.ts`, `RealRoom.tsx` |
| `answer.received` kèm số đã trả lời; màn chủ phiên tăng số tại chỗ                                                                                                                                                    | RTS-7, RTH-2                                    | `live.service.ts`, `RealHostLive.tsx`                                                                         |
| `PUT` đáp án trả trạng thái sau khi ghi; chế độ giáo viên dựng từ dữ liệu sẵn có, không đọc lại                                                                                                                       | API-3, RTP-5, ARC-6                             | `live.service.ts`, `RealRoom.tsx`                                                                             |
| Màn chủ phiên dùng `LiveHostView` của `start`, `next`, `end`, `PATCH`; danh sách người tải ở nền; tín hiệu dội của chính thao tác không gây tải lại, tín hiệu đổi danh sách người tới trong lúc thao tác không bị sót | RTH-1, RTH-6, RTH-10, ARC-1, API-9              | `RealHostLive.tsx`                                                                                            |
| `serverTime` lấy trước mọi lượt đọc; hai truy vấn đếm của màn chủ phiên chạy song song                                                                                                                                | RTH-1, RTH-10                                   | `live.service.ts`                                                                                             |
| Lịch đồng bộ theo vai và theo loại tín hiệu; chủ phiên không còn bị rải 100–300 ms                                                                                                                                    | RTP-2, RTH-5                                    | `common.tsx` (`useLiveSync`)                                                                                  |
| Preflight CORS được nhớ: API gửi `Access-Control-Max-Age` và `Cache-Control: no-store`; web bỏ `cache: 'no-store'` ở `fetch` (áp cho mọi lời gọi API của web và trang quản trị)                                       | NET-1, API-1, RTP-1, RTH-4, và phát hiện khi đo | `main.ts`, `paginated.ts`, `web-core/api.ts`                                                                  |
| Heartbeat 10 giây + 10 giây                                                                                                                                                                                           | RTS-3, MEA-6                                    | `main.ts`                                                                                                     |
| Cache phiên: gộp lượt đọc trùng nhau; `bump` lỗi không còn làm cả phòng đọc trạng thái cũ                                                                                                                             | RTS-2, RTS-4, ARC-10                            | `redis.service.ts`                                                                                            |
| Bảng xếp hạng: request tới khi đang có lượt đọc thì dùng chung một lượt đọc kế tiếp (cả đợt còn hai lượt, dữ liệu luôn đọc sau lúc gọi); web tự thử lại khi tải lỗi tạm thời                                          | API-4, RTS-6, RTP-9                             | `reports.prisma-repository.ts`, `RealRoom.tsx`, `RealHostLive.tsx`                                            |
| Dự phòng đúng ADR-0003 mục 5; lần bắt tay đầu không báo mất kết nối; tự thử lại khi `GET` lỗi tạm thời; tự nối lại khi máy chủ từ chối bắt tay vì lỗi tạm thời                                                        | RTP-3, RTP-6, RTH-8, ARC-3                      | `common.tsx`                                                                                                  |
| Request trong phòng (gọi lại không sinh dữ liệu trùng) có hạn chờ 12 giây; tra PIN, vào phòng, tạo phiên thì không                                                                                                    | RTP-4                                           | `screens/live/api.ts`                                                                                         |
| Lượt `GET` bị bỏ vì một thao tác ghi chen vào được đồng bộ lại                                                                                                                                                        | RTP-8                                           | `RealRoom.tsx`                                                                                                |
| Màn chiếu gọi lại khi máy chủ chưa khoá câu ở mốc hết giờ; độ lệch đồng hồ đo quanh đúng một request                                                                                                                  | RTH-3                                           | `RealHostLive.tsx`                                                                                            |
| Kết nối hết quyền không ở lại phòng: ngắt ngay người bị loại tại instance đang giữ kết nối; ngắt kết nối dùng vé đã bị thay (live lớp vào lại từ thiết bị khác); kiểm lại quyền ngay sau khi vào phòng                | RTS-9, và lượt tự review thay đổi này           | `live.gateway.ts`, `live.service.ts`, `events.ts`                                                             |
| Kịch bản đo: `MODE=web` và `MODE=push` mô phỏng web trước và sau, đo thời gian nút bị khoá, độ trễ số đếm của màn chủ phiên, kết thúc tới lúc có bảng xếp hạng; báo phòng hỏng thay vì bỏ qua                         | MEA-2, MEA-3, MEA-7                             | `apps/api-e2e/load/*.mjs`                                                                                     |

Không đổi: mọi thao tác vẫn đi qua REST, quyền và lọc dữ liệu vẫn ở NestJS, không thêm timer ở máy chủ, không đổi schema database, không thêm tệp trong `apps/api/src`.

## 6. Chưa làm, đề nghị làm tiếp

Xếp theo thứ tự nên làm. "Cần quyết" là việc chủ dự án phải chọn trước.

| Thứ tự | Việc                                                                                                                                   | Phát hiện                           | Ghi chú                                                                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Đo trên staging: cho kịch bản đo nhận JWT thật, chạy 9 × 112 qua Cloudflare, ghi vào `docs/testing/load-test.md` mục 5                 | MEA-1, NET-5, API-10                | Chặn nghiệm thu NFR-01, NFR-17                                                                                                                                             |
| 2      | Giao dịch ghi đáp án: đổi khoá dòng phiên sang `FOR SHARE`, rồi gộp thành một câu `INSERT … SELECT … ON CONFLICT`                      | API-2, RTS-5, ARC-8, NET-3          | Đáp án của cả phòng đang chạy lần lượt. Chưa làm vì cần đo riêng trường hợp chuyển câu giữa loạt đáp án (lệnh `UPDATE` có thể phải chờ hết loạt) và thêm e2e ghi đồng thời |
| 3      | Pool Postgres: đặt `max` và hạn chờ theo giới hạn của pooler Supabase; hàng đợi dài đang thành lỗi 500                                 | API-7, NET-3                        | Cần số đo ở việc 1                                                                                                                                                         |
| 4      | Ngưỡng giới hạn theo IP của Cloudflare và `joinRoom` (20 lỗi mỗi 60 giây theo IP): một lớp chung Wi-Fi dễ chạm                         | NET-4, RTS-S4, API-S1               | Cần quyết (RB-70)                                                                                                                                                          |
| 5      | Tắt máy êm: `enableShutdownHooks`, đóng database sau khi HTTP và socket đã đóng, `tini` trong image                                    | NET-6, RTS-8, RTS-S3                | Mỗi lần deploy đang cắt request và rớt mọi socket cùng lúc                                                                                                                 |
| 6      | Hạn thời gian cho lệnh Redis trên đường nóng                                                                                           | RTS-S1                              | Redis treo im lặng đang làm treo mọi request live                                                                                                                          |
| 7      | Đo lường thường trực: `Server-Timing` ở endpoint nóng, mốc `performance.mark` từ tín hiệu tới lúc vẽ, đếm máy khách đang chạy dự phòng | MEA-4, MEA-5, ARC-4, RTS-10, MEA-S1 |                                                                                                                                                                            |
| 8      | `PUT` đáp án có URL cố định (chỉ số câu trong thân) để preflight nhớ được                                                              | RTS-S2, ARC-6                       | Đổi hợp đồng. Trình duyệt nhớ preflight theo URL nên mỗi câu vẫn có một `OPTIONS`                                                                                          |
| 9      | Trang `/room/[sid]`, `/host/[sid]` thành trang tĩnh; ghim vùng function của Vercel; `prefetch` phòng ngay khi tra PIN xong             | NET-2, RTP-10                       |                                                                                                                                                                            |
| 10     | Đồng hồ màn người chơi: tách phần đếm ngược thành thành phần riêng để không vẽ lại cả màn 4 lần mỗi giây                               | RTP-11, ARC-7                       | Đổi cách vẽ, cần chủ dự án xem                                                                                                                                             |
| 11     | Chế độ tự động: màn chủ phiên ghi tiến độ từng người trong `GET`, chạy hai lần mỗi lượt                                                | API-6, RTH-8                        |                                                                                                                                                                            |
| 12     | Nhiều instance: WebSocket trước, số phiên bản trạng thái thay `serverTime`                                                             | NET-7, ARC-5                        | Cần quyết, ghi vào ADR-0016                                                                                                                                                |

## 7. Ngoài phòng live

Ngoài phòng live mọi màn đều tải một lần khi mở (60 chỗ gọi `useApiQuery` ở web, 13 màn admin), không có socket. Ba nơi tự viết ba kiểu làm mới khác nhau. Các mục đáng làm, chưa sửa trong lượt này:

| Mã                          | Vấn đề                                                                                                                        | Mức          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------ |
| SUR-1                       | Đồng hồ bài tự làm đo độ lệch một lần, không dùng điểm giữa như phòng live; câu trả lời ở 0,3–1,5 giây cuối bị từ chối và mất | P1, đúng sai |
| SUR-2                       | Lượt hết giờ không được chốt khi giảng viên mở trang theo dõi hay đóng bài, trái RB-109 và `rest-api.md`                      | P1, đúng sai |
| SUR-S2                      | Lưu câu trả lời gặp 500 hoặc 429 thì hàng đợi bị xoá mà chỉ báo vẫn hiện "Đã lưu"                                             | P1, đúng sai |
| SUR-S1                      | Hộp xung đột S-08: bấm "Tải lại" áp bản cũ, đồng hồ dư đúng bằng thời gian hộp mở                                             | P1, đúng sai |
| SUR-3                       | Mỗi phím gõ một `PUT`, mỗi `PUT` đọc cả đề và khoá dòng bài giao của cả lớp                                                   | P1, tải      |
| SUR-5                       | `useApiQuery` thiếu cache và làm mới khi quay lại tab; mỗi lần vào màn là một skeleton                                        | P1           |
| SUR-4, SUR-7, SUR-9, SUR-10 | Trang giải đấu, theo dõi bài giao, chấm tự luận AI, chuông thông báo không tự cập nhật                                        | P2           |
| SUR-12                      | Chưa có kênh tín hiệu ngoài phòng live; có thể dùng lại mẫu của ADR-0003 với phòng theo tài khoản                             | P2, cần ADR  |

Bốn mục đầu là lỗi đúng sai, nên ghi Bug theo `docs/bug-workflow.md` và sửa trước các mục về độ tươi của dữ liệu.

## 8. Toàn bộ phát hiện

Cột "Phản biện": kết luận của lượt đọc lại độc lập. "Bổ sung" là mục lượt phản biện thêm vào. Mức: P0 chặn mục tiêu độ trễ, P1 nên làm trong v1.0 hoặc ngay sau, P2 và P3 làm khi có số đo.

### Realtime phía máy chủ

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                                                                                        |
| ------ | --- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RTS-1  | P0  | Xác nhận một phần | Tín hiệu live.changed không mang trạng thái chung của phòng, nên mỗi lần chuyển câu phải chờ jitter rồi gọi lại REST                                                                                             |
| RTS-2  | P1  | Xác nhận một phần | getVersioned không gộp các lượt đọc trùng nhau và không có tầng nhớ trong tiến trình; jitter ở máy khách đang che việc này                                                                                       |
| RTS-3  | P1  | Xác nhận một phần | Heartbeat Engine.IO để mặc định 25 s + 20 s: kết nối nửa mở không bị phát hiện tới 45 giây, trong lúc đó máy khách không có đường dự phòng                                                                       |
| RTS-4  | P1  | Xác nhận          | bump thất bại bị nuốt lỗi: Redis chập chờn dưới 30 giây đúng lúc ghi phiên làm cả phòng đọc trạng thái cũ và không ai được báo lại                                                                               |
| RTS-5  | P1  | Xác nhận một phần | Giao dịch trả lời khoá FOR UPDATE dòng phiên: đáp án của cả phòng chạy lần lượt và answer.received bị phát trễ theo (liên chiều với đường ghi REST)                                                              |
| RTS-6  | P2  | Xác nhận          | Kết thúc phiên: 120 máy cùng gọi bảng xếp hạng, mỗi request tải và chấm lại toàn bộ phòng                                                                                                                        |
| RTS-7  | P2  | Xác nhận một phần | answer.received không kèm số đếm: mỗi đáp án làm màn chủ phiên gọi lại 2 endpoint nặng chỉ để tăng một con số                                                                                                    |
| RTS-8  | P2  | Xác nhận một phần | Bắt tay tải thừa dữ liệu, không có tắt máy êm, và máy khách gọi REST ngay khi rớt: khởi động lại API giữa phiên tạo một đợt khoảng 3000 request                                                                  |
| RTS-9  | P3  | Xác nhận một phần | Redis adapter trên một instance: mỗi tín hiệu đi một vòng qua Redis vô ích, và lệnh ngắt người bị loại chỉ chạy sau khi vòng đó quay về                                                                          |
| RTS-10 | P3  | Xác nhận          | Không có số đo nào cho chuỗi realtime ở môi trường thật: không biết p95 từ commit tới lúc hiển thị, tỉ lệ rớt kết nối hay tỉ lệ trượt cache                                                                      |
| RTS-S1 | P1  | Bổ sung           | Lệnh Redis trên đường nóng không có hạn thời gian: Redis treo im lặng làm treo mọi request live và cả việc phát tín hiệu                                                                                         |
| RTS-S2 | P2  | Bổ sung           | Preflight CORS được nhớ theo từng URL: PUT đáp án có questionIndex trong đường dẫn nên mỗi câu vẫn tốn OPTIONS rồi PUT, kể cả sau khi thêm Access-Control-Max-Age                                                |
| RTS-S3 | P2  | Bổ sung           | Image chạy node làm PID 1 và không có trình xử lý SIGTERM: SIGTERM bị bỏ qua, instance cũ sống tới khi bị SIGKILL; bật shutdown hook mà không đổi thứ tự thì database và Redis đóng trước khi ngừng nhận request |
| RTS-S4 | P2  | Bổ sung           | Giới hạn joinRoom đếm mọi lỗi 4xx theo IP (20 lần trong 60 giây): cả lớp chung một IP có thể bị chặn tra PIN và vào phòng đúng lúc bắt đầu buổi                                                                  |

### Realtime phía người chơi

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                            |
| ------ | --- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| RTP-1  | P0  | Xác nhận một phần | Mỗi GET/PUT live của người chơi kèm một preflight CORS vì API không gửi Access-Control-Max-Age                                                       |
| RTP-2  | P0  | Xác nhận          | Trễ ngẫu nhiên 100–300 ms trước mọi lần gọi lại REST theo tín hiệu, không phụ thuộc cỡ phòng hay loại tín hiệu                                       |
| RTP-3  | P1  | Xác nhận          | Một lần GET trạng thái lỗi không được tự thử lại khi socket còn nối, và khoá luôn ô trả lời                                                          |
| RTP-4  | P1  | Xác nhận          | Request live không có timeout: một request treo làm đứng đường đồng bộ và vô hiệu nút gửi của câu sau                                                |
| RTP-5  | P1  | Xác nhận một phần | Gửi đáp án không có phản hồi tức thì, PUT xong còn GET lại; chế độ AUTO tốn 3–4 lượt đi về để sang câu                                               |
| RTP-6  | P1  | Xác nhận một phần | Dự phòng và nối lại chậm hơn ADR-0003 mục 5; socket bị từ chối lúc bắt tay thì không tự nối lại                                                      |
| RTP-7  | P2  | Xác nhận          | Cần ADR: câu mới vẫn tốn một lượt REST của cả phòng; có thể đưa phần câu hỏi dùng chung vào tín hiệu `question.opened`                               |
| RTP-8  | P2  | Xác nhận          | Phản hồi REST bị bỏ vì `mutationVersion` không được gọi lại: lưu nhân vật đúng lúc phiên bắt đầu làm người chơi kẹt ở sảnh                           |
| RTP-9  | P2  | Xác nhận          | Kết thúc phiên: kết quả cuối hiện sau hai chặng nối tiếp, chặng hai là truy vấn nặng nhất                                                            |
| RTP-10 | P2  | Xác nhận một phần | Từ quét QR tới "Đã vào phòng": HTML trống, điều hướng tới route động và một lượt GET thừa                                                            |
| RTP-11 | P2  | Xác nhận một phần | Đồng hồ 250 ms vẽ lại cả màn phòng ở mọi trạng thái; thanh thời gian chạy bằng `width`                                                               |
| RTP-12 | P3  | Xác nhận          | Độ lệch đồng hồ lấy từ một mẫu duy nhất, gồm cả thời gian preflight; lần gọi sau hạn đệm cố định 300 ms                                              |
| RTP-S1 | P2  | Bổ sung           | Độ trễ đưa câu hỏi tới máy bị trừ thẳng vào thời gian làm bài và điểm tốc độ, nặng nhất ở chế độ AUTO                                                |
| RTP-S2 | P2  | Bổ sung           | Dải "Mất kết nối trực tiếp… cập nhật dự phòng mỗi 10 giây" hiện nhầm mỗi lần vào phòng, và sẽ rõ hơn sau khi bỏ preflight hoặc mồi state từ lúc join |

### Realtime phía chủ phiên

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                                       |
| ------ | --- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RTH-1  | P0  | Xác nhận một phần | act() bỏ LiveHostView mà start/next/end/PATCH đã trả về rồi gọi lại 2 GET: mỗi thao tác điều khiển chậm thêm một round trip                                     |
| RTH-2  | P0  | Xác nhận          | Mỗi tín hiệu tới host đều tải lại GET …/participants (120 người kèm toàn bộ đáp án) dù số đã trả lời chỉ cần LiveHostView                                       |
| RTH-3  | P1  | Xác nhận một phần | Công bố đáp án trên màn chiếu lúc hết giờ: không gọi lại khi máy chủ chưa khoá câu, đo lệch đồng hồ sai, và phải qua 2 round trip nối tiếp                      |
| RTH-4  | P1  | Xác nhận          | Preflight CORS không được cache (enableCors thiếu maxAge): gần như mọi thao tác của host tốn thêm một round trip OPTIONS                                        |
| RTH-5  | P1  | Xác nhận một phần | Tín hiệu tới host bị hoãn ngẫu nhiên 100–300 ms, cơ chế rải vốn dành cho 120 người chơi                                                                         |
| RTH-6  | P2  | Xác nhận          | Hàng đợi cài đặt sảnh: mỗi lần gạt là PATCH rồi chờ refresh, các patch không gộp, nút Bắt đầu phải chờ hết hàng                                                 |
| RTH-7  | P2  | Xác nhận một phần | Kết thúc phiên tới bảng xếp hạng: 3 round trip nối tiếp, kèm một GET thống kê thừa sau khi ENDED                                                                |
| RTH-8  | P2  | Xác nhận một phần | Dự phòng khi socket của host rớt: 10 giây mới hỏi lại, vòng poll 5 s của AUTO tự tắt đúng lúc mất tín hiệu, mỗi lượt poll chạy syncAuto hai lần                 |
| RTH-9  | P2  | Xác nhận một phần | Duyệt câu trả lời mở và loại người ở sảnh: 4 round trip nối tiếp dưới khoá busy toàn màn cho mỗi lần bấm                                                        |
| RTH-10 | P2  | Xác nhận          | refresh() được gọi từ 5 đường không phối hợp; thống kê và danh sách người không có kiểm thứ tự; refresh lỗi sau thao tác thành công bị báo là thao tác thất bại |
| RTH-11 | P3  | Xác nhận          | memo của PersonRow không có tác dụng: mỗi lượt refresh vẽ lại 120 dòng kèm SVG nhân vật; màn kết thúc live lớp sinh hàng chục nghìn thẻ option                  |
| RTH-S1 | P1  | Bổ sung           | Bảng xếp hạng trên màn chiếu phải xếp hàng sau 120 lượt GET leaderboard của người chơi, mỗi lượt nạp và chấm lại cả phiên                                       |
| RTH-S2 | P2  | Bổ sung           | Lượt refresh nền lỗi không tự thử lại khi socket vẫn nối: sau mốc hết giờ, nút Câu tiếp và Kết thúc bị khoá tới khi giảng viên tự bấm Kết nối lại               |
| RTH-S3 | P3  | Bổ sung           | Dải 'Mất kết nối trực tiếp' hiện ngay trong lúc socket đang bắt tay lần đầu, mỗi lần mở màn chủ phiên                                                           |

### Đường nóng REST của live

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                          |
| ------ | --- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| API-1  | P0  | Xác nhận          | Thiếu Access-Control-Max-Age: gần như mọi lần gọi lại REST sau tín hiệu đều kèm một preflight OPTIONS              |
| API-2  | P1  | Xác nhận một phần | Ghi đáp án: giao dịch 6 lệnh giữ khoá độc quyền dòng phiên, mọi đáp án trong phòng xếp hàng                        |
| API-3  | P1  | Xác nhận một phần | PUT trả lời không trả trạng thái: web luôn phải gọi thêm GET …/participants/me                                     |
| API-4  | P1  | Xác nhận một phần | Bảng xếp hạng cuối phiên tính lại toàn bộ cho từng người xem                                                       |
| API-5  | P2  | Xác nhận          | Mỗi lần host làm mới, GET …/participants tải mọi đáp án của cả phòng để tính 120 boolean                           |
| API-6  | P2  | Xác nhận          | Chế độ tự động: GET của host ghi tiến độ từng người bằng vòng lặp tuần tự, chạy hai lần mỗi refresh                |
| API-7  | P2  | Xác nhận một phần | Pool mặc định 10 kết nối và maxWait 2 giây của Prisma biến hàng đợi dài thành lỗi 500                              |
| API-8  | P2  | Xác nhận một phần | Guard xác thực chạy 2 truy vấn cho mỗi request của host và tải lại JWKS ngay trên đường xử lý request              |
| API-9  | P2  | Xác nhận          | POST start/next/end đã trả LiveHostView nhưng web bỏ đi rồi gọi lại 2 GET; getHostView đếm tuần tự                 |
| API-10 | P2  | Xác nhận một phần | Không có số đo thời gian xử lý theo endpoint trên staging và production                                            |
| API-11 | P3  | Xác nhận một phần | Đọc cache phiên: 2 lệnh Redis tuần tự và parse lại cả bản chụp ở mỗi request; tra PIN đọc cả dòng                  |
| API-S1 | P1  | Bổ sung           | Số request từ một IP Wi-Fi của lớp sát ngưỡng giới hạn tần suất Cloudflare; preflight và GET sau PUT chiếm hơn nửa |
| API-S2 | P2  | Bổ sung           | bump lỗi bị nuốt: sau khi host chuyển câu, cả phòng có thể đọc dòng phiên cũ tới 30 giây                           |

### Mạng, HTTP, triển khai, pool

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                             |
| ------ | --- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| NET-1  | P0  | Xác nhận          | CORS không có Access-Control-Max-Age: gần như mỗi request live trả thêm một lượt OPTIONS                                                              |
| NET-2  | P1  | Xác nhận một phần | /room/[sid] và /host/[sid] gọi Vercel Function mỗi lần điều hướng hay tải lại; vùng function không ghim trong repo                                    |
| NET-3  | P1  | Xác nhận một phần | Pool Postgres mặc định 10 kết nối, không timeout; giao dịch giữ khoá dòng phiên chiếm slot pool của cả hệ thống                                       |
| NET-4  | P1  | Xác nhận một phần | Ngưỡng ví dụ 1000 request/10 giây theo IP của Cloudflare thấp hơn tải thật của hai phòng chung một Wi-Fi                                              |
| NET-5  | P1  | Xác nhận          | Chưa có số đo trên hạ tầng thật; production định dùng gói Render thấp nhất, kịch bản đo không mô phỏng trình duyệt                                    |
| NET-6  | P2  | Xác nhận một phần | API không drain khi nhận SIGTERM và không đặt tường minh keepAliveTimeout                                                                             |
| NET-7  | P2  | Xác nhận một phần | Socket.IO bắt đầu bằng long-polling: thêm 4 request mỗi lần nối, nối lại đồng loạt sau khi API khởi động lại, và chặn chạy nhiều instance             |
| NET-8  | P2  | Xác nhận một phần | Cache phiên live: 2 lượt Redis nối tiếp và JSON.parse có reviver cả bản chụp quiz cho mỗi request                                                     |
| NET-9  | P2  | Xác nhận          | Không preconnect tới origin API; cài đặt giao thức ở biên Cloudflare không được ghi lại                                                               |
| NET-10 | P3  | Xác nhận một phần | JWKS của Supabase hết hạn cache mỗi 10 phút: request của host phải chờ tải lại, lỗi tải thành 401                                                     |
| NET-S1 | P1  | Bổ sung           | Yêu cầu REST của màn live không có thời hạn và không tự thử lại: một lần GET lỗi hay treo sau tín hiệu làm người chơi kẹt cả câu                      |
| NET-S2 | P2  | Bổ sung           | Kết nối socket chết ngầm chỉ được phát hiện sau tới 45 giây, trong lúc đó vòng REST dự phòng không chạy; nhịp dự phòng 10 giây lệch ADR-0003 (3 giây) |

### Kiến trúc và design pattern

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                            |
| ------ | --- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| ARC-1  | P0  | Xác nhận một phần | Màn chủ phòng bỏ phản hồi của Start/Next/End rồi tải lại toàn bộ hai lần                                                                             |
| ARC-2  | P1  | Xác nhận một phần | Web bỏ qua `reason` của tín hiệu: mọi tín hiệu đều tải lại tất cả, kèm 100–300 ms rải ngẫu nhiên cho mọi vai trò                                     |
| ARC-3  | P1  | Xác nhận một phần | Lượt gọi lại sau tín hiệu không có retry hay timeout; lỗi đồng bộ khoá nút; bắt tay socket bị từ chối thì không nối lại                              |
| ARC-4  | P1  | Xác nhận          | Không có số đo độ trễ trên chuỗi realtime: không request timing, không Server-Timing, không mốc phía máy khách                                       |
| ARC-5  | P1  | Xác nhận một phần | Giao thức báo hiệu rồi gọi lại REST: sàn độ trễ và lộ trình tiến hoá (số phiên bản trạng thái, đẩy snapshot công khai)                               |
| ARC-6  | P2  | Xác nhận một phần | Thao tác ghi của người chơi không trả trạng thái kế tiếp; URL đáp án đổi theo câu nên preflight không cache được; vào phòng xong phải tải lại từ đầu |
| ARC-7  | P2  | Xác nhận          | Người chơi và chủ phòng tự viết hai bản đồng bộ live lệch nhau; màn người chơi vẽ lại cả trang 4 lần mỗi giây                                        |
| ARC-8  | P2  | Xác nhận          | Quy tắc khoá câu viết ở ba nơi, repository tự quyết nghiệp vụ, và mỗi đáp án khoá `FOR UPDATE` dòng phiên                                            |
| ARC-9  | P2  | Xác nhận một phần | live.service.ts 1875 dòng gộp sáu trách nhiệm, có hàm trùng không ai gọi, và mọi thao tác ghi đều đọc lại phiên để dựng phản hồi                     |
| ARC-10 | P2  | Xác nhận một phần | Bảng xếp hạng dựng lại cho từng người xem; cache phiên không gộp lượt đọc trùng và nuốt lỗi bump                                                     |
| ARC-11 | P2  | Xác nhận          | Lớp dữ liệu phía web (`useApiQuery`) không có cache, gộp request, huỷ request hay thử lại; lệch ADR-0002 mục 4                                       |
| ARC-12 | P2  | Xác nhận một phần | Guard xác thực chạy 2 truy vấn database cho mỗi request có đăng nhập, nằm trên đường nóng của màn chủ phòng                                          |
| ARC-S1 | P2  | Bổ sung           | Kết quả câu vừa khoá trên màn chiếu phải qua 3–4 lượt đi về nối tiếp sau mốc hết giờ                                                                 |
| ARC-S2 | P2  | Bổ sung           | Cache dòng phiên: mỗi request vẫn kéo cả bản chụp quiz từ Redis và `JSON.parse` có reviver trên luồng chính                                          |
| ARC-S3 | P2  | Bổ sung           | Ước lượng lệch đồng hồ bị thiên lệch bởi preflight và bị mọi phản hồi ghi đè: đồng hồ màn chiếu và điện thoại lệch nhau                              |

### Bề mặt ngoài phòng live

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                                                  |
| ------ | --- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SUR-1  | P1  | Xác nhận          | Đồng hồ bài tự làm: offset đo một lần kiểu ngây thơ, không có mốc chốt an toàn nên mất câu trả lời ở giây cuối                                                             |
| SUR-2  | P1  | Xác nhận một phần | Lượt hết giờ không được chốt khi giảng viên xem theo dõi hay đóng bài: trạng thái 'Đang làm' đứng mãi, trái RB-109 và rest-api.md                                          |
| SUR-3  | P1  | Xác nhận một phần | Lưu câu trả lời: mỗi phím gõ một PUT, mỗi PUT đọc cả đề và khoá dòng bài giao dùng chung cả lớp                                                                            |
| SUR-4  | P1  | Xác nhận một phần | Trang giải đấu không tự cập nhật: người chơi phải tự tải lại mới thấy vòng đã mở hay bảng điểm đã chốt                                                                     |
| SUR-5  | P1  | Xác nhận một phần | useApiQuery không có cache, không refetch-on-focus, không poll theo visibility: skeleton mỗi lần vào màn và bốn bản tự viết cùng một việc                                  |
| SUR-6  | P2  | Xác nhận một phần | Vào màn làm bài tốn 3 round trip nối tiếp, 2 cái thừa, trong lúc đồng hồ của lượt đã chạy                                                                                  |
| SUR-7  | P2  | Xác nhận          | Màn theo dõi bài giao của giảng viên và màn chờ công bố của người học không tự cập nhật                                                                                    |
| SUR-8  | P2  | Xác nhận          | Poll 20 giây của màn làm bài tải lại cả đề chỉ để so version, và bắn đôi khi quay lại tab                                                                                  |
| SUR-9  | P2  | Xác nhận một phần | Chấm tự luận bằng AI và quét phiếu: giao diện bảo người dùng tự tải lại; app tải lại cả danh sách sau mỗi ảnh                                                              |
| SUR-10 | P2  | Xác nhận          | Chuông thông báo và dải thông báo hệ thống chỉ mới khi tải lại trang hoặc đổi tab                                                                                          |
| SUR-11 | P3  | Xác nhận          | Coi thi: điểm danh khoá toàn bộ nút trong lúc chờ; 'Đánh dấu còn lại có mặt' gửi N PUT nối tiếp, mỗi PUT trả cả buổi thi                                                   |
| SUR-12 | P2  | Xác nhận          | Chưa có kênh tín hiệu ngoài phòng live: đề xuất phòng theo tài khoản, dùng lại mẫu 'socket chỉ báo hiệu, REST trả dữ liệu'                                                 |
| SUR-S1 | P1  | Bổ sung           | Hộp xung đột S-08: bấm 'Tải lại' áp bản chụp cũ, đồng hồ đếm ngược dư đúng bằng thời gian hộp thoại mở                                                                     |
| SUR-S2 | P1  | Bổ sung           | Lưu câu trả lời gặp lỗi 500 hoặc 429 thì hàng đợi bị xoá và chỉ báo chuyển 'Đã lưu': câu vừa chọn hay chữ vừa gõ biến mất                                                  |
| SUR-S3 | P2  | Bổ sung           | GET /me/assignments không phân trang, mỗi lần gọi tải bản chụp và câu trả lời của mọi bài đã đóng rồi chấm lại trong tiến trình API; sáu màn gọi, ba màn chỉ để tra một id |

### Đo lường và lưới an toàn

| Mã     | Mức | Phản biện         | Phát hiện                                                                                                                                                       |
| ------ | --- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MEA-1  | P0  | Xác nhận          | Chưa có số đo nào trên staging; kịch bản đo tải không đăng nhập được ở staging nên NFR-01, NFR-17 (AC-39) chưa có bằng chứng                                    |
| MEA-2  | P1  | Xác nhận          | Bảng độ trễ theo chặng: chặng trội là 'tín hiệu → REST trả câu mới', nhưng cách script tính số đo không tách được từng chặng                                    |
| MEA-3  | P1  | Xác nhận          | Script đo tải không giống client web ở 8 điểm, nên p95 đã ghi là cận dưới chứ không phải trải nghiệm trên trình duyệt                                           |
| MEA-4  | P1  | Xác nhận một phần | Client web không đo gì trên đường tín hiệu → render: bỏ serverTime của tín hiệu, không có performance.mark, web-e2e chờ tới 15 giây                             |
| MEA-5  | P1  | Xác nhận          | API không đo thời gian ở bất kỳ đâu: không Server-Timing, không log thời lượng, không đếm truy vấn, cache trúng hay trượt không thấy được                       |
| MEA-6  | P1  | Xác nhận một phần | Bằng chứng NFR-04 đo trên client polling cũ; socket nửa mở chưa được đo và theo mã có thể mù tới 45 giây                                                        |
| MEA-7  | P1  | Xác nhận          | live-load-rooms.mjs bỏ qua phòng tạo lỗi: p95 tính trên số phòng còn lại, errors rỗng, mã thoát 0                                                               |
| MEA-8  | P1  | Xác nhận          | Chưa có quy trình đo trước/sau chạy lại được: script chạy tay, không phải target Nx, CI không có Redis, mỗi đợt một máy                                         |
| MEA-9  | P2  | Xác nhận một phần | Bốn thay đổi phía realtime (payload tín hiệu, jitter, transport, ping): payload bị khoá bởi 2 test và 6 chỗ tài liệu, ba thứ còn lại không có test nào          |
| MEA-10 | P2  | Xác nhận một phần | Ba thay đổi phía REST và cache (trả trạng thái từ mutation, Access-Control-Max-Age, single-flight cache phiên): test hiện có không chặn nhưng cũng không bảo vệ |
| MEA-S1 | P1  | Bổ sung           | Không có gì báo khi đường realtime hỏng sau deploy, và không đo được bao nhiêu máy khách đang chạy bằng REST dự phòng 10 giây                                   |
| MEA-S2 | P2  | Bổ sung           | Không có số đo cho chặng 'người chơi gửi đáp án → màn giáo viên thấy': chỉ số 'Host thấy đủ' bị thời gian suy nghĩ che hết                                      |
| MEA-S3 | P2  | Bổ sung           | Logic bỏ phản hồi cũ và tính lệch đồng hồ ở RealRoom, RealHostLive không có unit test, trong khi các tối ưu độ trễ phía client đều phải sửa đúng chỗ này        |
