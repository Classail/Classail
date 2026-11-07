# Setup GitHub: chỉ owner được merge vào `main`

Repo: `namdin05/Aquora` (private, tài khoản cá nhân). Quy ước làm việc: [`git-workflow.md`](./git-workflow.md).

## Hiện trạng (07/11/2026)

`main` đang được bảo vệ bằng **branch protection kiểu cũ** (bật bằng API): bắt buộc PR, 1 approval, review của Code Owners, CI `main` xanh; admin bỏ qua được. Cách này chưa chặn collaborator bấm merge và buộc mỗi PR của owner phải bỏ qua bằng quyền admin. Khi tạo hai ruleset ở dưới, **xoá branch protection kiểu cũ** để không chồng quy tắc:

```bash
gh api -X DELETE repos/namdin05/Aquora/branches/main/protection
```

Tài khoản `namdin05` đã bật được branch protection cho repo private, nên rulesets cũng dùng được.

## Ý tưởng

Repo cá nhân không có tuỳ chọn "Restrict who can push" theo từng user như repo của Organization. Thay vào đó dùng **Rulesets** với role:

- Trong repo cá nhân chỉ owner có role **Admin**; collaborator được mời luôn có role **Write**.
- Ruleset `main-owner-merge` bật rule **Restrict updates** cho `main` và chỉ cho **Repository admin** bypass (chỉ qua PR) → collaborator mở được PR nhưng nút Merge bị khoá; chỉ bạn merge được.
- Ruleset `main-quality` (không ai bypass) bắt buộc PR + CI xanh → cả bạn cũng không push thẳng hay merge khi CI đỏ.

> **Lưu ý gói tài khoản:** Rulesets/branch protection cho **repo private** cần **GitHub Pro** (hoặc Team). Với gói Free, GitHub báo lỗi "Upgrade to GitHub Pro or make this repository public". Lựa chọn: nâng Pro, hoặc chuyển repo sang Organization (Team), hoặc để public.

## Cách 1 — bằng `gh` CLI (nhanh nhất)

Chạy ở thư mục gốc repo, với `gh` đã đăng nhập bằng tài khoản owner:

```bash
gh api -X POST repos/namdin05/Aquora/rulesets --input .github/rulesets/main-owner-merge.json
```

```bash
gh api -X POST repos/namdin05/Aquora/rulesets --input .github/rulesets/main-quality.json
```

Chỉ cho phép squash merge và tự xoá nhánh sau khi merge:

```bash
gh api -X PATCH repos/namdin05/Aquora -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false -F delete_branch_on_merge=true -f squash_merge_commit_title=PR_TITLE
```

Kiểm tra:

```bash
gh api repos/namdin05/Aquora/rulesets --jq '.[] | .name + " " + .enforcement'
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
     - Require branches to be up to date before merging
     - Add checks → `main` (job trong `.github/workflows/ci.yml`; phải có ít nhất 1 lần CI chạy thì mới tìm thấy)
4. Create.

### Cài đặt merge

**Settings → General → Pull Requests**:

- Bỏ tích **Allow merge commits** và **Allow rebase merging**, giữ **Allow squash merging** (Default commit message: _Pull request title_).
- Tích **Automatically delete head branches**.
- Không tích **Allow auto-merge**.

### Collaborator

**Settings → Collaborators → Add people**: người được mời có role Write (repo cá nhân không cho chọn role khác) → push nhánh và mở PR được, không merge được vào `main`. **Không chuyển ownership hay thêm admin** cho ai khác.

## Kiểm tra lại sau khi setup

- Thử `git push origin main` từ máy bạn → phải bị từ chối.
- Mở một PR thử: khi CI đang chạy/đỏ, nút merge bị khoá; khi xanh, bạn merge được bằng Squash.
- Nhờ collaborator mở trang PR: họ thấy merge bị chặn bởi ruleset `main-owner-merge`.

## Khi cần sửa nhanh (hotfix)

Vẫn đi qua PR (`hotfix/...`). Không tắt ruleset để push thẳng; nếu buộc phải tắt tạm thời, đổi Enforcement sang **Disabled**, làm xong bật lại **Active** ngay.
