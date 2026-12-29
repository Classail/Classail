# Quy trình xử lý lỗi

Áp dụng từ 09/11/2026 cho cả nhóm. Jira (dự án `SCRUM`) là nơi duy nhất ghi lỗi. GitHub chỉ chứa code, nhánh và PR. Mọi nhánh, commit và PR đều có key Jira (ví dụ `SCRUM-123`) để Jira tự hiện nhánh, commit, PR ngay trong issue.

## 1. Vòng đời của một lỗi

```
Phát hiện → Ghi Bug trên Jira → Phân loại → Sửa (nhánh fix/SCRUM-x, test tái hiện, PR) → Merge → Kiểm chứng → Đóng

Trạng thái Jira:  Idea ──phân loại──▶ To Do ──bắt đầu sửa──▶ In Progress ──PR merge──▶ Testing ──đạt──▶ Done
                                                                   ▲                         │
                                                                   └─────── không đạt ───────┘
```

Bug mới tạo nằm ở **Idea**. Chủ dự án phân loại xong (mục 4) thì chuyển sang **To Do**.

## 2. Lỗi được phát hiện ở đâu

| Nguồn                                                    | Ai xử lý               | Làm gì                                                                                                                                  |
| -------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| CI của PR đỏ (lint, test, e2e)                           | Người mở PR            | Sửa ngay trong PR đó, không tạo Bug. Bộ e2e (`docs/testing/e2e.md`) đỏ ở đây khi endpoint vừa cài sai quy tắc phân quyền hay nghiệp vụ. |
| CI của `main` đỏ                                         | Tự động, rồi chủ dự án | Jira tự tạo Bug nhãn `ci-main` (mục 7.3). Chủ dự án gán người sửa; không merge thêm vào `main` tới khi xanh lại.                        |
| Review PR thấy lỗi ngoài phạm vi PR                      | Reviewer               | Tạo Bug riêng, không sửa lẫn vào PR đang review.                                                                                        |
| Kiểm lại task ở Testing không đạt                        | Người kiểm             | Không tạo Bug: chuyển task về In Progress, bình luận phần còn sai (mục 6).                                                              |
| Lỗi xuất hiện sau khi task đã Done                       | Người phát hiện        | Cùng nguyên nhân: mở lại task cũ. Khác nguyên nhân: tạo Bug mới, liên kết **Relates** tới task cũ (mục 6).                              |
| Kiểm thử theo tiêu chí nghiệm thu, biên bản thủ công     | NamDinh và chủ mô-đun  | Tạo Bug nhãn `qa`.                                                                                                                      |
| Staging: log API, log Supabase                           | NamDinh (staging)      | Lỗi 500 được ghi log với `code: INTERNAL_ERROR`. Tạo Bug nhãn `staging`.                                                                |
| Người dùng gửi từ mục Góp ý, báo lỗi trong web           | Chủ dự án              | Đọc ở Sentry, tạo Bug hoặc task theo mục 2.1.                                                                                           |
| Buổi thử với người dùng, pilot, người dùng báo trực tiếp | Chủ dự án              | Ghi lại lời người dùng và thời điểm, sau đó tạo Bug nhãn `pilot`.                                                                       |

### 2.1 Góp ý, báo lỗi gửi từ web

Người dùng (kể cả khách) gửi từ menu tài khoản, menu ☰ hoặc trang Trợ giúp. Góp ý vào thẳng Sentry, không qua API và database của Classail.

1. Mở Sentry → **User Feedback**, chọn dự án `classail-web` và environment (`staging`, `production`). Xem cùng lúc duyệt Bug mỗi sáng (mục 4).
2. Mỗi mục có nội dung, email nếu người gửi điền, và các thẻ: `kind` (`bug` là báo lỗi, `idea` là góp ý), `page` (trang, đã bỏ mã), `web_version`, `device`, `viewport`, `group` (chỉ khi gửi từ nhóm bị ẩn).
3. `kind: bug`: thử tái hiện theo trang và thiết bị đã ghi, rồi tạo Bug theo mục 3, nhãn `staging` hoặc `pilot`, dán liên kết Sentry vào mục "Bằng chứng". Không chép email người gửi sang Jira. Không tái hiện được mà có email thì hỏi lại người gửi.
4. `kind: idea`: tạo Task ở backlog, hoặc ghi thêm vào task đã có cùng nhu cầu.
5. `group`: người quản trị nền tảng xem lại nhóm bị ẩn, không tạo Bug.
6. Xử lý xong thì bấm **Resolve** trong Sentry; tin rác thì **Mark as Spam**.

## 3. Ghi Bug trên Jira

Ba cách tạo, cách nào cũng phải điền đủ mẫu mô tả bên dưới. Không mở issue trên GitHub (repo đã tắt issue trống và dẫn sang Jira).

- **Create** ở thanh trên cùng, chọn loại **Bug**: có đủ ô (mô tả, priority, labels…).
- **+ Create** ngay trong một cột của [board SCRUM](https://project-datn.atlassian.net/jira/software/projects/SCRUM/boards/1): chọn loại Bug, gõ tiêu đề, Enter. Cách này chỉ lưu tiêu đề và Bug nằm ở cột đó. Tạo ở cột **Idea** để chủ dự án phân loại, rồi mở Bug vừa tạo để điền các trường và mẫu mô tả.
- **Nhờ agent** (Claude Code, Codex, Cursor, Antigravity) bằng skill [`bug-report`](../.agents/skills/bug-report/SKILL.md): kể lỗi bằng lời, gửi kèm ảnh nếu có. Agent hỏi phần còn thiếu, tìm Bug trùng, chọn mức độ, nhãn, epic, người nhận theo mục 4, đưa bản nháp để bạn duyệt rồi mới tạo. Chuyển một issue GitHub sẵn có sang Jira cũng dùng skill này. Cần thêm connector (MCP) Atlassian trong công cụ của mình, đăng nhập bằng tài khoản Jira của chính mình để người báo là bạn (`docs/agents.md` mục 2). Ảnh, video thì kéo vào Bug trên Jira sau khi tạo nếu agent không tải lên được.

| Trường   | Cách điền                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------- |
| Loại     | **Bug**.                                                                                                  |
| Tiêu đề  | `[mô-đun] hiện tượng`, ví dụ `[live] Refresh sau mốc hết giờ vẫn gửi được đáp án`.                        |
| Priority | Theo mức độ ở bảng bên dưới.                                                                              |
| Parent   | Epic của mô-đun (bảng ở mục 4).                                                                           |
| Assignee | Chủ mô-đun (bảng ở mục 4). Không rõ thì gán NamDinh.                                                      |
| Sprint   | Sprint đang chạy nếu là S1, S2. S3, S4 để backlog.                                                        |
| Labels   | `bug` và nguồn: `ci-main`, `qa`, `staging` hoặc `pilot`.                                                  |
| Liên kết | **Relates** tới task tính năng gốc nếu biết. Trùng với Bug đã có thì đặt **Duplicates** rồi đóng Bug mới. |

**Mẫu mô tả.** Chép nguyên khối dưới vào ô Description; ô mô tả của Jira hiểu Markdown khi dán hoặc gõ (`##` thành tiêu đề, `-` thành danh sách). Mục nào không có thì ghi "Không có", đừng xoá.

```markdown
## Môi trường

- Nơi chạy: local / Docker / staging / pilot
- Commit: <sha> (trang Actions hoặc GET /api/v1/health)
- Thiết bị, trình duyệt: <ví dụ MacBook Chrome 142, iPhone Safari 26>
- Tài khoản: <email mẫu @hcmus.edu.vn và vai trò: Giảng viên / Người học / Quản trị / Khách>

## Bước tái hiện

1. …
2. …
3. …

Tần suất: luôn luôn / thỉnh thoảng (ước lượng x/10 lần) / một lần

## Mong đợi

… (mã BR, RB hoặc AC trong BRD v0.7)

## Thực tế

…

## Bằng chứng

- Ảnh hoặc video:
- Request: <method> <URL>
- Phản hồi lỗi: status, code, detail (application/problem+json)
- Log máy chủ (Render, Supabase), thời điểm:

## Mức độ

S1 / S2 / S3 / S4 (bảng mức độ ở docs/bug-workflow.md mục 3)
```

Không dán token, mật khẩu, khoá Supabase hay header `Authorization`, `X-Participant-Token` vào issue (NFR-06). Dữ liệu minh hoạ chỉ dùng dữ liệu mẫu HCMUS; ảnh có email người thật thì che trước khi đính kèm.

**Cho mẫu tự hiện khi tạo Bug** (chủ dự án làm một lần; connector Jira của agent không đặt được cấu hình này):

1. Thử trước ở **Space settings → Work types → Bug**: bấm vào trường **Description**, nếu có ô giá trị mặc định (default value) thì dán mẫu trên vào đó. Không tốn lượt Automation.
2. Không có ô đó thì dùng Automation: **Space settings → Automation → Create rule**, trigger **Work item created**, condition **Work type = Bug** và **Description is empty**, action **Edit work item fields → Description** = mẫu trên. Mỗi Bug tạo ra tốn một lượt trong hạn mức 100 lượt mỗi tháng của gói Free (mục 7.3), nên chỉ bật khi lượt dùng còn nhiều.

### Mức độ và thời hạn sửa

| Mức | Jira priority | Ví dụ                                                                                                                                  | Thời hạn (tuần MVP) |
| --- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| S1  | Highest       | Mất dữ liệu, chấm sai điểm, lộ đáp án trước công bố (RB-16), vượt quyền (RB-19), không vào được live hay không nộp được bài, `main` đỏ | Trong ngày          |
| S2  | High          | Một luồng chính hỏng nhưng có cách vòng; số liệu báo cáo sai                                                                           | Trong 1 ngày        |
| S3  | Medium        | Sai thông báo lỗi, trường hợp biên, giao diện lệch                                                                                     | Nếu còn thời gian   |
| S4  | Low           | Chính tả, căn lề                                                                                                                       | Backlog             |

## 4. Phân loại và người nhận

Mỗi sáng lúc 9:00 (15 phút), chủ dự án duyệt các Bug ở trạng thái Idea: xác nhận mức độ, gộp Bug trùng, chuyển sang To Do; đưa S1, S2 vào sprint đang chạy, để S3, S4 ở backlog. Gặp S1 thì báo ngay trong nhóm chat, không chờ đến sáng hôm sau.

| Mô-đun, phần việc                                           | Epic                        | Người nhận        |
| ----------------------------------------------------------- | --------------------------- | ----------------- |
| `accounts`, `notifications`, `organizations`, phân quyền    | E2 (SCRUM-7), E9 (SCRUM-59) | Duy Nguyễn Trường |
| `quizzes`, `public-quizzes`, `reports` (điểm, leaderboard)  | E3 (SCRUM-8), E7 (SCRUM-12) | Hộp Nguyễn Văn    |
| Realtime: gateway Socket.IO, hook `live.changed` ở frontend | E6 (SCRUM-11)               | Hộp Nguyễn Văn    |
| `classes`, `assignments`, seed dữ liệu                      | E4 (SCRUM-9), E5 (SCRUM-10) | thlam23           |
| `live` (REST)                                               | E6 (SCRUM-11)               | Bảo Nguyễn Quốc   |
| Staging, kiểm thử nghiệm thu và e2e, tải, sao lưu           | E1 (SCRUM-6), E8 (SCRUM-13) | NamDinh           |
| Frontend `apps/web` (trừ hook realtime), chưa rõ mô-đun     | E1 (SCRUM-6)                | NamDinh           |

## 5. Sửa lỗi

1. Chuyển Bug sang **In Progress**.
2. Tạo nhánh từ `main`, tên có key: `git switch -c fix/SCRUM-123-mo-ta-ngan`. Cũng có thể bấm **Create branch** trong mục Development của issue.
3. Viết test tái hiện lỗi trước (test đỏ), rồi mới sửa (test xanh). Backend: unit test `*.spec.ts` cạnh mã, hoặc e2e trong `apps/api-e2e`. Lỗi thuần giao diện không bắt buộc có test, nhưng phải ghi cách kiểm tay trong PR.
4. Commit theo Conventional Commits, có key: `fix(live): chặn đáp án sau mốc hết giờ khi nối lại [SCRUM-123]`.
5. Chạy trước khi đẩy:

   ```bash
   pnpm nx affected -t lint test typecheck build
   pnpm nx format:check
   pnpm nx run api:check-structure
   ```

6. Mở PR vào `main`, tiêu đề có key, điền template PR. Cần một reviewer. File thuộc CODEOWNERS (schema, contracts, ADR…) cần chủ dự án duyệt.
7. Merge khi CI xanh. Rule tự động chuyển Bug sang **Testing** (mục 7.3).

Khi đã bật smart commits (mục 7.2), commit có thể ghi bình luận thẳng vào issue: `SCRUM-123 #comment đã tái hiện trên staging`. Không chuyển Done bằng commit, vì Done chỉ được đặt sau khi kiểm chứng.

## 6. Kiểm chứng và đóng

- Người báo lỗi (hoặc NamDinh, người phụ trách kiểm thử) kiểm lại theo đúng bước tái hiện, trên staging. Chưa có staging thì chạy Docker local từ `main`.
- Đạt: chuyển **Done**, bình luận "Đã kiểm trên <môi trường>, commit <sha>".
- Không đạt: chuyển về **In Progress**, bình luận phần còn sai.
- Lỗi tái phát sau khi đã Done: cùng nguyên nhân thì mở lại issue cũ; khác nguyên nhân thì tạo Bug mới và đặt Relates tới issue cũ.

## 7. Dựng phần nối Jira và GitHub (làm một lần)

Các bước 7.1 đến 7.5 cần quyền quản trị Jira hoặc GitHub, do chủ dự án làm. Bước 7.4 có sẵn trong repo (job `notify-jira` ở `.github/workflows/ci.yml`), chỉ cần thêm secret.

Hiện trạng (11/11/2026): đã làm xong cả mục 7. Có loại Bug (7.1), đã cài GitHub for Jira (7.2), hai rule A và B đang bật (7.3), đủ bốn secret (7.4), nhánh `main` được bảo vệ bằng rulesets (7.5). Rule B đã thử thành công bằng Bug thử SCRUM-100. Rule A là flow "PR merge → Testing (theo tiêu đề PR)", nhận task từ workflow `Jira`; đã thử ngày 11/11/2026 với PR #48 (task sang Testing, có bình luận link PR). Rule cũ "PR merge → Testing" dùng trigger "Pull request merged" đã tắt, giữ lại để bật lại nếu cần.

### 7.1 Thêm loại issue Bug

Đã thêm ngày 07/11/2026. Đường dẫn để kiểm tra hoặc thêm loại khác: dự án SCRUM → **Space settings** (thanh bên trái, nhấn `[` nếu bị thu gọn) → **Work types** → **+ Add work type**. Bug dùng chung các trạng thái Idea, To Do, In Progress, Testing, Done với Task.

### 7.2 Cài GitHub for Jira

1. Jira → **Apps → Explore more apps**, tìm **GitHub for Jira** (của Atlassian, miễn phí) → **Get app**.
2. Mở app → **Connect GitHub organization** → đăng nhập GitHub bằng tài khoản `namdin05` → cài app cho repo `Classail` (repo private vẫn được).
3. Chờ app đồng bộ lịch sử. Từ đó, nhánh, commit, PR có key sẽ hiện ở mục **Development** của issue.
4. Smart commits chỉ ghi được khi email commit trùng email tài khoản Jira. Mỗi người kiểm tra `git config user.email`.

### 7.3 Tự chuyển trạng thái và tạo Bug (GitHub Actions gọi REST API của Jira)

Hai việc tự động chạy bằng GitHub Actions, gọi thẳng REST API của Jira bằng một API token. **Không dùng Jira Automation** nữa: gói Free chỉ có 100 lượt chạy rule mỗi tháng, hết lượt thì task không tự chuyển (đã xảy ra tháng 11/2026). Gọi REST API không tính vào hạn mức này.

**A. PR merge → Testing** (workflow `.github/workflows/jira-pr-merged.yml`, tên `Jira`)

- Chạy khi PR merge vào `main`, lấy các key trong **tiêu đề PR** (không đọc mô tả, commit hay tên nhánh; xem `docs/git-workflow.md` mục 5).
- Task đang ở Idea, To Do hoặc In Progress thì chuyển sang **Testing** và thêm bình luận `PR đã merge: <link>. Người báo lỗi hoặc QA kiểm lại rồi chuyển Done (docs/bug-workflow.md mục 6).` Task đã Testing hoặc Done thì giữ nguyên.
- **Chuyển bù:** Actions → `Jira` → **Run workflow**, nhập các key (cách nhau bằng dấu cách) và link PR. Dùng cho PR đã merge lúc chưa có token hay khi workflow lỗi.

**B. CI main đỏ → tạo Bug** (job `notify-jira` trong `.github/workflows/ci.yml`)

- Chỉ chạy khi CI trên `main` thất bại.
- Đã có Bug nhãn `ci-main` chưa Done thì bình luận `Lại đỏ ở <sha>: <link lần chạy>`; chưa có thì tạo Bug: priority Highest, nhãn `bug`, `ci-main`, giao NamDinh, tiêu đề `[CI] main đỏ ở commit <sha>`, mô tả gồm workflow, link lần chạy, commit và người đẩy.

Hai rule cũ trong **Project settings → Automation** (rule A "PR merge → Testing" và rule B "CI main đỏ → tạo Bug", trigger Incoming webhook) **tắt đi** sau khi đặt secret ở 7.4, để không chạy hai lần.

### 7.4 Secret cho GitHub Actions

1. Tạo API token: đăng nhập Atlassian bằng tài khoản có quyền chuyển trạng thái và tạo issue trong dự án SCRUM → https://id.atlassian.com/manage-profile/security/api-tokens → **Create API token**, đặt tên `classail-github-actions`, chọn hạn (tối đa 1 năm; ghi ngày hết hạn vào lịch để thay).
2. GitHub → repo `Classail` → **Settings → Secrets and variables → Actions → New repository secret**:
   - `JIRA_USER_EMAIL`: email của tài khoản Atlassian vừa tạo token.
   - `JIRA_API_TOKEN`: token vừa tạo.
3. Tuỳ chọn, tab **Variables**: `JIRA_BASE_URL` khi đổi site (mặc định `https://project-datn.atlassian.net`).
4. Xoá các secret cũ không còn dùng: `JIRA_PR_MERGED_WEBHOOK_URL`, `JIRA_PR_MERGED_WEBHOOK_TOKEN`, `JIRA_AUTOMATION_WEBHOOK_URL`, `JIRA_AUTOMATION_WEBHOOK_TOKEN`.

Token mang quyền của tài khoản tạo ra nó: không dán vào chat, không commit; lộ thì vào trang trên **Revoke** rồi tạo token mới. Bình luận và Bug do workflow tạo hiện tên tài khoản đó.

Thử: Actions → `Jira` → Run workflow với một key đang In Progress (ví dụ task thử), thấy task sang Testing kèm bình luận. Thiếu secret thì cả hai workflow chỉ in thông báo, không làm CI đỏ.

### 7.5 GitHub

- **Bảo vệ nhánh `main`:** dùng hai ruleset theo `docs/github-setup.md` (`main-owner-merge`, `main-quality`: chỉ owner merge, CI `main` xanh, squash merge; không bắt nhánh theo kịp `main`), không dùng branch protection kiểu cũ. Chỉ đặt job `main` làm check bắt buộc, không đặt `notify-jira` (job này bị bỏ qua trên PR) hay `pr-merged` của workflow `Jira` (chỉ chạy sau khi merge hoặc chạy tay). Repo private cần GitHub Pro (miễn phí với GitHub Student Developer Pack) mới bật được.
- **GitHub Issues:** repo đã có `.github/ISSUE_TEMPLATE/config.yml` chuyển người báo lỗi sang Jira. Muốn chắc chắn thì tắt hẳn Issues ở Settings → General → Features.
- **Template PR** ở `.github/pull_request_template.md`.

## 8. Tóm tắt cho thành viên

1. Thấy lỗi thì tạo Bug trên Jira theo mẫu ở mục 3, gán chủ mô-đun.
2. Sửa trên nhánh `fix/SCRUM-x-…`, có test tái hiện, commit và PR có key.
3. CI xanh thì merge; người báo lỗi kiểm lại rồi chuyển Done.
