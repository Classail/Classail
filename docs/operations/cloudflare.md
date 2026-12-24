# Cloudflare

Cloudflare gói Free quản lý DNS của tên miền `classail.live`. Chỉ API đi qua proxy của Cloudflare. Web, trang quản trị, site tài liệu và bản xem design chỉ trỏ DNS về Vercel hay GitHub Pages. Lý do chọn cách chia này ở [ADR-0014](../adr/0014-cloudflare-truoc-classail.md).

Mục tiêu của tài liệu: người trực đọc tệp này là dựng lại được zone từ đầu, và tìm được nguyên nhân khi có người dùng báo bị chặn. Site tài liệu công khai, nên ở đây không ghi khoá, giá trị header bí mật hay địa chỉ IP của ai.

Hiện trạng kiểm ngày 18/12/2026: staging chạy qua Cloudflare từ 16/12/2026 ([staging.md](../staging.md) mục 1.6). Production chưa có bản ghi DNS nào (F79, SCRUM-334).

## 1. Tài khoản và người giữ quyền

| Việc                            | Ai giữ                                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Tài khoản Cloudflare (zone, R2) | Chủ dự án (NamDinh), người trực mặc định                                                                                                   |
| Người dự phòng                  | **[Cần chốt]** (SCRUM-333). Thêm ở **Manage Account → Members**, vai trò Administrator, rồi ghi vào [data-policy.md](data-policy.md) mục 5 |
| Nhà đăng ký `classail.live`     | Chủ dự án. Đăng ký miễn phí năm đầu ngày 16/12/2026, hết hạn 16/12/2027, chỉ dùng cho đồ án nên **không gia hạn**                          |

Việc còn mở ở nhà đăng ký: tắt tự gia hạn, và chép bản ghi DS khi bật DNSSEC (mục 3). Nameserver đã trỏ về Cloudflare: `margaret.ns.cloudflare.com`, `wells.ns.cloudflare.com`.

## 2. Tên miền con và bản ghi DNS

Chỉ dùng tên con một cấp (`api-staging`, không dùng `api.staging`): chứng chỉ miễn phí của Cloudflare (Universal SSL) chỉ phủ `classail.live` và `*.classail.live`.

| Tên             | Bản ghi                                                        | Proxy              | Trỏ về                                      | Trạng thái 18/12                   |
| --------------- | -------------------------------------------------------------- | ------------------ | ------------------------------------------- | ---------------------------------- |
| `staging`       | CNAME, giá trị Vercel đưa ra cho project `classail-dev`        | DNS only (mây xám) | Web staging                                 | Đang chạy                          |
| `admin-staging` | CNAME, giá trị Vercel đưa ra cho project `classail-admin-dev`  | DNS only           | Trang quản trị staging                      | Đang chạy                          |
| `api-staging`   | CNAME `aquora-api-staging.onrender.com`                        | Proxied (mây cam)  | API staging trên Render                     | Đang chạy                          |
| `docs`          | CNAME `classail.github.io`                                     | DNS only           | Site tài liệu (repo `Classail/Classail`)    | Đang chạy                          |
| `design`        | CNAME `classail.github.io`                                     | DNS only           | Bản xem design (`Classail/classail-design`) | Đang chạy                          |
| `@` và `www`    | Bản ghi Vercel đưa ra cho project `classail-web-prod`          | DNS only           | Web production                              | Chưa có (F79)                      |
| `admin`         | CNAME, giá trị Vercel đưa ra cho project `classail-admin-prod` | DNS only           | Trang quản trị production                   | Chưa có (F79)                      |
| `api`           | CNAME `<dịch vụ production>.onrender.com`                      | Proxied            | API production trên Render                  | Chưa có (F79)                      |
| Email           | MX, SPF, DKIM, DMARC theo nhà cung cấp SMTP                    | DNS only           | Email gửi từ Supabase Auth                  | Đã có, DMARC `p=none` (24/12/2026) |

Quy tắc khi thêm bản ghi:

- **Vercel: luôn DNS only.** Vercel không khuyến nghị đặt proxy phía trước, vì lớp chống bot và cache của Vercel hoạt động sai sau proxy. Lấy giá trị bản ghi ở Vercel → project → **Settings → Domains**. Vercel tự cấp chứng chỉ.
- **Render: DNS only trước, Proxied sau.** Thêm Custom Domain ở Render, để bản ghi ở chế độ DNS only tới khi Render báo đã cấp chứng chỉ, rồi mới bật mây cam. Bật proxy sớm thì Render không xác minh được tên miền.
- **GitHub Pages: đích CNAME chỉ là `classail.github.io`, không kèm đường dẫn.** GitHub nhận ra repo nhờ Custom domain đặt ở **Settings → Pages** của repo đó. Đích có dấu `/` thì Cloudflare cảnh báo và tên không phân giải được (đã gặp với `design` ngày 18/12/2026). Để DNS only cho GitHub cấp chứng chỉ, rồi bật **Enforce HTTPS**.
- Đổi đích bản ghi API (ví dụ dựng lại dịch vụ Render) thì đổi cả `NEXT_PUBLIC_API_URL` trên Vercel và `STAGING_API_URL` hay `PRODUCTION_API_URL` trên GitHub ([production.md](../production.md) mục 1.2b).

## 3. SSL/TLS và DNSSEC

| Cài đặt                  | Ở đâu                           | Giá trị                       | Trạng thái 18/12                                             |
| ------------------------ | ------------------------------- | ----------------------------- | ------------------------------------------------------------ |
| Chế độ mã hoá            | **SSL/TLS → Overview**          | Full (strict)                 | Đã bật                                                       |
| Always Use HTTPS         | **SSL/TLS → Edge Certificates** | Bật                           | Đã bật (`http://api-staging…` trả `301` sang `https://`)     |
| Minimum TLS Version      | **SSL/TLS → Edge Certificates** | TLS 1.2                       | Cần chủ dự án xem lại trong dashboard                        |
| Automatic HTTPS Rewrites | **SSL/TLS → Edge Certificates** | Bật                           | Chưa ghi nhận                                                |
| HSTS                     | **SSL/TLS → Edge Certificates** | Bật sau, xem dưới             | Chưa bật (đúng kế hoạch)                                     |
| DNSSEC                   | **DNS → Settings**              | Bật, chép DS sang nhà đăng ký | Chưa bật: tra bản ghi DS của `classail.live` chưa có kết quả |

- **Full (strict)**: Cloudflare kiểm chứng chỉ của Render khi nối vào. Không dùng Flexible: Cloudflare sẽ nối tới Render bằng HTTP thường.
- **HSTS** chỉ bật khi mọi tên con của production đã chạy HTTPS ổn định. Trình duyệt nhớ HSTS theo `max-age`, nên bật sớm rồi một tên con lỗi chứng chỉ thì người dùng không vào được, và tắt HSTS không gỡ được lệnh trình duyệt đã nhớ. Cloudflare chỉ gắn header này vào request đi qua proxy, tức chỉ tên API. Không bật `includeSubDomains` hay `preload` cho tên miền chỉ dùng một năm.
- **DNSSEC**: bật ở Cloudflare, chép bản ghi DS mà Cloudflare đưa ra sang nhà đăng ký (nếu nhà đăng ký hỗ trợ). Trạng thái chuyển **Active** khi nhà đăng ký đã nhận DS. Kiểm: `dig +short DS classail.live` trả một dòng.
- **WebSocket**: **Network → WebSockets** bật (mặc định ở gói Free). Socket.IO qua `wss://api-staging.classail.live/api/socket.io/` bắt tay `101` (kiểm 16/12/2026).

## 4. API sau proxy: header bí mật và IP thật (F82)

Cách bật, thứ tự và cách đổi giá trị bí mật ở [production.md](../production.md) mục 1.2b. Tóm tắt:

- **Transform Rule** (**Rules → Overview → Create rule → Request Header Transform Rule**): điều kiện là hostname của API, **Set static** header `X-Classail-Edge-Secret` bằng giá trị bí mật. API trên Render đặt `TRUSTED_EDGE=cloudflare` và `EDGE_SECRET` cùng giá trị.
- Thiếu hay sai header thì API trả `403 EDGE_REQUIRED`, trừ `/api/v1/health` (Render dùng để kiểm sống). Vì vậy gọi thẳng `*.onrender.com` không vượt được Cloudflare.
- IP người gọi lấy từ `CF-Connecting-IP`. Header này do Cloudflare ghi đè, người gọi không tự đặt được. Giới hạn tần suất của API ([runbook.md](runbook.md) mục 8.1) đếm theo IP này.
- **Bot Fight Mode để tắt** (**Security → Bots**). Ở gói Free không đặt được ngoại lệ cho Bot Fight Mode, và nó chặn được cả request hợp lệ tới API (máy đo tải, LMS gọi LTI, script kiểm tra).

Header tên cũ `X-Aquora-Edge-Secret` (trước khi đổi tên kỹ thuật sang Classail) không còn được nhận: Transform Rule của staging đã đổi sang `X-Classail-Edge-Secret` ngày 18/12/2026, và API chỉ nhận tên mới từ bản sau đó. Kiểm rule đang gửi đúng tên: gửi kèm một giá trị sai, `curl -H 'X-Classail-Edge-Secret: sai' https://api-staging.classail.live/api/v1/live-avatars` vẫn phải trả `200`, vì Cloudflare ghi đè header cùng tên.

## 5. WAF và giới hạn tần suất

Giới hạn tần suất chính nằm ở API ([runbook.md](runbook.md) mục 8.1): đếm theo IP thật hay theo tài khoản, chỉ đếm lần lỗi ở các route vào phòng, nên cả lớp chung một Wi-Fi vẫn vào được. Cloudflare chỉ là lớp ngoài: chặn dò tệp, ẩn Swagger ở production, và chặn trận gọi ồ ạt trước khi tới Render.

**Hiện trạng staging (kiểm 18/12/2026): chưa có quy tắc tự viết.** Gọi `/.env`, `/.git/config`, `/wp-admin/` qua `api-staging` đều nhận `404` từ API, không có header `cf-mitigated`. Bộ quy tắc có sẵn của gói Free (**Security → WAF → Managed rules**) do Cloudflare quản lý; kiểm trong dashboard xem đang bật.

Quy tắc cần bật, staging trước, production sau (F84, F85). Gói Free cho tối đa 5 quy tắc tự viết; kiểm lại số này trên trang gói của Cloudflare trước khi thêm.

| Tên quy tắc        | Loại                                                          | Biểu thức                                                                                                                                                                                                   | Hành động                                                                                                                       |
| ------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `chan-do-tep`      | Custom rule (**Security → WAF → Custom rules**)               | `(http.host in {"api.classail.live" "api-staging.classail.live"} and (starts_with(http.request.uri.path, "/.") or starts_with(http.request.uri.path, "/wp-") or ends_with(http.request.uri.path, ".php")))` | Block                                                                                                                           |
| `an-swagger-prod`  | Custom rule                                                   | `(http.host eq "api.classail.live" and starts_with(http.request.uri.path, "/api/docs"))` (chặn cả `/api/docs-json`)                                                                                         | Block                                                                                                                           |
| `bo-qua-do-tai`    | Custom rule, đặt **trên cùng**                                | `(http.host eq "api-staging.classail.live" and ip.src eq <IP máy đo tải>)`                                                                                                                                  | Skip: bỏ qua quy tắc tự viết còn lại, giới hạn tần suất và Managed rules. **Chỉ bật trong lúc đo tải** (SCRUM-216), đo xong tắt |
| `gioi-han-theo-ip` | Rate limiting rule (**Security → WAF → Rate limiting rules**) | `(http.host in {"api.classail.live" "api-staging.classail.live"})`, đếm theo IP                                                                                                                             | Block, ngưỡng cao (xem dưới)                                                                                                    |

API không phục vụ đường dẫn nào bắt đầu bằng `/.` hay `/wp-` (JWKS của LTI ở `/api/v1/lti/jwks`), nên quy tắc `chan-do-tep` không chặn nhầm route thật. Swagger vẫn mở trên staging để nhóm thử API.

**Ngưỡng giới hạn theo IP.** Cả phòng học dùng chung một IP Wi-Fi của trường. Mỗi tín hiệu `live.changed` làm mọi máy trong phòng gọi lại REST (ADR-0003), nên một phòng 120 người (ADR-0008) gửi vài trăm request trong một hai giây khi chuyển câu. Ngưỡng phải cao hơn nhiều mức đó; quy tắc này chỉ để chặn trận gọi ồ ạt từ một nguồn. Đặt ngưỡng ban đầu cao (ví dụ 1000 request trong 10 giây), đo lại khi đo tải 1000 người (SCRUM-216) rồi chỉnh. Gói Free giới hạn chu kỳ đếm và thời gian chặn của quy tắc này; kiểm các giới hạn đó trên trang chính thức trước khi đặt.

## 6. Người dùng báo bị chặn

1. **Phân biệt ai chặn.** Lỗi do API trả có `Content-Type: application/problem+json` và trường `code` (ví dụ `429 RATE_LIMITED`, web hiện "Bạn thao tác quá nhanh"). Lỗi do Cloudflare là trang HTML của Cloudflare có **Ray ID**, hoặc response có header `cf-mitigated`. Hay gặp:

   | Mã                     | Nghĩa                                                                                   | Xử lý                                                                                                                 |
   | ---------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
   | `1020` Access denied   | Một custom rule chặn                                                                    | Bước 2, 3                                                                                                             |
   | `429` trang Cloudflare | Quy tắc `gioi-han-theo-ip` chặn                                                         | Bước 2, 3; cả lớp bị thì nâng ngưỡng                                                                                  |
   | `521`, `522`           | Cloudflare không nối được Render (API dừng, đang khởi động, Render lỗi)                 | Không phải lỗi Cloudflare: xem `/api/v1/health` gọi thẳng `onrender.com`, log Render ([runbook.md](runbook.md) mục 4) |
   | `524`                  | Render nhận kết nối nhưng không trả lời trong thời hạn của Cloudflare (khoảng 100 giây) | Tìm route chạy lâu trong log Render                                                                                   |
   | `526`                  | Chứng chỉ của Render không hợp lệ ở chế độ Full (strict)                                | Render → Custom Domains, kiểm chứng chỉ của tên miền                                                                  |
   | `403 EDGE_REQUIRED`    | API trả, không phải Cloudflare: thiếu hay sai header bí mật                             | [staging.md](../staging.md) mục 5                                                                                     |

2. **Tìm sự kiện.** Hỏi người dùng thời điểm, Ray ID (cuối trang lỗi) và mạng đang dùng. Cloudflare → tên miền → **Security → Events**, lọc theo Ray ID hay khoảng thời gian; sự kiện ghi quy tắc nào chặn và vì sao.
3. **Sửa.** Quy tắc tự viết chặn nhầm thì sửa biểu thức hoặc tạm tắt quy tắc đó (nút bật tắt cạnh tên quy tắc), không tắt cả WAF. Ghi Bug theo [bug-workflow.md](../bug-workflow.md), nhãn `staging` hay `pilot`, kèm Ray ID; không ghi IP của người dùng vào Jira.
4. **Không tắt proxy của API để chữa cháy.** Proxy tắt mà `EDGE_SECRET` còn đặt trên Render thì mọi request tới API đều `403 EDGE_REQUIRED`. Gỡ Cloudflare phải xoá `EDGE_SECRET`, `TRUSTED_EDGE` trên Render trước ([production.md](../production.md) mục 1.2b).

## 7. Dịch vụ Cloudflare khác

| Dịch vụ           | Dùng cho                                                        | Tài liệu                                                                                          | Trạng thái 18/12                          |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| R2                | Ảnh bìa quiz, bucket riêng tư mỗi môi trường                    | [ADR-0012](../adr/0012-luu-tru-tep-r2-va-supabase.md), [production.md](../production.md) mục 1.1b | Code đã có (F88); bucket staging chưa tạo |
| Turnstile         | CAPTCHA ở đăng nhập, đăng ký, quên mật khẩu                     | [runbook.md](runbook.md) mục 8.2                                                                  | Chưa bật (F81)                            |
| Email Routing     | Nhận thư gửi tới `@classail.live` và chuyển về hộp thư của nhóm | [email.md](email.md) mục 1b                                                                       | Đã bật (24/12/2026)                       |
| Zero Trust Access | Lớp đăng nhập thêm cho trang quản trị và Swagger staging        | ADR-0014 mục "Ngoại lệ"                                                                           | Chưa làm (F87, không chặn phát hành)      |
| Web Analytics     | Đếm lượt truy cập web production, không cookie                  | [data-policy.md](data-policy.md) (ghi vào khi bật)                                                | Chưa làm (F87)                            |

## 8. Dựng lại zone từ đầu

Làm theo thứ tự, mỗi bước kiểm xong mới sang bước sau:

1. Cloudflare → **Add a domain** `classail.live`, gói Free. Đổi nameserver ở nhà đăng ký sang hai nameserver Cloudflare đưa ra, chờ zone **Active**.
2. Mục 3: Full (strict), Always Use HTTPS, TLS tối thiểu 1.2, Automatic HTTPS Rewrites, DNSSEC. Chưa bật HSTS.
3. **Security → Bots:** tắt Bot Fight Mode.
4. Bản ghi DNS theo bảng mục 2. Tên trỏ Render để DNS only tới khi Render cấp chứng chỉ.
5. Transform Rule header bí mật cho từng hostname API (mục 4), giá trị mới sinh bằng `openssl rand -hex 32`, đặt cùng lúc vào `EDGE_SECRET` trên Render. Rồi bật proxy cho tên API.
6. WAF và giới hạn tần suất (mục 5).
7. Kiểm tra như [staging.md](../staging.md) mục 1.6 bước 6: `/health` qua Cloudflare trả `200` đúng `commit`; gọi thẳng `onrender.com` trả `403 EDGE_REQUIRED`; CORS đúng origin; WebSocket bắt tay `101`; `/.env` qua tên API bị Cloudflare chặn.

## 9. Sau đồ án

`classail.live` hết hạn ngày 16/12/2027 và không gia hạn. Trước ngày đó, nếu còn chạy staging hay production:

1. Render: xoá `EDGE_SECRET`, `TRUSTED_EDGE`, lưu (kiểm Image URL trước, [production.md](../production.md) mục 1.2).
2. Đổi `NEXT_PUBLIC_API_URL`, `WEB_ORIGIN`, Site URL và Redirect URLs của Supabase về địa chỉ `onrender.com`, `vercel.app`.
3. Site tài liệu: đặt lại `SITE`, `BASE` trong `apps/docs/site.config.mjs` về `https://classail.github.io` và `/Classail`, xoá Custom domain ở **Settings → Pages**. Làm tương tự với repo `classail-design`.
