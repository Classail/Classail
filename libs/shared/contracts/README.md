# @aquora/contracts

Hợp đồng dùng chung giữa `apps/web` và `apps/api`: enum (`statuses.ts`), quy ước HTTP (`http.ts`), mã lỗi (`errors.ts`) và kiểu request/response cho từng nhóm endpoint ở `docs/backend/rest-api.md`.

- Backend: lớp DTO trong `apps/api/src/modules/<m>/<m>.dto.ts` khai báo `implements` kiểu request ở đây; service trả đúng kiểu response ở đây.
- Frontend: client REST (`apps/web/src/api`) import kiểu từ đây.
- Chỉ chứa kiểu và hằng số, không chứa logic hay thư viện ngoài. Thay đổi cần chủ dự án duyệt (CODEOWNERS).

```bash
pnpm nx test contracts
```
