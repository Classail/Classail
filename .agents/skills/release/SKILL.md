---
name: release
description: Chuẩn bị một bản phát hành Classail lên production - chọn số phiên bản và commit đã chạy ổn trên staging, viết ghi chú phát hành gom mọi PR đã merge từ bản trước, tạo bản nháp GitHub Release, rồi kiểm production sau khi chủ dự án Publish và Approve. Dùng khi người dùng muốn tạo release, phát hành bản mới, "release v0.0.2", gắn tag, viết release note hay changelog.
---

# Tạo bản phát hành

Quy trình gốc: `docs/production.md` (mục 2: phát hành, mục 3: quay lại). Khi tài liệu và skill lệch nhau, theo tài liệu và báo người dùng.

**Publish release là phát hành production:** GitHub tạo tag `v*.*.*`, workflow `deploy-production` chạy và chờ duyệt. Agent chỉ tạo **bản nháp**. Chủ dự án tự bấm **Publish release** và **Approve and deploy**; agent không publish, không push tag, không duyệt thay.

Cần `gh` đăng nhập bằng tài khoản ghi được vào `Classail/Classail`. Máy có nhiều tài khoản thì đặt `GH_TOKEN` cho từng lệnh, không chạy `gh auth switch`.

## 1. Chọn số phiên bản

```bash
git fetch origin main --tags
```

```bash
gh release list --repo Classail/Classail
```

- Số mới nối tiếp bản gần nhất theo SemVer. Còn beta thì tăng số cuối: `0.0.1` → `0.0.2`. Chỉ lên `0.1.0` hay `1.0.0` khi người dùng nói rõ.
- Tag phải trùng `version` trong `apps/web/package.json` của commit phát hành (`git show <commit>:apps/web/package.json`), nếu không workflow từ chối. Chưa trùng thì tăng số bằng một PR riêng trước, theo `docs/git-workflow.md`; người dùng chưa yêu cầu mở PR thì hỏi. PR này merge xong mới sang bước 2.
- Đã có bản nháp cho số này thì sửa bản nháp đó, không tạo bản thứ hai. Không sửa hay xoá bản đã publish khi người dùng chưa yêu cầu.

## 2. Chọn commit

Lấy commit mới nhất trên `main` đã deploy staging thành công, trừ khi người dùng chỉ commit khác:

```bash
curl -sS -m 90 https://api-staging.classail.live/api/v1/health
```

```bash
gh api repos/Classail/Classail/commits/<commit>/statuses --jq '.[] | select(.context == "deploy-staging") | "\(.state) \(.target_url)"'
```

- Lệnh đầu phải trả `"database":"up"` và `commit` đúng commit này; lệnh sau phải có dòng `success`, vì `deploy-production` chỉ nhận commit có status này. Không chọn commit theo `headSha` của `gh run list`: `main` đi tiếp trong lúc chờ thì GitHub ghi lần chạy dưới commit khác.
- Commit mới nhất trên `main` chưa lên staging thì chờ xong, hoặc nói rõ bản này bỏ lại PR nào.
- Thử nhanh trên staging những thay đổi người dùng nhìn thấy. Có lỗi thì dừng và báo, không tạo bản nháp.
- Xem migration mới. Có thì báo người dùng kiểm bản sao lưu trước khi Approve:

```bash
git diff --name-only --diff-filter=A <tag trước> <commit> -- apps/api/prisma/migrations
```

## 3. Gom PR

```bash
node .agents/skills/release/scripts/list-prs.mjs --tag v<số> --to <commit>
```

Script in mục `## What's Changed` gồm **mọi** PR từ tag trước tới commit, đúng dạng GitHub (`* tiêu đề by @người làm in link`), kèm dòng **Full Changelog**. Số commit, số PR và commit không thuộc PR nào in ra stderr: đọc và giải thích được từng commit không có PR.

Không dùng nút **Generate release notes** hay `--generate-notes` thay cho script: GitHub nối PR theo mã commit nên đã bỏ sót 280 PR ở v0.0.1.

Không có PR nào thì dừng: chưa có gì để phát hành.

## 4. Viết ghi chú

Ghép phần tóm tắt cho người dùng với danh sách ở bước 3, lưu vào tệp tạm ngoài repo:

```markdown
Một câu: bản này là gì, địa chỉ https://classail.live

## Có trong bản này

- **Tên tính năng:** người dùng làm được gì.

## Đã sửa

- Lỗi người dùng từng gặp, nay thế nào.

## Chưa có

- Phần người dùng dễ tưởng là đã có.

## Lưu ý

- Điều cần biết khi dùng, giới hạn đã biết.

## What's Changed

(nguyên văn script in ra)
```

- Tóm tắt viết tiếng Việt cho giảng viên và sinh viên: gộp nhiều PR cùng tính năng thành một ý, chỉ nêu thay đổi họ nhìn thấy so với bản trước. PR `chore`, `refactor`, `test`, `docs`, `ci` chỉ nằm trong danh sách PR. Mục nào trống thì bỏ.
- Đọc PR trước khi tóm tắt (`gh pr view <số>`), không đoán từ tiêu đề. Tính năng còn ẩn sau cờ (`apps/web/src/lib/features.ts`) hay chưa cấu hình trên production thì không ghi là đã có.
- Repo công khai nên ai cũng đọc được: không ghi khoá, địa chỉ nội bộ, tên dịch vụ hạ tầng, dữ liệu người dùng hay cách khai thác một lỗi bảo mật.

## 5. Tạo bản nháp

```bash
gh release create v<số> --repo Classail/Classail --draft --prerelease --target <mã commit đầy đủ> --title "v<số> (beta)" --notes-file <tệp ghi chú>
```

- Bản chính thức (từ `1.0.0`): bỏ `--prerelease` và chữ `(beta)`.
- Bản nháp đã có thì dùng `gh release edit v<số>` với cùng tham số.
- Đọc lại bằng `gh release view v<số> --repo Classail/Classail --json isDraft,isPrerelease,targetCommitish,url`: phải còn là nháp, đúng commit. `git ls-remote --tags origin` chưa được có tag mới.

## 6. Bàn giao cho chủ dự án

Gửi link bản nháp, tóm tắt ngắn (số PR, migration mới, điều cần lưu ý) và các bước:

1. Đọc lại ghi chú, kiểm Tag, Target, nhãn **Pre-release**, rồi bấm **Publish release**. Không bấm **Generate release notes** nữa, vì danh sách PR sẽ bị lặp.
2. Mở [deploy-production](https://github.com/Classail/Classail/actions/workflows/deploy-production.yml), vào lần chạy của tag. Job `check` xanh thì bấm **Review deployments** → `production` → **Approve and deploy**.

Nhắc không phát hành trong lúc có phiên live: API khởi động lại làm rớt kết nối vài giây.

## 7. Kiểm sau phát hành

Làm khi người dùng báo đã Approve và workflow xanh:

- `https://api.classail.live/api/v1/health` trả `"database":"up"` và `commit` đúng commit phát hành.
- Nhánh `release` trỏ đúng commit. Workflow không chờ Vercel, nên chờ hai mục `classail-web-prod`, `classail-admin-prod` ở `gh api repos/Classail/Classail/commits/<commit>/status` báo xong rồi mới kiểm web.
- `https://classail.live/login` hiện đúng `Phiên bản <số>`, thay đổi chính của bản này chạy đúng, console không có lỗi mới. `https://admin.classail.live/login` mở được.

Chỉ xem và bấm thử: không tạo dữ liệu thử trên production. Phiên live thử với hai thiết bị do người dùng làm. Có lỗi thì báo ngay kèm cách quay lại ở `docs/production.md` mục 3, để chủ dự án quyết.
