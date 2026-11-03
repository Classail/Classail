# Aquora

Intelligent Assessment Platform (IAP) — nền tảng tạo và tổ chức quiz: quiz trực tiếp có timer/leaderboard và bài tự làm theo lớp. Đặc tả nghiệp vụ ở [docs/brd](docs/brd/IAP_BRD_MVP_v0.4.md).

## Cấu trúc

| Thư mục                 | Nội dung                                              |
| ----------------------- | ----------------------------------------------------- |
| `apps/api`              | Backend NestJS (mặc định `http://localhost:3333/api`) |
| `apps/api-e2e`          | Test e2e cho API                                      |
| `libs/shared/contracts` | `@aquora/contracts` — kiểu, hằng số dùng chung FE/BE  |
| `docs`                  | BRD, ADR và tài liệu khác                             |

## Bắt đầu

Yêu cầu: Node 22 LTS, pnpm 10, Git.

```sh
pnpm install
pnpm nx serve api
```

## Lệnh thường dùng

```sh
pnpm nx run-many -t lint test build typecheck   # kiểm tra toàn bộ
pnpm nx affected -t lint test build typecheck   # chỉ project bị ảnh hưởng
pnpm nx e2e api-e2e                             # test e2e API
pnpm nx graph                                   # xem đồ thị phụ thuộc
```
