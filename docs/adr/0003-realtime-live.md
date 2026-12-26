# ADR-0003: Realtime cho phiên live

- Ngày: 07/11/2026
- Trạng thái: **đã chốt** (chủ dự án duyệt 07/11/2026). Thay dòng "Realtime cho live" ở mục Đề xuất của ADR-0001.
- Căn cứ: ADR-0001, ADR-0002; BRD v0.5 (NFR-01, NFR-02, NFR-04, NFR-06, NFR-09; RB-09, RB-10, RB-16, RB-19, RB-26, RB-29, RB-38, RB-39, RB-41, RB-42; RISK-04)
- Hợp đồng: `LIVE_SOCKET`, `LiveSocketAuth`, `LIVE_SIGNAL_REASONS`, `LiveSignal` ở `libs/shared/contracts/src/lib/live.ts`
- Task Jira: SCRUM-94

## Bối cảnh

Phiên live phải đẩy thay đổi tới trình duyệt: có người vào sảnh, bắt đầu, chuyển câu, kết thúc. Ràng buộc:

- Tải pilot: một phòng gồm 1 giảng viên và 30 khách, quiz 10 câu (BRD mục 10).
- NFR-01: p95 cập nhật câu live không quá 3 giây. NFR-04: mất mạng 30 giây rồi nối lại thì đồng bộ trong 15 giây, không tạo người trùng, không đặt lại timer. NFR-09: máy khách lệch giờ ±5 phút vẫn bị chặn đúng hạn.
- Mỗi vai trò thấy dữ liệu khác nhau: chủ phiên thấy toàn bộ và đáp án sau khi câu khoá; người chơi thấy top 10, hạng mình, không thấy đáp án trước khi kết thúc (RB-16, RB-29, RISK-04).
- Khách không có tài khoản Supabase, xác thực bằng `participantToken` (ADR-0002).
- Chế độ tự động: mỗi người một tiến độ và một timer riêng (RB-38).
- REST của nhóm live đã đủ để khôi phục trạng thái sau refresh (`docs/backend/rest-api.md`).

## Các nền tảng lớn làm thế nào

| Nền tảng | Cách làm                                                                                                  | Nguồn                   |
| -------- | --------------------------------------------------------------------------------------------------------- | ----------------------- |
| Kahoot   | CometD (pub/sub) trên WebSocket, có đường dự phòng HTTP, mỗi phòng một kênh theo PIN                      | Code client dịch ngược  |
| Quizizz  | Gateway service, cụm Redis, Cassandra tổng hợp khoảng 1 tỷ câu trả lời mỗi tháng; không công bố giao thức | Blog kỹ thuật, Rootconf |
| Gimkit   | Tự viết framework Blueboat (lấy cảm hứng từ Colyseus): phòng, trạng thái ở máy chủ, sự kiện hẹn giờ       | Repo chính thức         |
| Slack    | Gateway server giữ WebSocket, Channel server giữ trạng thái kênh                                          | Blog kỹ thuật           |
| Discord  | WebSocket gateway; nối lại bằng `session_id` và số thứ tự cuối để phát lại sự kiện bị lỡ                  | Tài liệu chính thức     |
| Figma    | WebSocket tới cụm máy chủ, máy chủ là trọng tài; nối lại thì tải bản mới nhất rồi mở kết nối mới          | Blog kỹ thuật           |

Điểm chung: kết nối lâu (WebSocket) có dự phòng HTTP, máy chủ là trọng tài, chia phòng theo mã phòng, nối lại thì lấy trạng thái mới nhất. Chỉ khi lớn mới tách lớp giữ kết nối và thêm Redis.

## Quyết định

### 1. Công nghệ

Socket.IO 4 chạy trong NestJS (`@nestjs/websockets`, `@nestjs/platform-socket.io`), cùng process với REST, một instance ở MVP. Frontend dùng `socket.io-client`.

### 2. Socket chỉ báo hiệu, REST trả dữ liệu

- Máy chủ phát một sự kiện duy nhất `live.changed`, payload `LiveSignal { sessionId, reason, serverTime }`, không kèm dữ liệu nghiệp vụ.
- Nhận tín hiệu thì gọi lại endpoint REST theo bảng ở mục 4. Dữ liệu cho từng vai trò vẫn đi qua policy và mapper của REST, nên không phải viết lại phần lọc dữ liệu cho socket (RISK-04).
- Máy khách **không emit** sự kiện nào. Mọi thao tác (vào phòng, đổi nhân vật, trả lời, chuyển câu, kết thúc) đi qua REST vốn đã idempotent và có kiểm thử (RB-09, RB-10, AC-03).
- Nhiều tín hiệu đến trong 200 ms thì gọi REST một lần. Phản hồi REST về lệch thứ tự thì bỏ phản hồi có `serverTime` cũ hơn bản đang hiển thị.
- Không dùng số thứ tự tín hiệu và không dùng tính năng tự khôi phục (connection state recovery) của Socket.IO. Trên một kết nối, Socket.IO giữ đúng thứ tự tin; tin chỉ mất khi đứt kết nối, và lúc nối lại máy khách luôn gọi REST lấy trạng thái đầy đủ (cách Figma làm). Tính năng tự khôi phục cũng không chạy với Redis adapter nếu sau này mở rộng.
- Cập nhật 25/12/2026 ([ADR-0016](0016-tin-hieu-kem-trang-thai.md), đề xuất): tín hiệu cả phòng kèm `state` (trạng thái phiên, câu vừa mở ở dạng người chơi, mốc khoá câu) và `answer.received` kèm số đã trả lời cho chủ phiên. Máy khách đổi màn ngay khi nhận tín hiệu rồi đối chiếu lại bằng REST ở nền; REST vẫn là nguồn sự thật và mọi thao tác vẫn đi qua REST. Lịch gọi lại (thay con số 200 ms ở trên) xem ADR-0016 mục 5; preflight CORS xem mục 6.

### 3. Thời gian: máy chủ quyết định theo mốc, không hẹn giờ

- Hạn trả lời tính từ mốc lưu trong database cộng `question_duration`: `live_sessions.question_started_at` ở chế độ giáo viên chuyển câu, `live_participants.question_started_at` ở chế độ tự động. `PUT …/answers/{questionIndex}` so `clock.now()` với hạn (RB-26, NFR-09).
- Máy chủ không có `setTimeout` hay tiến trình nền. Hết giờ và tiến độ chế độ tự động được tính lười mỗi lần đọc hoặc ghi (đã mô tả ở `live.service.ts`). Máy chủ khởi động lại không làm sai điểm hay timer.
- **Hết giờ không có tín hiệu.** Mọi phản hồi trạng thái có `questionEndsAt` và `serverTime`. Máy khách tính độ lệch đồng hồ `offset = serverTime − (lúc gửi + lúc nhận) / 2`, đếm ngược theo giờ máy chủ, khoá giao diện tại mốc và gọi lại REST sau mốc khoảng 300 ms.
- Màn chủ phiên ở chế độ tự động: ngoài tín hiệu, gọi lại `GET …/participants` mỗi 5 giây khi phiên RUNNING. Lần gọi này bù tiến độ cho người đã hết giờ và kết thúc phiên khi mọi người xong (RB-39), kể cả khi không ai khác gửi yêu cầu.

### 4. Kết nối, phòng và người nhận

Kết nối tới namespace `/live`, path `/api/socket.io`, CORS theo `WEB_ORIGIN`:

```ts
import { io } from 'socket.io-client';
import { LIVE_SOCKET, type LiveSignal } from '@classail/contracts';

const socket = io(`${API_ORIGIN}${LIVE_SOCKET.namespace}`, {
  path: LIVE_SOCKET.path,
  // Hàm, không phải object: mỗi lần nối lại lấy token mới (JWT Supabase hết hạn sau 1 giờ).
  auth: (cb) => cb({ sessionId, participantToken }), // chủ phiên: { sessionId, token: accessToken }
});
socket.on(LIVE_SOCKET.event, (signal: LiveSignal) => refetchFor(signal));
```

Bắt tay (middleware của namespace) kiểm tra rồi mới cho kết nối:

- `token`: JWT Supabase, xác thực như `SupabaseJwtGuard`; tài khoản phải là chủ phiên (`NOT_OWNER`).
- `participantToken`: hash khớp người tham gia của đúng phiên đó, chưa bị loại (`PARTICIPANT_NOT_FOUND`, `PARTICIPANT_KICKED`).
- Lỗi thì từ chối kết nối; `connect_error` mang `data: { code }` theo `ERROR_CODES`.

Máy chủ gán phòng, máy khách không tự chọn (RB-19):

- `live:{sessionId}`: mọi kết nối của phiên.
- `live:{sessionId}:host`: chủ phiên (nhiều tab đều vào).
- `live:{sessionId}:p:{participantId}`: riêng từng người tham gia.

Gateway nghe `EVENTS.liveChanged` (`@OnEvent`) và phát theo bảng:

| `reason`                | Người nhận             | Khi nào                                                   | Máy khách gọi lại                                                                                                          |
| ----------------------- | ---------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `participant.joined`    | Chủ phiên              | Có người vào sảnh                                         | `GET /live-sessions/{id}`, `GET …/participants`                                                                            |
| `participant.updated`   | Chủ phiên              | Người tham gia đổi nhân vật (RB-36)                       | `GET …/participants`                                                                                                       |
| `participant.left`      | Chủ phiên và người rời | Chủ phiên loại người, hoặc người tự rời phòng CHỜ (RB-41) | Chủ phiên: `GET …/participants`. Người bị loại: `GET …/participants/me` (`kicked = true`), Gateway rồi ngắt kết nối của họ |
| `answer.received`       | Chủ phiên              | Ghi nhận đáp án lần đầu (DUPLICATE không phát)            | `GET /live-sessions/{id}` (số đã trả lời); chế độ tự động thêm `GET …/participants` (tiến độ)                              |
| `session.updated`       | Chủ phiên              | Ẩn hoặc hiện nhân vật trên màn chiếu (RB-42)              | `GET /live-sessions/{id}`                                                                                                  |
| `session.theme_changed` | Cả phòng               | Chủ phiên đổi chủ đề phòng khi còn CHỜ (RB-139)           | Như `session.started`                                                                                                      |
| `session.started`       | Cả phòng               | Bắt đầu                                                   | Chủ phiên: `GET /live-sessions/{id}`. Người chơi: `GET …/participants/me`                                                  |
| `question.opened`       | Cả phòng               | Chuyển câu ở chế độ giáo viên                             | Như `session.started`                                                                                                      |
| `session.ended`         | Cả phòng               | Kết thúc tay, hết câu cuối, hoặc mọi người xong (RB-39)   | `GET …/leaderboard` (người chơi: top 10 và hạng mình, RB-29)                                                               |

Cột "Máy khách gọi lại" là đường REST gốc. Từ ADR-0016, ba lý do cả phòng `session.started`, `question.opened`, `session.ended` kèm `state` nên người chơi đổi màn ngay và chỉ đối chiếu REST ở nền; `answer.received` ở chế độ giáo viên kèm số đã trả lời nên chủ phiên không gọi lại.

Đóng tab hay mất mạng không phải rời phòng: người tham gia vẫn còn và nối lại được (NFR-04). Rời phòng chỉ khi người tham gia bấm rời ở sảnh, qua REST `DELETE …/participants/me`. Không phát tín hiệu theo connect hoặc disconnect; MVP không hiển thị "đang trực tuyến".

### 5. Mất kết nối và dự phòng

- Socket.IO tự nối lại (mặc định chờ 1 đến 5 giây giữa các lần) và tự lùi về HTTP long-polling khi mạng chặn WebSocket.
- Mỗi lần `connect`, kể cả lần đầu: gọi REST lấy trạng thái đầy đủ.
- Mất kết nối quá 5 giây: gọi REST trạng thái mỗi 3 giây đến khi nối lại; giao diện hiện "Mất kết nối. Đang kết nối lại…" (`docs/design/02-mvp-design-restructure.md`).
- Sau 30 giây mất mạng, khi có mạng lại thì lần nối lại hoặc lần gọi REST kế tiếp xảy ra trong khoảng 5 giây, dưới ngưỡng 15 giây của NFR-04. Không tạo người trùng vì danh tính là `participantToken` lưu ở máy khách, không gắn với kết nối socket.
- Cập nhật 25/12/2026 (ADR-0016): heartbeat đặt `pingInterval` 10 giây và `pingTimeout` 10 giây (mặc định 25 và 20 giây), để kết nối chết ngầm (đổi Wi-Fi sang 4G, NAT hết hạn) bị phát hiện trong tối đa 20 giây thay vì 45 giây. Web làm đúng nhịp ở trên (trước đó hỏi lại mỗi 10 giây): rớt quá 5 giây mới báo mất kết nối và hỏi lại REST mỗi 3 giây; lượt REST lỗi tạm thời tự thử lại; máy chủ từ chối bắt tay vì lỗi tạm thời thì tự nối lại.

### 6. Triển khai và mở rộng

- API chạy ở nơi giữ được kết nối lâu (container hoặc VPS), không chạy trên serverless function. Proxy phía trước (nếu có) phải chuyển tiếp header `Upgrade` và `Connection`.
- MVP một instance, adapter trong bộ nhớ; tải pilot rất nhỏ so với sức của một process Node.
- Khi cần nhiều instance: thêm `@socket.io/redis-adapter` và sticky session (bắt buộc khi có long-polling). Service không đổi vì chỉ phát domain event.
- Cập nhật 23/11/2026: Redis adapter, cache dòng phiên và bộ đếm dùng chung đã làm theo ADR-0008 (Render Key Value, `REDIS_URL`); vẫn một instance vì Render không có sticky session.

### 7. Bảo mật và kiểm thử

- Không log token (NFR-06). Tín hiệu không chứa tên, email, đáp án hay điểm. Từ ADR-0016 tín hiệu cả phòng có câu hỏi ở dạng người chơi (đúng thứ mọi người trong phòng đọc được qua REST lúc đó) và tín hiệu cho chủ phiên có số người đã trả lời; ranh giới và test xem ADR-0016 mục 1.
- Người ngoài phiên không nhận được tín hiệu vì phòng do máy chủ gán sau khi xác thực (RB-19).
- Unit: Gateway gửi đúng phòng theo bảng ở mục 4.
- E2E (`apps/api-e2e`): `socket.io-client` bắt tay bằng cả hai loại token; token sai, người bị loại, người của phiên khác bị từ chối; chuỗi vào phòng, bắt đầu, trả lời, kết thúc nhận đúng tín hiệu.
- Tải (NFR-01): kịch bản Node mở 30 kết nối, đo từ lúc chủ phiên chuyển câu đến lúc từng máy khách có trạng thái mới qua REST; biên bản ghi p95, số mẫu, cấu hình triển khai và điều kiện mạng.

## Phương án đã loại

| Phương án                                          | Lý do                                                                                                                                                                                                                                                                |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase Realtime (Broadcast, Presence)            | Kênh riêng tư cần JWT Supabase và RLS, trong khi khách chỉ có `participantToken`; kênh công khai thì ai biết tên kênh cũng nghe được. Logic phát chia ra hai nơi. Gói free giới hạn 200 kết nối đồng thời và 100 tin mỗi giây. Docker hiện không có Supabase cục bộ. |
| SSE                                                | `EventSource` không gửi được header nên token phải nằm trên URL hoặc cookie; phải tự viết phòng và người nhận. Giữ làm phương án dự phòng nếu Socket.IO gặp vấn đề ở nơi triển khai.                                                                                 |
| Ably, Pusher                                       | Thêm dịch vụ ngoài, khoá API và chi phí; không cần cho tải pilot.                                                                                                                                                                                                    |
| Chỉ polling                                        | Đạt 3 giây nhưng tốn yêu cầu và giao diện giật; vẫn dùng làm dự phòng khi mất kết nối (mục 5).                                                                                                                                                                       |
| Gửi thao tác qua socket (emit trả lời, chuyển câu) | Trùng kiểm tra quyền và validate với REST; khó kiểm thử, khó giữ idempotent.                                                                                                                                                                                         |
| Gateway hẹn giờ phát `question.locked`             | Thêm trạng thái trong bộ nhớ, mất khi máy chủ khởi động lại; máy khách đã có `questionEndsAt` nên không cần.                                                                                                                                                         |

## Hệ quả

- Gateway do chủ dự án làm ở SCRUM-99 (08/11/2026): `apps/api/src/modules/live/live.gateway.ts` và spec có trong `apps/api/structure.json`; đã cài `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io` và `socket.io-client`. Bắt tay gọi lại `LivePolicy` và `SupabaseJwtGuard.authenticate` nên dùng cùng quy tắc với REST. CORS của Socket.IO lấy `WEB_ORIGIN` như REST (`main.ts`).
- `live.service.ts` chỉ gọi `emitChanged`, không biết đến Socket.IO. Gateway là adapter bên ngoài, nghe domain event (ADR-0002 mục 3, mẫu 8).
- Frontend: thay đồng bộ giữa tab bằng sự kiện `storage` ở `apps/web/src/mock/store.ts` bằng một hook nghe `live.changed` rồi gọi lại API. Khi chưa có backend, mock phát tín hiệu giả cùng kiểu `LiveSignal`.
- `docs/backend/rest-api.md` trỏ về bảng tín hiệu ở mục 4.

## Nguồn tham khảo

- Kahoot (client dịch ngược): https://github.com/idiidk/kahoot-tools/blob/b5cdef6a3de97bb94b4448c426a05b543dfe3988/app/kahoot.js
- Quizizz, gateway service: https://eng.quizizz.com/p/our-journey-of-building-a-gateway
- Quizizz, Rootconf 2024: https://hasgeek.com/rootconf/2024/sub/powering-real-time-gameplay-at-scale-managing-cass-WM8CNYuqpQpuineeCV1vuv
- Gimkit Blueboat: https://github.com/gimkit/blueboat
- Slack, Real-time Messaging: https://slack.engineering/real-time-messaging/
- Discord Gateway: https://docs.discord.com/developers/topics/gateway
- Figma multiplayer: https://madebyevan.com/figma/how-figmas-multiplayer-technology-works/
- Supabase Realtime limits: https://supabase.com/docs/guides/realtime/limits
- Socket.IO connection state recovery: https://socket.io/docs/v4/connection-state-recovery
