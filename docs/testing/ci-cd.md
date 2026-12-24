# Kiểm thử CI/CD

Kiểm tra chính đường ống build, kiểm thử và deploy, để lỗi cấu hình lộ ra lúc mở PR thay vì lúc deploy. Các bước kiểm thử code (lint, unit, e2e) mô tả ở [e2e.md](e2e.md) và [web-e2e.md](web-e2e.md).

| Lớp                                       | Ở đâu                                                                                                                                                            | Khi nào chạy                                                | Chặn gì                                                                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Cú pháp workflow                          | `.github/workflows/actionlint.yml`                                                                                                                               | PR hoặc push `main` có đổi `.github/workflows/`             | Biểu thức `${{ }}` sai, output hay job không có, tham số action sai, lỗi shell trong `run` (shellcheck)                    |
| Migration không bị sửa                    | bước "Không sửa migration đã có" trong `ci.yml`                                                                                                                  | Mọi PR                                                      | Sửa, xoá, đổi tên tệp trong `apps/api/prisma/migrations` (chỉ được thêm migration mới)                                     |
| Migration khớp schema, seed               | `api-e2e:db-check` trong `ci.yml` ([e2e.md](e2e.md) mục 5)                                                                                                       | PR ảnh hưởng `api` hoặc `api-e2e`                           | Schema đổi mà thiếu migration, migration tạo thứ schema không khai báo, seed chạy lại làm đổi dữ liệu                      |
| Chỉ deploy commit trên main               | bước "Commit phải nằm trên main" (`tools/scripts/check-commit-on-main.sh`) trong `deploy-staging.yml`, `deploy-production.yml`; test chạy ở `actionlint.yml`     | Đầu mỗi lần deploy, trước build, migrate                    | Chạy tay với commit chưa merge vào `main`, hay staging chạy tay từ nhánh khác `main` ([staging.md](../staging.md) mục 1.5) |
| Chỉ deploy image đúng nguồn               | `tools/scripts/verify-api-image.sh` trong `deploy-staging.yml` (khi dùng lại image cũ), `deploy-production.yml`; test chạy ở `actionlint.yml`                    | Trước khi dùng image có sẵn; trước khi chờ duyệt production | Image không do `deploy-staging` build từ `main`, hoặc của commit khác                                                      |
| Chỉ phát hành commit đã chạy trên staging | `tools/scripts/staging-deploy-status.sh`: `deploy-staging.yml` ghi status `deploy-staging` lên commit, `deploy-production.yml` đọc; test chạy ở `actionlint.yml` | Sau smoke của staging; đầu job `check` của production       | Commit chưa deploy staging hoặc deploy hỏng; status không do Actions ghi                                                   |
| Khoá ghi nhánh `release`                  | bước "Khoá ghi nhánh release phải dùng được" (`tools/scripts/push-release-branch.sh`) trong `deploy-production.yml`; test chạy ở `actionlint.yml`                | Đầu job `deploy`, trước migrate                             | Thử đẩy (`--dry-run`) bằng deploy key; khoá hỏng thì dừng khi production chưa đổi gì                                       |
| Smoke sau deploy                          | `tools/scripts/smoke-after-deploy.mjs` trong `deploy-staging.yml`, `deploy-production.yml`                                                                       | Sau khi API mới báo `/health` sẵn sàng                      | Bản deploy lên nhưng route mở lỗi, xác thực hỏng, CORS thiếu origin của web, web không mở được                             |

## 1. Cú pháp workflow

`actionlint` đọc mọi tệp trong `.github/workflows/`. Bỏ qua ba cảnh báo của shellcheck ở các chỗ viết cố ý: SC2086 (tách chuỗi theo dấu cách, ví dụ danh sách key Jira), SC2116 (`$(echo $x)` để gộp danh sách nhiều dòng thành một dòng), SC2001 (`sed` thêm gạch đầu dòng cho từng dòng). Lỗi khác, kể cả cảnh báo shellcheck mới, vẫn làm job đỏ. Chạy trên máy (cần Docker):

```bash
docker run --rm -v "$PWD":/repo --workdir /repo rhysd/actionlint:1.7.7 -color -ignore SC2086 -ignore SC2116 -ignore SC2001
```

## 2. Migration không bị sửa

Migration đã áp lên staging hay production thì không sửa (`AGENTS.md`): Prisma ghi checksum từng migration, sửa tệp cũ làm `migrate deploy` báo lệch hoặc database các môi trường khác nhau. CI so PR với nhánh đích; có tệp migration cũ bị sửa (`M`), xoá (`D`) hay đổi tên (`R`) thì đỏ. Đổi schema bằng migration mới, ghi cách rollback trong tệp.

## 3. Smoke sau deploy

Chạy sau bước chờ `/health` của `deploy-staging` và `deploy-production`. Chỉ gọi `GET` và `OPTIONS`, không ghi gì vào database, không cần tài khoản:

- `/api/v1/health`: `status` ok, `database` up.
- `/api/v1/public-quizzes`, `/api/v1/live-avatars`: route mở trả 200 đúng dạng.
- `/api/v1/me` khi chưa đăng nhập: `401 UNAUTHENTICATED`, `application/problem+json`.
- `/api/v1/live-rooms/000000`: `404`, không `5xx`.
- Có `WEB_URL` (`vars.STAGING_WEB_URL`, `vars.PRODUCTION_WEB_URL`): preflight CORS từ origin của web được nhận (`WEB_ORIGIN` của API đúng), trang `/login` của web trả 200.

Lỗi thì job đỏ, kết quả từng kiểm tra ở tóm tắt của lần chạy. Ở production, smoke chạy trước khi đẩy nhánh `release`, nên lỗi thì web chưa được cập nhật; quay lại API bằng nút Rollback trên Render hoặc chạy lại workflow với commit cũ (`docs/production.md`).

Chạy tay, chỉ cần Node:

```bash
API_URL=https://api-staging.classail.live WEB_URL=https://staging.classail.live node tools/scripts/smoke-after-deploy.mjs
```

Thêm kiểm tra vào smoke: chỉ thêm lời gọi không ghi dữ liệu và không cần đăng nhập. Kiểm tra cần tài khoản hay ghi dữ liệu thuộc e2e, chạy trên database tạm.
