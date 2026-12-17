# @classail/web-core

Phần không phải giao diện dùng chung cho `apps/web` và `apps/admin` (ADR-0009): API client có kiểu, client Supabase Auth,
phiên đăng nhập (`GET /me`), chủ đề Sáng/Tối, khung i18n và các nhóm chữ dùng chung, bộ chuyển điều hướng của Next.js.

| Import                                   | Nội dung                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| `@classail/web-core/api`                 | `api()`, `ApiError`, `errorMessage`, tài khoản dev (`AUTH_DEV_BYPASS`)    |
| `@classail/web-core/supabase`            | đăng ký, đăng nhập, đăng xuất, mã email qua Supabase Auth                 |
| `@classail/web-core/session`             | `useSession`, `useMe`, kiểm vai trò                                       |
| `@classail/web-core/query`               | `useApiQuery`, `invalidateApiQueries`                                     |
| `@classail/web-core/theme`               | chủ đề Sáng/Tối, script đặt chủ đề trước lần vẽ đầu                       |
| `@classail/web-core/router`              | `Link`, `useNavigate`, `useParams`… (bọc `next/navigation`)               |
| `@classail/web-core/dev-accounts`        | tài khoản mẫu cho nút đăng nhập nhanh                                     |
| `@classail/web-core/i18n`                | `useT`, `tr`, `defineMessages`, ngôn ngữ (`GUIDE.md`)                     |
| `@classail/web-core/i18n/messages/<tên>` | nhóm chữ dùng chung: `common`, `a-ui`, `a-auth`, `a-shell`, `preferences` |

Chữ của một màn nằm ở app chứa màn đó (`apps/web/src/lib/i18n/messages`, `apps/admin/src/messages`). Chỉ đưa vào đây
nhóm chữ mà cả hai app hoặc thành phần ở `@classail/ui` cùng dùng.

Test: `pnpm nx test web-core`.
