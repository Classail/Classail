# Tài liệu dự án Aquora (IAP)

- `brd/` — Đặc tả yêu cầu nghiệp vụ (BRD). Bản hiện tại: `IAP_BRD_MVP_v0.5.md` (v0.3, v0.4 giữ lại để đối chiếu).
- `adr/` — Architecture Decision Records: mỗi quyết định kỹ thuật có đánh đổi quan trọng ghi một file `NNNN-tieu-de.md`. Hiện có `0001-stack-do-an.md` (NestJS làm framework chính, Next.js, Nx), `0002-kien-truc-backend.md` (kiến trúc NestJS, Next.js và design pattern) và `0003-realtime-live.md` (Socket.IO chỉ báo hiệu, REST trả dữ liệu), đều đã chốt.
- `design/` — Kế hoạch tái cấu trúc design cho MVP, bản dựng Design v2 trên canvas Claude Design, cách frontend `apps/web` dựng từ canvas và hướng dẫn AI sinh màn hình mới. Foundations: `DESIGN.md` ở gốc repo.
- `git-workflow.md` — Quy ước nhánh, commit, PR (người và AI agent); `github-setup.md` — cấu hình GitHub để chỉ owner merge vào `main`.
- `bug-workflow.md` — Quy trình xử lý lỗi: phát hiện, ghi Bug trên Jira, phân loại, sửa theo nhánh và PR có key, kiểm chứng; cách nối Jira với GitHub (GitHub for Jira, rule tự động, CI báo Bug khi `main` đỏ).
- `docker.md` — Chạy dự án bằng Docker Compose (môi trường chung cho cả nhóm), Dev Container cho VS Code, cách dọn và xử lý lỗi.
- `backend/` — Quy ước REST và danh sách endpoint (`rest-api.md`), hướng dẫn kết nối Supabase (`supabase.md`). Cách viết code backend: `apps/api/README.md`.
