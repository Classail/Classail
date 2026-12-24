#!/usr/bin/env bash
# Ghi và đọc dấu "commit này đã chạy được trên staging", là commit status `deploy-staging` gắn vào chính commit đó.
#
#   staging-deploy-status.sh mark <SHA đầy đủ>    deploy-staging gọi sau khi health và smoke đạt
#   staging-deploy-status.sh check <SHA đầy đủ>   deploy-production gọi trước khi phát hành; có dấu thì in link lần chạy
#
# Không tìm bằng `gh run list --commit`: deploy-staging chạy theo sự kiện workflow_run nên GitHub ghi lần chạy dưới commit
# đầu main lúc đó. PR khác vừa merge là lần chạy mang tên commit chưa deploy, còn commit đã deploy thì tìm không thấy.
#
# `check` chỉ nhận status do token của Actions ghi, không nhận status người dùng hay app khác gắn tay.
#
# Biến môi trường:
#   GH_TOKEN            `mark` cần quyền statuses: write, `check` cần statuses: read
#   GITHUB_REPOSITORY, GITHUB_SERVER_URL, GITHUB_RUN_ID   GitHub Actions đặt sẵn
#
# Thử cục bộ: tools/scripts/staging-deploy-status.test.sh
set -euo pipefail

MODE="${1:-}"
SHA="${2:-}"
CONTEXT=deploy-staging

fail() {
  echo "::error::$1" >&2
  exit 1
}

[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || fail "Cần mã commit đủ 40 ký tự, nhận được '$SHA'."
[ -n "${GITHUB_REPOSITORY:-}" ] || fail "Thiếu GITHUB_REPOSITORY."

case "$MODE" in
  mark)
    [ -n "${GITHUB_RUN_ID:-}" ] || fail "Thiếu GITHUB_RUN_ID."
    gh api --method POST "repos/$GITHUB_REPOSITORY/statuses/$SHA" \
      -f state=success -f context="$CONTEXT" \
      -f description="API staging đã chạy commit này, smoke đạt" \
      -f target_url="${GITHUB_SERVER_URL:-https://github.com}/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" \
      > /dev/null || fail "Không ghi được status $CONTEXT cho $SHA."
    echo "Đã ghi status $CONTEXT cho $SHA."
    ;;
  check)
    RUNS=$(gh api --paginate "repos/$GITHUB_REPOSITORY/commits/$SHA/statuses?per_page=100" \
      --jq ".[] | select(.context == \"$CONTEXT\" and .state == \"success\" and .creator.login == \"github-actions[bot]\") | .target_url") ||
      fail "Không đọc được status của $SHA."
    [ -n "$RUNS" ] ||
      fail "Commit $SHA chưa có dấu đã chạy trên staging. Chờ deploy-staging của commit này xong; commit deploy trước khi có dấu này thì chạy tay deploy-staging với nó (docs/production.md mục 3)."
    # Status mới nhất đứng đầu.
    echo "${RUNS%%$'\n'*}"
    ;;
  *) fail "Dùng: staging-deploy-status.sh mark|check <SHA đầy đủ>." ;;
esac
