# Đo tải phiên live

Đo tốc độ cập nhật realtime của người tham gia và số người tham gia tối đa một phiên live chịu được, đối chiếu NFR-01 (p95 lưu, gửi, nộp không quá 2 giây; p95 cập nhật câu live không quá 3 giây). Kịch bản: `apps/api-e2e/load/live-load.mjs`.

## 1. Cách đo

Mỗi lần chạy, kịch bản:

1. Tạo một phiên live mở bằng PIN (chủ phiên Hà, quiz "Ôn tập C++ cơ bản", giáo viên chuyển câu, 60 giây mỗi câu).
2. Cho N khách vào phòng (`POST /live-sessions/{id}/participants`), mặc định cả N gửi cùng lúc.
3. Mỗi khách mở một kết nối Socket.IO (namespace `/live`). Với `MODE=socket`, nhận tín hiệu thì gộp trong cửa sổ 200 ms rồi lấy REST, giống web; các request của từng khách và host được chạy lần lượt. Chế độ mặc định giữ polling 2 giây để so sánh với phiên bản cũ.
4. Chủ phiên bắt đầu (câu 1), rồi chuyển sang câu 2. Mỗi câu, mỗi khách trả lời sau 0 đến 3 giây kể từ khi nhận tín hiệu.
5. Kết thúc phiên, đọc bảng xếp hạng.

Số đo (p50, p95, p99, lớn nhất, đơn vị ms):

| Số đo           | Ý nghĩa                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------- |
| Vào phòng       | Thời gian của `POST …/participants`                                                                 |
| Tín hiệu Socket | Từ lúc chủ phiên bấm đến lúc khách nhận `live.changed`                                              |
| Thấy câu mới    | Từ lúc chủ phiên bấm đến lần hỏi lại đầu tiên trả về câu mới (cách web đang chạy)                   |
| Gửi đáp án      | Thời gian của `PUT …/participants/me/answers/{index}`                                               |
| Host thấy đủ    | Từ lúc mở câu đến lúc `answeredCount` trên màn host bằng số đáp án đã nhận (gồm thời gian suy nghĩ) |

Từ 25/12/2026 (ADR-0016) kịch bản có thêm hai chế độ mô phỏng web và bốn số đo:

| Chế độ        | Làm như                                                                                                                                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MODE=web`    | Web trước ADR-0016: nhận tín hiệu thì rải 100–300 ms rồi gọi REST; sau `PUT` đáp án gọi thêm `GET …/participants/me`; phiên kết thúc thì `GET` trạng thái rồi mới tải bảng xếp hạng và kết quả của mình                           |
| `MODE=push`   | Web từ ADR-0016: tín hiệu kèm `state` thì đổi câu ngay, đối chiếu REST ở nền sau 1–3 giây và huỷ lượt đó nếu đã gửi đáp án; số đã trả lời của host lấy từ tín hiệu; phiên kết thúc thì tải bảng xếp hạng và kết quả của mình ngay |
| `MODE=socket` | Cách cũ của kịch bản: gộp tín hiệu cố định 200 ms rồi gọi REST (không rải như web). Giữ để so với các bảng đo trước 25/12/2026                                                                                                    |

| Số đo                    | Ý nghĩa                                                                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `answerBusy`             | Thời gian nút gửi còn bị khoá sau khi bấm: `PUT`, cộng `GET …/participants/me` khi response không có `state`. Dòng "đã ghi nhận" hiện ngay khi `PUT` về (số `answer`) |
| `hostLagAfterLastSendMs` | Từ lúc người cuối cùng gửi `PUT` tới lúc màn host hiện đủ số (gồm thời gian máy chủ ghi đáp án đó), không lẫn thời gian suy nghĩ                                      |
| `endToBoard`             | Chỉ `MODE=web` và `MODE=push`: từ lúc chủ phiên bấm Kết thúc tới lúc từng người chơi có bảng xếp hạng và kết quả của mình, theo đúng chuỗi của chế độ đang đo         |
| `pushedSeen`             | Số lần người chơi lần đầu thấy một câu nhờ trạng thái kèm tín hiệu, không chờ REST                                                                                    |

`leaderboardBurst` (cả phòng gọi `GET …/leaderboard` cùng một lúc) chỉ còn ở `MODE=socket` và chế độ hỏi lại định kỳ.

`live-load-rooms.mjs` in `valid` và `failedRooms`, và thoát mã 1 khi có phòng không dùng để so sánh được: tạo phiên lỗi, tiến trình thoát lỗi, thiếu người, thiếu vòng câu hỏi, có người không nối được socket hay không trả lời được. Trước đó phòng hỏng bị bỏ qua và p95 tính trên số phòng còn lại. Chạy lặp nhiều lượt bằng cùng một tài khoản chủ phiên thì xoá bộ đếm `rl:createLive:*` ở Redis của máy đo giữa các lượt, nếu không sẽ chạm giới hạn tạo phòng (RB-70).

Chạy:

```bash
node apps/api-e2e/load/live-load.mjs 500 http://localhost:3333
MODE=socket JOIN_CONCURRENCY=500 node apps/api-e2e/load/live-load.mjs 4000
```

Điều kiện: API bật `AUTH_DEV_BYPASS=true`, database đã seed không có Supabase (tài khoản có id cố định; khác thì đặt `HOST_ID`, `QUIZ_ID`). Chỉ chạy trên Postgres của máy hoặc môi trường riêng, không chạy vào Supabase dev dùng chung. Với N lớn, tăng giới hạn tệp mở của shell: `ulimit -n 65536`.

## 2. Kết quả lần 1 (14/11/2026)

Môi trường: MacBook 10 nhân. API (bản build từ `main`, `node dist/main.js`), Postgres 17 trong Docker và máy tạo tải chạy cùng một máy. Pool kết nối Prisma mặc định (10). Không có độ trễ mạng.

### Cách web chạy trước F34: hỏi lại mỗi 2 giây

| Khách | Vào phòng p95 (cả N cùng lúc) | Tín hiệu Socket p95 | Thấy câu mới p50 / p95 | Gửi đáp án p95 | Host thấy đủ | Lỗi               | CPU API | CPU Postgres |
| ----: | ----------------------------: | ------------------: | ---------------------: | -------------: | -----------: | ----------------- | ------: | -----------: |
|    30 |                         66 ms |               25 ms |    0,8 giây / 1,9 giây |          25 ms |     5,6 giây | 0                 |       — |            — |
|   100 |                        148 ms |               23 ms |    1,1 giây / 2,0 giây |          21 ms |     5,6 giây | 0                 |     38% |            — |
|   250 |                        261 ms |               27 ms |    1,1 giây / 1,9 giây |          14 ms |     5,5 giây | 0                 |     63% |            — |
|   500 |                        476 ms |               28 ms |    1,0 giây / 1,9 giây |           7 ms |     5,5 giây | 0                 |     59% |            — |
|  1000 |                        970 ms |               32 ms |    1,0 giây / 1,9 giây |           5 ms |     5,5 giây | 0                 |     69% |            — |
|  2000 |                      2,0 giây |               21 ms |    1,0 giây / 1,9 giây |          17 ms |     5,5 giây | 0                 |    128% |            — |
|  3000 |                      3,1 giây |               23 ms |    1,4 giây / 2,6 giây |       1,1 giây |     6,5 giây | 0                 |    100% |          92% |
|  4000 |                      4,7 giây |               38 ms |    2,2 giây / 4,0 giây |       2,9 giây |     8,8 giây | 0                 |    152% |          97% |
|  4000 |                      4,9 giây |               32 ms |    3,7 giây / 5,2 giây |       3,9 giây |     7,8 giây | 324 lượt vào (8%) |    153% |          97% |

CPU theo `ps` (100% là một nhân). Máy tạo tải dùng tới 70% (3000 khách) và 114% (4000 khách).

### Thử theo ADR-0003: chỉ gọi lại REST khi có tín hiệu

`MODE=socket`, 30 khách: thấy câu mới p95 76 ms (so với 1,9 giây khi hỏi lại mỗi 2 giây), không lỗi.

`MODE=socket`, vào phòng 500 lượt đồng thời, 4000 khách: vào phòng p95 1,0 giây, nhưng thấy câu mới p95 4,1 đến 8,3 giây, gửi đáp án p95 3,4 đến 7,4 giây, 1013 đáp án lỗi `INTERNAL_ERROR`. Lần thử 8000 khách bị lỗi `EAGAIN`, `ETIMEDOUT` ngay ở máy tạo tải (hết cổng, socket), không dùng làm số liệu.

### Thử tăng pool kết nối lên 40

Sửa tạm bản build (`PrismaPg({ connectionString, max: 40 })`), 4000 khách hỏi lại mỗi 2 giây: gửi đáp án p95 1,5 giây nhưng 1089 lượt vào phòng lỗi (27%). Postgres vẫn 97% CPU. Không giữ thay đổi này.

## 3. Nhận xét

**Tốc độ realtime.** Với ít khách, chuyển web sang Socket.IO rút thời gian thấy câu mới từ khoảng 2 giây xuống dưới 0,1 giây. Đến 2000 khách, máy chủ trả lời trong vài chục ms; độ trễ người dùng thấy do vòng hỏi lại 2 giây quyết định: thấy câu mới trung bình khoảng 1 giây, chậm nhất khoảng 2 giây (đạt ngưỡng 3 giây của NFR-01). Tín hiệu Socket.IO tới khách sau 20 đến 40 ms, nhưng web chưa dùng tín hiệu này.

**Giới hạn hiện tại.** Trên máy này, một phiên giữ được NFR-01 đến khoảng **3000 khách** đồng thời. Từ 4000 khách, gửi đáp án p95 vượt 2 giây, thấy câu mới p95 vượt 3 giây, và lượt vào phòng bắt đầu lỗi. Tải chủ yếu đến từ việc hỏi lại (N khách tạo N/2 yêu cầu mỗi giây), nên con số này là tổng số người đang ở mọi phiên chạy cùng lúc, không phải cho từng phiên.

**Điểm nghẽn.**

- Postgres chạm khoảng 97% CPU ở 4000 khách.
- Vào phòng khoá dòng phiên (`SELECT … FROM live_sessions … FOR UPDATE` trong `live.prisma-repository.ts`), nên các lượt vào cùng một phiên chạy lần lượt. Khi hàng đợi vượt 2 giây (mặc định `maxWait` của transaction Prisma), API trả `INTERNAL_ERROR`; log ghi `Transaction API error: Unable to start a transaction in the given time`. Tăng pool không giúp vì nghẽn ở khoá và CPU, không ở số kết nối. Rải lượt vào phòng (500 đồng thời) thì 4000 lượt vào đều thành công.
- Gọi lại REST ngay khi có tín hiệu làm N yêu cầu đến cùng một lúc, nặng hơn hỏi lại đều đặn mỗi 2 giây.

**Giới hạn của lần đo.** Máy tạo tải, API và database chung một máy; không có độ trễ mạng giữa API và database. Lúc đo, Supabase dev còn ở `eu-west-1` (từ 21/11/2026 đã chuyển sang Singapore): nếu API đặt ở vùng khác database, mỗi truy vấn thêm hàng chục đến hàng trăm ms và giới hạn sẽ thấp hơn nhiều. Số liệu dùng để so sánh và tìm điểm nghẽn, chưa phải năng lực của staging.

## 4. Đề xuất

- Khi web chuyển sang Socket.IO: rải lần gọi lại sau tín hiệu ngẫu nhiên 0 đến 500 ms (hoặc đưa trạng thái câu vào tín hiệu), và giữ hỏi lại thưa (10 đến 15 giây) làm dự phòng.
- Lượt vào phòng: trả lỗi rõ ràng (ví dụ "Phòng đang đông, thử lại") thay `INTERNAL_ERROR` khi chờ khoá quá lâu, hoặc tránh khoá cả dòng phiên khi chỉ cần kiểm trạng thái và tên trùng.
- Đặt API cùng vùng với Supabase; cấu hình pool theo giới hạn kết nối của gói Supabase.
- Đo lại trên staging với 30, 100, 300 khách (mức pilot) trên mạng thật và ghi vào mục 5.

## 4b. Nhiều phòng, 1000 người (F56, 23/11/2026)

Mục tiêu từ 23/11/2026: 1000 người cùng lúc toàn hệ thống (NFR-17), mỗi phòng tối đa 120 người (RB-100). Kịch bản `apps/api-e2e/load/live-load-rooms.mjs` chạy song song nhiều tiến trình `live-load.mjs`, mỗi tiến trình một phòng, rồi gom kết quả (p95 lớn nhất giữa các phòng, tổng lỗi theo mã):

```bash
docker run -d --name classail-redis -p 56379:6379 redis:7.4-alpine
# API: REDIS_URL=redis://localhost:56379 (bỏ biến này để đo không Redis)
MODE=socket node apps/api-e2e/load/live-load-rooms.mjs 9 112 http://localhost:3333
```

Kết quả trên MacBook M4 10 nhân, API `node dist/main.js` một instance, Postgres 17 và Redis 7.4 trong Docker, máy tạo tải cùng máy (p95 lớn nhất giữa 9 phòng, ms):

| Cách chạy                                      | Vào phòng (1008 cùng lúc) | Tín hiệu socket | Thấy câu mới qua REST | Gửi đáp án | Lỗi |
| ---------------------------------------------- | ------------------------- | --------------- | --------------------- | ---------- | --- |
| Socket rồi gọi lại REST (ADR-0003), có Redis   | 983                       | 82              | 705                   | 96         | 0   |
| Socket rồi gọi lại REST, không Redis           | 990                       | 200             | 1033                  | 128        | 0   |
| Web trước F34: hỏi lại mỗi 2 giây, không Redis | 809                       | 27              | 1957                  | 7          | 0   |

Phân tích ở ADR-0008. Lần đo nghiệm thu (F7) chạy lại kịch bản này trên staging có Render Key Value, sau khi web dùng Socket.IO (F34).

## 4c. Trước và sau ADR-0016 (25/12/2026)

Máy Linux 4 vCPU; API `node dist/main.js` một instance, Postgres 16, Redis 7.0 và máy tạo tải cùng một máy, không có độ trễ mạng. Trước: `main` tại `2b8fbbf`, `MODE=web`. Sau: nhánh ADR-0016, `MODE=push`. Phiên giáo viên chuyển câu, mỗi bên ba lượt chạy xen kẽ, số là khoảng giữa các lượt (ms).

```bash
MODE=web node apps/api-e2e/load/live-load.mjs 120 http://localhost:3333
MODE=push node apps/api-e2e/load/live-load.mjs 120 http://localhost:3333
MODE=push node apps/api-e2e/load/live-load-rooms.mjs 9 112 http://localhost:3333
```

| Số đo (p95)                                      | 120 người, trước | 120 người, sau | 1008 người, trước | 1008 người, sau |
| ------------------------------------------------ | ---------------- | -------------- | ----------------- | --------------- |
| Thấy câu mới                                     | 295–321          | 10–18          | 2643–3343         | 54–76           |
| `PUT` đáp án (`answer`)                          | 14–28            | 11–16          | 766–826           | 87–294          |
| Nút gửi còn bị khoá (`answerBusy`)               | 17–46            | 11–16          | 1105–1169         | 87–294          |
| `GET …/participants/me`                          | 15–28            | 4–5            | 2178–2989         | 26–106          |
| Kết thúc tới lúc có bảng xếp hạng (`endToBoard`) | 685–997          | 211–321        | 4212–5085         | 1820–2193       |
| Số `GET` của màn host trong hai câu              | 29               | 3–4            |                   |                 |
| Người cuối gửi tới lúc host hiện đủ số           | 67–213           | 7–14           |                   |                 |

Cột 1008 người là p95 lớn nhất giữa 9 phòng. Máy đo yếu hơn máy của mục 4b nên không so số tuyệt đối với bảng đó. Phân tích ở ADR-0016; số đo staging vẫn còn thiếu (mục 5).

Kịch bản Node không có preflight CORS và không vẽ giao diện. Đo thêm trên Chromium thật (Playwright), qua một proxy thêm 40 ms mỗi chiều cho cả HTTP lẫn WebSocket (RTT 80 ms), một chủ phiên và bốn người chơi: từ lúc chủ phiên bấm tới lúc người chơi thấy câu mới là 528–646 ms trước, và 93–101 ms sau khi preflight đã được nhớ (182–215 ms ở lần đầu dùng mỗi URL). Bảng ở ADR-0016.

## 5. Lần đo tiếp theo

| Ngày | Môi trường | Mã commit | Kết quả | Người chạy |
| ---- | ---------- | --------- | ------- | ---------- |
|      | staging    |           |         |            |

## F19 — tải hỗn hợp các dạng câu

Script `live-load.mjs` hỗ trợ `ROUNDS=7` và `QUIZ_ID` của quiz đủ bảy dạng mới. Phản hồi được tạo theo payload REST; không đọc đáp án đúng.

Lần đo local ngày 21/11/2026 với bản tích hợp live (có đồng bộ socket): 300/300 người, mỗi câu nhận đủ 300 đáp án, không lỗi API. p95 gửi đáp án lần lượt 402; 371; 748; 1011; 426; 236; 159 ms cho nhiều đáp án, Đúng/Sai, điền, sắp xếp, ghép cặp, khảo sát và mở. API và Postgres 17 chạy cùng máy Windows với bộ tạo tải. Đây là số liệu của bản tích hợp; cần đo lại staging và kiểm tra điện thoại thật trước nghiệm thu.

## F34 — đo lại local ngày 25/11/2026

Windows, Node 24.16.0, API cổng 3357; Postgres 17 Alpine trong container riêng `classail-scrum172-pg`, DB `classail_scrum172_isolated`, cổng 55437. API, DB và máy tạo tải cùng máy; xác thực dev, dữ liệu seed HCMUS. Không dùng DB Supabase chung để tạo phiên hoặc người chơi.

Chạy lần lượt `MODE=socket node apps/api-e2e/load/live-load.mjs N http://localhost:3357` với N = 30, 100, 300, quiz chọn một của seed, 2 câu mỗi phiên. Script gộp tín hiệu trong 200 ms rồi gọi REST, tuần tự hoá request theo từng người và host. Không chạy build/lint đồng thời khi đo.

| Người vào / yêu cầu | Socket lỗi | Thấy câu mới p95 câu 1 / 2 (ms) | Gửi đáp án p95 câu 1 / 2 (ms) | Lỗi API |
| ------------------- | ---------- | ------------------------------- | ----------------------------- | ------- |
| 30/30               | 0          | 270 / 262                       | 50 / 18                       | 0       |
| 100/100             | 0          | 381 / 313                       | 150 / 34                      | 0       |
| 300/300             | 0          | 491 / 506                       | 247 / 255                     | 0       |

Mỗi câu nhận đủ đáp án của cả phòng. Độ trễ thấy câu tính tới lúc REST trả câu mới, gồm 200 ms gộp tín hiệu; không chỉ đo gói socket. Đạt ngưỡng p95 dưới 1 giây ở 300 người trong lần chạy local này; chưa thay thế số đo staging hoặc kiểm thử giao diện trên điện thoại thật.
