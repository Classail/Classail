# Classail

Intelligent Assessment Platform (IAP) — nền tảng tạo và tổ chức quiz: quiz trực tiếp có timer/leaderboard và bài tự làm theo lớp. Đặc tả nghiệp vụ ở [docs/brd/IAP_BRD_MVP_v1.0.md](docs/brd/IAP_BRD_MVP_v1.0.md). Site tài liệu: https://docs.classail.live/. Bản xem design (chỉ đọc): https://design.classail.live/.

**Thành viên mới:** đọc [docs/onboarding.md](docs/onboarding.md) trước: hiện trạng dự án, cài đặt, quy trình làm một task và bảng tra tài liệu. Agent AI cũng được dẫn tới tệp này qua [AGENTS.md](AGENTS.md).

## Cấu trúc

| Thư mục                 | Nội dung                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web`              | Frontend Next.js (App Router, Tailwind), gọi API NestJS, đăng nhập Supabase Auth                                                                 |
| `apps/api`              | Backend NestJS, REST `http://localhost:3333/api/v1`, Swagger `/api/docs`; khung dựng sẵn, thành viên điền TODO ([hướng dẫn](apps/api/README.md)) |
| `apps/api-e2e`          | Test e2e cho API                                                                                                                                 |
| `libs/shared/contracts` | `@classail/contracts` — kiểu, hằng số dùng chung FE/BE                                                                                           |
| `apps/docs`             | Site tài liệu Astro Starlight, build từ `docs/` và deploy lên GitHub Pages                                                                       |
| `docs`                  | BRD, ADR, quy ước REST, hướng dẫn Supabase (`docs/backend`), quy trình Git và xử lý lỗi; mục lục ở [docs/README.md](docs/README.md)              |

## Bắt đầu

**Cách 1, dùng Docker (khuyên dùng khi máy mỗi người khác nhau):** chỉ cần Docker Desktop (hoặc Docker Engine trên Linux). Hướng dẫn đầy đủ ở [docs/docker.md](docs/docker.md).

```sh
docker compose up            # web http://localhost:3000, api http://localhost:3333/api/v1
```

**Cách 2, chạy trực tiếp:** cần Node 24 LTS (xem `.nvmrc`), pnpm 10, Git. Backend cần `apps/api/.env` (xem [docs/onboarding.md](docs/onboarding.md) mục 3); thiếu thì API vẫn chạy nhưng route cần database trả `503`.

```sh
pnpm install
pnpm nx serve api
pnpm nx dev @classail/web      # frontend Next.js, http://localhost:3000
```

## Lệnh thường dùng

```sh
pnpm nx run-many -t lint test build typecheck   # kiểm tra toàn bộ
pnpm nx affected -t lint test build typecheck   # chỉ project bị ảnh hưởng
pnpm nx e2e api-e2e                             # test e2e API
pnpm nx graph                                   # xem đồ thị phụ thuộc
```

## Dùng agent AI (Claude Code, Codex, Cursor, Antigravity)

Quy tắc chung cho mọi agent nằm ở một file duy nhất: [AGENTS.md](AGENTS.md). Muốn thêm hay đổi quy tắc thì sửa file này; `.claude/CLAUDE.md` chỉ import nó. Skill dùng chung ở `.agents/skills/`. Khi Nx báo cấu hình agent lỗi thời, chạy:

```sh
pnpm nx configure-ai-agents --agents codex cursor
```
