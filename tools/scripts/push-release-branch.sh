#!/usr/bin/env bash
# Đẩy nhánh `release` tới một commit bằng deploy key, dùng ở deploy-production (docs/production.md mục 1.5).
#
#   push-release-branch.sh --check <sha>   chỉ thử khoá: nối được tới GitHub và có quyền ghi, không đổi gì
#   push-release-branch.sh <sha>           đẩy thật; quay lại bản cũ thì nhánh lùi về commit cũ nên cần --force
#
# Ruleset `release-branch` chặn mọi người ghi nhánh này, chỉ cho deploy key đi qua. Khoá nằm ở secret của environment
# `production` nên chỉ dùng được sau khi chủ dự án duyệt. Khoá chỉ ghi ra tệp tạm trong lúc chạy script.
#
# Biến môi trường:
#   RELEASE_DEPLOY_KEY   khoá bí mật của deploy key (bắt buộc)
#   GITHUB_REPOSITORY    owner/repo, GitHub Actions đặt sẵn
#   RELEASE_REMOTE       đổi địa chỉ đẩy, chỉ để test
set -euo pipefail

CHECK=
if [ "${1:-}" = "--check" ]; then
  CHECK=1
  shift
fi
SHA=${1:-}

if ! [[ "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "::error::Cần mã commit đủ 40 ký tự, nhận được \"$SHA\"."
  exit 1
fi
if [ -z "${RELEASE_DEPLOY_KEY:-}" ]; then
  echo "::error::Environment production còn thiếu RELEASE_DEPLOY_KEY. Xem docs/production.md mục 1.5."
  exit 1
fi

# ssh:// thay vì git@github.com: để không bị cấu hình insteadOf đổi sang HTTPS (token của Actions không ghi được release).
REMOTE=${RELEASE_REMOTE:-ssh://git@github.com/${GITHUB_REPOSITORY:?}.git}

DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT
(
  umask 077
  # OpenSSH từ chối khoá thiếu dấu xuống dòng cuối hoặc có \r: hay gặp khi dán khoá vào ô secret.
  printf '%s\n' "$RELEASE_DEPLOY_KEY" | tr -d '\r' > "$DIR/key"
)
# Khoá máy chủ của GitHub, lấy từ https://api.github.com/meta (ssh_keys). GitHub đổi khoá thì sửa ở đây.
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > "$DIR/known_hosts"
export GIT_SSH_COMMAND="ssh -F /dev/null -i $DIR/key -o IdentitiesOnly=yes -o IdentityAgent=none -o BatchMode=yes -o ConnectTimeout=20 -o HostKeyAlgorithms=ssh-ed25519 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$DIR/known_hosts"
unset RELEASE_DEPLOY_KEY

if [ -n "$CHECK" ]; then
  if ! git push --dry-run --force "$REMOTE" "$SHA:refs/heads/release"; then
    echo "::error::RELEASE_DEPLOY_KEY không ghi được repo (lý do ở trên). Production chưa bị đổi gì. Kiểm deploy key classail-release còn đó và có Allow write access, hoặc tạo lại cặp khoá (docs/production.md mục 1.5)."
    exit 1
  fi
  echo "Khoá ghi nhánh release dùng được."
  exit 0
fi

if ! git push --force "$REMOTE" "$SHA:refs/heads/release"; then
  echo "::error::API đã chạy $SHA nhưng không đẩy được nhánh release nên web chưa đổi (lý do ở trên). Kiểm ruleset release-branch có Deploy keys trong Bypass list, sửa xong thì chạy lại job deploy (docs/production.md mục 1.5)."
  exit 1
fi
