# ADR-0014: Cloudflare trước Classail: DNS cho cả tên miền, proxy chỉ cho API

- Ngày: 18/12/2026
- Trạng thái: **đề xuất** (chờ chủ dự án duyệt cùng PR SCRUM-338)
- Căn cứ: BRD v1.0 NFR-10, NFR-11 (bảo vệ, giới hạn tần suất), RB-70, RB-100 (cả lớp chung một IP vẫn vào phòng); ADR-0003 (Socket.IO chỉ báo hiệu), ADR-0008 (1000 người cùng lúc), ADR-0012 (R2 cho ảnh bìa)
- Mã nguồn: `apps/api/src/common/http/rate-limit.ts` (`trustedEdgeMiddleware`, `edgeAllowRequest`, `edgeClientIp`), `apps/api/src/config/env.validation.ts` (`TRUSTED_EDGE`, `EDGE_SECRET`)
- Tài liệu vận hành: [operations/cloudflare.md](../operations/cloudflare.md), [production.md](../production.md) mục 1.2b, [staging.md](../staging.md) mục 1.6
- Task Jira: E18 (F78, F82, F83, F84, F87)

## Bối cảnh

Classail chạy trên ba nơi: API NestJS và Socket.IO trên Render, web và trang quản trị Next.js trên Vercel, site tài liệu và bản xem design trên GitHub Pages. Trước bản phát hành v1.0, sản phẩm cần:

- một tên miền riêng thay cho `vercel.app`, `onrender.com`, để gửi email từ tên miền của mình (SPF, DKIM) và để người dùng nhận ra địa chỉ;
- một lớp chặn trước API: dò tệp, trận gọi ồ ạt, Swagger lộ ở production;
- IP thật của người gọi ở API, vì giới hạn tần suất đếm theo IP (runbook mục 8.1).

Ràng buộc:

- Không có ngân sách: chỉ dùng gói miễn phí. Tên miền `classail.live` được tặng năm đầu, hết hạn 16/12/2027 và không gia hạn.
- Vercel không khuyến nghị đặt proxy (reverse proxy) phía trước: lớp chống bot, cache và chứng chỉ của Vercel hoạt động sai sau proxy.
- Socket.IO cần kết nối giữ lâu (ADR-0003); lớp đứng trước API phải chuyển tiếp WebSocket.
- Cả phòng học dùng chung một IP Wi-Fi của trường. Lớp chặn trước API không được coi một phòng 120 người là tấn công.

## Quyết định

1. **DNS của cả tên miền ở Cloudflare gói Free.** Nameserver của `classail.live` trỏ về Cloudflare. Mọi tên con (web, trang quản trị, API, tài liệu, design, email) đều là bản ghi trong một zone.
2. **Proxy chỉ cho API.** Tên `api.` và `api-staging.` bật proxy (mây cam). Các tên trỏ Vercel và GitHub Pages để DNS only: hai nơi đó tự cấp chứng chỉ, tự có CDN, và Vercel không khuyến nghị proxy phía trước.
3. **SSL Full (strict)** cho mọi kết nối từ Cloudflare tới Render, Always Use HTTPS, TLS tối thiểu 1.2, DNSSEC. HSTS bật sau cùng, khi mọi tên con production đã chạy HTTPS ổn định.
4. **Chặn gọi thẳng vào Render bằng header bí mật** (F82). Transform Rule gắn header `X-Classail-Edge-Secret`; API có `EDGE_SECRET` thì từ chối request thiếu header bằng `403 EDGE_REQUIRED`, trừ `/api/v1/health`. Có `TRUSTED_EDGE=cloudflare` thì API lấy IP từ `CF-Connecting-IP`. Header này chỉ đáng tin khi không ai vượt được Cloudflare, và header bí mật bảo đảm điều đó.
5. **Giới hạn tần suất chính vẫn ở API.** Cloudflare chỉ thêm: quy tắc chặn dò tệp, chặn Swagger ở production, và một quy tắc giới hạn theo IP với ngưỡng cao hơn nhiều so với một phòng học. API đếm theo IP thật hay theo tài khoản và chỉ đếm lần lỗi ở các route vào phòng (RB-100), điều mà quy tắc của Cloudflare không phân biệt được.
6. **Bot Fight Mode tắt.** Ở gói Free không đặt được ngoại lệ, và nó chặn cả request hợp lệ tới API (máy đo tải, LMS gọi LTI, script kiểm tra).
7. **Không dùng Cloudflare Pages, Workers trước bản phát hành.** Web giữ trên Vercel, API giữ trên Render. Dịch vụ khác của Cloudflare chỉ dùng khi có lý do riêng: R2 cho ảnh bìa (ADR-0012), Turnstile cho CAPTCHA, Email Routing để nhận thư.

### Ngoại lệ: Cloudflare Access cho trang quản trị (F87)

Access cần bật proxy cho tên miền được bảo vệ, trái quyết định 2. Chấp nhận cho `admin.` và `admin-staging.` vì trang quản trị chỉ vài người dùng, và một lớp đăng nhập thêm cho trang có quyền cao nhất đáng hơn rủi ro lớp chống bot của Vercel hoạt động sai. Khi bật thì ghi ngày và kết quả kiểm vào [operations/cloudflare.md](../operations/cloudflare.md). Swagger staging (`api-staging.`, `/api/docs`) đã đi qua proxy nên bật Access không đổi gì khác.

## Hệ quả

Được:

- Một chỗ quản lý mọi bản ghi DNS, kể cả bản ghi email.
- API có IP thật của người gọi, nên giới hạn tần suất theo IP có ý nghĩa; lưu lượng rác bị chặn trước khi tới Render.
- Đổi nhà cung cấp phía sau API (dựng lại Render) chỉ cần đổi đích bản ghi `api.`, không đổi địa chỉ web gọi.

Mất và việc phải làm:

- Thêm một nhà cung cấp nhìn thấy lưu lượng của API: Cloudflare giải mã TLS ở biên để áp WAF, nên thấy nội dung request tới API. Ghi vào [data-policy.md](../operations/data-policy.md) mục 4.
- Bật, đổi hay gỡ proxy phải theo thứ tự ([production.md](../production.md) mục 1.2b). Tắt proxy mà còn `EDGE_SECRET` thì mọi request bị `403`; đổi giá trị bí mật có vài giây request bị `403`.
- Quy tắc WAF đặt sai có thể chặn cả một lớp. Người trực cần biết đọc **Security → Events** ([operations/cloudflare.md](../operations/cloudflare.md) mục 6), và máy đo tải cần quy tắc bỏ qua riêng.
- Tên miền chỉ có một năm. Sau 16/12/2027 phải quay về địa chỉ `vercel.app`, `onrender.com`, `github.io` (operations/cloudflare.md mục 9).
- Hạn mức gói Free (số quy tắc tự viết, quy tắc giới hạn tần suất, số người dùng Access) có thể đổi; kiểm trên trang chính thức của Cloudflare trước khi dựa vào.

## Phương án đã cân nhắc

| Phương án                                          | Lý do không chọn                                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Proxy cả web và trang quản trị                     | Vercel không khuyến nghị; lớp chống bot và cache của Vercel hoạt động sai. Web là trang tĩnh và render phía máy chủ trên CDN của Vercel, proxy thêm không chặn được gì đáng kể |
| Không dùng Cloudflare, DNS ở nhà đăng ký           | Không có WAF và Transform Rule trước API, API không có IP thật đáng tin; vẫn cần nơi quản lý bản ghi email                                                                     |
| DNS ở Vercel                                       | Vercel quản lý DNS được nhưng không có lớp chặn trước Render; vẫn phải tìm cách khác để có IP thật và chặn gọi thẳng                                                           |
| Chỉ dùng `*.pages.dev`, `*.workers.dev`            | Không đặt được WAF, Transform Rule; không xác minh được tên miền gửi email (SPF, DKIM)                                                                                         |
| Chuyển API sang Cloudflare Workers hay Tunnel      | Workers không chạy NestJS và Socket.IO giữ kết nối lâu như ADR-0003 cần; Tunnel phải chạy thêm tiến trình cạnh API trên Render. Cả hai là đổi hạ tầng lớn sát ngày phát hành   |
| Chặn gọi thẳng Render bằng danh sách IP Cloudflare | Render không có tường lửa theo IP ở gói đang dùng; danh sách IP của Cloudflare đổi theo thời gian. Header bí mật kiểm được ngay trong API                                      |
