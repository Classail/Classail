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
6. Chờ CI xanh, xử lý review comment.
7. Owner merge bằng **Squash and merge**; tiêu đề squash commit theo Conventional Commits. Nhánh được xoá sau khi merge.

## 5. Pull Request

- Tiêu đề PR theo Conventional Commits, có key Jira (vì nó trở thành commit trên `main` khi squash).
- Mô tả: làm gì, vì sao, cách test, ảnh chụp nếu có UI, link BRD/ADR liên quan.
- Thay đổi DB/Supabase (migration, RLS) phải ghi rõ trong PR và có cách rollback.
- Quyết định kỹ thuật có đánh đổi lớn → thêm ADR trong `docs/adr/`.
- Mở PR dạng **Draft** khi chưa xong; chuyển sang Ready khi muốn review.
- Giữ PR nhỏ (lý tưởng < 400 dòng thay đổi, không tính lockfile/generated).

## 6. Quy tắc riêng cho AI agent

- Không commit, push, mở PR khi người dùng chưa yêu cầu.
- Không bao giờ: push lên `main`, merge PR, bật auto-merge, force-push nhánh của người khác, bỏ qua hook (`--no-verify`), sửa cấu hình branch protection/ruleset.
- Đang ở `main` mà cần commit → tạo nhánh mới trước.
- Không dùng lệnh git tương tác (`rebase -i`, `add -i`).

## 7. Cấu hình GitHub (đã/ cần bật)

Phần này mô tả cách repo được bảo vệ. Hướng dẫn từng bước: xem [`docs/github-setup.md`](./github-setup.md).

- Ruleset `main-owner-merge`: chỉ Repository admin (owner) được cập nhật `main`, và chỉ qua PR.
- Ruleset `main-quality`: bắt buộc PR, CI job `main` phải xanh, nhánh phải cập nhật với `main`, cấm force-push và xoá `main`.
- `.github/CODEOWNERS`: owner là reviewer mặc định cho mọi file.
- Chỉ bật Squash merge; tự động xoá nhánh sau khi merge.
- Hiện trạng (07/11/2026): `main` đang dùng branch protection kiểu cũ (cần 1 approval, review của Code Owners, CI `main` xanh). Khi tạo hai ruleset trên thì xoá branch protection kiểu cũ để không chồng quy tắc (`docs/github-setup.md`).
