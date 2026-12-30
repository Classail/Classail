# Kiến trúc hệ thống

Trang này mô tả hệ thống **đang chạy** trên nhánh `main`, đối chiếu với code ngày 30/12/2026. Lý do của từng lựa chọn nằm ở [các ADR](../adr/README.md); quy tắc nghiệp vụ nằm ở [BRD](../brd/IAP_BRD_MVP_v1.0.md).

Đọc tiếp theo việc cần làm:

| Bạn cần                                                       | Đọc                                                                                           |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Biết một chức năng nằm ở mô-đun nào, ghi bảng nào, báo cho ai | [Bản đồ mô-đun](ban-do-mo-dun.md)                                                             |
| Viết một hàm backend                                          | `apps/api/README.md`, [design pattern](../patterns/README.md)                                 |
| Gọi hay đổi một endpoint                                      | [REST API](../backend/rest-api.md)                                                            |
| Vẽ hay sửa một màn                                            | `DESIGN.md` ở gốc repo, [thành phần giao diện](../design/components.md)                       |
| Dựng, phát hành hay xử lý sự cố môi trường                    | [Staging](../staging.md), [production](../production.md), [vận hành](../operations/README.md) |
| Hiểu vì sao phòng live nhanh và phần nào còn yếu              | [Rà soát kiến trúc và realtime 25/12/2026](review-realtime-2026-12-25.md)                     |

## 1. Hệ thống và những gì bao quanh nó

```mermaid
flowchart TB
  subgraph people["Người dùng"]
    U["Giảng viên, sinh viên,<br/>khách vào bằng PIN"]
    O["Đội vận hành Classail"]
  end

  subgraph front["Giao diện"]
    WEB["apps/web<br/>Next.js, Vercel"]
    ADM["apps/admin<br/>Next.js, Vercel"]
    MOB["classail-mobile<br/>Expo, repo riêng"]
  end

  CF["Cloudflare<br/>DNS, proxy cho API, Access cho trang quản trị"]
  API["apps/api<br/>NestJS + Socket.IO, Render"]

  subgraph data["Dữ liệu"]
    PG[("Supabase Postgres")]
    RD[("Redis<br/>Render Key Value")]
    R2[("Cloudflare R2<br/>ảnh bìa, ảnh đại diện")]
    SS[("Supabase Storage<br/>ảnh bài giấy")]
  end

  AUTH["Supabase Auth<br/>mật khẩu, Google, Microsoft"]
  LMS["Moodle<br/>LTI 1.3"]
  AI["Gemini"]
  SEN["Sentry"]

  U --> WEB
  U -.-> MOB
  O --> CF --> ADM
  WEB -->|đăng nhập| AUTH
  ADM -->|đăng nhập| AUTH
  WEB -->|"REST /api/v1, Socket.IO"| CF
  ADM -->|REST| CF
  MOB -.->|REST| CF
  LMS <-->|"mở bài, gửi điểm"| CF
  CF --> API
  API --> PG
  API --> RD
  API --> R2
  API --> SS
  API -->|"kiểm JWT, quản trị tài khoản"| AUTH
  API -->|"tự luận, kiểm duyệt quiz"| AI
  WEB -.-> SEN
  ADM -.-> SEN
  API -.-> SEN
```

Nét đứt là phần không nằm trên đường chính: app di động (đang để yên, [ADR-0018](../adr/0018-tach-repo-app-giang-vien.md)) và báo lỗi về Sentry.

Bốn điều cần nhớ khi đọc sơ đồ:

- **Chỉ `apps/api` đọc, ghi database.** Web, trang quản trị và app di động là các lớp giao diện ngang hàng, dùng chung một API.
- **Proxy của Cloudflare chỉ đứng trước API và trang quản trị.** Web trỏ thẳng Vercel (DNS only). API từ chối request không đi qua Cloudflare bằng `403 EDGE_REQUIRED` ([ADR-0014](../adr/0014-cloudflare-truoc-classail.md)).
- **Mọi dịch vụ ngoài Postgres và Supabase Auth đều tắt được.** Thiếu khoá Redis, R2, Gemini hay Sentry thì API vẫn chạy: dùng bộ nhớ trong, dùng Supabase Storage, chuyển sang duyệt tay, không gửi lỗi. Máy dev và CI chạy đúng theo cách này.
- **LMS và AI không quyết định điểm hay quyền.** LMS chỉ mở bài và nhận điểm; AI chỉ gợi ý, người chấm hoặc người duyệt quyết định.

## 2. Mã nguồn

Monorepo **Nx** với **pnpm workspaces**, Node 24. Mọi tác vụ chạy qua Nx (`pnpm nx <target> <project>`), CI dùng `nx affected`.

| Project (`tên Nx`)                    | Vai trò                                                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web` (`@classail/web`)          | Next.js App Router: trang công khai, năm tab của người đã đăng nhập, phòng live, màn chiếu                                     |
| `apps/admin` (`@classail/admin`)      | Next.js riêng cho đội vận hành: duyệt quiz, tổ chức, gói, tài khoản, LMS, nhật ký ([ADR-0009](../adr/0009-admin-web-rieng.md)) |
| `apps/api` (`api`)                    | NestJS, REST tiền tố `/api/v1`, Socket.IO, Swagger ở `/api/docs`. **Nơi duy nhất có quy tắc nghiệp vụ**                        |
| `apps/docs` (`@classail/docs`)        | Site tài liệu Astro Starlight, dựng từ `docs/` và `DESIGN.md` ([ADR-0004](../adr/0004-docs-site-github-pages.md))              |
| `apps/api-e2e`, `apps/web-e2e`        | Kiểm thử trọn luồng trên Postgres tạm: Jest gọi API, Playwright điều khiển trình duyệt                                         |
| `libs/shared/contracts` (`contracts`) | `@classail/contracts`: kiểu request/response, trạng thái, mã lỗi, hằng số dùng chung cho web, admin và API                     |
| `libs/shared/web-core` (`web-core`)   | `@classail/web-core`: gọi API, phiên đăng nhập, Supabase Auth, ngôn ngữ, Sáng/Tối, điều hướng                                  |
| `libs/shared/ui` (`ui`)               | `@classail/ui`: thành phần giao diện, hình minh hoạ, token màu                                                                 |

App giảng viên nằm ở repo riêng `Classail/classail-mobile` ([ADR-0018](../adr/0018-tach-repo-app-giang-vien.md)). Demo Moodle nằm ở `Classail/lti-demo`.

Phụ thuộc đi một hướng. ESLint (`@nx/enforce-module-boundaries`) chặn thư viện import app, chặn phụ thuộc vòng, và cấm app import thẳng `react-aria-components`:

```mermaid
flowchart LR
  WEB[apps/web] --> UI["@classail/ui"]
  ADM[apps/admin] --> UI
  UI --> CORE["@classail/web-core"]
  WEB --> CORE
  ADM --> CORE
  CORE --> CON["@classail/contracts"]
  API[apps/api] --> CON
```

## 3. Backend

**Modular monolith**: một tiến trình NestJS, 20 mô-đun nghiệp vụ trong `apps/api/src/modules`. Mỗi mô-đun giữ cùng một chuỗi lớp ([ADR-0002](../adr/0002-kien-truc-backend.md)):

```mermaid
flowchart LR
  REQ[Request] --> G["Guard JWT<br/>+ giới hạn tần suất"]
  G --> D["DTO<br/>ValidationPipe"]
  D --> C[Controller]
  C --> S["Service<br/>quy tắc BR, RB"]
  S --> P["Policy<br/>quyền"]
  S --> R["Repository<br/>Prisma"]
  S --> E["Sự kiện<br/>common/events.ts"]
  S --> M["Mapper<br/>ẩn đáp án"]
  M --> RES[Response]
```

| Lớp        | Được làm                                                      | Không được làm                                             |
| ---------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| Controller | Nhận tham số, gọi một hàm service, đặt mã trạng thái          | Kiểm quyền theo dữ liệu, gọi Prisma                        |
| Service    | Quy tắc nghiệp vụ, giao dịch, phát sự kiện                    | Dùng `new Date()` (phải qua `ClockService`), viết truy vấn |
| Policy     | Trả lời "người này có được làm việc này không"                | Đọc database                                               |
| Repository | Truy vấn Prisma, khoá dòng, giao dịch nhiều bảng              | Quyết định nghiệp vụ                                       |
| Mapper     | Đổi bản ghi thành kiểu ở `contracts`, bỏ đáp án trước công bố | Trả thẳng bản ghi Prisma                                   |

Phần dùng chung:

- `common/`: xác thực, chỗ chứa của lớp (`access/`), lỗi RFC 9457, phân trang và giới hạn tần suất, chấm điểm, bảng chuyển trạng thái, danh sách sự kiện.
- `infrastructure/`: Prisma, Redis, R2, Supabase Admin, đồng hồ, nhật ký thao tác.

**Mô-đun nói chuyện với nhau** theo ba cách, ưu tiên từ trên xuống:

1. **Sự kiện** cho việc xảy ra **sau** thao tác chính (gửi thông báo, trả điểm về LMS, ghi nhật ký). Người nghe lỗi không làm hỏng thao tác gốc.
2. **`PlansService`** của `platform-system` cho câu hỏi "gói của chủ lớp có tính năng này không" ([ADR-0015](../adr/0015-quyen-theo-goi-va-lms-tu-khai-bao.md)). Mười mô-đun gọi chung một chỗ này.
3. **Cổng hẹp** được mô-đun kia xuất ra, ví dụ `accounts/avatar.image-store`, `paper-exams/paper-exams.image-store`. Không inject service nghiệp vụ của mô-đun khác. Ngoại lệ duy nhất là `live` nối `OrganizationsService` vào guard của Gateway để kích hoạt lời mời. Vài mô-đun còn import hàm hay hằng số thuần từ tệp service bên cạnh (`classes` lấy hạn lời mời của `organizations`, `tournaments` lấy hàm sinh PIN của `live`); hàm dùng chung mới thì đặt ở `common/`.

**Danh sách tệp bị khoá.** CI chạy `api:check-structure` và chặn việc thêm, xoá, đổi tên tệp trong `apps/api/src`. Số tệp mỗi mô-đun không bằng nhau (từ 4 tới 30). Cần tệp mới thì xin chủ dự án, theo `apps/api/README.md`.

## 4. Giao diện

Next.js **chỉ là lớp giao diện**: không Route Handlers hay Server Actions cho nghiệp vụ, không đọc database, Supabase ở trình duyệt chỉ để đăng nhập.

| Tầng trong `apps/web/src` | Trách nhiệm                                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `app/`                    | Đường dẫn. Mỗi `page.tsx` mỏng, chỉ gắn guard và gọi một màn                                                            |
| `shells/`                 | Khung trang: đầu trang năm tab, ngăn kéo điện thoại, menu tài khoản, chuông thông báo                                   |
| `screens/`                | Màn hình, chia theo `common`, `groups`, `activities`, `community`, `learner`, `teacher`, `live`, `tournaments`, `admin` |
| `components/`             | Mảnh giao diện dùng ở nhiều màn của web. Dùng chung với trang quản trị thì đưa vào `@classail/ui`                       |
| `lib/`                    | Hàm tính toán không vẽ gì, chữ hai ngôn ngữ, cờ tính năng                                                               |

Người đã đăng nhập dùng **một giao diện chung**: Trang chủ, Hoạt động, Nhóm, Quiz, Cộng đồng. Không còn khu "Giảng viên" và "Người học"; nút và nội dung đổi theo vai trò trong từng nhóm. Địa chỉ cũ `/teacher/…`, `/learn/…` vẫn mở được vì đã có trong email, thông báo và hoạt động trên LMS.

Hiện trong mã còn hai cách gọi dữ liệu cần biết: `useApiQuery` (không cache, không gộp request) ở hầu hết màn, và `useLiveSync` riêng cho phòng live. ADR-0002 mục 4 dự định dùng TanStack Query nhưng chưa làm; đây là một [việc kỹ thuật còn mở](#9-nợ-kỹ-thuật-đã-biết).

**Cờ tính năng** đọc lúc build (`apps/web/src/lib/features.ts`), mặc định tắt. Tắt cờ chỉ ẩn lối vào và trả 404 trên web; **API vẫn chạy**, nên quyền phải đúng ở API kể cả khi cờ tắt.

| Biến                        | Ẩn phần nào                                        |
| --------------------------- | -------------------------------------------------- |
| `NEXT_PUBLIC_PAPER_EXAMS`   | Bài kiểm tra giấy trắc nghiệm, tự luận, quét phiếu |
| `NEXT_PUBLIC_GAMES`         | Trò chơi lớp học                                   |
| `NEXT_PUBLIC_EXAM_ROOMS`    | Phòng thi, sơ đồ chỗ ngồi, đồng hồ phòng thi       |
| `NEXT_PUBLIC_TOURNAMENTS`   | Giải đấu nhiều vòng                                |
| `NEXT_PUBLIC_ORGANIZATIONS` | Đăng ký và quản trị tổ chức                        |

## 5. Đăng nhập và quyền

Ba loại người gọi API:

| Người gọi              | Bằng chứng                                     | Được làm                                                             |
| ---------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Tài khoản Classail     | JWT của Supabase, API kiểm chữ ký bằng JWKS    | Theo các tầng quyền bên dưới                                         |
| Khách trong phòng live | Vé `X-Participant-Token`, cấp khi vào bằng PIN | Đúng một phiên, đúng một người chơi                                  |
| LMS                    | Thông điệp LTI 1.3 có chữ ký                   | Mở đúng bài, nhận điểm ([ADR-0013](../adr/0013-tich-hop-lms-lti.md)) |

Quyền của một tài khoản được xét theo thứ tự:

1. **Tài khoản**: bị khoá hay chưa đồng ý điều khoản thì dừng ở guard. `isPlatformAdmin` chỉ mở API của trang quản trị.
2. **Vai trò trong nhóm**: Chủ nhóm, Admin, Thành viên, người ngoài ([ADR-0017](../adr/0017-nhom-vai-tro-va-pham-vi-hien-thi.md)). API hiện mới phân biệt chủ nhóm và thành viên; vai trò Admin, nhóm Công khai và xin vào đang chờ API ([kế hoạch Sprint 3](../plan/sprint-3.md)).
3. **Gói của chủ nhóm**: Miễn phí hoặc Cá nhân Pro. Luôn xét gói của **chủ nhóm**, không phải của người đang bấm.
4. **Danh sách được giao**: quyền làm một bài đi theo danh sách này, không đi theo tư cách thành viên hiện tại.

Vai trò trong tổ chức không còn quyết định quyền dạy hay học; chỉ mô-đun `organizations` và giải đấu cấp tổ chức còn đọc.

Web có guard để không vẽ màn sai người, nhưng **guard ở web không phải lớp bảo mật**. Mọi quyền kiểm lại ở API.

## 6. Realtime của phòng live

Dữ liệu gốc luôn đọc qua REST. Socket.IO (namespace `/live`) chỉ đi một chiều, từ máy chủ xuống, với sự kiện `live.changed`.

```mermaid
sequenceDiagram
  participant H as Chủ phiên
  participant A as API
  participant D as Postgres
  participant P as Người chơi
  H->>A: POST next-question
  A->>D: ghi câu mới và mốc hết giờ
  A-->>P: live.changed kèm câu hỏi, không có đáp án
  P->>P: đổi màn ngay
  P->>A: GET participants/me (đối chiếu ở nền, rải 1–3 giây)
  P->>A: PUT đáp án
  A->>D: ghi, so với mốc hết giờ của máy chủ
  A-->>P: trạng thái mới trong response
```

- **Tín hiệu mang bản sao sớm** của trạng thái ai cũng được đọc: câu vừa mở, mốc hết giờ. Đáp án, điểm và tên người khác không bao giờ đi theo tín hiệu ([ADR-0016](../adr/0016-tin-hieu-kem-trang-thai.md)).
- **Mất tín hiệu không mất dữ liệu.** Máy khách nối lại thì đọc REST; trong lúc mất kết nối thì hỏi lại định kỳ.
- **Không hẹn giờ ở máy chủ.** Hết giờ là so mốc trong database lúc có người đọc hoặc ghi, nên API khởi động lại không làm sai điểm.
- **Redis là lớp tăng tốc**: chuyển tín hiệu giữa các instance, cache dòng phiên theo phiên bản, đếm giới hạn tần suất. Redis hỏng thì đọc thẳng Postgres ([ADR-0008](../adr/0008-redis-realtime.md)).
- **Giới hạn**: 120 người mỗi phòng (RB-100), mục tiêu 1000 người cùng lúc toàn hệ thống (NFR-17). Mục tiêu này **mới đo trên một máy, chưa đo trên hạ tầng thật**.

## 7. Dữ liệu và tệp

Một database Postgres cho mỗi môi trường, đổi schema chỉ bằng migration mới trong `apps/api/prisma/migrations`. RLS bật cho mọi bảng và không có policy nào, nên khoá công khai của Supabase không đọc được dữ liệu; API dùng kết nối riêng.

Vài lựa chọn dễ gây hiểu nhầm khi đọc schema:

- Bảng `classes` là **nhóm** trên giao diện. Chủ nhóm là `classes.owner_id`, không có dòng trong `class_members`.
- `org_id` của lớp là **chỗ chứa**, không phải nguồn quyền. Mỗi chủ nhóm có một không gian cá nhân tự tạo.
- Bài giao và phiên live giữ **bản chụp** câu hỏi lúc tạo, nên sửa quiz không đổi bài đang làm.
- Điểm tự luận có bảng sự kiện (`essay_score_events`) ghi ai đổi điểm lúc nào.

| Tệp                          | Kho                                       | Ai đọc                        |
| ---------------------------- | ----------------------------------------- | ----------------------------- |
| Ảnh bìa quiz, ảnh đại diện   | R2; chưa đặt khoá R2 thì Supabase Storage | Web, qua URL ký có hạn        |
| Ảnh phiếu, trang bài tự luận | Supabase Storage, bucket `paper-sheets`   | Người chấm, qua URL ký có hạn |

Không có bucket công khai ([ADR-0012](../adr/0012-luu-tru-tep-r2-va-supabase.md)). Dữ liệu cá nhân được lưu gì và bao lâu: [chính sách dữ liệu](../operations/data-policy.md).

## 8. Môi trường và đường phát hành

| Môi trường | Địa chỉ                                        | Lấy code từ                                             | Dữ liệu                                    |
| ---------- | ---------------------------------------------- | ------------------------------------------------------- | ------------------------------------------ |
| Máy dev    | `localhost:3000`, `3001`, `3333`               | Nhánh đang làm                                          | Supabase dev dùng chung: hỏi trước khi ghi |
| CI         | Runner GitHub                                  | Mỗi PR và `main`                                        | Postgres tạm, xoá sau khi chạy             |
| Staging    | `staging.classail.live`                        | `main`, tự deploy khi CI xanh                           | Dữ liệu mẫu HCMUS                          |
| Production | `classail.live`, bản beta v0.0.1 từ 23/12/2026 | Tag `v*.*.*`, có bước duyệt; dùng lại image của staging | Dữ liệu thật, không seed                   |

```mermaid
flowchart LR
  PR["Pull request"] --> CI["CI: lint, test,<br/>typecheck, build, e2e"]
  CI --> MAIN["main<br/>squash and merge"]
  MAIN --> IMG["Build image API"]
  IMG --> STG["Staging"]
  STG --> TAG["Tag v*.*.*<br/>+ duyệt"]
  TAG --> PROD["Production<br/>cùng image"]
```

Staging và production cùng code, khác hạ tầng, khoá và database. Hai môi trường đang ở gói miễn phí. Database chưa có sao lưu tự động. API production ngủ khi vắng: đo ngày 30/12/2026, lần gọi đầu trả `502`, sau khoảng một phút mới trả lời. API staging được một Cloudflare Worker gọi giữ thức từ 6:00 tới 24:00. Việc nâng gói nằm trong [kế hoạch Sprint 3](../plan/sprint-3.md).

Theo dõi: Sentry nhận lỗi của web, trang quản trị và API; workflow `health-check` gọi `/health` theo lịch; Cloudflare Web Analytics đếm lượt mở web production ([cloudflare.md mục 7.2](../operations/cloudflare.md)).

## 9. Nợ kỹ thuật đã biết

Lấy từ [lượt rà soát 25/12/2026](review-realtime-2026-12-25.md), còn mở tới 30/12/2026. Không việc nào chặn v1.0.

| Việc                                                                                        | Ảnh hưởng                                      | Khi nào làm                             |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| `live.service.ts` hơn 2000 dòng, gộp nhiều trách nhiệm (ARC-9)                              | Khó review, dễ xung đột khi hai người cùng sửa | Sprint 4, cần chủ dự án cho tách tệp    |
| Màn người chơi và màn chủ phiên tự đồng bộ theo hai cách khác nhau (ARC-7)                  | Sửa một lỗi phải sửa hai nơi                   | Sprint 4                                |
| `useApiQuery` chưa có cache, gộp hay huỷ request (ARC-11)                                   | Tải lại dữ liệu khi quay lại màn cũ            | Chọn hướng ở Sprint 4                   |
| Guard chạy hai truy vấn cho mỗi request có đăng nhập (ARC-12)                               | Chỉ đáng kể khi đông                           | Quyết sau khi có số đo tải trên staging |
| Chưa có số đo thời gian trên chuỗi realtime và chưa đo tải trên hạ tầng thật (ARC-4, MEA-1) | Chưa chứng minh được NFR-01, NFR-17            | Sprint 3                                |

## 10. Giữ trang này đúng

Đổi một trong các thứ sau thì sửa trang này trong cùng PR: thêm hay bỏ app, thư viện, dịch vụ ngoài; đổi đường đi của request; đổi cách xét quyền; đổi cờ tính năng; đổi môi trường. Thêm mô-đun, bảng hay sự kiện thì sửa [bản đồ mô-đun](ban-do-mo-dun.md). Quyết định có đánh đổi thì viết [ADR](../adr/README.md) trước.
