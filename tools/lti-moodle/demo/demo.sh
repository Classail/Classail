#!/usr/bin/env bash
# Dựng lại toàn bộ môi trường thử và quay clip tích hợp LTI (ADR-0013) bằng một lệnh, từ gốc repo:
#
#   tools/lti-moodle/demo/demo.sh up      # dựng (hoặc đặt lại) sạch: Postgres, seed, Moodle, API, web
#   tools/lti-moodle/demo/demo.sh status  # xem cái gì đang chạy
#   tools/lti-moodle/demo/demo.sh stop    # dừng API và web, giữ Moodle và dữ liệu
#   tools/lti-moodle/demo/demo.sh down    # dừng hết, xoá container và volume Moodle, xoá database classail_lti
#
# Chạy lại `up` trước mỗi lần quay: dữ liệu Classail về seed + quiz clip, khoá học Moodle không còn hoạt động Classail.
# Chỉ dùng Docker trên máy. Không đọc, không ghi Supabase: biến SUPABASE_* bị đặt rỗng cho API, seed và web, dù
# apps/api/.env hay apps/web/.env.local có giá trị gì. Không sửa hai tệp đó.
#
# Thư mục ngoài repo (mặc định ~/Code/classail-moodle nếu đã có, không thì ~/classail-moodle; đổi bằng CLASSAIL_MOODLE_HOME)
# chứa mã Moodle, khoá RSA của tool, mật khẩu thử (secrets.env), log và PID của API, web. Máy đã dựng trước khi đổi tên
# (17/12/2026) có thư mục aquora-moodle và container aquora-e2e-pg: script dùng lại chúng, không dựng Moodle lại từ đầu.
set -euo pipefail

REPO=$(cd "$(dirname "$0")/../../.." && pwd)
if [[ -n "${CLASSAIL_MOODLE_HOME:-}" ]]; then
  HOME_DIR=$CLASSAIL_MOODLE_HOME
elif [[ -d "$HOME/Code/classail-moodle" ]]; then
  HOME_DIR=$HOME/Code/classail-moodle
elif [[ -d "$HOME/Code/aquora-moodle" ]]; then
  HOME_DIR=$HOME/Code/aquora-moodle
elif [[ -d "$HOME/aquora-moodle" ]]; then
  HOME_DIR=$HOME/aquora-moodle
else
  HOME_DIR=$HOME/classail-moodle
fi
LOG_DIR=$HOME_DIR/logs
PG=classail-e2e-pg
if ! docker inspect "$PG" >/dev/null 2>&1 && docker inspect aquora-e2e-pg >/dev/null 2>&1; then
  PG=aquora-e2e-pg
fi
# Khoá RSA của tool: thư mục cũ có tệp aquora-lti-key.pem thì dùng tiếp.
KEY_FILE=$HOME_DIR/classail-lti-key.pem
if [[ ! -f $KEY_FILE && -f $HOME_DIR/aquora-lti-key.pem ]]; then
  KEY_FILE=$HOME_DIR/aquora-lti-key.pem
fi
PG_PORT=55432
DB=classail_lti
DB_URL=postgresql://postgres@localhost:$PG_PORT/$DB
API_PORT=3333
WEB_PORT=3000
MOODLE_URL=http://localhost:8000

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() {
  printf '\033[31mLỗi: %s\033[0m\n' "$*" >&2
  exit 1
}

need() {
  for cmd in "$@"; do command -v "$cmd" >/dev/null || die "thiếu lệnh $cmd"; done
}

moodle() {
  # shellcheck disable=SC1091
  (source "$HOME_DIR/env.sh" && "$HOME_DIR/moodle-docker/bin/moodle-docker-compose" "$@")
}

# Biến môi trường dùng chung cho API, prisma và web. Biến rỗng được ưu tiên hơn giá trị trong .env và bị bỏ khi API
# kiểm tra cấu hình, nên API chạy chế độ dev (AUTH_DEV_BYPASS), không gọi Supabase, Redis, Sentry, Gemini.
isolate_env() {
  export DATABASE_URL=$DB_URL DIRECT_URL=$DB_URL
  export SUPABASE_URL='' SUPABASE_SECRET_KEY='' SUPABASE_JWKS_URL='' SUPABASE_JWT_SECRET=''
  export REDIS_URL='' SENTRY_DSN='' GEMINI_API_KEY='' LTI_WEB_URL=''
  export NEXT_PUBLIC_SUPABASE_URL='' NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='' NEXT_PUBLIC_SENTRY_DSN=''
  export NEXT_PUBLIC_TURNSTILE_SITE_KEY='' NEXT_PUBLIC_DEV_LOGIN_PASSWORD=''
  export NEXT_PUBLIC_API_URL=http://localhost:$API_PORT/api/v1 NEXT_PUBLIC_AUTH_DEV_BYPASS=true
}

listening_pid() { lsof -ti "tcp:$1" -sTCP:LISTEN 2>/dev/null || true; }

kill_tree() {
  local child
  for child in $(pgrep -P "$1" 2>/dev/null); do kill_tree "$child"; done
  kill "$1" 2>/dev/null || true
}

stop_app() {
  local name=$1 port=$2 pidfile=$HOME_DIR/$1.pid pid cwd
  if [[ -f $pidfile ]]; then
    kill_tree "$(cat "$pidfile")"
    rm -f "$pidfile"
    sleep 1
  fi
  # Còn tiến trình giữ cổng: chỉ dừng nếu chạy từ repo này (lần up trước mất tệp PID); chương trình khác thì báo.
  for pid in $(listening_pid "$port"); do
    cwd=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
    if [[ $cwd == "$REPO"* ]]; then kill_tree "$pid"; fi
  done
  sleep 1
  [[ -z $(listening_pid "$port") ]] || die "cổng $port đang bị chương trình khác dùng ($name): dừng nó rồi chạy lại"
}

wait_http() {
  local url=$1 seconds=$2 what=$3
  for _ in $(seq "$seconds"); do
    if curl -fsS -o /dev/null "$url" 2>/dev/null; then return 0; fi
    sleep 1
  done
  die "$what không lên sau ${seconds} giây ($url); xem log ở $LOG_DIR"
}

prepare_home() {
  mkdir -p "$HOME_DIR" "$LOG_DIR"
  if [[ ! -d $HOME_DIR/moodle-docker ]]; then
    say "Tải moodle-docker"
    git clone --depth 1 https://github.com/moodlehq/moodle-docker.git "$HOME_DIR/moodle-docker"
  fi
  if [[ ! -d $HOME_DIR/moodle ]]; then
    say "Tải mã Moodle 5.3 (khoảng 300 MB)"
    git clone --depth 1 -b MOODLE_503_STABLE https://github.com/moodle/moodle.git "$HOME_DIR/moodle"
  fi
  [[ -f $HOME_DIR/moodle/config.php ]] || cp "$HOME_DIR/moodle-docker/config.docker-template.php" "$HOME_DIR/moodle/config.php"
  # Mẫu của moodle-docker bật hiển thị gỡ lỗi: bảng thời gian, RAM, truy vấn ở chân trang và cảnh báo PHP trên trang.
  # Tắt hiển thị để không lọt vào clip; lỗi vẫn ghi vào log của container.
  perl -pi -e 's/^\$CFG->debugdisplay = 1;/\$CFG->debugdisplay = 0;/; s/^\$CFG->perfdebug = 15;/\$CFG->perfdebug = 7;/; s/^\$CFG->debugpageinfo = 1;/\$CFG->debugpageinfo = 0;/' \
    "$HOME_DIR/moodle/config.php"
  if [[ ! -f $HOME_DIR/env.sh ]]; then
    cat >"$HOME_DIR/env.sh" <<EOF
export MOODLE_DOCKER_WWWROOT=$HOME_DIR/moodle
export MOODLE_DOCKER_DB=pgsql
export MOODLE_DOCKER_PHP_VERSION=8.4
export COMPOSE_PROJECT_NAME=classail-moodle
EOF
  fi
  if [[ ! -f $HOME_DIR/secrets.env ]]; then
    # Mật khẩu thử ngẫu nhiên, đủ luật mật khẩu mặc định của Moodle (hoa, thường, số, ký tự đặc biệt).
    umask 077
    cat >"$HOME_DIR/secrets.env" <<EOF
MOODLE_ADMIN=admin
MOODLE_ADMIN_PASS=Aq-$(openssl rand -hex 6)-Admin9
MOODLE_USER_PASS=Aq-$(openssl rand -hex 4)-Demo9
EOF
    umask 022
  fi
  if [[ ! -f $KEY_FILE ]]; then
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$KEY_FILE" 2>/dev/null
    chmod 600 "$KEY_FILE"
  fi
}

prepare_postgres() {
  say "Postgres Docker ($PG, cổng $PG_PORT), database $DB làm lại từ đầu"
  if ! docker inspect "$PG" >/dev/null 2>&1; then
    docker run -d --name "$PG" -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=classail_e2e -p "$PG_PORT:5432" postgres:17-alpine >/dev/null
  fi
  docker start "$PG" >/dev/null
  for _ in $(seq 30); do docker exec "$PG" pg_isready -U postgres >/dev/null 2>&1 && break || sleep 1; done
  docker exec "$PG" dropdb -U postgres --if-exists --force "$DB"
  docker exec "$PG" createdb -U postgres "$DB"
  (cd "$REPO" && pnpm nx run api:db-migrate --skip-nx-cache --output-style=static >"$LOG_DIR/db-migrate.log" 2>&1) || die "migrate lỗi, xem $LOG_DIR/db-migrate.log"
  (cd "$REPO" && pnpm nx run api:db-seed --skip-nx-cache --output-style=static >"$LOG_DIR/db-seed.log" 2>&1) || die "seed lỗi, xem $LOG_DIR/db-seed.log"
  grep -q 'Không có Supabase Auth' "$LOG_DIR/db-seed.log" || die "seed không chạy ở chế độ không Supabase, xem $LOG_DIR/db-seed.log"
}

prepare_moodle() {
  say "Moodle Docker ($MOODLE_URL)"
  moodle up -d >"$LOG_DIR/moodle-up.log" 2>&1 || die "không bật được Moodle Docker, xem $LOG_DIR/moodle-up.log"
  (source "$HOME_DIR/env.sh" && "$HOME_DIR/moodle-docker/bin/moodle-docker-wait-for-db") >/dev/null
  # shellcheck disable=SC1091
  source "$HOME_DIR/secrets.env"
  if ! moodle exec -T db psql -U moodle -d moodle -tAc 'select 1 from m_config limit 1' >/dev/null 2>&1; then
    say "Cài Moodle lần đầu (vài phút)"
    moodle exec -T webserver php admin/cli/install_database.php --agree-license \
      --fullname="Moodle HCMUS (bản thử)" --shortname=HCMUS --adminuser="$MOODLE_ADMIN" \
      --adminemail=moodle-admin@hcmus.edu.vn --adminpass="$MOODLE_ADMIN_PASS" >"$LOG_DIR/moodle-install.log" 2>&1 ||
      die "cài Moodle lỗi, xem $LOG_DIR/moodle-install.log"
  fi
  wait_http "$MOODLE_URL/login/index.php" 120 "Moodle"
  cp "$REPO/tools/lti-moodle/setup-moodle.php" "$HOME_DIR/moodle/classail-setup-moodle.php"
  moodle exec -T webserver php classail-setup-moodle.php --password="$MOODLE_USER_PASS" --reset >"$LOG_DIR/setup-moodle.log" 2>&1 ||
    die "setup-moodle.php lỗi, xem $LOG_DIR/setup-moodle.log"
  # Client ID và Deployment ID của tool vừa đăng ký trên Moodle.
  LTI_CLIENT_ID=$(sed -n 's/^LTI_CLIENT_ID=//p' "$LOG_DIR/setup-moodle.log" | tail -1)
  LTI_DEPLOYMENT_ID=$(sed -n 's/^LTI_DEPLOYMENT_ID=//p' "$LOG_DIR/setup-moodle.log" | tail -1)
  [[ -n $LTI_CLIENT_ID && -n $LTI_DEPLOYMENT_ID ]] || die "không đọc được Client ID, xem $LOG_DIR/setup-moodle.log"
}

# Khai báo Moodle Docker là một LMS và bật công tắc chung, như quản trị nền tảng làm ở trang Tích hợp LMS. Ghi thẳng
# vào database classail_lti vừa tạo (chỉ Postgres Docker trên máy). Người học mở từ Moodle vào tổ chức HCMUS của seed.
register_moodle() {
  say "Khai báo Moodle trong Classail và bật tích hợp LMS"
  docker exec -i "$PG" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -q >"$LOG_DIR/register-moodle.log" 2>&1 <<SQL ||
INSERT INTO lti_platforms (id, name, vendor, issuer, client_id, deployment_ids, auth_url, token_url, jwks_url,
  email_domains, org_id, enabled, updated_at)
VALUES (gen_random_uuid(), 'Moodle HCMUS (Docker)', 'MOODLE', '$MOODLE_URL', '$LTI_CLIENT_ID',
  ARRAY['$LTI_DEPLOYMENT_ID'], '$MOODLE_URL/mod/lti/auth.php', '$MOODLE_URL/mod/lti/token.php',
  '$MOODLE_URL/mod/lti/certs.php', ARRAY['hcmus.edu.vn'], '0a000000-0000-4000-8000-000000000001', true, now());
INSERT INTO feature_flags (key, enabled, updated_at) VALUES ('lti', true, now())
ON CONFLICT (key) DO UPDATE SET enabled = true, updated_at = now();
SQL
    die "không ghi được cấu hình LMS, xem $LOG_DIR/register-moodle.log"
}

start_api() {
  say "API NestJS (cổng $API_PORT)"
  export AUTH_DEV_BYPASS=true WEB_ORIGIN=http://localhost:$WEB_PORT
  export LTI_KEY_ID=classail-dev-1 LTI_TOOL_URL=http://localhost:$API_PORT/api/v1/lti/launch
  LTI_PRIVATE_KEY=$(cat "$KEY_FILE")
  export LTI_PRIVATE_KEY
  # Chỉ nohup chạy nền (không kèm cd), đóng stdin, stdout: không giữ đầu ra của script, PID đúng tiến trình pnpm.
  (cd "$REPO" || exit 1
    nohup pnpm nx serve api --output-style=stream </dev/null >"$LOG_DIR/api.log" 2>&1 &
    echo $! >"$HOME_DIR/api.pid")
  wait_http "http://localhost:$API_PORT/api/v1/health" 240 "API"
  wait_http "http://localhost:$API_PORT/api/v1/lti/jwks" 10 "JWKS của API"
}

start_web() {
  say "Build web bản production (không có nút dev của Next.js, trang mở nhanh; vài phút)"
  (cd "$REPO" && pnpm nx build @classail/web --skip-nx-cache --output-style=static >"$LOG_DIR/web-build.log" 2>&1) ||
    die "build web lỗi, xem $LOG_DIR/web-build.log"
  say "Web Next.js (cổng $WEB_PORT)"
  (cd "$REPO" || exit 1
    nohup pnpm nx start @classail/web --output-style=stream </dev/null >"$LOG_DIR/web.log" 2>&1 &
    echo $! >"$HOME_DIR/web.pid")
  wait_http "http://localhost:$WEB_PORT/" 60 "Web"
}

cmd_up() {
  need docker pnpm node git curl openssl lsof
  docker info >/dev/null 2>&1 || die "Docker chưa chạy"
  prepare_home
  isolate_env
  stop_app web "$WEB_PORT"
  stop_app api "$API_PORT"
  prepare_postgres
  prepare_moodle
  register_moodle
  start_api
  say "Quiz và bài giao cho clip"
  node "$REPO/tools/lti-moodle/demo/seed-demo.mjs" "http://localhost:$API_PORT/api/v1"
  start_web
  # shellcheck disable=SC1091
  source "$HOME_DIR/secrets.env"
  cat <<EOF

Xong. Kịch bản quay: tools/lti-moodle/demo/kich-ban-clip.md
  Moodle:  $MOODLE_URL/login/index.php  (khoá học CSC10004)
           giảng viên ha.nt, sinh viên minh.tran; mật khẩu MOODLE_USER_PASS trong $HOME_DIR/secrets.env
  Classail:  http://localhost:$WEB_PORT
  Log:     $LOG_DIR/api.log, $LOG_DIR/web.log
Quay lại từ đầu: chạy lại "tools/lti-moodle/demo/demo.sh up".
EOF
}

cmd_stop() {
  stop_app web "$WEB_PORT"
  stop_app api "$API_PORT"
  echo "Đã dừng API và web."
}

cmd_down() {
  cmd_stop
  [[ -f $HOME_DIR/env.sh ]] && moodle down -v >/dev/null 2>&1 || true
  docker exec "$PG" dropdb -U postgres --if-exists --force "$DB" 2>/dev/null || true
  rm -f "$HOME_DIR/classail-lti-state.json"
  echo "Đã xoá container, volume Moodle và database $DB. Giữ mã Moodle, khoá RSA, secrets.env trong $HOME_DIR."
}

cmd_status() {
  printf 'Thư mục Moodle: %s\n' "$HOME_DIR"
  printf 'Postgres %-10s %s\n' "$PG" "$(docker inspect -f '{{.State.Status}}' "$PG" 2>/dev/null || echo 'không có')"
  printf 'Moodle     %s\n' "$(curl -fsS -o /dev/null -w '%{http_code}' "$MOODLE_URL/login/index.php" 2>/dev/null || echo 'không chạy')"
  printf 'API        %s\n' "$(curl -fsS -o /dev/null -w '%{http_code}' "http://localhost:$API_PORT/api/v1/health" 2>/dev/null || echo 'không chạy')"
  printf 'Web        %s\n' "$(curl -fsS -o /dev/null -w '%{http_code}' "http://localhost:$WEB_PORT/" 2>/dev/null || echo 'không chạy')"
}

case "${1:-}" in
up) cmd_up ;;
stop) cmd_stop ;;
down) cmd_down ;;
status) cmd_status ;;
*)
  sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
  ;;
esac
