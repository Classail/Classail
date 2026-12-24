#!/usr/bin/env bash
# Test của verify-api-image.sh: `docker` và `gh` là bản giả trong PATH, nên không cần mạng, GHCR hay GitHub.
#
#   bash tools/scripts/verify-api-image.test.sh
#
# Chạy trong CI ở workflow actionlint (job deploy-scripts).
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/verify-api-image.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir "$TMP/bin"

# docker giả: trả FAKE_DIGEST cho tag, FAKE_CONFIG cho digest. Ghi mọi lệnh vào calls.
cat > "$TMP/bin/docker" <<'SH'
#!/usr/bin/env bash
echo "docker $*" >> "$CALLS"
case "$*" in
  *Manifest.Digest*) [ -n "${FAKE_DIGEST:-}" ] || exit 1; echo "$FAKE_DIGEST" ;;
  *) echo "$FAKE_CONFIG" ;;
esac
SH
# gh giả: FAKE_ATTESTED=true thì xác minh đạt.
cat > "$TMP/bin/gh" <<'SH'
#!/usr/bin/env bash
echo "gh $*" >> "$CALLS"
[ "${FAKE_ATTESTED:-}" = "true" ]
SH
chmod +x "$TMP/bin/docker" "$TMP/bin/gh"

export PATH="$TMP/bin:$PATH" CALLS="$TMP/calls" GITHUB_REPOSITORY=Classail/Classail
IMAGE=ghcr.io/classail/classail-api
SHA=1111111111111111111111111111111111111111
OTHER=2222222222222222222222222222222222222222
DIGEST="sha256:$(printf 'a%.0s' {1..64})"
config() { echo "{\"architecture\":\"amd64\",\"config\":{\"Env\":[\"PATH=/usr/bin\",\"GIT_COMMIT=$1\"]}}"; }

pass=0
failed=0

# expect <tên ca> <mã thoát mong đợi> <stdout hoặc lỗi mong đợi> <lệnh...>
expect() {
  local name=$1 want_code=$2 want_text=$3
  shift 3
  local out code=0
  : > "$CALLS"
  out=$("$@" 2>&1) || code=$?
  if [ "$code" = "$want_code" ] && [[ "$out" == *"$want_text"* ]]; then
    echo "✓ $name"
    pass=$((pass + 1))
  else
    echo "✗ $name: thoát $code (mong $want_code), in: $out"
    failed=$((failed + 1))
  fi
}

export FAKE_DIGEST=$DIGEST FAKE_ATTESTED=true
FAKE_CONFIG=$(config $SHA)
export FAKE_CONFIG

expect "image đúng nguồn, đúng commit: in digest" 0 "$DIGEST" "$SCRIPT" "$IMAGE" "$SHA"
if grep -q "gh attestation verify oci://$IMAGE@$DIGEST " "$CALLS" &&
  grep -q -- "--signer-workflow Classail/Classail/.github/workflows/deploy-staging.yml" "$CALLS" &&
  grep -q -- "--source-ref refs/heads/main" "$CALLS"; then
  echo "✓ xác minh theo digest, đúng workflow, từ main"
  pass=$((pass + 1))
else
  echo "✗ lệnh xác minh sai: $(cat "$CALLS")"
  failed=$((failed + 1))
fi
expect "image nhiều kiến trúc: đọc GIT_COMMIT ở từng bản" 0 "$DIGEST" \
  env FAKE_CONFIG="{\"linux/amd64\":$(config $SHA)}" "$SCRIPT" "$IMAGE" "$SHA"
expect "chưa có image" 1 "Không có image" env FAKE_DIGEST= "$SCRIPT" "$IMAGE" "$SHA"
expect "digest sai dạng" 1 "Không đọc được digest" env FAKE_DIGEST=latest "$SCRIPT" "$IMAGE" "$SHA"
expect "image không có attestation" 1 "không có attestation" env FAKE_ATTESTED=false "$SCRIPT" "$IMAGE" "$SHA"
expect "image của commit khác gắn tag này" 1 "không phải commit $SHA" \
  env FAKE_CONFIG="$(config $OTHER)" "$SCRIPT" "$IMAGE" "$SHA"
expect "image không ghi commit" 1 "không có GIT_COMMIT" \
  env FAKE_CONFIG='{"config":{"Env":["PATH=/usr/bin"]}}' "$SCRIPT" "$IMAGE" "$SHA"
expect "SHA rút gọn bị từ chối" 1 "không phải SHA đầy đủ" "$SCRIPT" "$IMAGE" 1111111

echo
echo "$pass đạt, $failed lỗi"
[ "$failed" = 0 ]
