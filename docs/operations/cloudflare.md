# Cloudflare

Cloudflare gói Free quản lý DNS của tên miền `classail.live`. Chỉ API và trang quản trị đã bật Access (mục 7.1) đi qua proxy của Cloudflare. Web, site tài liệu và bản xem design chỉ trỏ DNS về Vercel hay GitHub Pages. Lý do chọn cách chia này ở [ADR-0014](../adr/0014-cloudflare-truoc-classail.md).

Mục tiêu của tài liệu: người trực đọc tệp này là dựng lại được zone từ đầu, và tìm được nguyên nhân khi có người dùng báo bị chặn. Site tài liệu công khai, nên ở đây không ghi khoá, giá trị header bí mật hay địa chỉ IP của ai.

Hiện trạng: staging chạy qua Cloudflare từ 16/12/2026 ([staging.md](../staging.md) mục 1.6), API production từ 23/12/2026. Kiểm lại ngày 29/12/2026: TLS 1.1 bị từ chối, HTTP chuyển sang HTTPS; **còn thiếu** quy tắc tự viết ở mục 5 trên cả hai môi trường và DNSSEC (mục 3).

## 1. Tài khoản và người giữ quyền

| Việc                            | Ai giữ                                                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Tài khoản Cloudflare (zone, R2) | Chủ dự án (NamDinh), người trực duy nhất                                                                          |
| Nhà đăng ký `classail.live`     | Chủ dự án. Đăng ký miễn phí năm đầu ngày 16/12/2026, hết hạn 16/12/2027, chỉ dùng cho đồ án nên **không gia hạn** |

Việc còn mở ở nhà đăng ký: tắt tự gia hạn, và chép bản ghi DS khi bật DNSSEC (mục 3). Nameserver đã trỏ về Cloudflare: `margaret.ns.cloudflare.com`, `wells.ns.cloudflare.com`.

## 2. Tên miền con và bản ghi DNS

Chỉ dùng tên con một cấp (`api-staging`, không dùng `api.staging`): chứng chỉ miễn phí của Cloudflare (Universal SSL) chỉ phủ `classail.live` và `*.classail.live`.

| Tên             | Bản ghi                                                        | Proxy                                   | Trỏ về                                      | Trạng thái                         |
| --------------- | -------------------------------------------------------------- | --------------------------------------- | ------------------------------------------- | ---------------------------------- |
| `staging`       | CNAME, giá trị Vercel đưa ra cho project `classail-dev`        | DNS only (mây xám)                      | Web staging                                 | Đang chạy                          |
| `admin-staging` | CNAME, giá trị Vercel đưa ra cho project `classail-admin-dev`  | Proxied từ 28/12/2026 (Access, mục 7.1) | Trang quản trị staging                      | Đang chạy                          |
| `api-staging`   | CNAME `aquora-api-staging.onrender.com`                        | Proxied (mây cam)                       | API staging trên Render                     | Đang chạy                          |
| `docs`          | CNAME `classail.github.io`                                     | DNS only                                | Site tài liệu (repo `Classail/Classail`)    | Đang chạy                          |
| `design`        | CNAME `classail.github.io`                                     | DNS only                                | Bản xem design (`Classail/classail-design`) | Đang chạy                          |
| `@` và `www`    | Bản ghi Vercel đưa ra cho project `classail-web-prod`          | DNS only                                | Web production                              | Đang chạy (23/12/2026)             |
| `admin`         | CNAME, giá trị Vercel đưa ra cho project `classail-admin-prod` | Proxied từ 28/12/2026 (Access, mục 7.1) | Trang quản trị production                   | Đã có (23/12/2026)                 |
| `api`           | CNAME `<dịch vụ production>.onrender.com`                      | Proxied                                 | API production trên Render                  | Đang chạy (23/12/2026)             |
| Email           | MX, SPF, DKIM, DMARC theo nhà cung cấp SMTP                    | DNS only                                | Email gửi từ Supabase Auth                  | Đã có, DMARC `p=none` (24/12/2026) |

Quy tắc khi thêm bản ghi:

- **Vercel: luôn DNS only**, trừ trang quản trị đã bật Access (mục 7.1). Vercel không khuyến nghị đặt proxy phía trước, vì lớp chống bot và cache của Vercel hoạt động sai sau proxy. Lấy giá trị bản ghi ở Vercel → project → **Settings → Domains**. Vercel tự cấp chứng chỉ.
- **Render: DNS only trước, Proxied sau.** Thêm Custom Domain ở Render, để bản ghi ở chế độ DNS only tới khi Render báo đã cấp chứng chỉ, rồi mới bật mây cam. Bật proxy sớm thì Render không xác minh được tên miền.
- **GitHub Pages: đích CNAME chỉ là `classail.github.io`, không kèm đường dẫn.** GitHub nhận ra repo nhờ Custom domain đặt ở **Settings → Pages** của repo đó. Đích có dấu `/` thì Cloudflare cảnh báo và tên không phân giải được (đã gặp với `design` ngày 18/12/2026). Để DNS only cho GitHub cấp chứng chỉ, rồi bật **Enforce HTTPS**.
- Đổi đích bản ghi API (ví dụ dựng lại dịch vụ Render) thì đổi cả `NEXT_PUBLIC_API_URL` trên Vercel và `STAGING_API_URL` hay `PRODUCTION_API_URL` trên GitHub ([production.md](../production.md) mục 1.2b).

## 3. SSL/TLS và DNSSEC

| Cài đặt                  | Ở đâu                           | Giá trị                       | Trạng thái 18/12                                                                   |
| ------------------------ | ------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| Chế độ mã hoá            | **SSL/TLS → Overview**          | Full (strict)                 | Đã bật                                                                             |
| Always Use HTTPS         | **SSL/TLS → Edge Certificates** | Bật                           | Đã bật (`http://api-staging…` trả `301` sang `https://`)                           |
| Minimum TLS Version      | **SSL/TLS → Edge Certificates** | TLS 1.2                       | Đã bật: API production từ chối TLS 1.1 (kiểm 29/12/2026)                           |
| Automatic HTTPS Rewrites | **SSL/TLS → Edge Certificates** | Bật                           | Chưa ghi nhận                                                                      |
| HSTS                     | **SSL/TLS → Edge Certificates** | Bật sau, xem dưới             | Chưa bật (đúng kế hoạch)                                                           |
| DNSSEC                   | **DNS → Settings**              | Bật, chép DS sang nhà đăng ký | Chưa bật: tra bản ghi DS của `classail.live` chưa có kết quả (kiểm lại 29/12/2026) |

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

**Hiện trạng (kiểm 29/12/2026): chưa có quy tắc tự viết ở cả staging và production.** Gọi `/.env`, `/.git/config`, `/wp-admin/` đều nhận `404` từ API, không có header `cf-mitigated`; trang Swagger của production vẫn trả `200`. Bật xong thì các đường dẫn này phải trả `403` kèm trang của Cloudflare. Bộ quy tắc có sẵn của gói Free (**Security → WAF → Managed rules**) do Cloudflare quản lý; kiểm trong dashboard xem đang bật.

Quy tắc cần bật, staging trước, production sau (F84, F85). Gói Free cho tối đa 5 [quy tắc tự viết](https://developers.cloudflare.com/waf/custom-rules/) và 1 [quy tắc giới hạn tần suất](https://developers.cloudflare.com/waf/rate-limiting-rules/) (kiểm 29/12/2026).

| Tên quy tắc        | Loại                                                          | Biểu thức                                                                                                                                                                                                   | Hành động                                                                                                                       |
| ------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `chan-do-tep`      | Custom rule (**Security → WAF → Custom rules**)               | `(http.host in {"api.classail.live" "api-staging.classail.live"} and (starts_with(http.request.uri.path, "/.") or starts_with(http.request.uri.path, "/wp-") or ends_with(http.request.uri.path, ".php")))` | Block                                                                                                                           |
| `an-swagger-prod`  | Custom rule                                                   | `(http.host eq "api.classail.live" and starts_with(http.request.uri.path, "/api/docs"))` (chặn cả `/api/docs-json`)                                                                                         | Block                                                                                                                           |
| `bo-qua-do-tai`    | Custom rule, đặt **trên cùng**                                | `(http.host eq "api-staging.classail.live" and ip.src eq <IP máy đo tải>)`                                                                                                                                  | Skip: bỏ qua quy tắc tự viết còn lại, giới hạn tần suất và Managed rules. **Chỉ bật trong lúc đo tải** (SCRUM-216), đo xong tắt |
| `gioi-han-theo-ip` | Rate limiting rule (**Security → WAF → Rate limiting rules**) | `(starts_with(http.request.uri.path, "/api/"))`, đếm theo IP                                                                                                                                                | Block, ngưỡng cao (xem dưới)                                                                                                    |

API không phục vụ đường dẫn nào bắt đầu bằng `/.` hay `/wp-` (JWKS của LTI ở `/api/v1/lti/jwks`), nên quy tắc `chan-do-tep` không chặn nhầm route thật. Swagger staging nằm sau Access (mục 7.1), nhóm vẫn dùng được bằng mã qua email.

**Ngưỡng giới hạn theo IP.** Cả phòng học dùng chung một IP Wi-Fi của trường. Mỗi tín hiệu `live.changed` làm mọi máy trong phòng gọi lại REST (ADR-0003), nên một phòng 120 người (ADR-0008) gửi vài trăm request trong một hai giây khi chuyển câu. Ngưỡng phải cao hơn nhiều mức đó; quy tắc này chỉ để chặn trận gọi ồ ạt từ một nguồn. Đặt ngưỡng ban đầu cao (ví dụ 1000 request trong 10 giây), đo lại khi đo tải 1000 người (SCRUM-216) rồi chỉnh. Ở gói Free, quy tắc này chỉ lọc được theo đường dẫn (không theo tên miền), chu kỳ đếm và thời gian chặn đều cố định 10 giây. Vì vậy một quy tắc `/api/` áp chung cho staging và production; đo tải thì phải bật `bo-qua-do-tai` trước.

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

| Dịch vụ           | Dùng cho                                                        | Tài liệu                                                                                          | Trạng thái 18/12                                        |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| R2                | Ảnh bìa quiz, bucket riêng tư mỗi môi trường                    | [ADR-0012](../adr/0012-luu-tru-tep-r2-va-supabase.md), [production.md](../production.md) mục 1.1b | Code đã có (F88); bucket staging chưa tạo               |
| Turnstile         | CAPTCHA ở đăng nhập, đăng ký, quên mật khẩu                     | [runbook.md](runbook.md) mục 8.2                                                                  | Chưa bật (F81)                                          |
| Email Routing     | Nhận thư gửi tới `@classail.live` và chuyển về hộp thư của nhóm | [email.md](email.md) mục 1b                                                                       | Đã bật (24/12/2026)                                     |
| Zero Trust Access | Lớp đăng nhập thêm cho trang quản trị và Swagger staging        | Mục 7.1, ADR-0014 mục "Ngoại lệ"                                                                  | Đã bật 28/12/2026 (staging và production)               |
| Web Analytics     | Đếm lượt mở web production, không cookie                        | Mục 7.2, [data-policy.md](data-policy.md) mục 4                                                   | Code đã có (F87); có số liệu từ bản phát hành đặt token |

### 7.1 Access cho trang quản trị và Swagger staging

Access là lớp đăng nhập thêm, trang quản trị vẫn giữ đăng nhập riêng. Làm trong Cloudflare → **Zero Trust**, gói Free (Cloudflare vẫn hỏi phương thức thanh toán khi tạo).

1. **Integrations → Identity providers:** thêm **One-time PIN**. Email không có trong policy thì không nhận được mã, dù trang vẫn báo đã gửi.
2. **Access controls → Applications → Create new application → Self-hosted and private → Add public hostname:**
   - Trang quản trị: hostname `admin-staging.classail.live` (production: `admin.classail.live`), để trống Path, policy **Allow** theo email người vận hành, phiên 24 giờ.
   - Swagger staging: hostname `api-staging.classail.live`, Path `api/docs*` (dấu `*` phủ cả `/api/docs-json`), policy riêng cho cả nhóm. Để trống Path thì cả API staging bị khoá.
3. Ứng dụng trang quản trị → **Edit → Destinations → Manage public paths:** thêm `/.well-known/acme-challenge/*` và `/.well-known/vercel/*`, bấm **Apply** rồi **Save**. Vercel cần hai đường dẫn này để gia hạn chứng chỉ.
4. **DNS → Records:** đổi bản ghi của trang quản trị sang **Proxied**. Làm sau bước 2 để trang bị khoá ngay khi đi qua Cloudflare.
5. Vercel → project trang quản trị → **Settings → Domains:** cho địa chỉ `vercel.app` chuyển hướng về tên miền chính. Bỏ bước này thì địa chỉ `vercel.app` đi vòng qua Access.

Kiểm 28/12/2026 trên staging: trang quản trị, `/api/docs`, `/api/docs-json` trả `302` sang trang đăng nhập của Access; địa chỉ `vercel.app` cũ chuyển hướng; hai đường dẫn `/.well-known/…` tới được Vercel; API, LTI, Socket.IO và CORS không đổi. Cùng ngày trên production: trang quản trị trả `302` sang Access, hai đường dẫn `/.well-known/…` tới được Vercel, địa chỉ `vercel.app` chuyển hướng.

Vercel tự gia hạn chứng chỉ trước hạn. Chứng chỉ ghi nhận ngày 28/12/2026: `admin-staging` hết hạn 16/03/2027, `admin` hết hạn 23/03/2027. Đầu tháng 3 kiểm đã đổi chưa. Chưa đổi thì tạm chuyển bản ghi về **DNS only** cho Vercel cấp lại (lúc đó Access không còn khoá trang), rồi bật lại **Proxied**.

### 7.2 Web Analytics

Web production không đi qua proxy nên Cloudflare không tự chèn script; web tự gắn (`apps/web/src/lib/webAnalytics.ts`).

1. Cloudflare → **Web Analytics → Add a site:** nhập `classail.live`, bấm **Done**. Ở danh sách site, bấm **Manage site** trên thẻ `classail.live`, chọn **Enable with JS Snippet installation** rồi **Update**, và lấy giá trị `token` trong đoạn JS snippet. Không để **Enable** (tự chèn): Cloudflare sẽ tự chèn script vào các trang đi qua proxy như trang quản trị, bỏ qua các bước lọc đường dẫn của web.
2. Vercel → project web production → **Environment Variables:** `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` bằng token đó, chỉ môi trường Production, kiểu **Config**. Token hiện công khai trong mã trang, không phải khoá bí mật.
3. Biến gắn vào code lúc build: có hiệu lực từ lần phát hành kế tiếp. Không đặt biến này ở staging.

Con số thấp hơn thực tế: web chỉ đếm lần mở trang có đường dẫn không chứa mã, không đếm việc chuyển trang bên trong, và trình chặn quảng cáo thường chặn script này. Mục Core Web Vitals trống vì web cố ý chặn gói đo đó (nó mang đường dẫn hiện tại, có thể chứa mã).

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
