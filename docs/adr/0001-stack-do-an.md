# ADR-0001: Stack của đồ án (NestJS làm framework chính)

- Ngày: 06/11/2026
- Trạng thái: **đã chốt** cho NestJS, React, monorepo. Truy cập dữ liệu chốt ở ADR-0002, realtime chốt ở ADR-0003 (07/11/2026)
- Căn cứ: BRD v0.5 (CON-03: stack chưa quyết định; NFR-01 đến NFR-04, NFR-09), `apps/api`, `apps/web`
- Task Jira: SCRUM-14

## Bối cảnh

BRD để ngỏ stack (CON-03). Repo đã có khung NestJS (`apps/api`) và bản dựng frontend bằng dữ liệu mẫu (`apps/web`). Hai điểm kỹ thuật khó nhất của sản phẩm là phiên live (timer do máy chủ quyết định, khôi phục kết nối, không lộ đáp án) và bài tự làm (một lượt mỗi tài khoản, lưu và nộp đồng thời với đóng bài). Cả hai cần máy chủ làm nguồn sự thật.

## Quyết định (đã chốt)

1. **Backend: NestJS** (TypeScript) là framework chính của đồ án, ở `apps/api`, tiền tố `/api`. Toàn bộ quy tắc nghiệp vụ và kiểm tra quyền nằm ở NestJS (NFR-02: kiểm soát phía máy chủ); frontend không chứa quy tắc nghiệp vụ nào mà máy chủ không kiểm tra lại.
2. **Frontend: Next.js (App Router), React 19, Tailwind 4, Zustand, Lucide** ở `apps/web`, theo `DESIGN.md` (chủ dự án chốt Next.js ngày 06/11/2026, thay cho khung Vite ban đầu). Next.js chỉ làm lớp giao diện: không dùng Route Handlers hay Server Actions cho nghiệp vụ, để NestJS là nơi duy nhất chứa quy tắc nghiệp vụ và kiểm tra quyền. Hiện chạy bằng dữ liệu mẫu ở `apps/web/src/mock`.
3. **Monorepo Nx và pnpm**; kiểu và hằng số dùng chung ở `libs/shared/contracts` (`@aquora/contracts`). Môi trường phát triển chung bằng Docker Compose (Node 24, pnpm 10), xem `docs/docker.md`; chạy trực tiếp trên máy vẫn được.
4. Mọi chạy tác vụ qua Nx: `pnpm nx serve api`, `pnpm nx dev @aquora/web` (cổng 3000), `pnpm nx run-many -t lint test build typecheck`.

## Đề xuất (cần chốt ở các task tương ứng)

| Chủ đề                     | Đề xuất                                                                                                                                                                                                                | Task                        |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Cơ sở dữ liệu và đăng nhập | Postgres và Auth của Supabase như backlog đang giả định; NestJS xác thực JWT Supabase bằng một Guard và tự kiểm tra quyền theo vai trò trong tổ chức. Chọn một ORM (Prisma, TypeORM hoặc Drizzle) khi thiết kế schema. | SCRUM-15, SCRUM-21          |
| Realtime cho live          | **Đã chốt ở ADR-0003:** Socket.IO trong NestJS chỉ báo hiệu, máy khách gọi lại REST; timer tính theo mốc của máy chủ (NFR-09); SSE là phương án dự phòng.                                                              | SCRUM-94 (hợp đồng sự kiện) |
| Hợp đồng API               | `@nestjs/swagger` sinh OpenAPI từ controller; kiểu dùng chung đặt ở `@aquora/contracts`; frontend import kiểu từ đó.                                                                                                   | SCRUM-89                    |

## Mô-đun NestJS tương ứng với frontend

Frontend hiện gom thao tác ở `apps/web/src/mock/store.ts`. Mỗi nhóm hành động trở thành một mô-đun NestJS; thay thân hàm trong store bằng lời gọi API, giữ nguyên tên hàm và kiểu trả về.

| Mô-đun NestJS          | Hành động trong store                                                                                             | Epic Jira |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- | --------- |
| Auth, Users            | login, logout, register, verifyEmail, updateName, setActiveOrg                                                    | E2        |
| Organizations          | createOrg, invite, resendInvite, changeMemberRole, removeMember, acceptInvite, declineInvite, activateAccount     | E9        |
| Notifications          | markRead, markAllRead                                                                                             | E2        |
| Quizzes                | createQuiz, saveQuiz, duplicateQuiz, publishQuiz, createRevision, publishRevision                                 | E3        |
| Classes                | createClass, rotateCode, archiveClass, removeClassMember, joinClassByCode                                         | E4        |
| Assignments            | createAssignment, closeAssignment, startAttempt, saveAnswer, setAttemptIndex, submitAttempt                       | E5        |
| Live (REST và Gateway) | createLive, joinLive, updateAvatar, kickParticipant, setHideAvatars, startLive, nextQuestion, endLive, answerLive | E6        |
| Reports                | điểm (`mock/scoring.ts`), leaderboard, thống kê theo câu                                                          | E7        |

## Phần chỉ có ở bản mock, phải chuyển về máy chủ

- `tickLive`, người tham gia mẫu (bot), đồng bộ giữa tab bằng localStorage: bỏ khi có Gateway. Chế độ tự động chuyển câu (RB-38, RB-39) do máy chủ điều khiển tiến độ từng người.
- Timer, khoá câu khi hết giờ, thứ tự hiệu lực khi lưu/nộp trùng đóng bài (RB-20, RB-26): máy chủ quyết định, lệch giờ ±5 phút vẫn đúng (NFR-09).
- Chấm điểm và đồng hạng (RB-17, RB-28): tính ở máy chủ; không gửi đáp án đúng cho người học trước công bố (RB-16, NFR-02).
- Snapshot nội dung quiz khi mở hoạt động (RB-04): mock đã sao `questions` vào `Assignment` và `LiveSession`; máy chủ lưu bản chụp tương ứng.
- Bảng Demo (`components/DemoDock.tsx`), cổng chờ gắn trình duyệt ở `components/Providers.tsx` và `useMockQuery`: gỡ khi có API; trạng thái đang tải, lỗi, rỗng khi đó đến từ truy vấn thật.

## Hệ quả

- Frontend dựng trước bằng dữ liệu mẫu và chạy độc lập; nối API từng mô-đun theo epic mà không phải sửa giao diện.
- Quy tắc nghiệp vụ trong hành động của store là đặc tả sống cho NestJS: khi viết mô-đun, đối chiếu từng hành động và các mã BR/RB ghi ở task Jira.
- Thành viên backend làm theo epic E1 đến E9 (task hợp đồng API SCRUM-89 đến SCRUM-96); thành viên cần màn hình mới dùng `docs/design/06-ai-screen-guide.md`.
