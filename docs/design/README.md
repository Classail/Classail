# Thiết kế giao diện (Design)

Tài liệu phục vụ việc tái cấu trúc toàn bộ design của Aquora cho bản MVP.

| Tệp                                                          | Nội dung                                                                                                                                                                     |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [02-mvp-design-restructure.md](02-mvp-design-restructure.md) | Kế hoạch tái cấu trúc design: kiến trúc thông tin, bản đồ màn hình theo BRD, foundations, cấu trúc canvas, phân công.                                                        |
| [05-claude-design-v2.md](05-claude-design-v2.md)             | Bản dựng Design v2 trên Claude Design (canvas, 228 artboard chia 5 page theo vai trò, có link luồng): vị trí, token, quy tắc, việc nhóm cần kiểm tra.                        |
| [06-ai-screen-guide.md](06-ai-screen-guide.md)               | Hướng dẫn cho AI sinh màn hình mới vào `apps/web` đúng Design v2: ngữ cảnh cần đưa, prompt mẫu, khuôn một màn hình, chọn khung và thành phần, danh sách kiểm tra chống lệch. |

Frontend dựng từ canvas nằm ở [`apps/web`](../../apps/web/README.md) (dữ liệu mẫu, chưa có API); quy trình thêm màn hình mới ở `02` §10 và `DESIGN.md` §10.

Skill `frontend-design` (Anthropic, Apache-2.0) đã được vendor vào `.claude/skills/frontend-design/` để Claude Code trong repo này tự dùng khi làm UI. Foundations (bản nháp v0.2, phong cách Chibi) nằm ở [`DESIGN.md`](../../DESIGN.md) gốc repo.
