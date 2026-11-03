# Khảo sát skill AI cho design FE và Figma

Ngày khảo sát: 03/11/2026. Mục tiêu: chọn bộ công cụ để tái cấu trúc toàn bộ design của Aquora (IAP) cho bản MVP, dùng được bởi cả người thiết kế lẫn người code trong nhóm.

## 1. Kết luận nhanh

Bộ công cụ đề xuất (theo thứ tự ưu tiên):

| #   | Công cụ                                                          | Vai trò trong quy trình                                                                                           | Trạng thái trong repo                              |
| --- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1   | **Figma plugin chính thức cho Claude Code** (bộ skill `figma-*`) | Dựng token/component library có variant và màn hình trực tiếp trong Figma, design-to-code.                        | Đã cài; cần đăng nhập qua `/mcp` (xem §5).         |
| 2   | **`frontend-design`** (Anthropic, chính thức)                    | Định hướng thẩm mỹ, chống "AI slop", quy trình plan → review → build → critique khi code UI.                      | Đã vendor vào `.claude/skills/frontend-design/`.   |
| 3   | **`ui-ux-pro-max`** (nextlevelbuilder)                           | Sinh design system (palette, font pairing, style) có lý do; 119 quy tắc UX; hướng dẫn theo stack.                 | Cài qua CLI theo máy (xem §4).                     |
| 4   | **`web-design-guidelines`** (Vercel)                             | Audit code UI theo hơn 100 quy tắc accessibility/UX; bám sát NFR-05 của BRD.                                      | Cài qua `npx skills add` (xem §4).                 |
| 5   | **DESIGN.md** (chuẩn do Google Stitch khởi xướng)                | Một file ở gốc repo mô tả design system để mọi agent (Claude, Cursor, Codex) sinh UI nhất quán.                   | Sẽ tạo ở bước 1 của quy trình (§3).                |
| 6   | `impeccable` (pbakaus)                                           | Pass cuối: `/impeccable critique`, `audit`, `harden`, `onboard` (empty state), `document` (sinh DESIGN.md).       | Tùy chọn, cài qua `npx impeccable install` (§4.6). |
| 7   | Bridge `figma-ui-mcp` (TranHoaiHung)                             | Đọc/ghi Figma không cần seat Dev Mode; đã dùng để audit file DEMO. Có `setupDesignTokens`, component, screenshot. | Đang kết nối trong phiên này (§4.8).               |

Cập nhật 03/11/2026 (phiên trên máy, Claude desktop): đã **kết nối được Figma** qua bridge `figma-ui-mcp` (§4.8) và đọc toàn bộ file DEMO; kết quả đối chiếu ở tài liệu 03. Plugin Figma chính thức (`figma@claude-plugins-official`) vẫn cần đăng nhập qua `/mcp` trước khi dùng bộ skill `figma-*`.

Hai ràng buộc quan trọng khi khảo sát:

- Có **hai đường ghi vào Figma** với vai trò khác nhau: bridge `figma-ui-mcp` (nhanh, không cần seat Dev Mode, API riêng) và plugin chính thức (Plugin API đầy đủ, có skill `figma-generate-library`, `figma-generate-design`). Nhóm nên chọn một đường cho foundations để tránh hai kiểu token khác nhau trong cùng file; khuyến nghị ở §3 bước 2.
- Phần lớn skill bên thứ ba chỉ là file `SKILL.md` + dữ liệu; giá trị nằm ở quy trình chúng ép agent tuân theo, không phải "phép màu". Nhóm vẫn phải chốt brief và review.

## 2. Tiêu chí đánh giá

1. Có giúp **tái cấu trúc** (không chỉ trang trí): kiến trúc thông tin, token, component, trạng thái màn hình.
2. Làm việc được **hai chiều với Figma**: đọc design hiện có và ghi design mới vào Figma.
3. Phù hợp **app nghiệp vụ nhiều trạng thái** (live/timer/leaderboard, bài tự làm, báo cáo), không chỉ landing page.
4. Đáp ứng **NFR-05** của BRD: dùng được ở bề ngang 360px, điều khiển chính có nhãn và dùng bàn phím, lỗi không chỉ thể hiện bằng màu.
5. Giấy phép rõ ràng, còn được bảo trì (commit trong vòng 1 tháng), cài được cho cả nhóm.

## 3. Quy trình đề xuất để tái cấu trúc design

Quy trình chạy theo lát cắt (slice) giống thứ tự build ở BRD §13.2, nhưng bắt đầu bằng foundations.

### Bước 0. Chuẩn bị môi trường (1 lần)

- Kết nối Figma theo §5. Cần tài khoản Figma có Dev Mode hoặc Full seat để dùng MCP không bị giới hạn.
- Cài `ui-ux-pro-max` và `web-design-guidelines` trên máy mỗi thành viên (§4). `frontend-design` đã có sẵn trong repo.
- Tạo file Figma mới cho design v2 (skill `figma-create-new-file`), giữ file cũ làm tham chiếu.

### Bước 1. Chốt brief và DESIGN.md

1. Dùng `ui-ux-pro-max` với chế độ `--design-system` cho brief "nền tảng quiz giáo dục, giáo viên + người học, live classroom + bài tự làm, mobile-first cho người học" để lấy 2–3 phương án palette, font pairing, style kèm lý do.
2. Dùng `frontend-design` để review phương án: loại các "default" dễ nhận ra là AI sinh (card bo tròn đồng loạt, eyebrow viết hoa, gradient trang trí...).
3. Ghi kết quả vào `DESIGN.md` ở gốc repo: màu theo vai trò (không phải hex rải rác), thang chữ, khoảng cách, bán kính, nguyên tắc chuyển động, giọng văn. Đây là nguồn sự thật cho cả Figma lẫn code.

### Bước 2. Foundations trong Figma

Dùng `figma-use` + `figma-generate-library` để tạo trong file Figma mới:

- Variable collections: primitive → semantic (màu, spacing, radius, typography), có scope và code syntax `var(--...)` trùng tên với CSS.
- Text styles và effect styles.
- Component cốt lõi có variant: Button, Input, Choice (4 lựa chọn A/B/C/D), Timer, PIN display, Status badge (DRAFT/PUBLISHED, WAITING/RUNNING/ENDED, OPEN/CLOSED, NOT_STARTED/IN_PROGRESS/SUBMITTED/AUTO_CLOSED), Question card, Leaderboard row, Empty/Error state.

Skill này ép thứ tự "foundations trước component", bắt buộc bind variable và scope, nên tránh được tình trạng hex rải rác.

### Bước 3. Dựng màn hình theo luồng

Với từng luồng ở tài liệu 02 (Chuẩn bị quiz → Live → Bài tự làm → Lớp → Báo cáo):

- Dùng `figma-generate-design` để lắp màn hình từ component đã có. Nếu màn hình chưa có code, viết HTML tự chứa rồi dùng `html_to_figma` (skill tự chọn đường này khi không có UI chạy sẵn).
- Mỗi màn hình phải có đủ trạng thái: rỗng, đang tải, lỗi, mất kết nối, đã khóa (hết giờ/đã đóng).
- Review bằng `get_screenshot` ở 360px và desktop.

### Bước 4. Từ Figma sang code

- Khi FE bắt đầu, dùng `figma-design-to-code` (bắt buộc trước `get_design_context`) để lấy context từng frame, giữ token trùng tên với `DESIGN.md`.
- Trước khi mở PR, chạy `web-design-guidelines` ("review my UI" trên file vừa sửa) và, nếu có cài, `impeccable` `/audit`.

### Bước 5. Vòng lặp review

- Mỗi PR UI đính kèm link frame Figma và ảnh chụp 360px.
- Design thay đổi thì sửa ở Figma trước, cập nhật `DESIGN.md`, rồi mới sửa code. Tránh drift giữa Figma, DESIGN.md và code (rủi ro được cộng đồng DESIGN.md nêu nhiều nhất).

## 4. Chi tiết từng skill

### 4.1 Figma plugin chính thức cho Claude Code (bộ `figma-*`)

Nguồn: plugin `figma` trong marketplace chính thức của Claude Code (`claude plugin install figma@claude-plugins-official`); Figma cũng mô tả các skill này là beta. Các skill liên quan nhất:

| Skill                    | Dùng khi                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `figma-use`              | Tiền đề bắt buộc cho mọi lệnh `use_figma` (chạy JS Plugin API trong file Figma). Có quy tắc màu 0–1, load font, auto-layout, page.                                 |
| `figma-generate-library` | Dựng/cập nhật design system từ code: variable, mode sáng/tối, text/effect style, component có variant và binding.                                                  |
| `figma-generate-design`  | Lắp màn hình/modal/panel từ component đã có; có đường `html_to_figma` cho HTML tự chứa; chạy song song `generate_figma_design` để chụp UI web đang chạy vào Figma. |
| `figma-design-to-code`   | Bắt buộc trước `get_design_context`; hướng dẫn hiện thực frame Figma thành code đúng token.                                                                        |
| `figma-create-new-file`  | Tạo file Figma Design/FigJam/Slides mới.                                                                                                                           |
| `figma-generate-diagram` | Vẽ flowchart/state/sequence/ERD trong FigJam từ Mermaid; hợp để vẽ vòng đời phiên live và lượt làm.                                                                |
| `figma-spec`             | Viết/sửa PRD, brief trong Figma spec.                                                                                                                              |
| `generate-project-plan`  | Sinh bảng kế hoạch dự án FigJam từ PRD + codebase.                                                                                                                 |

Tool MCP đi kèm: `get_design_context`, `get_screenshot`, `get_metadata`, `get_variable_defs`, `get_code_connect_map`, `use_figma`, `generate_figma_design` (code → canvas, chỉ Claude Code, cần remote MCP `https://mcp.figma.com/mcp`).

Nhận xét: đây là lựa chọn duy nhất ghi được **hai chiều** vào Figma bằng Plugin API thật (component instance, variable binding), không chỉ ảnh chụp. Nhược điểm: sinh một màn hình có thể mất gần 10 phút; cần seat Figma phù hợp; `generate_figma_design` từng không xuất hiện ở Claude Code trong giai đoạn 02–04/2026 và cần cấu hình đúng remote URL.

### 4.2 `frontend-design` (Anthropic)

- Nguồn: `anthropics/skills` → `skills/frontend-design`, Apache-2.0, cập nhật 28/10/2026. Bản sao đã vendor trong repo.
- Nội dung: quy trình hai pha (lập token system ngắn gọn → review chống "default" → mới code → tự critique); danh sách cụ thể các dấu hiệu AI sinh cần tránh; quy tắc typography (một đến hai họ chữ, dòng dưới 80 ký tự); nguyên tắc viết copy từ góc nhìn người dùng, nút nói đúng hành động ("Xuất bản" → toast "Đã xuất bản").
- Phù hợp Aquora: giúp màn hình giáo viên/người học không trở thành "SaaS card kit" vô danh; phần viết copy rất hợp với yêu cầu BRD về nhãn và trạng thái rõ ràng.
- Hạn chế: không có dữ liệu tra cứu; là hướng dẫn tư duy, cần kết hợp 4.3 để có palette/font cụ thể.

### 4.3 `ui-ux-pro-max` (nextlevelbuilder)

- Nguồn: `nextlevelbuilder/ui-ux-pro-max-skill`, MIT, v2.15.0, commit gần nhất 02/11/2026. Có README tiếng Việt.
- Nội dung: 79 style UI, 192 palette theo sản phẩm, 74 cặp font, 119 quy tắc UX có ưu tiên (accessibility và touch là CRITICAL), 25 loại chart, hướng dẫn cho 22 stack (React/Next/shadcn, Vue, Angular, HTML+Tailwind...). Script `search.py` chạy local bằng Python 3, không cần mạng.
- Lệnh hữu ích:

```bash
python3 .claude/skills/ui-ux-pro-max/scripts/search.py "education quiz platform teacher learner live classroom" --design-system --persist -p "Aquora"
python3 .claude/skills/ui-ux-pro-max/scripts/search.py "error summary validation" --domain ux
python3 .claude/skills/ui-ux-pro-max/scripts/search.py "live timer countdown lock" --stack react
```

- Mô hình Master + Overrides: `design-system/aquora/MASTER.md` và `design-system/aquora/pages/<page>.md`. Nhóm có thể dùng MASTER.md làm bản nháp cho `DESIGN.md`.
- Hạn chế: repo nặng (~30 MB, nhiều skill phụ như logo, banner, slides không cần); nên cài bằng CLI theo máy thay vì commit vào repo. Kết quả tìm kiếm là gợi ý, cần người duyệt.

### 4.4 `web-design-guidelines` (Vercel)

- Nguồn: `vercel-labs/agent-skills` → `skills/web-design-guidelines`, cập nhật 27/10/2026. Repo chưa thấy file LICENSE ở gốc nên không vendor; cài bằng `npx skills add`.
- Nội dung: skill rất nhỏ, khi chạy sẽ tải bộ quy tắc mới nhất từ `raw.githubusercontent.com/vercel-labs/web-interface-guidelines` rồi chấm file UI, in kết quả dạng `file:line`.
- Phù hợp Aquora: kiểm tra nhanh NFR-05 (focus, nhãn, bàn phím, không chỉ dùng màu) trước khi merge.
- Hạn chế: cần mạng tới `raw.githubusercontent.com`; chỉ audit, không sinh design.

### 4.5 DESIGN.md và `awesome-design-md`

- DESIGN.md là file Markdown ở gốc repo mô tả design system cho agent, do Google Stitch khởi xướng và được cộng đồng chuẩn hóa. `VoltAgent/awesome-design-md` tập hợp hơn 50 DESIGN.md trích từ sản phẩm thật (Stripe, Linear, Vercel...) để tham khảo cấu trúc.
- Với Aquora: viết DESIGN.md riêng (không chép của thương hiệu khác, phù hợp CON-04 của BRD về không sao chép giao diện sản phẩm tham khảo).

### 4.6 Tùy chọn: `impeccable`, `taste-skill`, `audit-ui`, `figma-suite`

Đã đọc trực tiếp README của ba repo đầu (03/11/2026):

- `impeccable` (pbakaus, Apache-2.0, hơn 2.600 commit): gọi dạng `/impeccable <lệnh> <đích>`. Nhóm lệnh: _Steer_ (`bolder`, `quieter`, `distill`, `colorize`, `typeset`, `layout`, `animate`, `delight`), _Review_ (`critique` chấm điểm UX, `audit` accessibility/performance/theming/responsive), _Finish_ (`polish`, `harden` lỗi/i18n/overflow, `clarify` copy, `adapt` thiết bị, `onboard` empty state & first-run), _Plan_ (`shape`, `init` viết `PRODUCT.md`, `document` viết `DESIGN.md`, `extract` gom pattern vào design system). Kèm bộ dò "slop" 62 quy tắc chạy offline. README nói rõ mạnh nhất trên giao diện đã có và có màn hình app. Cài: `npx impeccable install` ở gốc repo rồi `/impeccable init`; hoặc `/plugin marketplace add pbakaus/impeccable`. Phù hợp Aquora cho pass cuối từng lát cắt và để `harden`/`onboard` các trạng thái rỗng/lỗi.
- `taste-skill` (Leonxlnx, MIT): từ v2.1 có đường riêng cho dashboard/app (`inspect.mjs --app`), tự kiểm tra trong trình duyệt ở 3 bề ngang; mỗi lần build 30–45 phút và "vài trăm nghìn token", cần Node 22 + Chrome. Vẫn thiên về landing và ảnh từ kho mở; với Aquora chỉ cân nhắc cho trang vào (C-01) nếu muốn, không dùng cho luồng nghiệp vụ.
- `awesome-design-md` (VoltAgent, MIT, 84 ví dụ): cấu trúc DESIGN.md chuẩn 9 mục: Visual Theme & Atmosphere · Color Palette & Roles · Typography Rules · Component Stylings · Layout Principles · Depth & Elevation · Do's and Don'ts · Responsive Behavior · Agent Prompt Guide. `DESIGN.md` nháp của Aquora đi theo khung này (gộp Component vào tài liệu 02 §7).
- `audit-ui` (mblode, `npx -y skills add mblode/agent-skills --skill audit-ui`): pass QA có hệ thống, thay thế được cho `impeccable audit` nếu không muốn cài cả bộ.
- `figma-suite` (robukh): bộ skill cộng đồng quét library Figma để sinh quy tắc dự án, có `build-library` và `sync --to-figma`; chạy trên MCP chính thức. Chưa đọc trực tiếp; chỉ cân nhắc khi đã có file v2 ổn định.

### 4.8 Bridge `figma-ui-mcp` (đang kết nối trong phiên này)

- Nguồn: `figma-ui-mcp` (TranHoaiHung; có bản fork tiếng Việt kiettt8-product cùng tên tool), dự án độc lập, không thuộc Figma hay Anthropic. Cài: `claude mcp add --scope user figma-ui-mcp -- npx figma-ui-mcp`, rồi import `plugin.zip` vào **Figma Desktop** (Plugins → Development → Import plugin from manifest) và chạy plugin; bridge mở HTTP ở `localhost:38451`, không cần API key hay seat Dev Mode.
- Tool: `figma_status` (kiểm tra kết nối, tên file, trang hiện tại), `figma_read` (get_page_nodes, get_design, scan_design, get_variables, get_styles, get_local_components, screenshot, export…), `figma_write` (JS trong sandbox riêng: `setupDesignTokens`, `applyVariable`, `createComponent`, `instantiate`, `loadIcon`, batch), `figma_docs` (quy tắc bắt buộc đọc trước khi ghi), `figma_rules` (sinh rule sheet từ file).
- Điểm mạnh: đọc được ngay mọi trang, chụp màn hình trả thẳng về Claude, ép token-first/component-first (cấm hex cứng, cấm emoji làm icon). Đã dùng để audit file DEMO (tài liệu 03).
- Hạn chế gặp phải: `screenshot` chỉ chụp node trên trang đang mở trong Figma; `get_variables`/`get_styles` trả về hàng trăm KB với file có rác import; mỗi lần `figma_write` là sandbox mới (phải khai báo lại biến); tự sinh frame `🎨 Design Library` ở toạ độ âm; quy ước đặt tên của bridge (kebab-case `btn/primary`) khác quy ước Figma thường dùng, nhóm cần thống nhất trước.
- Khuyến nghị: dùng bridge cho **đọc, audit, chụp và sửa nhỏ**; dùng plugin chính thức (`figma-generate-library`) cho **foundations và component set có variant**, vì bridge chưa thấy API tạo component set/variant property. Nếu nhóm không có seat phù hợp thì bridge vẫn dựng được toàn bộ bằng component rời + variable, chấp nhận thiếu variant.

### 4.7 Bảng so sánh

| Skill                   | Tái cấu trúc | Ghi vào Figma | Đọc Figma | App nhiều trạng thái | A11y/NFR-05 | Giấy phép  |
| ----------------------- | :----------: | :-----------: | :-------: | :------------------: | :---------: | ---------- |
| Figma plugin `figma-*`  |      ✔       |       ✔       |     ✔     |          ✔           |      –      | Figma      |
| `frontend-design`       |      ✔       |       –       |     –     |          ✔           |  một phần   | Apache-2.0 |
| `ui-ux-pro-max`         |      ✔       |       –       |     –     |          ✔           |      ✔      | MIT        |
| `web-design-guidelines` |      –       |       –       |     –     |          ✔           |      ✔      | chưa rõ    |
| `impeccable`            |   một phần   |       –       |     –     |       một phần       |      ✔      | Apache-2.0 |
| `taste-skill`           |      –       |       –       |     –     |          –           |      –      | xem repo   |

## 5. Cài đặt và cấu hình

### 5.1 Trên máy mỗi thành viên (Claude Code)

```bash
claude plugin install figma@claude-plugins-official
```

```bash
npm install -g ui-ux-pro-max-cli && uipro init --ai claude
```

```bash
npx skills add vercel-labs/agent-skills --skill web-design-guidelines
```

Tùy chọn:

```bash
npx skills add pbakaus/impeccable
```

Sau khi cài plugin Figma, gõ `/mcp` trong Claude Code để đăng nhập Figma; `/plugin` phải hiện Figma plugin Enabled và Figma MCP Connected.

### 5.2 Trên Claude Code web (cloud session)

- Kết nối connector Figma tại claude.ai → Settings → Connectors (`https://claude.ai/customize/connectors`), rồi **mở phiên mới** (connector chỉ được đọc lúc phiên bắt đầu).
- Trong cài đặt môi trường cloud (menu môi trường ở thanh tiêu đề phiên → Edit → Network access), thêm `mcp.figma.com` vào Allowed domains (giữ tick "Allow package managers"). Phiên này bị proxy trả 403 khi plugin Figma mở tunnel tới MCP của Figma.
- Nếu muốn `web-design-guidelines` chạy trên cloud, thêm `raw.githubusercontent.com`.

### 5.3 Thư mục skill trong repo

Repo đã có `.agents/skills` và `.github/skills` (do Nx sinh) và nay có `.claude/skills/frontend-design`. Không commit `ui-ux-pro-max` vào repo vì kích thước; nếu nhóm muốn mọi agent dùng chung, dùng `uipro init --ai universal` để cài vào `.agents/skills/` trên từng máy và thêm thư mục đó vào `.gitignore` của riêng skill này.

## 6. Hạn chế và rủi ro

- **Seat Figma**: MCP đầy đủ cần Dev hoặc Full seat; gói Starter bị giới hạn lượt gọi. Nhóm cần một tài khoản phù hợp để chạy bước 2–3.
- **Thời gian sinh**: một màn hình phức tạp bằng `figma-generate-design` có thể mất tới ~10 phút; nên dựng foundations và component trước, màn hình chỉ lắp ghép.
- **Drift**: ba nguồn (Figma, DESIGN.md, code) dễ lệch; quy ước "Figma trước, DESIGN.md kế, code sau" ở bước 5.
- **Số liệu phổ biến** (stars, lượt cài) của các skill lệch nhau nhiều giữa các trang tổng hợp; không dùng để quyết định.
- `frontend-design`, `web-design-guidelines`, `ui-ux-pro-max`, bộ `figma-*`, README của `impeccable`, `taste-skill`, `awesome-design-md` và tài liệu `figma_docs` của bridge đã đọc trực tiếp. `figma-suite`, `audit-ui` mới đọc qua trang tổng hợp.
- Cảnh báo từ cộng đồng về `figma-generate-library`: một thử nghiệm (03/2026) ghi nhận skill **thay thế toàn bộ trang** của file đang mở; chỉ chạy trên file v2 mới, không chạy trên file DEMO.

## 7. Nguồn

- Figma plugin skills (đọc trực tiếp từ plugin cài trong phiên): `figma-use`, `figma-generate-design`, `figma-generate-library`, `generate-project-plan`.
- Figma: [Claude skills for design](https://www.figma.com/resource-library/claude-skills-for-design/), [Claude skill design system](https://www.figma.com/resource-library/claude-skill-design-system/), [Help Center: Figma MCP và skills](https://help.figma.com/hc/en-us/articles/39166810751895).
- Figma forum: [generate_figma_design not available in Claude Code connector](https://forum.figma.com/report-a-problem-6/generate-figma-design-not-available-in-claude-code-connector-51173).
- Anthropic: [anthropics/skills](https://github.com/anthropics/skills) (frontend-design, đọc trực tiếp).
- nextlevelbuilder: [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (đọc trực tiếp README.vi.md và SKILL.md).
- Vercel: [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) (web-design-guidelines, đọc trực tiếp).
- pbakaus: [impeccable](https://github.com/pbakaus/impeccable); Leonxlnx: [taste-skill](https://github.com/Leonxlnx/taste-skill); VoltAgent: [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (đọc trực tiếp 03/11/2026).
- Bridge: [figma-ui-mcp trên npm](https://socket.dev/npm/package/figma-ui-mcp), [mô tả trên Glama](https://glama.ai/mcp/servers/kiettt8-product/figma-ui-mcp); tài liệu `figma_docs` đọc trực tiếp từ bridge.
- Khác: [robukh/figma-suite](https://github.com/robukh/figma-suite), [audit-ui (mblode)](https://claudemarketplaces.com/skills/mblode/agent-skills/audit-ui), [thử nghiệm figma-generate-library (Classmethod, 03/2026)](https://dev.classmethod.jp/articles/claude-code-use-figma-design-system-auto-generate/), [Figma to Storybook skill (Pixelmatters)](https://www.pixelmatters.com/insights/figma-to-storybook-claude-skill).
- Tổng hợp cộng đồng: [Best Claude Code skills for UI design (Subframe)](https://www.subframe.com/tips/best-claude-code-skills-for-ui-design), [Top design skills (Composio)](https://composio.dev/content/top-design-skills), [Top Claude skills for UI/UX engineers (Snyk)](https://snyk.io/articles/top-claude-skills-ui-ux-engineers/), [Claude Code frontend design skills (Chase AI)](https://www.chaseai.io/blog/claude-code-frontend-design-skills), [Skill Arena: frontend-design](https://happycapy.ai/skill-arena/frontend-design), [DESIGN.md guide (Better Stack)](https://betterstack.com/community/guides/ai/design-md-ai/), [Figma MCP + Claude Code workflow (Skillselion)](https://skillselion.com/guides/figma-mcp-design-to-code-workflow).
