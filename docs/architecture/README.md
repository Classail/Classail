# Tổng quan kiến trúc

Tóm tắt kiến trúc đã chốt. Chi tiết và lý do nằm ở các ADR: [0001](../adr/0001-stack-do-an.md) (stack), [0002](../adr/0002-kien-truc-backend.md) (kiến trúc NestJS, Next.js), [0003](../adr/0003-realtime-live.md) (realtime cho live).

## Monorepo

Toàn bộ code nằm trong một monorepo **Nx** quản lý bằng **pnpm workspaces** (Node 24). Mọi tác vụ chạy qua Nx (`pnpm nx <target> <project>`); CI dùng `nx affected` để chỉ kiểm tra project bị ảnh hưởng.

| Project                        | Loại                | Vai trò                                                                                                                   |
| ------------------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                     | Next.js             | Lớp giao diện (App Router). Gọi API NestJS qua `src/lib/api.ts`, đăng nhập Supabase Auth.                                 |
| `apps/api`                     | NestJS              | Backend REST tiền tố `/api/v1`, cổng `3333`, Swagger ở `/api/docs`. Nơi duy nhất có nghiệp vụ.                            |
| `apps/api-e2e`                 | Jest                | Test e2e gọi vào API đang chạy.                                                                                           |
| `classail-mobile` (repo riêng) | Expo (React Native) | App giảng viên quét phiếu kiểm tra giấy, gọi API như web, đăng nhập Supabase Auth (ADR-0006, ADR-0018). Phát hành ở v1.1. |
| `libs/shared/contracts`        | Thư viện TS         | `@classail/contracts`: trạng thái, kiểu request/response, mã lỗi dùng chung giữa web và api.                              |
| `apps/docs`                    | Astro Starlight     | Site tài liệu này, build từ `docs/` và `DESIGN.md`, deploy lên GitHub Pages (ADR-0004).                                   |

Ngoài các project: **Redis** (Render Key Value) làm Socket.IO adapter, cache phiên live và bộ đếm giới hạn tần suất dùng chung giữa các instance API; không đặt `REDIS_URL` thì API chạy bằng bộ nhớ trong ([ADR-0008](../adr/0008-redis-realtime.md)).

## Sơ đồ

```mermaid
flowchart LR
  subgraph Browser["Trình duyệt"]
    W[apps/web<br/>Next.js]
  end
  subgraph Server["Máy chủ"]
    API[apps/api<br/>NestJS]
  end
  C[libs/shared/contracts<br/>@classail/contracts]
  AUTH[Supabase Auth]
  DB[(Supabase Postgres)]
  W -->|đăng nhập, nhận JWT| AUTH
  W -->|REST /api/v1 + Bearer JWT| API
  API -.->|Socket.IO /live: chỉ báo hiệu live.changed| W
  API -->|xác thực JWT bằng JWKS| AUTH
  API -->|Prisma| DB
  W -.->|dùng chung kiểu| C
  API -.-> C
```

## Nguyên tắc

- **Máy chủ là nguồn sự thật** cho quyền, điểm, timer và trạng thái (NFR-02). Next.js không dùng Route Handlers hay Server Actions cho nghiệp vụ, không đọc ghi database; Supabase ở frontend chỉ dùng cho Auth.
- **Backend là modular monolith theo lớp:** mỗi mô-đun nghiệp vụ (accounts, organizations, quizzes, public-quizzes, classes, assignments, live, reports, notifications) có đúng 9 tệp: controller, service, repository, Prisma repository, policy, mapper, DTO, module và unit test. Khung dựng sẵn, CI chặn thêm hay xoá tệp (`api:check-structure`).
- **REST trước, realtime báo hiệu:** mọi thao tác live có endpoint REST. Gateway Socket.IO (namespace `/live`) chỉ phát `live.changed`; máy khách gọi lại REST để lấy dữ liệu. Timer tính theo mốc hết giờ do máy chủ ghi, không hẹn giờ ở máy chủ.
- **Lỗi thống nhất:** RFC 9457 kèm `code` lấy từ `ERROR_CODES` ở `@classail/contracts`.

## Tài liệu liên quan

- Danh sách endpoint và quy ước REST: [backend/rest-api.md](../backend/rest-api.md).
- Kết nối Supabase, migration và dữ liệu mẫu: [backend/supabase.md](../backend/supabase.md).
- Pattern dùng trong code: [patterns](../patterns/README.md).
- Lượt rà soát kiến trúc, design pattern và realtime ngày 25/12/2026, kèm số đo trước và sau: [review-realtime-2026-12-25.md](review-realtime-2026-12-25.md).
