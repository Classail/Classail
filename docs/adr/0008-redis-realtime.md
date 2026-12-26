# ADR-0008: Redis cho realtime và tải 1000 người

- Ngày: 23/11/2026
- Trạng thái: **đã chốt** (chủ dự án duyệt 23/11/2026). Bổ sung ADR-0003 mục 6 (triển khai và mở rộng).
- Căn cứ: BRD v1.0 NFR-01, NFR-17 (1000 người cùng lúc), RB-70, RB-100 (tối đa 120 người mỗi phòng live); ADR-0002, ADR-0003
- Task Jira: SCRUM-209 (F56)

## Bối cảnh

Chủ dự án đặt mục tiêu hệ thống phục vụ **1000 người dùng cùng lúc** (toàn hệ thống, nhiều phòng live và bài về nhà), **mỗi phòng live tối đa 120 người**, cho bản v1.0 (25/12/2026).

ADR-0003 chọn Socket.IO chỉ báo hiệu, dữ liệu lấy qua REST, một instance, adapter trong bộ nhớ. Với 1000 người, số kết nối socket không phải điểm nghẽn (một tiến trình Node giữ vài nghìn kết nối). Những chỗ có thể nghẽn:

- **Đợt gọi lại REST:** mỗi tín hiệu (bắt đầu, chuyển câu) làm cả phòng gọi `GET …/participants/me` gần như cùng lúc. Mỗi lượt đọc dòng phiên kèm bản chụp quiz (JSON lớn) từ Postgres; 120 người là 120 lượt đọc giống hệt nhau trong khoảng 200 ms, qua pooler Supabase có số kết nối giới hạn.
- **Chạy nhiều instance:** khi cần thêm instance (dự phòng, nâng tải), tín hiệu phát ở instance này phải tới kết nối nằm ở instance khác; bộ đếm giới hạn tần suất (F37) đang nằm trong bộ nhớ từng instance.
- **Web vẫn hỏi lại mỗi 2 giây** cho tới khi F34 (SCRUM-172) xong: 1000 người là khoảng 500 yêu cầu mỗi giây chỉ để hỏi lại.

## Quyết định

### 1. Dịch vụ

**Render Key Value** (tương thích Redis, chạy Valkey), cùng vùng Singapore với API, nối qua mạng nội bộ của Render (`REDIS_URL` dạng `redis://red-…:6379`). Không dùng Upstash: gói miễn phí giới hạn số lệnh mỗi ngày, dễ hết khi live đông.

Redis là **lớp tăng tốc và phối hợp**, không phải nơi lưu dữ liệu: dữ liệu gốc vẫn ở Postgres. Không có `REDIS_URL` (máy dev, CI) thì API chạy như trước bằng bộ nhớ trong. Redis lỗi giữa chừng thì mọi chỗ dùng bỏ qua Redis (đọc thẳng database, cho qua giới hạn tần suất), ghi log tối đa mỗi phút một lần; không request nào hỏng vì Redis.

### 2. Ba việc Redis làm

| Việc                           | Cách làm                                                                                                                                                                                                                                                                                                                                                            | Mã nguồn                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Socket.IO adapter              | `@socket.io/redis-adapter`: tín hiệu `live.changed` phát ở một instance tới mọi kết nối của phòng ở mọi instance. Hai kết nối riêng (publish, subscribe), giữ hàng đợi khi Redis chập chờn                                                                                                                                                                          | `main.ts` (`CorsIoAdapter`), `RedisService.duplicate`            |
| Cache dòng phiên live          | `findSessionById` (dòng phiên kèm tên quiz và bản chụp câu hỏi) đọc qua cache **theo phiên bản**: dữ liệu ở `live:session:<id>:v<n>`, n ở `live:session:<id>:ver`; mọi hàm ghi `live_sessions` (bắt đầu, chuyển câu, kết thúc, ẩn nhân vật) tăng n sau khi commit. Lượt đọc chậm bắt đầu trước khi ghi chỉ ghi vào khoá phiên bản cũ, không ai đọc lại. Hạn 30 giây | `RedisService.getVersioned`, `bump`; `live.prisma-repository.ts` |
| Bộ đếm giới hạn tần suất (F37) | `rl:<quy tắc>:<đối tượng>`: `SET … NX PX <cửa sổ>`, `INCR`, `PTTL` trong một `MULTI`, kiểm số đếm `INCR` trả về (nguyên tử, SCRUM-286); dùng chung giữa các instance, không mất khi khởi động lại                                                                                                                                                                   | `RedisRateLimitStore` ở `common/http/rate-limit.ts`              |

Cập nhật 25/12/2026 ([bản rà soát 25/12/2026](../architecture/review-realtime-2026-12-25.md)), cả hai nằm trong `RedisService`:

- **Gộp lượt đọc trùng nhau.** Các lượt trượt cache của cùng một phiên bản dùng chung một lần đọc database (khoá gộp có số phiên bản, nên lượt đọc tới sau `bump` không ghép vào lượt đọc bắt đầu trước khi ghi). Mỗi nơi gọi nhận bản sao riêng. Không có Redis thì không gộp.
- **`bump` lỗi không còn bị nuốt.** Redis chập chờn đúng lúc ghi phiên thì số phiên bản không tăng, trong khi bản cache của phiên bản cũ còn hạn 30 giây: cả phòng nhận tín hiệu nhưng đọc lại trạng thái cũ. Giờ `bump` thử lại một lần; vẫn lỗi thì ghi nhớ khoá, mọi lượt đọc khoá đó đi thẳng database và tự thử tăng lại, tới khi tăng được hoặc Redis nối lại.

Không cache dữ liệu theo từng người (lựa chọn đã gửi, điểm, hạng): mỗi người đọc dòng của mình, ít và khác nhau. Không dùng Redis làm hàng đợi hay nơi giữ timer: thời gian vẫn tính theo mốc trong database (ADR-0003 mục 3).

### 3. Giới hạn 120 người mỗi phòng

Kiểm trong giao dịch thêm người tham gia, sau khi khoá dòng phiên (`SELECT … FOR UPDATE`, sẵn có để vào phòng và bắt đầu không vượt qua nhau): đếm người chưa bị loại, đủ 120 thì `409 LIVE_ROOM_FULL`. Nhiều người vào cùng lúc vẫn không vượt quá 120. Người bị loại nhường chỗ. Hằng số `LIVE_LIMITS.maxParticipants` ở contracts.

### 4. Nhiều instance

Đã sẵn sàng về phía máy chủ (adapter, bộ đếm, cache dùng chung). Render **không có sticky session**, trong khi Socket.IO long-polling cần mọi yêu cầu của một phiên kết nối tới đúng một instance. Vì vậy:

- Redis adapter vẫn cần khi chỉ có một instance: lúc deploy, instance mới và instance cũ cùng sống một lúc, REST vào instance mới trong khi socket còn bám instance cũ, và chính adapter đưa tín hiệu sang.
- v1.0 chạy **một instance** đủ mạnh (đo ở mục Kết quả: một instance phục vụ 1008 người không lỗi); bật Redis để có cache và bộ đếm bền.
- Khi cần từ hai instance: web chỉ dùng transport WebSocket (`transports: ['websocket']`, mất đường lùi long-polling ở mạng chặn WebSocket), hoặc đặt proxy có sticky session phía trước. Quyết định khi đó, ghi vào ADR này.

## Kết quả đo (23/11/2026)

Kịch bản `apps/api-e2e/load/live-load-rooms.mjs` (9 phòng × 112 người = 1008 người, chạy song song). MacBook M4 10 nhân; API (`node dist/main.js`), Postgres 17 và Redis 7.4 trong Docker, máy tạo tải cùng máy, không có độ trễ mạng. p95 lớn nhất giữa 9 phòng, đơn vị ms:

| Cách chạy                                        | Vào phòng (cả 1008 cùng lúc) | Tín hiệu socket | Thấy câu mới qua REST | Gửi đáp án | Lỗi |
| ------------------------------------------------ | ---------------------------- | --------------- | --------------------- | ---------- | --- |
| Socket rồi gọi lại REST (ADR-0003), **có Redis** | 983                          | 82              | **705**               | 96         | 0   |
| Socket rồi gọi lại REST, không Redis             | 990                          | 200             | 1033                  | 128        | 0   |
| Web hiện tại: hỏi lại mỗi 2 giây, không Redis    | 809                          | 27              | 1957                  | 7          | 0   |

- Cả ba cách đều đạt NFR-01 (cập nhật câu p95 ≤ 3 giây) trên máy. Cache phiên giảm khoảng 30% độ trễ của đợt gọi lại; trên staging, Postgres nằm sau pooler Supabase qua mạng nên chênh lệch sẽ lớn hơn.
- Hỏi lại mỗi 2 giây cho p95 gần 2 giây vì phải chờ tới lượt hỏi kế tiếp, và tạo khoảng 500 yêu cầu mỗi giây thường trực. F34 nên xong trước nghiệm thu.
- Số đo trên máy chưa có độ trễ mạng; số đo nghiệm thu làm trên staging (F7, `docs/testing/load-test.md`).

## Hệ quả

- Thêm phụ thuộc `ioredis`, `@socket.io/redis-adapter` (API), `ioredis-mock` (test).
- Thêm dịch vụ Render Key Value (chi phí gói trả phí thấp nhất khi dùng thật), biến `REDIS_URL` trên Render.
- Test e2e sửa thẳng database (giả lập hết giờ) phải xoá cache phiên (`clearLiveSessionCache` ở `apps/api-e2e/src/support/db.ts`); CI chạy e2e không có Redis.
- Thêm mã lỗi `LIVE_ROOM_FULL`.

## Phương án đã loại

| Phương án                                    | Lý do                                                                                                                                                                                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cache bằng TTL ngắn, xoá khoá khi ghi        | Lượt đọc chậm bắt đầu trước khi ghi có thể ghi lại bản cũ sau khi đã xoá; người chơi thấy câu cũ tới hết TTL                                                                                                                                                |
| Đẩy dữ liệu qua socket thay cho gọi lại REST | Trái ADR-0003 mục 2 (lọc dữ liệu theo vai trò ở REST); cache giải quyết đợt gọi lại mà không đổi giao thức. Xem lại 25/12/2026 ở [ADR-0016](0016-tin-hieu-kem-trang-thai.md) (đề xuất): chỉ đẩy phần mọi người trong phòng đều đọc được, REST vẫn đối chiếu |
| Upstash Redis                                | Giới hạn số lệnh mỗi ngày ở gói miễn phí; ở ngoài mạng Render nên chậm hơn                                                                                                                                                                                  |
| Chưa làm Redis, chỉ tăng cấu hình máy        | Không có bộ đếm dùng chung và không chạy được nhiều instance khi cần                                                                                                                                                                                        |
