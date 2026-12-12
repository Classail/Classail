#!/usr/bin/env bash
# Kiểm commit sắp deploy đã merge vào main. deploy-staging và deploy-production gọi script này trước mọi bước build,
# migrate, deploy (docs/staging.md mục 1.5, docs/production.md mục 2). Staging và production chỉ chạy code đã review.
#
#   tools/scripts/check-commit-on-main.sh <mã commit, tag hoặc ref>
#
# Đúng thì in SHA đầy đủ ra stdout (dùng làm tag image và để checkout). Sai thì in `::error::` và thoát 1.
# Repo phải có đủ lịch sử (actions/checkout với fetch-depth: 0) để `git merge-base` so được.
#
# Biến môi trường:
#   DISPATCH_FROM_MAIN_ONLY=true  lần chạy tay (workflow_dispatch) phải chọn "Use workflow from" là main. Bật ở
#                                 staging. Production thì không bật vì chạy tay từ tag v*.*.* vẫn hợp lệ.
#   GITHUB_EVENT_NAME, GITHUB_REF GitHub Actions tự đặt.
#   MAIN_REMOTE                   remote chứa nhánh main, mặc định origin.
#
# Thử cục bộ: tools/scripts/check-commit-on-main.test.sh
set -euo pipefail

REF="${1:-}"
REMOTE="${MAIN_REMOTE:-origin}"

fail() {
  echo "::error::$1" >&2
  exit 1
}

if [ "${DISPATCH_FROM_MAIN_ONLY:-}" = "true" ] && [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ] &&
  [ "${GITHUB_REF:-}" != "refs/heads/main" ]; then
  fail "Chạy tay phải chọn 'Use workflow from' là main, không phải '${GITHUB_REF:-}'. Nhánh khác chưa được review."
fi

[ -n "$REF" ] || fail "Thiếu mã commit cần deploy."
# Chặn giá trị bắt đầu bằng '-' để git không hiểu nhầm thành tuỳ chọn.
case "$REF" in -*) fail "Mã commit '$REF' không hợp lệ." ;; esac

# Tải main mới nhất trước: commit vừa merge sau lúc checkout vẫn tìm thấy và so đúng.
git fetch --quiet --no-tags "$REMOTE" "+refs/heads/main:refs/remotes/$REMOTE/main" ||
  fail "Không tải được nhánh main từ $REMOTE."

SHA=$(git rev-parse --verify --quiet "${REF}^{commit}") || fail "Không tìm thấy commit hoặc tag '$REF'."

if ! git merge-base --is-ancestor "$SHA" "$REMOTE/main"; then
  fail "Commit $SHA không nằm trên main. Chỉ deploy code đã merge vào main."
fi

echo "$SHA"
