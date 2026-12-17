# Phát triển bằng Docker

Docker giúp mọi thành viên có cùng môi trường (Node 24, pnpm 10.34.9, Nx) dù máy chạy macOS, Windows hay Linux. Mã nguồn vẫn nằm trên máy bạn và được gắn vào container, nên sửa code bằng editor quen thuộc, container tự build lại.

Không bắt buộc dùng Docker: ai đã cài Node và pnpm vẫn chạy trực tiếp được (xem `README.md`). Hai cách dùng song song không ảnh hưởng nhau vì `node_modules` của Docker nằm trong volume riêng.

## Cần cài

- **macOS, Windows:** Docker Desktop (đã có Docker Compose v2).
- **Linux:** Docker Engine và plugin `docker compose`.
- **Windows:** bật WSL 2 và **clone repo vào trong WSL** (ví dụ `~/code/Classail` trong Ubuntu), không để ở `C:\…`. Repo nằm trên ổ Windows thì cài gói và theo dõi file rất chậm.

## Chạy app

```bash
docker compose up
```

Lần đầu mất vài phút để build image và cài gói. Khi log báo sẵn sàng:

- Frontend: http://localhost:3000
- Trang quản trị: http://localhost:3001 (đăng nhập riêng, `apps/admin/README.md`)
- API: http://localhost:3333/api

Sửa code trên máy thì web tự cập nhật (vài giây), API tự build lại và khởi động lại (khoảng 10 giây). Dừng bằng `Ctrl+C`. Muốn chạy nền thì thêm `-d` và xem log bằng `docker compose logs -f web admin api`.

Mỗi lần `up`, service `install` chạy `pnpm install --frozen-lockfile` trước rồi mới mở web, trang quản trị và api. Lockfile không đổi thì bước này chỉ mất vài giây, nên pull code mới về chỉ cần `docker compose up` lại.

| Service     | Việc                                                     | Cổng trên máy             |
| ----------- | -------------------------------------------------------- | ------------------------- |
| `install`   | Cài gói theo `pnpm-lock.yaml` rồi thoát                  |                           |
| `web`       | `pnpm nx dev @classail/web` (Next.js)                    | `3000` (đổi `WEB_PORT`)   |
| `admin`     | `pnpm nx dev @classail/admin` (Next.js, trang quản trị)  | `3001` (đổi `ADMIN_PORT`) |
| `api`       | `pnpm nx serve api` (NestJS, có Nx daemon để tự reload)  | `3333` (đổi `API_PORT`)   |
| `workspace` | Container rảnh để chạy lệnh và cho VS Code Dev Container | (profile `tools`)         |

Cổng đã bị chiếm thì đổi khi chạy, ví dụ `WEB_PORT=3100 docker compose up`, hoặc ghi vào tệp `.env` ở gốc repo (`WEB_PORT=3100`).

## Chạy lệnh trong container

Lệnh Nx, pnpm chạy qua service `workspace`, không cần cài gì trên máy:

```bash
docker compose run --rm workspace pnpm nx run-many -t lint test build typecheck
```

```bash
docker compose run --rm workspace pnpm nx g @nx/nest:resource quiz --project=api
```

Thêm thư viện cho một project (ví dụ `@classail/web`), rồi khởi động lại để web và api nhận gói mới:

```bash
docker compose run --rm workspace pnpm add dayjs --filter @classail/web
```

```bash
docker compose restart web admin api
```

Muốn mở shell trong container để gõ nhiều lệnh:

```bash
docker compose run --rm workspace bash
```

## Dùng VS Code Dev Containers (tuỳ chọn)

Cài extension **Dev Containers**, mở repo rồi chọn **Reopen in Container**. VS Code dùng `.devcontainer/devcontainer.json`, chạy service `workspace`, cài gói và gắn sẵn ESLint, Prettier, Nx Console, Tailwind. Terminal trong VS Code lúc đó là terminal của container: chạy `pnpm nx dev @classail/web` hay `pnpm nx serve api` như bình thường, cổng 3000 và 3333 được chuyển ra máy.

## Dọn và làm lại

| Khi nào                                             | Lệnh                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| Dừng và xoá container (giữ gói đã cài)              | `docker compose down`                                                 |
| Gói hỏng, muốn cài lại từ đầu                       | `docker compose down -v` rồi `docker compose up`                      |
| Đổi `docker/dev.Dockerfile` (ví dụ nâng Node, pnpm) | `docker compose build` rồi `docker compose up`                        |
| Next.js báo lỗi lạ sau khi đổi nhánh                | `docker compose down`, `docker volume rm classail_web_next`, rồi `up` |

`down -v` xoá volume `node_modules`, `.next`, cache Nx và kho pnpm của Docker; mã nguồn trên máy không bị đụng tới.

## Gặp lỗi

- **Sửa code mà web hoặc api không cập nhật:** compose đã bật polling (`WATCHPACK_POLLING`, `CHOKIDAR_USEPOLLING`). Trên Windows, kiểm tra repo nằm trong WSL. API cần Nx daemon (`NX_DAEMON=true` chỉ cho service `api`); xem `docker compose logs api` có dòng "Daemon is not running" không.
- **Linux báo không ghi được file (permission denied):** container chạy bằng user `node` (uid 1000), trùng uid của người dùng đầu tiên trên hầu hết bản Linux. Nếu `id -u` khác 1000, file container tạo ra (ví dụ `apps/api/dist`) thuộc uid 1000; sửa quyền bằng `sudo chown -R $(id -u):$(id -g) .`.
- **Mac chip Apple, Windows ARM:** image `node:24-bookworm-slim` có bản arm64, không cần cấu hình thêm.

## Chưa có

- **Cơ sở dữ liệu trong compose:** không có, vì database là Supabase trên mạng (ADR-0002). Service `api` tự đọc `apps/api/.env` trong repo đã gắn vào container; điền theo `docs/backend/supabase.md` rồi `docker compose restart api`. Lệnh database chạy qua container `workspace`, ví dụ `docker compose run --rm workspace pnpm nx run api:db-migrate`. Muốn database riêng trên máy thì dùng Supabase CLI (mục 7 của `docs/backend/supabase.md`).

## Image chạy thật

`docker/dev.Dockerfile` chỉ dùng để phát triển. Image chạy thật của API là `docker/api.Dockerfile` (có từ 17/11/2026): workflow `deploy-staging` build image này cho staging, production dùng lại đúng image đó (`docs/staging.md`, `docs/production.md`). Web không có image: Vercel build và deploy thẳng từ `apps/web`.
