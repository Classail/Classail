# Git workflow — Aquora

Quy ước làm việc với git/GitHub cho repo này. Áp dụng cho cả người và AI agent (Claude Code, Codex, Cursor, …).

## 1. Nguyên tắc chính

- `main` luôn ở trạng thái build được và CI xanh. **Không ai push thẳng lên `main`.**
- Mọi thay đổi đi qua **Pull Request** từ một nhánh riêng.
- **Chỉ owner (`namdin05`) được merge PR vào `main`.** Người khác (và AI agent) chỉ tạo PR, không merge, không bật auto-merge.
- Một PR = một mục đích. Không trộn feature với refactor/format không liên quan.

## 2. Đặt tên nhánh

```
<type>/SCRUM-<số>-<mo-ta-ngan-kebab-case>
```

Key Jira trong tên nhánh giúp GitHub for Jira tự gắn nhánh, commit và PR vào issue (`docs/bug-workflow.md`). Việc không gắn với issue nào (cấu hình, dependency) thì bỏ phần key, ví dụ `chore/upgrade-nx`.

| type       | Dùng khi                                | Ví dụ                               |
| ---------- | --------------------------------------- | ----------------------------------- |
| `feat`     | Tính năng mới                           | `feat/SCRUM-24-quizzes-module`      |
| `fix`      | Sửa bug                                 | `fix/SCRUM-123-quiz-score-rounding` |
| `refactor` | Đổi cấu trúc code, không đổi hành vi    | `refactor/supabase-client`          |
| `docs`     | Chỉ tài liệu (BRD, ADR, design, README) | `docs/brd-0.5`                      |
| `chore`    | Cấu hình, dependency, tooling           | `chore/upgrade-nx`                  |
| `ci`       | GitHub Actions, pipeline                | `ci/cache-nx`                       |
| `test`     | Chỉ thêm/sửa test                       | `test/SCRUM-92-classes-service`     |
| `hotfix`   | Sửa gấp lỗi đang ảnh hưởng `main`       | `hotfix/SCRUM-130-login-500`        |

Nhánh do AI agent tự tạo (ví dụ `claude/...`) được chấp nhận, nhưng nên đổi tên theo bảng trên trước khi mở PR nếu có thể.

## 3. Commit message — Conventional Commits

```
<type>(<scope>): <tóm tắt, thì hiện tại, ≤ 72 ký tự> [SCRUM-<số>]

<thân bài (tuỳ chọn): vì sao thay đổi, không chỉ thay đổi gì>
```

- `type`: như bảng ở mục 2 (thêm `style`, `perf`, `build` nếu cần).
- Kèm key Jira ở cuối dòng tóm tắt khi thay đổi gắn với một issue.
- `scope` (tuỳ chọn): tên project Nx hoặc module, ví dụ `api`, `contracts`, `quizzes`, `classes`.
- Viết tiếng Việt hoặc tiếng Anh đều được, nhưng nhất quán trong một PR.
- Thay đổi phá vỡ tương thích: thêm `!` sau type (`feat(api)!: ...`) và ghi `BREAKING CHANGE:` trong thân bài.
- Không commit: file `.env`, secret, key Supabase, file build (`dist/`, `.nx/cache`), file cá nhân của editor.

Ví dụ:

```
feat(quizzes): thêm API tạo và chấm bài quiz [SCRUM-24]
fix(api): trả 404 khi class không tồn tại [SCRUM-131]
docs: BRD v0.4 (mô hình tổ chức)
```

## 4. Quy trình một thay đổi

1. Cập nhật `main` và tạo nhánh mới từ đó:
   ```bash
   git switch main
   git pull --ff-only
   git switch -c feat/SCRUM-24-ten-tinh-nang
   ```
2. Code, commit nhỏ và có ý nghĩa.
3. Kiểm tra local trước khi push (qua Nx, không gọi tool trực tiếp):
   ```bash
   pnpm nx format:check
   pnpm nx affected -t lint test build typecheck
   ```
4. Đồng bộ với `main` nếu nhánh đã cũ — ưu tiên rebase cho nhánh cá nhân:
   ```bash
   git fetch origin
   git rebase origin/main
   git push --force-with-lease
   ```
   Chỉ `--force-with-lease` trên **nhánh của mình**, không bao giờ force-push `main`.
5. Push và mở PR vào `main`, điền đủ PR template.
6. Chờ CI xanh, xử lý review comment (mục 6).
7. Owner merge bằng **Squash and merge**; tiêu đề squash commit theo Conventional Commits. Nhánh được xoá sau khi merge.
8. Workflow `Jira` chuyển task có key trong tiêu đề PR sang **Testing** (mục 5). Người review thử lại trên `main` rồi chuyển **Done** khi task đạt Definition of Done (mục 6).

## 5. Pull Request

- Tiêu đề PR theo Conventional Commits, có key Jira (vì nó trở thành commit trên `main` khi squash).
- **Quy tắc gắn task: tiêu đề PR là nơi duy nhất quyết định PR thuộc task nào.**
  - Key nào có trong tiêu đề thì task đó được chuyển sang **Testing** khi PR merge (workflow `.github/workflows/jira-pr-merged.yml`, chỉ đọc tiêu đề). PR làm hai task thì ghi cả hai key: `test(e2e): … [SCRUM-23] [SCRUM-66]`.
  - Tên nhánh có key thì tiêu đề phải có key đó.
  - Mô tả PR và commit message không ghi key của task không có trong tiêu đề. Jira nối PR với mọi key nó thấy ở mô tả và commit, nên một câu "chưa làm phần của SCRUM-93" cũng làm PR hiện trên SCRUM-93. Cần nhắc task khác thì ghi tên mô-đun, tên task hoặc số PR.
  - PR không thuộc task nào (cấu hình, dependency) thì tiêu đề, tên nhánh, mô tả và commit đều không có key.
  - CI (bước "Key Jira chỉ theo tiêu đề PR" của job `main`) chặn PR vi phạm, kể cả khi sửa mô tả sau khi mở PR. Sửa xong tiêu đề hoặc mô tả thì CI tự chạy lại.
  - PR xếp chồng (base là nhánh của PR khác chưa merge): CI chỉ xét commit từ nhánh base tới nhánh PR, nên commit của PR bên dưới không bị tính. Merge PR bên dưới xong thì rebase nhánh PR trên lên `main` (`git rebase --onto origin/main <nhánh-base-cũ>`), đổi base sang `main`, để squash không kéo theo commit có key của task khác.
- Mô tả: làm gì, vì sao, cách test, ảnh chụp nếu có UI, link BRD/ADR liên quan.
- Thay đổi DB/Supabase (migration, RLS) phải ghi rõ trong PR và có cách rollback.
- Quyết định kỹ thuật có đánh đổi lớn → thêm ADR trong `docs/adr/`.
- Mở PR dạng **Draft** khi chưa xong; chuyển sang Ready khi muốn review.
- Giữ PR nhỏ (lý tưởng < 400 dòng thay đổi, không tính lockfile/generated).

## 6. Review và Definition of Done

Mỗi task có người làm (assignee trên Jira), người review, tiêu chí hoàn thành và cách demo (BRD mục 13.2).

### Review

- Người review mặc định là owner (`namdin05`): `.github/CODEOWNERS` tự yêu cầu owner review mọi PR.
- Người review đọc diff, chạy lại phần "Cách kiểm tra" trong PR và để nhận xét. Người làm sửa rồi trả lời từng nhận xét. Ruleset `main-quality` chặn merge khi còn hội thoại chưa giải quyết.
- Owner merge PR nghĩa là đã duyệt. Ruleset đặt số approval bắt buộc là 0 vì GitHub không cho tự approve PR của chính mình, mà PR của owner cũng phải qua ruleset. PR của thành viên vẫn chỉ vào `main` sau khi owner đọc và merge.
- PR của owner đụng tới phần việc của thành viên (hợp đồng API, schema, cấu trúc `apps/api/src`): nhờ thành viên đó xem trước khi merge.

### Definition of Done

Task chỉ chuyển **Done** khi đủ cả sáu điều:

1. **Đạt tiêu chí hoàn thành** ghi trên Jira. Tiêu chí nào chưa đạt thì ghi lý do trong PR và tạo task tiếp theo.
2. **Có test:** backend đổi các `it.todo` của phần mình thành test thật; sửa lỗi có test tái hiện (`docs/bug-workflow.md`); luồng quan trọng có kiểm tra tự động (NFR-08).
3. **CI xanh** trên PR và trên `main` sau khi merge: lint, test, typecheck, build, format, `api:check-structure`.
4. **Tài liệu khớp code:** đổi request/response thì sửa `libs/shared/contracts`, `docs/backend/rest-api.md` và tệp `apps/api/http/*.http`; đổi cách cài đặt hay chạy thì sửa README hoặc `docs/`.
5. **Demo được:** PR ghi cách kiểm tra (request `.http`, Swagger, ảnh chụp màn hình) để người review làm lại được.
6. **Đã merge** vào `main` và người review đã thử lại trên `main`.

## 7. Quy tắc riêng cho AI agent

- Không commit, push, mở PR khi người dùng chưa yêu cầu.
- Không bao giờ: push lên `main`, merge PR, bật auto-merge, force-push nhánh của người khác, bỏ qua hook (`--no-verify`), sửa cấu hình branch protection/ruleset.
- Đang ở `main` mà cần commit → tạo nhánh mới trước.
- Không dùng lệnh git tương tác (`rebase -i`, `add -i`).

## 8. Cấu hình GitHub (đã/ cần bật)

Phần này mô tả cách repo được bảo vệ. Hướng dẫn từng bước: xem [`docs/github-setup.md`](./github-setup.md).

- Ruleset `main-owner-merge`: chỉ Repository admin (owner) được cập nhật `main`, và chỉ qua PR.
- Ruleset `main-quality`: bắt buộc PR, CI job `main` phải xanh, nhánh phải cập nhật với `main`, cấm force-push và xoá `main`.
- `.github/CODEOWNERS`: owner là reviewer mặc định cho mọi file.
- Chỉ bật Squash merge; tự động xoá nhánh sau khi merge.
- Hiện trạng (07/11/2026): hai ruleset trên đang bật từ 05/11; `main` chỉ được bảo vệ bằng rulesets, không dùng branch protection kiểu cũ (`docs/github-setup.md`).
