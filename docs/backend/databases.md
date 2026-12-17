# Ba database: dev, staging, production

Classail dùng ba dự án Supabase tách biệt, mỗi môi trường một dự án. Tài liệu này giải thích từng database dùng vào việc gì, ai được ghi, và schema đi từ database này sang database khác thế nào. Cách lấy khoá và chuỗi kết nối: [supabase.md](supabase.md). Dựng staging: `docs/staging.md` (SCRUM-17).

**Nguyên tắc:** chỉ **schema** (các tệp trong `apps/api/prisma/migrations`) đi qua cả ba database. **Dữ liệu không bao giờ được chép** từ database này sang database khác. Dữ liệu test sinh ra khi phát triển nằm lại ở dev, không lên production.

```
code → PR → main ──────────────► Dev         thử nghiệm tự do, cả nhóm ghi
                   │
                   ├── CI xanh ─► Staging     bản sao của production, dữ liệu mẫu HCMUS
                   │
                   └── duyệt ───► Production  dữ liệu thật của pilot
```

Bộ e2e trong CI không dùng database nào ở trên: mỗi lần chạy có một Postgres tạm, chạy xong thì bỏ (`docs/testing/e2e.md`).

## 1. Dev: `classail-dev`

**Tác dụng:** nơi cả nhóm viết code hằng ngày. API chạy trên máy từng người (`pnpm nx serve api`) nối vào đây.

**Lợi ích**

- **Thử thoải mái, không sợ hỏng gì:** chạy seed, tạo quiz, lớp, phiên live để test, xoá dữ liệu, thử migration mới trước khi mở PR.
- **Dữ liệu chung cho cả nhóm:** một người tạo lớp, người khác mở được ngay để tích hợp (ví dụ mô-đun live dùng quiz của mô-đun quiz).
- **Có Supabase Auth thật:** đăng nhập bằng các tài khoản seed để thử luồng frontend.
- **Hỏng thì làm lại được:** xoá sạch, chạy lại migration và seed là có môi trường mới, không ảnh hưởng ai ngoài nhóm.

**Quy tắc**

- Chỉ dữ liệu mẫu HCMUS (`@hcmus.edu.vn`, mã môn `CSC…`); không bao giờ có dữ liệu người dùng thật.
- Ai sắp chạy lệnh ghi lớn (migration, `db-seed`, xoá dữ liệu) thì báo nhóm trước. Agent AI phải hỏi người dùng trước (`AGENTS.md`).
- Migration của nhánh chưa merge chỉ thử trên Postgres trên máy (`npx supabase start` hoặc container như e2e), không chạy lên dev. Lỡ chạy thì báo nhóm.

## 2. Staging: `classail-staging`

**Tác dụng:** bản sao gần giống production nhất. Luôn chạy đúng code của `main`, do workflow `deploy-staging` tự deploy sau mỗi lần merge.

**Lợi ích**

- **Phát hiện lỗi chỉ có trên hạ tầng thật** trước khi người dùng gặp: thiếu biến môi trường, CORS, Socket.IO qua Render, kết nối pooler, email.
- **Migration được thử trên một database đã có dữ liệu** trước khi chạy lên production. Migration lỗi thì lỗi ở đây.
- **Đo hiệu năng đúng điều kiện** (SCRUM-54, NFR-01): máy chủ ở Singapore, gần người dùng Việt Nam như production. Database dev cũng ở Singapore (từ 21/11/2026), nhưng cả nhóm dùng chung và dữ liệu lộn xộn, nên số đo chính thức lấy trên staging.
- **Dữ liệu ổn định cho kiểm thử:** e2e trên hạ tầng thật, biên bản mất mạng và lệch giờ, buổi thử với giáo viên (SCRUM-58) không bị ai seed hay xoá giữa chừng.
- **Chỗ để thử khôi phục bản sao lưu** (SCRUM-56) mà không đụng tới dữ liệu thật.
- **Demo cho giảng viên hướng dẫn** bằng link cố định, luôn là bản mới nhất đã qua review.

**Quy tắc**

- Chỉ workflow `deploy-staging` được migrate. Seed chạy tay khi dựng lần đầu hoặc khi làm mới dữ liệu, báo nhóm trước.
- Dữ liệu là seed HCMUS và dữ liệu do người kiểm thử tạo.
- Không ai trỏ `apps/api/.env` trên máy cá nhân vào staging. Khoá của staging chỉ nằm trên Render và trong GitHub Environment `staging`.

## 3. Production: `classail-prod`

**Tác dụng:** dữ liệu thật của pilot: tài khoản giáo viên và sinh viên HCMUS, quiz, lớp, kết quả.

**Lợi ích**

- **Dữ liệu thật được bảo vệ riêng:** không lẫn dữ liệu test, báo cáo của giáo viên chính xác, không lộ tài khoản mẫu cho người dùng.
- **Giới hạn người truy cập:** chỉ người trực và người dự phòng có khoá và quyền vào dashboard, theo chính sách dữ liệu pilot (`docs/operations/data-policy.md` mục 5). Khoá không nằm trên máy các thành viên.
- **Sao lưu và khôi phục nghiêm túc** (NFR-06): đây là database duy nhất bắt buộc phải có bản sao lưu.
- **Chỉ nhận code đã chạy ổn trên staging:** lỗi phát hiện ở staging không bao giờ chạm tới người dùng.
- **Xoá dữ liệu đúng hạn sau pilot** theo chính sách, không ảnh hưởng dev hay staging.

**Quy tắc**

- Không seed. Migration chỉ chạy qua workflow `deploy-production` (có bước duyệt), sau khi bản đó đã chạy trên staging ([production.md](../production.md)).
- Mọi lần mở dữ liệu người dùng ghi vào bảng truy cập của chính sách dữ liệu.
- Không thử nghiệm, không tạo dữ liệu giả trên production.

## 4. So sánh nhanh

|                     | Dev                                 | Staging                                 | Production                                              |
| ------------------- | ----------------------------------- | --------------------------------------- | ------------------------------------------------------- |
| Ai ghi dữ liệu      | Cả nhóm                             | Workflow, người kiểm thử                | Người dùng thật                                         |
| Loại dữ liệu        | Test, lộn xộn                       | Seed HCMUS, ổn định                     | Thật                                                    |
| Migration chạy bằng | Tay (`pnpm nx run api:db-migrate`)  | Workflow `deploy-staging` sau khi merge | Quy trình deploy, có duyệt                              |
| Vùng                | Singapore (từ 21/11/2026)           | Singapore                               | Singapore                                               |
| Khoá nằm ở đâu      | `apps/api/.env` trên máy từng người | Render, GitHub Environment `staging`    | Render, GitHub Environment `production`; chỉ người trực |
| Xoá làm lại được    | Bất cứ lúc nào                      | Khi cần, báo nhóm trước                 | Không                                                   |
| Sao lưu             | Không cần                           | Dùng để thử khôi phục                   | Bắt buộc                                                |
| Có từ khi nào       | Đã có                               | Khi dựng staging (SCRUM-17)             | Trước pilot với dữ liệu thật                            |

## 5. Đưa một thay đổi schema đi qua ba database

1. Viết migration mới trong `apps/api/prisma/migrations` (không sửa migration đã áp), thử trên Postgres trên máy hoặc trên dev (báo nhóm trước).
2. Mở PR. CI chạy migration trên Postgres tạm và chạy e2e. PR có migration ghi cách rollback.
3. Merge vào `main`. Workflow `deploy-staging` chạy `prisma migrate deploy` lên staging trước khi deploy API.
4. Kiểm tra trên staging (health, các luồng chính).
5. Deploy production theo quy trình riêng của pilot (`docs/operations/runbook.md`), lúc đó migration mới chạy lên production.
6. Thành viên cập nhật dev bằng `pnpm nx run api:db-migrate`, hoặc chủ dự án chạy một lần cho cả nhóm.

## 6. Hạn mức gói Free và việc cần làm

- Gói Free của Supabase chỉ cho **2 dự án chạy cùng lúc**: dev và staging đã đủ hai. Khi tạo production, chọn một trong hai cách:
  - Nâng một dự án lên gói Pro (khoảng 25 USD/tháng). Gói này có thêm sao lưu hằng ngày, đúng thứ NFR-06 cần cho production.
  - Tạm dừng (pause) dev trong những ngày pilot, khi nhóm đã ngừng phát triển nhiều.
- Dự án dev hiện tại là một dự án Supabase có sẵn được dùng lại, tên hiển thị cũ không phải `classail-dev`. Đổi tên ở **Settings → General**; mã dự án và chuỗi kết nối giữ nguyên nên không ảnh hưởng `.env` của ai.
- Thứ tự tạo: staging ngay khi dựng staging (SCRUM-17); production trước pilot, cùng lúc chốt chính sách dữ liệu.
