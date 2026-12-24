# Setup GitHub: chỉ owner (và agent trên máy owner) được merge vào `main`

Repo: `Classail/Classail` (public từ 11/12/2026; chuyển từ tài khoản cá nhân `namdin05` vào org Classail ngày 17/12/2026, GitHub tự chuyển hướng địa chỉ cũ). Quy ước làm việc: [`git-workflow.md`](./git-workflow.md).

## Hiện trạng (07/11/2026)

Đã làm xong phần setup ở dưới:

- Hai ruleset `main-owner-merge` và `main-quality` **đang bật từ 05/11/2026**, cấu hình đúng như `.github/rulesets/*.json`.
- Ruleset `release-tag` **đang bật từ 24/12/2026**: chỉ quản trị repo tạo, sửa, xoá được tag `v*.*.*`. Ruleset `release-branch` (chỉ deploy key của workflow `deploy-production` ghi được nhánh `release`) bật sau khi workflow dùng deploy key lên `main` ([production.md](./production.md) mục 1.5).
- Repo chỉ cho squash merge (tiêu đề commit là tiêu đề PR, nội dung commit là mô tả PR), tự xoá nhánh sau khi merge, không bật auto-merge. Vì nội dung commit lấy mô tả PR, mô tả chỉ ghi key Jira của chính task PR đó (`docs/git-workflow.md` mục 5).
- Không dùng branch protection kiểu cũ (Settings → Branches). Lớp này từng bật thêm ngày 07/11/2026 (1 approval, review của Code Owners) và đã xoá cùng ngày vì chồng quy tắc với `main-quality`. Đừng bật lại; muốn đổi quy tắc thì sửa ruleset.

Owner merge bằng quyền bypass của `main-owner-merge` (Restrict updates chặn mọi người, kể cả owner, nếu không bypass): trên web tích ô bypass rules cạnh nút merge; bằng CLI là `gh pr merge <số> --squash --admin`. Bypass này không bỏ qua được `main-quality`.

Từ 14/12/2026, AI agent trên máy owner cũng merge bằng lệnh CLI trên cho PR không dựng khung hay đổi giao diện, sau khi tự review (`docs/git-workflow.md` mục 7). Ruleset không đổi.

Lưu ý khi merge: từ 11/11/2026 `main-quality` không còn bắt nhánh cập nhật theo `main` (bỏ tích Require branches to be up to date), để merge liên tiếp nhiều PR mà không phải update branch và chờ CI chạy lại sau mỗi lần merge. CI `main` trên PR vẫn bắt buộc xanh. Hai PR cùng sửa một tệp dùng chung (`libs/shared/contracts`, `schema.prisma`, cấu hình CI) thì merge từng cái, cập nhật nhánh cái sau và chờ CI xanh lại. Sau mỗi lần merge, CI chạy lại trên `main`; `main` đỏ thì Jira tự tạo Bug (`docs/bug-workflow.md` mục 7.3) và sửa ngay trước khi merge tiếp.

## Ý tưởng

Repo cá nhân không có tuỳ chọn "Restrict who can push" theo từng user như repo của Organization. Thay vào đó dùng **Rulesets** với role:

- Trong repo cá nhân chỉ owner có role **Admin**; collaborator được mời luôn có role **Write**.
- Ruleset `main-owner-merge` bật rule **Restrict updates** cho `main` và chỉ cho **Repository admin** bypass (chỉ qua PR) → collaborator mở được PR nhưng nút Merge bị khoá; chỉ bạn merge được.
- Ruleset `main-quality` (không ai bypass) bắt buộc PR + CI xanh → cả bạn cũng không push thẳng hay merge khi CI đỏ.

> **Lưu ý gói tài khoản:** Rulesets/branch protection cho **repo private** cần **GitHub Pro** (hoặc Team). Với gói Free, GitHub báo lỗi "Upgrade to GitHub Pro or make this repository public". Lựa chọn: nâng Pro, hoặc chuyển repo sang Organization (Team), hoặc để public. Repo đã chuyển sang public từ 11/12/2026 nên ruleset chạy được với gói Free.

## Cách 1 — bằng `gh` CLI (nhanh nhất)

Chạy ở thư mục gốc repo, với `gh` đã đăng nhập bằng tài khoản owner:

```bash
gh api -X POST repos/Classail/Classail/rulesets --input .github/rulesets/main-owner-merge.json
```

```bash
gh api -X POST repos/Classail/Classail/rulesets --input .github/rulesets/main-quality.json
```

```bash
gh api -X POST repos/Classail/Classail/rulesets --input .github/rulesets/release-tag.json
```

Cần deploy key và secret `RELEASE_DEPLOY_KEY` trước ([production.md](./production.md) mục 1.5), không thì bước cuối của `deploy-production` bị chặn:

```bash
gh api -X POST repos/Classail/Classail/rulesets --input .github/rulesets/release-branch.json
```

Chỉ cho phép squash merge và tự xoá nhánh sau khi merge:

```bash
gh api -X PATCH repos/Classail/Classail -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false -F delete_branch_on_merge=true -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY
```

Kiểm tra:

```bash
gh api repos/Classail/Classail/rulesets --jq '.[] | .name + " " + .enforcement'
```

## Cách 2 — bằng giao diện web

**Settings → Rules → Rulesets → New ruleset → New branch ruleset**

### Ruleset 1: `main-owner-merge`

1. Ruleset name: `main-owner-merge`, Enforcement status: **Active**.
2. **Bypass list → Add bypass → Repository admin**, chọn chế độ **For pull requests only**.
3. Target branches → **Add target → Include default branch**.
4. Branch rules: chỉ tích **Restrict updates**.
5. Create.

### Ruleset 2: `main-quality`

1. Ruleset name: `main-quality`, Enforcement: **Active**, **Bypass list để trống**.
2. Target: **Include default branch**.
3. Tích:
   - **Restrict deletions**
   - **Block force pushes**
   - **Require a pull request before merging**
     - Required approvals: **0** (GitHub không cho tự approve PR của chính mình; nếu sau này có người review thì tăng lên 1)
     - Dismiss stale approvals when new commits are pushed
     - Require conversation resolution before merging
     - Allowed merge methods: **Squash**
   - **Require status checks to pass**
     - Không tích Require branches to be up to date before merging
     - Add checks → `main` (job trong `.github/workflows/ci.yml`; phải có ít nhất 1 lần CI chạy thì mới tìm thấy)
4. Create.

### Ruleset 3: `release-tag`

1. **New ruleset → New tag ruleset**, tên `release-tag`, **Active**.
2. **Bypass list → Add bypass → Repository admin**, chế độ **Always allow**.
3. Target tags → **Include by pattern** → `v*.*.*`.
4. Tích **Restrict creations**, **Restrict updates**, **Restrict deletions**, **Block force pushes**. Create.

### Ruleset 4: `release-branch`

1. **New ruleset → New branch ruleset**, tên `release-branch`, **Active**.
2. **Bypass list → Add bypass → Deploy keys**. Không thêm Repository admin.
3. Target branches → **Include by pattern** → `release`.
4. Tích bốn ô như `release-tag`. Create.

### Cài đặt merge

**Settings → General → Pull Requests**:

- Bỏ tích **Allow merge commits** và **Allow rebase merging**, giữ **Allow squash merging** (Default commit message: _Pull request title and description_).
- Tích **Automatically delete head branches**.
- Không tích **Allow auto-merge**.

### Collaborator

**Settings → Collaborators → Add people**: người được mời có role Write (repo cá nhân không cho chọn role khác) → push nhánh và mở PR được, không merge được vào `main`. **Không chuyển ownership hay thêm admin** cho ai khác.

## Kiểm tra lại sau khi setup

- Thử `git push origin main` từ máy bạn → phải bị từ chối.
- Mở một PR thử: khi CI đang chạy/đỏ, nút merge bị khoá; khi xanh, bạn merge được bằng Squash.
- Nhờ collaborator mở trang PR: họ thấy merge bị chặn bởi ruleset `main-owner-merge`.
- `gh api repos/Classail/Classail/rules/branches/release --jq '.[].type'` in ra `creation`, `update`, `deletion`, `non_fast_forward`. Không thử bằng cách push thật lên `release`: lọt qua là web production build lại.

## Khi cần sửa nhanh (hotfix)

Vẫn đi qua PR (`hotfix/...`). Không tắt ruleset để push thẳng; nếu buộc phải tắt tạm thời, đổi Enforcement sang **Disabled**, làm xong bật lại **Active** ngay.
