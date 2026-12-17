# @classail/contracts

Hợp đồng dùng chung giữa `apps/web` và `apps/api`: enum (`statuses.ts`), quy ước HTTP (`http.ts`), mã lỗi (`errors.ts`) và kiểu request/response cho từng nhóm endpoint ở `docs/backend/rest-api.md`.

- Backend: lớp DTO trong `apps/api/src/modules/<m>/<m>.dto.ts` khai báo `implements` kiểu request ở đây; service trả đúng kiểu response ở đây.
- Frontend: import kiểu và hằng số từ đây (ví dụ `apps/web/src/mock/scoring.ts` dùng `POINTS_PER_CORRECT`); client REST sau này cũng vậy. `apps/web/next.config.js` khai báo `transpilePackages` để Next.js biên dịch mã nguồn TypeScript của gói.
- Chỉ chứa kiểu và hằng số, không chứa logic hay thư viện ngoài. Thay đổi cần chủ dự án duyệt (CODEOWNERS).
- Import giữa các tệp trong gói viết **không có đuôi** (`from './http'`): Turbopack của Next.js không tự đổi `.js` sang `.ts` như webpack của API.

```bash
pnpm nx test contracts
```
