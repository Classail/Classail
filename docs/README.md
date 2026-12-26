# Tài liệu dự án Classail (IAP)

Toàn bộ tài liệu được build thành site tại **https://docs.classail.live/** (`apps/docs`, xem [ADR-0004](adr/0004-docs-site-github-pages.md)). Site **công khai**: không ghi secret, mật khẩu hay dữ liệu thật vào các file ở đây.

- `onboarding.md` — **Đọc đầu tiên:** hiện trạng dự án, cài đặt, quy trình làm một task, bảng cần gì thì đọc gì.
- `brd/` — Đặc tả yêu cầu nghiệp vụ (BRD). Bản hiện tại: `IAP_BRD_MVP_v1.0.md` cho bản phát hành v1.0 và công cụ lớp học, phòng thi của v1.1 (mục 7.7), đã chốt Q01–Q13 (v0.3 đến v0.9 giữ lại để đối chiếu). `q01-q13-decision-review.md`: bảng chốt các lựa chọn Q01–Q13 với chủ sản phẩm.
- `srs/` — Đặc tả yêu cầu phần mềm theo từng lát cắt (chưa viết).
- `features/` — Danh mục tính năng, truy ngược về mã BRD.
- `architecture/` — Tổng quan kiến trúc; lượt rà soát kiến trúc và realtime 25/12/2026 (`review-realtime-2026-12-25.md`).
- `patterns/` — Design pattern và quy ước code.
- `adr/` — Architecture Decision Records: mỗi quyết định kỹ thuật có đánh đổi quan trọng ghi một file `NNNN-tieu-de.md`. Hiện có `0001-stack-do-an.md` (NestJS làm framework chính, Next.js, Nx), `0002-kien-truc-backend.md` (kiến trúc NestJS, Next.js và design pattern), `0003-realtime-live.md` (Socket.IO chỉ báo hiệu, REST trả dữ liệu) và `0004-docs-site-github-pages.md` (site tài liệu Astro Starlight trên GitHub Pages), đều đã chốt.
- `design/` — Kế hoạch tái cấu trúc design cho MVP, bản dựng Design v2 trên canvas Claude Design, cách frontend `apps/web` dựng từ canvas và hướng dẫn AI sinh màn hình mới, quy trình thêm màn hình mới, kịch bản review Design v2. Foundations: `DESIGN.md` ở gốc repo.
- `testing/` — Kiểm thử và nghiệm thu: bộ e2e của API chạy trong CI và bảng đối chiếu AC (`e2e.md`), biên bản thủ công mất mạng và lệch đồng hồ (`network-and-clock.md`), kịch bản buổi thử với giáo viên và người học, cách tính KPI-04 đến KPI-06 (`user-trial.md`), đo độ chính xác nhận dạng và chấm AI (`do-chinh-xac-nhan-dang.md`), lượt soát nghiệp vụ toàn bộ mã nguồn 21/11/2026 (`soat-nghiep-vu-2026-11-21.md`).
- `operations/` — Vận hành staging và pilot: sổ tay vận hành (`runbook.md`), chính sách dữ liệu cho pilot (`data-policy.md`, bản nháp chờ duyệt).
- `git-workflow.md` — Quy ước nhánh, commit, PR (người và AI agent); `github-setup.md` — cấu hình GitHub để chỉ owner merge vào `main`.
- `agents.md` — Cấu hình agent AI: quy tắc ở `AGENTS.md`, skill ở `.agents/skills/` dùng chung cho Claude Code, Codex, Cursor, Antigravity; muốn thêm gì thì sửa ở đâu.
- `bug-workflow.md` — Quy trình xử lý lỗi: phát hiện, ghi Bug trên Jira, phân loại, sửa theo nhánh và PR có key, kiểm chứng; cách nối Jira với GitHub (GitHub for Jira, rule tự động, CI báo Bug khi `main` đỏ).
- `docker.md` — Chạy dự án bằng Docker Compose (môi trường chung cho cả nhóm), Dev Container cho VS Code, cách dọn và xử lý lỗi.
- `confluence.md` — Bản đọc trên Confluence: workflow chép tài liệu và mô hình dữ liệu sang Confluence sau mỗi lần merge; sửa ở repo, không sửa trên Confluence.
- `staging.md` — Môi trường staging (API trên Render, web trên Vercel, Supabase riêng): dựng lần đầu, deploy tự động, quay lại bản ổn định.
- `production.md` — Môi trường production cho dữ liệu thật: dựng lần đầu, phát hành bằng tag có bước duyệt, quay lại bản ổn định.
- `backend/` — Quy ước REST và danh sách endpoint (`rest-api.md`), hướng dẫn kết nối Supabase (`supabase.md`), ba database dev, staging, production (`databases.md`). Cách viết code backend: `apps/api/README.md`.

Thêm trang mới: tạo file `.md` trong thư mục tương ứng (dòng `# Tiêu đề` đầu tiên thành tiêu đề trang; `README.md` thành trang mở đầu của mục). File lẻ ở gốc `docs/` phải khai báo trong `ROUTES` của `apps/docs/scripts/sync-docs.mjs` và thêm vào một mục trong `sidebar` của `apps/docs/astro.config.mjs` (site chia tám mục, mỗi mục một sidebar riêng; thư mục con đã gắn với mục của nó nên tự hiện). Xem trước: `pnpm nx dev @classail/docs`.
