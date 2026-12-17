# Design pattern và quy ước code

Bảng đầy đủ 12 pattern ở backend, kèm chỗ dùng và lý do, nằm ở [ADR-0002 mục 3](../adr/0002-kien-truc-backend.md). Trang này tóm tắt các quy ước hay gặp khi viết code. Hướng dẫn làm một task backend: `apps/api/README.md`.

## Trạng thái nghiệp vụ là hằng số trong contracts

Mỗi tập trạng thái khai báo một lần trong `@classail/contracts` dưới dạng mảng `as const`, kiểu TypeScript suy ra từ mảng:

```ts
// Vòng đời phiên live: CHỜ → ĐANG CHẠY → KẾT THÚC, không quay ngược (RB-05).
export const LIVE_SESSION_STATUSES = ['WAITING', 'RUNNING', 'ENDED'] as const;
export type LiveSessionStatus = (typeof LIVE_SESSION_STATUSES)[number];
```

- Mảng dùng được lúc chạy (validate, vẽ dropdown), kiểu dùng lúc biên dịch; không bao giờ lệch nhau.
- Comment ghi mã quy tắc BRD để truy ngược.
- Web và api cùng import, không tự định nghĩa lại chuỗi trạng thái.

## Backend NestJS

| Pattern                         | Quy ước                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Controller, Service, Repository | Controller chỉ nhận và trả dữ liệu; quy tắc BR/RB nằm ở service; truy vấn Prisma nằm ở `*.prisma-repository.ts` |
| Dependency Injection            | Service nhận repository qua interface và token, nên unit test chỉ cần `jest.fn()`                               |
| DTO, ValidationPipe, Mapper     | DTO dùng class-validator; mapper đổi bản ghi sang kiểu ở contracts và ẩn đáp án đúng trước công bố (RB-16)      |
| Guard và Policy                 | Guard JWT Supabase toàn cục (`@Public()` cho route mở); quyền theo vai trò nằm ở `*.policy.ts`                  |
| State machine                   | Chuyển trạng thái đi qua bảng cho phép ở `common/state-machine.ts`; chuyển sai trả 409                          |
| Domain event                    | Gọi chéo mô-đun bằng sự kiện ở `common/events.ts`, không import service của mô-đun khác                         |
| Adapter                         | Mail, Supabase Admin, đồng hồ (`ClockService`) bọc sau interface; thời gian luôn lấy `clock.now()`              |
| Unit of Work và idempotency     | Giao dịch Prisma cho thao tác nhiều bảng; khoá duy nhất để gửi lặp không cộng điểm (RB-09, RB-10)               |
| Exception filter                | Lỗi nghiệp vụ ném `AppError('<MÃ>', 'thông báo tiếng Việt')`, filter trả RFC 9457                               |
