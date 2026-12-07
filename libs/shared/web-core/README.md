# @aquora/web-core

Phần không phải giao diện dùng chung cho các frontend Next.js (hiện là `apps/web`; trang quản trị tách riêng sẽ dùng lại): API client có kiểu, client Supabase Auth,
phiên đăng nhập (`GET /me`), chủ đề Sáng/Tối, khung i18n và các nhóm chữ dùng chung, bộ chuyển điều hướng của Next.js.

| Import                                 | Nội dung                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `@aquora/web-core/api`                 | `api()`, `ApiError`, `errorMessage`, tài khoản dev (`AUTH_DEV_BYPASS`)    |
| `@aquora/web-core/supabase`            | đăng ký, đăng nhập, đăng xuất, mã email qua Supabase Auth                 |
| `@aquora/web-core/session`             | `useSession`, `useMe`, kiểm vai trò                                       |
| `@aquora/web-core/query`               | `useApiQuery`, `invalidateApiQueries`                                     |
| `@aquora/web-core/theme`               | chủ đề Sáng/Tối, script đặt chủ đề trước lần vẽ đầu                       |
| `@aquora/web-core/router`              | `Link`, `useNavigate`, `useParams`… (bọc `next/navigation`)               |
| `@aquora/web-core/dev-accounts`        | tài khoản mẫu cho nút đăng nhập nhanh                                     |
| `@aquora/web-core/i18n`                | `useT`, `tr`, `defineMessages`, ngôn ngữ (`GUIDE.md`)                     |
| `@aquora/web-core/i18n/messages/<tên>` | nhóm chữ dùng chung: `common`, `a-ui`, `a-auth`, `a-shell`, `preferences` |

Chữ của một màn nằm ở app chứa màn đó (`apps/web/src/lib/i18n/messages`). Chỉ đưa vào đây
nhóm chữ mà cả hai app hoặc thành phần ở `@aquora/ui` cùng dùng.

Test: `pnpm nx test web-core`.
