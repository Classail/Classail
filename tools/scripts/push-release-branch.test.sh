#!/usr/bin/env bash
# Test của push-release-branch.sh: đẩy vào một repo git tạm thay cho GitHub. Không cần mạng.
#
#   bash tools/scripts/push-release-branch.test.sh
#
# Chạy trong CI ở workflow actionlint (job deploy-scripts).
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/push-release-branch.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@hcmus.edu.vn
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@hcmus.edu.vn
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
# Thư mục tạm riêng để đếm được tệp khoá còn sót.
export TMPDIR="$TMP/tmp"
mkdir "$TMPDIR"

g() { git -c init.defaultBranch=main -c commit.gpgsign=false "$@"; }

g init -q --bare "$TMP/origin.git"
g clone -q "$TMP/origin.git" "$TMP/ci" 2> /dev/null
cd "$TMP/ci"
g commit -q --allow-empty -m "bản A"
A=$(git rev-parse HEAD)
g commit -q --allow-empty -m "bản B"
B=$(git rev-parse HEAD)

export RELEASE_REMOTE="$TMP/origin.git" RELEASE_DEPLOY_KEY=khoa-gia
release() { git --git-dir "$TMP/origin.git" rev-parse -q --verify refs/heads/release || echo "chưa có"; }

pass=0
failed=0

# expect <tên ca> <mã thoát mong đợi> <chữ mong đợi> <nhánh release mong đợi> <lệnh...>
expect() {
  local name=$1 want_code=$2 want_text=$3 want_ref=$4
  shift 4
  local out code=0 ref left
  out=$("$@" 2>&1) || code=$?
  ref=$(release)
  left=$(find "$TMPDIR" -mindepth 1 | wc -l | tr -d ' ')
  if [ "$code" = "$want_code" ] && [[ "$out" == *"$want_text"* ]] && [ "$ref" = "$want_ref" ] && [ "$left" = 0 ]; then
    echo "✓ $name"
    pass=$((pass + 1))
  else
    echo "✗ $name: thoát $code (mong $want_code), release $ref (mong $want_ref), tệp sót $left, in: $out"
    failed=$((failed + 1))
  fi
}

expect "thiếu khoá thì dừng" 1 "còn thiếu RELEASE_DEPLOY_KEY" "chưa có" env -u RELEASE_DEPLOY_KEY bash "$SCRIPT" --check "$A"
expect "mã commit rỗng thì dừng, không xoá nhánh" 1 "Cần mã commit" "chưa có" bash "$SCRIPT" ""
expect "mã commit rút gọn thì dừng" 1 "Cần mã commit" "chưa có" bash "$SCRIPT" "${A:0:8}"
expect "--check không tạo nhánh" 0 "dùng được" "chưa có" bash "$SCRIPT" --check "$A"
expect "lần đầu tạo nhánh" 0 "" "$B" bash "$SCRIPT" "$B"
expect "--check không đổi nhánh" 0 "dùng được" "$B" bash "$SCRIPT" --check "$A"
expect "quay lại bản cũ thì nhánh lùi" 0 "" "$A" bash "$SCRIPT" "$A"
expect "--check báo lỗi khi không nối được" 1 "Production chưa bị đổi gì" "$A" env RELEASE_REMOTE="$TMP/khong-co.git" bash "$SCRIPT" --check "$B"

# Máy chủ từ chối ghi, như ruleset thiếu Deploy keys trong Bypass list.
printf '#!/bin/sh\nexit 1\n' > "$TMP/origin.git/hooks/pre-receive"
chmod +x "$TMP/origin.git/hooks/pre-receive"
expect "ruleset chặn thì báo web chưa đổi" 1 "web chưa đổi" "$A" bash "$SCRIPT" "$B"

echo "$pass đạt, $failed hỏng"
[ "$failed" = 0 ]
