#!/usr/bin/env bash
# Test của staging-deploy-status.sh (lỗi deploy-production từ chối commit đã lên staging khi main đi tiếp trong lúc chờ).
# `gh` là bản giả trong PATH, lưu status theo commit vào tệp, nên không cần mạng hay GitHub.
#
#   bash tools/scripts/staging-deploy-status.test.sh
#
# Chạy trong CI ở workflow actionlint (job deploy-scripts).
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/staging-deploy-status.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir "$TMP/bin" "$TMP/db"

# gh giả: POST repos/<repo>/statuses/<sha> thêm status vào đầu danh sách với người ghi là FAKE_ACTOR;
# GET repos/<repo>/commits/<sha>/statuses lọc danh sách bằng đúng biểu thức --jq mà script truyền vào.
cat > "$TMP/bin/gh" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
[ "${FAKE_API_DOWN:-}" != "true" ] || { echo "HTTP 502" >&2; exit 1; }
[ "$1" = api ] || exit 2
shift
path= jq_filter= fields='{}'
while [ $# -gt 0 ]; do
  case "$1" in
    --method) shift ;;
    --paginate) ;;
    --jq) jq_filter=$2; shift ;;
    -f) fields=$(jq -c --arg k "${2%%=*}" --arg v "${2#*=}" '.[$k] = $v' <<< "$fields"); shift ;;
    *) path=$1 ;;
  esac
  shift
done
case "$path" in
  "repos/$GITHUB_REPOSITORY/statuses/"*)
    db="$DB/${path##*/}"
    [ -f "$db" ] || echo '[]' > "$db"
    jq -c --argjson s "$fields" --arg who "$FAKE_ACTOR" '[$s + {creator: {login: $who}}] + .' "$db" > "$db.new"
    mv "$db.new" "$db" ;;
  "repos/$GITHUB_REPOSITORY/commits/"*"/statuses?per_page=100")
    sha=${path#*/commits/}
    db="$DB/${sha%%/*}"
    [ -f "$db" ] || exit 0
    jq -r "$jq_filter" "$db" ;;
  *) echo "đường dẫn lạ: $path" >&2; exit 2 ;;
esac
SH
chmod +x "$TMP/bin/gh"

export PATH="$TMP/bin:$PATH" DB="$TMP/db" FAKE_ACTOR='github-actions[bot]'
export GITHUB_REPOSITORY=Classail/Classail GITHUB_SERVER_URL=https://github.com
DEPLOYED=1111111111111111111111111111111111111111
NEWER=2222222222222222222222222222222222222222
OTHER=3333333333333333333333333333333333333333
RUNS=https://github.com/Classail/Classail/actions/runs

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

# Ghi thẳng một status cho OTHER, không qua script.
raw_status() { gh api --method POST "repos/$GITHUB_REPOSITORY/statuses/$OTHER" -f "state=$1" -f "context=$2" -f target_url=x; }

expect "chưa deploy: bị từ chối" 1 "chưa có dấu đã chạy trên staging" "$SCRIPT" check $DEPLOYED

# main đã có commit NEWER lúc deploy DEPLOYED: GitHub ghi lần chạy dưới NEWER (GITHUB_SHA), dấu vẫn phải ở DEPLOYED.
expect "ghi dấu cho commit vừa deploy" 0 "Đã ghi status" \
  env GITHUB_SHA=$NEWER GITHUB_RUN_ID=101 "$SCRIPT" mark $DEPLOYED
expect "main đi tiếp lúc deploy: commit đã deploy vẫn được nhận" 0 "$RUNS/101" "$SCRIPT" check $DEPLOYED
expect "main đi tiếp lúc deploy: commit mới chưa deploy bị từ chối" 1 "chưa có dấu" "$SCRIPT" check $NEWER

expect "deploy lại cùng commit" 0 "Đã ghi status" env GITHUB_RUN_ID=102 "$SCRIPT" mark $DEPLOYED
expect "deploy nhiều lần: in lần mới nhất" 0 "$RUNS/102" "$SCRIPT" check $DEPLOYED

raw_status success 'Vercel – classail-dev'
raw_status failure deploy-staging
FAKE_ACTOR=namdin05 raw_status success deploy-staging
expect "status của Vercel, status lỗi, status gắn tay: không tính" 1 "chưa có dấu" "$SCRIPT" check $OTHER

expect "GitHub API lỗi: dừng, không cho qua" 1 "Không đọc được status" \
  env FAKE_API_DOWN=true "$SCRIPT" check $DEPLOYED
expect "không ghi được dấu: báo lỗi" 1 "Không ghi được status" \
  env FAKE_API_DOWN=true GITHUB_RUN_ID=103 "$SCRIPT" mark $DEPLOYED
expect "SHA rút gọn bị từ chối" 1 "đủ 40 ký tự" "$SCRIPT" check 1111111
expect "sai chế độ" 1 "mark|check" "$SCRIPT" xoa $DEPLOYED

echo
echo "$pass đạt, $failed lỗi"
[ "$failed" = 0 ]
