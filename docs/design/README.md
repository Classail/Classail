# Thiết kế giao diện (Design)

Tài liệu phục vụ việc tái cấu trúc toàn bộ design của Classail cho bản MVP.

| Tệp                                                          | Nội dung                                                                                                                                                                     |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [02-mvp-design-restructure.md](02-mvp-design-restructure.md) | Kế hoạch tái cấu trúc design: kiến trúc thông tin, bản đồ màn hình theo BRD, foundations, cấu trúc canvas, phân công.                                                        |
| [05-claude-design-v2.md](05-claude-design-v2.md)             | Bản dựng Design v2 trên Claude Design (canvas, 228 artboard chia 5 page theo vai trò, có link luồng): vị trí, token, quy tắc, việc nhóm cần kiểm tra.                        |
| [06-ai-screen-guide.md](06-ai-screen-guide.md)               | Hướng dẫn cho AI sinh màn hình mới vào `apps/web` đúng Design v2: ngữ cảnh cần đưa, prompt mẫu, khuôn một màn hình, chọn khung và thành phần, danh sách kiểm tra chống lệch. |
| [07-design-v2-review.md](07-design-v2-review.md)             | Kịch bản buổi review và chốt Design v2 cùng `DESIGN.md` với chủ sản phẩm: chuẩn bị, việc cần xem, biên bản chốt.                                                             |

Bản xem chỉ đọc các màn Web và Mobile của canvas: https://design.classail.live/ (repo [`Classail/classail-design`](https://github.com/Classail/classail-design), xuất lại mỗi lần chốt design).

Frontend dựng từ canvas nằm ở [`apps/web`](../../apps/web/README.md), gọi API thật từ 15/11/2026. Thêm màn hình mới theo quy trình ở mục dưới.

Skill `frontend-design` (Anthropic, Apache-2.0) đã được vendor vào `.agents/skills/frontend-design/` để agent trong repo này tự dùng khi làm UI (Claude Code đọc qua link ở `.claude/skills/`). Foundations (v3.0 "Biển", đã chốt 30/11/2026) nằm ở [`DESIGN.md`](../../DESIGN.md) gốc repo.

## Thêm một màn hình mới

Áp dụng khi cần một màn hình chưa có trong bản đồ `02` §4. Mục tiêu: canvas, `DESIGN.md`, tài liệu và code khớp nhau. Mọi thay đổi design đi theo thứ tự: canvas → `DESIGN.md` → code.

1. **Đặt mã màn hình.** Lấy số tiếp theo trong nhóm và thêm một dòng vào bảng của nhóm đó ở `02` §4: mã, tên, nội dung chính, căn cứ BR/RB, trạng thái bắt buộc (R rỗng, L đang tải, E lỗi, O mất kết nối, K đã khoá, D không có quyền).

   | Tiền tố | Nhóm                              | Mục ở `02` |
   | ------- | --------------------------------- | ---------- |
   | `C`     | Dùng chung (vào, đăng nhập, lỗi)  | §4.1       |
   | `N`     | Thông báo                         | §4.1       |
   | `E`     | Email hệ thống                    | §4.1       |
   | `T`     | Giáo viên                         | §4.2       |
   | `S`     | Người học có tài khoản            | §4.3       |
   | `A`     | Quản trị tổ chức                  | §4.3b      |
   | `I`     | Lời mời, kích hoạt tài khoản      | §4.3b      |
   | `G`     | Khách tham gia live (cả live lớp) | §4.4       |

   Màn hình phải nằm trong phạm vi BRD §5.1. Tính năng ngoài phạm vi thì hỏi chủ sản phẩm trước.

2. **Sinh màn hình bằng gói hướng dẫn AI** ([06-ai-screen-guide.md](06-ai-screen-guide.md)): đưa ngữ cảnh theo §1, dùng prompt mẫu ở §2, đăng ký route theo §6.
3. **Tự kiểm tra:** đủ trạng thái theo `06` §5; đạt danh sách chống lệch ở `06` §7 ở 360px và 1280px (Teacher từ 1024px); `pnpm nx run-many -t typecheck lint build -p @classail/web` qua.
4. **Thêm artboard lên canvas** (nhờ Claude Design) nếu màn hình dùng lâu dài hoặc đáng làm mẫu:
   - Mỗi trạng thái ở bước 1 một artboard, tên `<mã> <Tên> / <trạng thái>`; bản desktop của màn mobile thêm hậu tố "desktop".
   - Đặt vào page theo vai trò (`05`, bảng page) và hàng cùng nhóm; nối link từ nút chính nếu màn hình nằm trong một luồng.
5. **Cập nhật số liệu** trong cùng PR. Có hai loại số, sửa đúng loại:
   - **Số mã màn hình** (luôn đổi khi thêm mã): `02` §4 dòng "Tổng" cuối §4.4 (số màn hình, số mã); `02` §10 số màn hình của `apps/web` trong bảng phân công.
   - **Số trên canvas** (chỉ đổi khi làm bước 4): `05` dòng 11 (tổng artboard, số màn hình có artboard), số artboard của page trong bảng page, dòng của nhóm trong bảng "Màn hình và trạng thái đã có artboard"; `DESIGN.md` dòng 3; bảng tệp ở đầu trang này.

   Không làm bước 4 thì ghi "chưa có artboard" ở dòng của mã trong `02` §4 và để nguyên số trên canvas. Kiểm tra nhanh: `grep -rn "228\|43 màn\|44 màn\|48 mã" DESIGN.md docs/design` (thay bằng bộ số hiện tại): số mã ở `02` khớp nhau, số canvas ở `05`, `DESIGN.md`, `README.md` khớp nhau.

6. **Mở PR** theo `docs/git-workflow.md`: ảnh chụp 360px và 1280px, link artboard, mã BR/RB. Người review là chủ sản phẩm hoặc người phụ trách design, chấm theo định nghĩa hoàn thành ở `02` §9 và danh sách `06` §7.
7. **Cần endpoint mới:** mở task API theo epic tương ứng và cập nhật hợp đồng (`libs/shared/contracts`, `docs/backend/rest-api.md`) trước khi nối API.

### Lần thử quy trình

Quy trình được coi là dùng được khi một người chưa làm design thêm thử một màn hình theo đúng các bước trên và tài liệu khớp số liệu sau PR. Ghi mỗi lần thử một dòng:

| Ngày       | Người thử                                          | Màn hình thêm thử (mã, tên)       | PR                                                   | Bước bị vướng                                                                                                                                                                                                                                                            | Tài liệu khớp số liệu sau PR (có/không, chỗ lệch)                                           | Sửa quy trình                                                                                                    |
| ---------- | -------------------------------------------------- | --------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 10/11/2026 | Claude Code (agent AI, theo yêu cầu của chủ dự án) | T-13 Chi tiết người học trong lớp | Nhánh `docs/SCRUM-1-SCRUM-73-SCRUM-98-chot-tai-lieu` | Bước 5: quy trình bắt cập nhật số artboard và số màn hình ở mọi nơi, nhưng bỏ qua bước 4 (không thêm artboard) thì không rõ số nào đổi. Bước 3: typecheck của web cần `libs/shared/contracts/dist` mà target không khai báo, nên bản checkout mới (và CI) báo lỗi TS6305 | Có: `02` §4 và §10 lên 44 màn hình, 48 mã; số canvas (228 artboard, 43 màn hình) giữ nguyên | Bước 5 tách "số mã màn hình" và "số trên canvas"; typecheck của `@classail/web` thêm `dependsOn: ["^typecheck"]` |
