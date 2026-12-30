# Tài liệu dự án Classail (IAP)

Toàn bộ tài liệu được build thành site tại **https://docs.classail.live/** (`apps/docs`, xem [ADR-0004](adr/0004-docs-site-github-pages.md)). Site **công khai**: không ghi secret, mật khẩu hay dữ liệu thật vào các file ở đây.

- `onboarding.md` — **Đọc đầu tiên:** hiện trạng dự án, cài đặt, quy trình làm một task, bảng cần gì thì đọc gì.
- `brd/` — Đặc tả yêu cầu nghiệp vụ (BRD). Bản hiện tại: `IAP_BRD_MVP_v1.0.md` cho bản phát hành v1.0 và công cụ lớp học, phòng thi của v1.1 (mục 7.7), đã chốt Q01–Q13 (v0.3 đến v0.9 giữ lại để đối chiếu). `q01-q13-decision-review.md`: bảng chốt các lựa chọn Q01–Q13 với chủ sản phẩm.
- `plan/` — Kế hoạch Sprint 3, Sprint 4 và các việc chủ dự án cần quyết.
- `research/` — Nghiên cứu trước khi làm: tính năng Sprint 3, 4 (`tinh-nang-sprint-3-4.md`), LTI và Moodle (`lti-moodle.md`).
- `srs/` — Mẫu đặc tả yêu cầu phần mềm. Nhóm chưa viết SRS riêng; hành vi chi tiết nằm ở BRD, `backend/rest-api.md` và JSDoc "Quy tắc".
- `features/` — Danh mục tính năng, truy ngược về mã BRD.
- `architecture/` — Tổng quan kiến trúc (`README.md`), bản đồ 20 mô-đun của API và màn dùng chúng (`ban-do-mo-dun.md`), lượt rà soát realtime 25/12/2026.
- `patterns/` — Design pattern và quy ước code.
- `adr/` — Quyết định kỹ thuật có đánh đổi, mỗi quyết định một tệp. `README.md` có bảng cả 18 ADR và tình trạng trong code.
- `design/` — Cách làm giao diện: quy trình thêm một màn (`README.md`), danh mục component (`components.md`), nhật ký quyết định, hướng dẫn cho AI. Token và quy tắc: `DESIGN.md` ở gốc repo.
- `testing/` — Kiểm thử và nghiệm thu: bộ e2e của API chạy trong CI và bảng đối chiếu AC (`e2e.md`), biên bản thủ công mất mạng và lệch đồng hồ (`network-and-clock.md`), kịch bản buổi thử với giáo viên và người học, cách tính KPI-04 đến KPI-06 (`user-trial.md`), đo độ chính xác nhận dạng và chấm AI (`do-chinh-xac-nhan-dang.md`), lượt soát nghiệp vụ toàn bộ mã nguồn 21/11/2026 (`soat-nghiep-vu-2026-11-21.md`).
- `operations/` — Vận hành staging và pilot: sổ tay vận hành (`runbook.md`), chính sách dữ liệu cho pilot (`data-policy.md`, bản nháp chờ duyệt).
- `git-workflow.md` — Quy ước nhánh, commit, PR (người và AI agent); `github-setup.md` — cấu hình GitHub để chỉ owner merge vào `main`.
- `agents.md` — Cấu hình agent AI: quy tắc ở `AGENTS.md`, skill ở `.agents/skills/` dùng chung cho Claude Code, Codex, Cursor, Antigravity; muốn thêm gì thì sửa ở đâu.
- `bug-workflow.md` — Quy trình xử lý lỗi: phát hiện, ghi Bug trên Jira, phân loại, sửa theo nhánh và PR có key, kiểm chứng; cách nối Jira với GitHub (GitHub for Jira, rule tự động, CI báo Bug khi `main` đỏ).
- `docker.md` — Chạy dự án bằng Docker Compose (môi trường chung cho cả nhóm), Dev Container cho VS Code, cách dọn và xử lý lỗi.
- `confluence.md` — Bản đọc trên Confluence: workflow chép tài liệu và mô hình dữ liệu sang Confluence sau mỗi lần merge; sửa ở repo, không sửa trên Confluence.
- `staging.md` — Môi trường staging (API trên Render, web trên Vercel, Supabase riêng): dựng lần đầu, deploy tự động, quay lại bản ổn định.
- `production.md` — Môi trường production cho dữ liệu thật: dựng lần đầu, phát hành bằng tag có bước duyệt, quay lại bản ổn định.
- `backend/` — Endpoint và quy ước REST (`rest-api.md`), Supabase, ba database; một tệp riêng cho mỗi phần lớn: Nhóm, hạn nộp và ảnh câu hỏi (chưa có API), LTI, kiểm tra giấy, tự luận, phòng thi, trò chơi. Cách viết code: `apps/api/README.md`.

Thêm trang mới: tạo file `.md` trong thư mục tương ứng (dòng `# Tiêu đề` đầu tiên thành tiêu đề trang; `README.md` thành trang mở đầu của mục). File lẻ ở gốc `docs/` phải khai báo trong `ROUTES` của `apps/docs/scripts/sync-docs.mjs` và thêm vào một mục trong `sidebar` của `apps/docs/astro.config.mjs` (site chia tám mục, mỗi mục một sidebar riêng; thư mục con đã gắn với mục của nó nên tự hiện). Xem trước: `pnpm nx dev @classail/docs`.
