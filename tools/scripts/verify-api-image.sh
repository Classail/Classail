#!/usr/bin/env bash
# Tìm digest của image API ứng với một commit và kiểm nguồn gốc. deploy-staging và deploy-production gọi script này,
# rồi gửi Render đúng digest thay vì tag: tag trên GHCR ghi đè được, digest thì không (docs/production.md mục 2).
#
#   tools/scripts/verify-api-image.sh <image không có tag> <SHA đầy đủ>
#
# Image đạt khi có đủ hai điều:
#   - Attestation của GitHub: build bởi workflow deploy-staging.yml của repo này, chạy từ main, trên runner của GitHub.
#   - GIT_COMMIT ghi trong image đúng là commit cần deploy (image của commit khác gắn nhầm tag thì bị từ chối).
#
# Đạt thì in digest (sha256:…) ra stdout. Không đạt thì in lý do ra stderr và thoát 1.
#
# Cần đăng nhập GHCR trước (docker login), GH_TOKEN đọc được attestation, và GITHUB_REPOSITORY (Actions tự đặt).
# Thử cục bộ: tools/scripts/verify-api-image.test.sh
set -euo pipefail

IMAGE="${1:-}"
SHA="${2:-}"

fail() {
  echo "$1" >&2
  exit 1
}

[ -n "$IMAGE" ] || fail "Thiếu tên image."
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || fail "Mã commit '$SHA' không phải SHA đầy đủ."
[ -n "${GITHUB_REPOSITORY:-}" ] || fail "Thiếu GITHUB_REPOSITORY."

DIGEST=$(docker buildx imagetools inspect "$IMAGE:$SHA" --format '{{.Manifest.Digest}}' 2> /dev/null) ||
  fail "Không có image $IMAGE:$SHA."
[[ "$DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]] || fail "Không đọc được digest của $IMAGE:$SHA."

# Từ đây chỉ dùng digest, không đọc lại tag.
gh attestation verify "oci://$IMAGE@$DIGEST" \
  --repo "$GITHUB_REPOSITORY" \
  --signer-workflow "$GITHUB_REPOSITORY/.github/workflows/deploy-staging.yml" \
  --source-ref refs/heads/main \
  --deny-self-hosted-runners > /dev/null ||
  fail "Image $IMAGE@$DIGEST không có attestation của deploy-staging chạy từ main."

COMMITS=$(docker buildx imagetools inspect "$IMAGE@$DIGEST" --format '{{json .Image}}' |
  jq -r '[.. | objects | .Env? // empty | .[] | select(startswith("GIT_COMMIT="))] | unique | join(",")') ||
  fail "Không đọc được cấu hình của $IMAGE@$DIGEST."
[ "$COMMITS" = "GIT_COMMIT=$SHA" ] ||
  fail "Image $IMAGE@$DIGEST ghi '${COMMITS:-không có GIT_COMMIT}', không phải commit $SHA."

echo "$DIGEST"
