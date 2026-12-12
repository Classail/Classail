#!/usr/bin/env bash
# Test của check-commit-on-main.sh (lỗi deploy-staging nhận commit ngoài main). Dựng một repo git tạm có remote
# origin, nhánh main và một nhánh chưa merge, rồi gọi script như workflow gọi. Không cần mạng hay GitHub.
#
#   bash tools/scripts/check-commit-on-main.test.sh
#
# Chạy trong CI ở workflow actionlint (job check-commit-on-main).
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check-commit-on-main.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@hcmus.edu.vn
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@hcmus.edu.vn
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
# Không để biến của lần chạy Actions bên ngoài lọt vào các ca thử.
unset GITHUB_EVENT_NAME GITHUB_REF DISPATCH_FROM_MAIN_ONLY MAIN_REMOTE

g() { git -c init.defaultBranch=main -c commit.gpgsign=false -c tag.gpgsign=false "$@"; }

# origin: repo trên GitHub. dev: máy người làm, đẩy main và nhánh fix. ci: bản checkout của workflow.
g init -q --bare "$TMP/origin.git"
g clone -q "$TMP/origin.git" "$TMP/dev" 2> /dev/null
cd "$TMP/dev"
g commit -q --allow-empty -m "khởi tạo"
OLD_MAIN=$(git rev-parse HEAD)
g commit -q --allow-empty -m "tính năng đã merge"
MAIN_HEAD=$(git rev-parse HEAD)
g tag v1.0.0
g push -q origin main v1.0.0
g checkout -q -b fix/SCRUM-1-thu-deploy-staging
g commit -q --allow-empty -m "thay đổi chưa review"
BRANCH_SHA=$(git rev-parse HEAD)
g push -q origin fix/SCRUM-1-thu-deploy-staging

g clone -q "$TMP/origin.git" "$TMP/ci"

# main tiến thêm sau khi ci đã checkout: script phải tự fetch main mới.
g checkout -q main
g commit -q --allow-empty -m "merge sau khi checkout"
LATE_MAIN=$(git rev-parse HEAD)
g push -q origin main

cd "$TMP/ci"

pass=0
failed=0

# expect <tên ca> <mã thoát mong đợi> <stdout hoặc lỗi mong đợi> <lệnh...>
expect() {
  local name=$1 want_code=$2 want_text=$3
  shift 3
  local out code=0
  out=$("$@" 2>&1) || code=$?
  if [ "$code" = "$want_code" ] && [[ "$out" == *"$want_text"* ]]; then
    echo "✓ $name"
    pass=$((pass + 1))
  else
    echo "✗ $name: thoát $code (mong $want_code), in: $out"
    failed=$((failed + 1))
  fi
}

expect "commit đầu main được deploy, in SHA đầy đủ" 0 "$MAIN_HEAD" "$SCRIPT" "$MAIN_HEAD"
expect "SHA rút gọn của commit cũ trên main (quay lại bản cũ)" 0 "$OLD_MAIN" "$SCRIPT" "${OLD_MAIN:0:7}"
expect "tag trên main" 0 "$MAIN_HEAD" "$SCRIPT" v1.0.0
expect "commit merge sau khi checkout (script tự fetch main)" 0 "$LATE_MAIN" "$SCRIPT" "$LATE_MAIN"
expect "commit của nhánh chưa merge bị chặn" 1 "Commit $BRANCH_SHA không nằm trên main" "$SCRIPT" "$BRANCH_SHA"
expect "tên nhánh chưa merge bị chặn" 1 "không nằm trên main" "$SCRIPT" origin/fix/SCRUM-1-thu-deploy-staging
expect "commit không tồn tại" 1 "Không tìm thấy commit" "$SCRIPT" 0123456789abcdef0123456789abcdef01234567
expect "thiếu mã commit" 1 "Thiếu mã commit" "$SCRIPT" ""
expect "giá trị bắt đầu bằng '-'" 1 "không hợp lệ" "$SCRIPT" --all
expect "chạy tay từ nhánh khác main bị chặn (staging)" 1 "Use workflow from" \
  env GITHUB_EVENT_NAME=workflow_dispatch GITHUB_REF=refs/heads/fix/SCRUM-1-thu-deploy-staging \
  DISPATCH_FROM_MAIN_ONLY=true "$SCRIPT" "$MAIN_HEAD"
expect "chạy tay từ main được deploy (staging)" 0 "$MAIN_HEAD" \
  env GITHUB_EVENT_NAME=workflow_dispatch GITHUB_REF=refs/heads/main DISPATCH_FROM_MAIN_ONLY=true "$SCRIPT" "$MAIN_HEAD"
expect "chạy tay từ main với commit ngoài main bị chặn (staging)" 1 "không nằm trên main" \
  env GITHUB_EVENT_NAME=workflow_dispatch GITHUB_REF=refs/heads/main DISPATCH_FROM_MAIN_ONLY=true "$SCRIPT" "$BRANCH_SHA"
expect "luồng tự động sau CI của main không bị kiểm ref" 0 "$MAIN_HEAD" \
  env GITHUB_EVENT_NAME=workflow_run GITHUB_REF=refs/heads/main DISPATCH_FROM_MAIN_ONLY=true "$SCRIPT" "$MAIN_HEAD"
expect "chạy tay từ tag ở production (không bật kiểm ref)" 0 "$MAIN_HEAD" \
  env GITHUB_EVENT_NAME=workflow_dispatch GITHUB_REF=refs/tags/v1.0.0 "$SCRIPT" v1.0.0

echo
echo "$pass đạt, $failed lỗi"
[ "$failed" = 0 ]
