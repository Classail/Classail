# Thử tích hợp LTI 1.3 với Moodle Docker

Công cụ để chạy thử và quay demo tích hợp LMS ([ADR-0013](../../docs/adr/0013-tich-hop-lms-lti.md)) trên máy: Moodle 5.3 trong Docker, Postgres Docker của Classail, **không ghi gì vào Supabase dev dùng chung**. Vận hành thật (đăng ký LMS, biến môi trường, xử lý sự cố): [docs/backend/lti.md](../../docs/backend/lti.md). Nghiên cứu và kết quả bản thử: [docs/research/lti-moodle.md](../../docs/research/lti-moodle.md) mục 10.

LMS và công tắc bật tắt nằm trong database (`lti_platforms`, `feature_flags`), quản trị nền tảng sửa ở trang quản trị **Hệ thống → Tích hợp LMS**; biến môi trường chỉ chứa khoá của Classail (`LTI_PRIVATE_KEY`, `LTI_KEY_ID`, `LTI_TOOL_URL`).

Luồng:

1. Sinh viên đăng nhập Moodle, bấm hoạt động Classail.
2. Moodle gửi OIDC login tới API, API chuyển sang `auth.php` của Moodle, Moodle POST `id_token` về `/api/v1/lti/launch`.
3. API kiểm `id_token`, ghép tài khoản theo email (chưa có thì tạo, khi API có Supabase), thêm người học vào tổ chức và danh sách được giao, tạo vé 60 giây, chuyển sang web `/lti/launch#t=<vé>`.
4. Web đổi vé: API có Supabase thì nhận `token_hash` và gọi `verifyOtp` để có phiên Supabase thật; máy dev không Supabase thì nhận id tài khoản cho chế độ `AUTH_DEV_BYPASS`. Mở trang làm bài; giảng viên mở màn theo dõi bài.
5. Giảng viên đóng bài: API xin token AGS bằng `client_assertion`, gửi Score `grade10` (thang 10) về cột điểm Moodle.

Chọn nội dung (Deep Linking): giảng viên thêm External tool "Classail", bấm **Select content**; hộp thoại (iframe) hiện bài đang mở của giảng viên; chọn một bài, bấm **Thêm vào Moodle**; Moodle kiểm chữ ký bằng JWKS của Classail, điền sẵn tên hoạt động, Custom parameters `classail_assignment` và điểm tối đa 10.

**Dựng lại sạch bằng một lệnh** từ gốc repo, rồi thử hoặc quay theo [demo/kich-ban-clip.md](demo/kich-ban-clip.md):

```bash
tools/lti-moodle/demo/demo.sh up
```

Lệnh làm hết mục 1 đến 3 dưới đây: tải Moodle nếu chưa có, tạo mật khẩu thử và khoá RSA, database `classail_lti` mới với seed HCMUS và quiz clip "Ngăn xếp và hàng đợi", Moodle có khoá học CSC10004 và tool Classail (chưa có hoạt động), **khai báo Moodle đó trong Classail và bật công tắc chung** (ghi thẳng vào `classail_lti`), API và web bản production. `demo.sh status`, `demo.sh stop` (dừng API, web), `demo.sh down` (xoá container, volume Moodle và database `classail_lti`). Lệnh không sửa `apps/api/.env`, `apps/web/.env.local` và đặt rỗng mọi biến Supabase cho API, seed, web.

Thử trên Moodle của khoa: hướng dẫn thầy, cô điền form trên Moodle ở [huong-dan-moodle-khoa.md](huong-dan-moodle-khoa.md); quản trị Classail khai báo Moodle đó ở trang quản trị; xoá tài khoản tạo từ LMS sau buổi thử: [cleanup-lti-accounts.sql](cleanup-lti-accounts.sql).

## Tệp

| Tệp                                   | Việc                                                                                                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `setup-moodle.php`                    | Dựng Moodle bằng CLI: người dùng (cả `lan.pham@fit.hcmus.edu.vn`), khoá học, ghi danh, đăng ký tool (`--tool-name`), hoạt động; in cấu hình LMS (`LTI_PLATFORM_JSON`) để khai báo trong Classail |
| `huong-dan-moodle-khoa.md`            | Hướng dẫn thầy, cô thêm Classail vào khoá học trên Moodle của khoa                                                                                                                               |
| `cleanup-lti-accounts.sql`            | Xoá tài khoản do LMS tạo trên `classail-staging` (chủ dự án chạy)                                                                                                                                |
| `probes/ags-probe.mjs`                | Gọi AGS trực tiếp: thử quy đổi thang điểm và luật `timestamp` của Moodle                                                                                                                         |
| `probes/generatelink-probe.mjs`       | Thử `createUser`, `generateLink`, `verifyOtp` trên GoTrue chạy riêng (phương án A, báo cáo 4.4)                                                                                                  |
| `demo/demo.sh`                        | Dựng lại sạch bằng một lệnh: Postgres, seed, quiz clip, Moodle, khai báo LMS, API, web (`up`, `status`, `stop`, `down`)                                                                          |
| `demo/seed-demo.mjs`                  | Quiz "Ngăn xếp và hàng đợi" 6 câu, 5 dạng, giao cho CSC10004 · Nhóm 2 (gọi API ở chế độ dev)                                                                                                     |
| `demo/kich-ban-clip.md`, `demo/*.jpg` | Kịch bản quay clip dưới 3 phút, ảnh các bước                                                                                                                                                     |

## 1. Dựng Moodle 5.3 trong Docker

Cần Docker và mạng ổn định (mã Moodle khoảng 300 MB, image PHP khoảng 1 GB). Làm trước buổi demo, không dựng tại chỗ. Thư mục Moodle để **ngoài repo**, ví dụ `~/classail-moodle`.

```bash
mkdir -p ~/classail-moodle && cd ~/classail-moodle
git clone --depth 1 https://github.com/moodlehq/moodle-docker.git
git clone --depth 1 -b MOODLE_503_STABLE https://github.com/moodle/moodle.git
cp moodle-docker/config.docker-template.php moodle/config.php
```

Tệp `~/classail-moodle/env.sh` (mỗi terminal `source` trước khi gọi `moodle-docker-compose`):

```bash
export MOODLE_DOCKER_WWWROOT=$HOME/classail-moodle/moodle
export MOODLE_DOCKER_DB=pgsql
export MOODLE_DOCKER_PHP_VERSION=8.4
export COMPOSE_PROJECT_NAME=classail-moodle
```

Moodle 5.3 cần PHP 8.3 trở lên và có thư mục `public/`; image `moodlehq/moodle-php-apache` đã trỏ web root vào `public/`.

```bash
source ~/classail-moodle/env.sh && cd ~/classail-moodle/moodle-docker
bin/moodle-docker-compose up -d
bin/moodle-docker-wait-for-db
bin/moodle-docker-compose exec webserver php admin/cli/install_database.php --agree-license \
  --fullname="Moodle HCMUS (dev)" --shortname=HCMUS --adminemail=moodle-admin@hcmus.edu.vn --adminpass='<mật khẩu admin>'
```

Moodle ở http://localhost:8000. Mật khẩu admin và mật khẩu người dùng thử ghi vào `~/classail-moodle/secrets.env` (`chmod 600`), không đưa vào repo.

## 2. Chuẩn bị Classail

1. Postgres Docker theo `docs/testing/e2e.md` mục 2 (container `classail-e2e-pg`, cổng 55432). Bản thử dùng database riêng để không đụng dữ liệu e2e:

   ```bash
   docker exec classail-e2e-pg createdb -U postgres classail_lti
   export DATABASE_URL=postgresql://postgres@localhost:55432/classail_lti DIRECT_URL=postgresql://postgres@localhost:55432/classail_lti
   pnpm nx run api:db-migrate && pnpm nx run api:db-seed
   ```

2. Khoá RSA của tool, để ngoài repo:

   ```bash
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out ~/classail-moodle/classail-lti-key.pem
   chmod 600 ~/classail-moodle/classail-lti-key.pem
   ```

3. `apps/web/.env.local`:

   ```bash
   NEXT_PUBLIC_API_URL=http://localhost:3333/api/v1
   NEXT_PUBLIC_AUTH_DEV_BYPASS=true
   ```

4. `apps/api/.env` (đã có trong `.gitignore`). Chỉ khoá của Classail; khoá riêng viết một dòng, xuống dòng thành `\n` (`awk 'BEGIN{ORS="\\n"} {print}' ~/classail-moodle/classail-lti-key.pem`):

   ```bash
   DATABASE_URL=postgresql://postgres@localhost:55432/classail_lti
   DIRECT_URL=postgresql://postgres@localhost:55432/classail_lti
   AUTH_DEV_BYPASS=true
   WEB_ORIGIN=http://localhost:3000
   LTI_TOOL_URL=http://localhost:3333/api/v1/lti/launch
   LTI_KEY_ID=classail-dev-1
   LTI_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
   ```

5. Chạy API và web trực tiếp trên máy (không trong Docker), để cả trình duyệt lẫn API gọi được `localhost:8000`:

   ```bash
   pnpm nx serve api
   ```

   ```bash
   pnpm nx dev @classail/web
   ```

6. Giảng viên mẫu giao một bài cho lớp CSC10004 · Nhóm 2 (quiz "Cây AVL và cây đỏ-đen"), ghi lại `id`:

   ```bash
   curl -s -X POST http://localhost:3333/api/v1/assignments -H 'X-Dev-Account-Id: 0b000000-0000-4000-8000-000000000001' -H 'Content-Type: application/json' -d '{"quizId":"0c000000-0000-4000-8000-000000000001","classId":"0d000000-0000-4000-8000-000000000001"}'
   ```

## 3. Đăng ký Classail trên Moodle

`setup-moodle.php` làm thay các bước bấm tay ở báo cáo mục 7.1 (bước 4, 5, 10 đến 12). Chạy lại được nhiều lần.

```bash
source ~/classail-moodle/env.sh && source ~/classail-moodle/secrets.env
cp tools/lti-moodle/setup-moodle.php ~/classail-moodle/moodle/classail-setup-moodle.php
cd ~/classail-moodle/moodle-docker
bin/moodle-docker-compose exec webserver php classail-setup-moodle.php --password="$MOODLE_USER_PASS" --assignment=<id bài giao ở bước 2.6>
```

Script làm:

| Việc                    | Giá trị                                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HTTP security           | Bỏ trống "cURL blocked hosts list" và "cURL allowed ports" (chỉ máy dev) để Moodle gọi được `host.docker.internal:3333`                                                                                |
| Người dùng              | `ha.nt` (Giảng viên), `minh.tran` (ID number 23127001), `trang.lt` (23127002); email `@hcmus.edu.vn` trùng tài khoản mẫu của `db-seed`; cùng mật khẩu thử                                              |
| Khoá học                | `CSC10004` · Cấu trúc dữ liệu và giải thuật; ghi danh thủ công                                                                                                                                         |
| External tool (LTI 1.3) | Tool URL và Redirection URI `http://localhost:3333/api/v1/lti/launch`; Initiate login `…/lti/login`; Keyset URL `http://host.docker.internal:3333/api/v1/lti/jwks`                                     |
| Dịch vụ, quyền riêng tư | AGS "grade sync only"; chia sẻ tên, email: Always; nhận điểm: Always; launch container: New window                                                                                                     |
| Deep Linking            | "Supports Deep Linking (Content-Item Message)" bật; Content Selection URL `http://localhost:3333/api/v1/lti/launch`                                                                                    |
| Hoạt động               | Chỉ khi có `--assignment`: "Classail · Bài kiểm tra CSC10004", điểm tối đa 10, Custom parameters `classail_assignment=<id>` (vẫn nhận `assignment_id` cũ). Không có thì thêm bằng Deep Linking (mục 4) |

Cuối cùng script in `LTI_PLATFORM_JSON`: body của `POST /api/v1/platform-admin/lti/platforms` (`apps/api/http/lti.http`), hoặc chép từng giá trị vào form **Thêm LMS** ở trang quản trị. Moodle dùng id của loại tool làm Deployment ID. Sau đó bật công tắc chung ở cùng trang. Không cần khởi động lại API: cấu hình đọc từ database ở mỗi lần mở.

Trên máy dev không có trang quản trị đăng nhập được, ghi thẳng vào database như `demo.sh` (hàm `register_moodle`).

Muốn bấm tay thay script: _Site administration > Plugins > Activity modules > External tool > Manage tools > configure a tool manually_, điền như bảng trên, rồi "View configuration details" để lấy Client ID, Deployment ID.

## 4. Kịch bản demo (bản đầu, 09/12)

Kịch bản quay clip cho buổi demo 19/12 (Deep Linking trước, quiz nhiều dạng câu): [demo/kich-ban-clip.md](demo/kich-ban-clip.md). Bảng dưới là bản đầu, dùng hoạt động tạo sẵn bằng `--assignment`.

Dùng hai cửa sổ trình duyệt (hoặc một cửa sổ thường, một cửa sổ ẩn danh) để không phải đăng xuất Moodle giữa chừng.

| Bước | Màn hình                                           | Thao tác và lời nói                                                                                                                       | Ảnh                               |
| ---- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1    | Moodle, đăng nhập `minh.tran`, khoá học CSC10004   | "Đây là Moodle của trường, khoá CSC10004 có hoạt động Classail do giảng viên thêm như mọi External tool."                                 | `demo/01-khoa-hoc-moodle.jpg`     |
| 2    | Bấm hoạt động Classail                             | Cửa sổ mới mở Classail, đã đăng nhập đúng Trần Minh, không hỏi mật khẩu Classail. Chỉ thanh địa chỉ thấy đi qua `/lti/launch`.            | `demo/02-sinh-vien-mo-bai.jpg`    |
| 3    | Classail, làm 4 câu, nộp                           | "Sinh viên làm bài như bình thường. Kết quả chưa công bố (RB-16)."                                                                        | `demo/03-sinh-vien-nop-bai.jpg`   |
| 4    | Cửa sổ thứ hai: Moodle `ha.nt`, bấm cùng hoạt động | Moodle gửi vai trò Instructor, Classail mở màn theo dõi bài của giảng viên Nguyễn Thu Hà: 1 bài đã nộp.                                   | `demo/04-giang-vien-theo-doi.jpg` |
| 5    | Classail, bấm "Đóng bài"                           | "Đóng bài thì Classail công bố kết quả và đẩy điểm thang 10 về Moodle qua AGS."                                                           |                                   |
| 6    | Moodle: _Grades > Grader report_ của khoá học      | Cột "Classail · Bài kiểm tra CSC10004": Minh Trần 7.50 (3/4 câu đúng); Thu Trang Lê để trống vì không làm (RB-60: ô trống, không phải 0). | `demo/05-so-diem-moodle.jpg`      |

Phần Deep Linking (thêm sau bước 6, khoảng 1 phút), trước đó giao thêm một bài còn mở (bước 2.6):

| Bước | Màn hình                                                             | Thao tác và lời nói                                                                                                            | Ảnh                                    |
| ---- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| 7    | Moodle `ha.nt`: _Add an activity > Classail_, bấm **Select content** | "Giảng viên không cần biết mã bài: chọn bài Classail ngay trong Moodle." Hộp thoại hiện bài đang mở của giảng viên.            | `demo/06-giang-vien-chon-bai.jpg`      |
| 8    | Chọn bài, bấm **Thêm vào Moodle**                                    | Hộp thoại đóng, Moodle điền sẵn tên hoạt động, tham số `classail_assignment`, điểm tối đa 10. Bấm _Save and return to course_. | `demo/07-moodle-dien-san.jpg`          |
| 9    | (Tuỳ thời gian) sinh viên mở hoạt động mới, nộp; giảng viên đóng bài | Điểm về cột mới như bước 6.                                                                                                    | `demo/08-diem-hoat-dong-deep-link.jpg` |

Trước khi quay: giao bài mới (bước 2.6) và chạy lại `setup-moodle.php --assignment=<id mới>` để hoạt động trỏ vào bài còn mở, hoặc chạy lại `demo.sh up` cho sạch. Log của API in từng bước (`Launch LTI: sinh viên sub=…`, `Đã gửi 1 điểm về Moodle …: 7.5/10 → 200`), có thể chiếu cạnh màn hình.

## 5. Gỡ lỗi

| Hiện tượng                                                    | Nguyên nhân thường gặp                                                                                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Trang lỗi "LMS này chưa được đăng ký với Classail"            | Platform ID trong Classail khác `$CFG->wwwroot` (kể cả cổng), hoặc chưa khai báo LMS (trang quản trị, `demo.sh` hàm `register_moodle`)                             |
| "… đang tắt. Liên hệ quản trị Classail."                      | Công tắc chung hoặc công tắc của Moodle này đang tắt (trang quản trị)                                                                                              |
| "Thông tin mở từ Moodle không hợp lệ"                         | Xem log API dòng `id_token bị từ chối: …` (sai Deployment ID, đồng hồ lệch quá 60 giây…)                                                                           |
| Đóng bài mà sổ điểm trống, log `Moodle từ chối cấp token AGS` | Moodle không tải được JWKS của Classail: kiểm `bin/moodle-docker-compose exec webserver curl http://host.docker.internal:3333/api/v1/lti/jwks`, bước HTTP security |
| Đóng bài mà không có dòng `Đã gửi … điểm`                     | Sinh viên chưa mở hoạt động từ Moodle (chưa có dòng `lti_resource_link_members`), hoặc hoạt động không có cột điểm                                                 |
| Moodle trả 409 khi gửi điểm                                   | Bản Score có `timestamp` không mới hơn bản đã ghi, tính theo **giây** (mục 10 của báo cáo)                                                                         |
| Bấm "Select content" mà không có gì                           | Tool chưa bật Deep Linking: chạy lại `setup-moodle.php`. Hộp thoại hiện trang lỗi Classail "Chỉ giảng viên…" khi người bấm không có vai trò Instructor             |
| Hộp chọn bài báo phiên chọn bài đã hết hạn                    | Quá 30 phút, hoặc đã gửi một lần: đóng hộp, bấm "Select content" lại                                                                                               |
| Moodle báo lỗi sau "Thêm vào Moodle"                          | Moodle không tải được JWKS của Classail (như dòng AGS ở trên) hoặc Client ID đã khai báo khác tool                                                                 |
| Trình duyệt chặn cửa sổ mới                                   | Cho phép popup với `localhost:8000`, hoặc mở thẳng `http://localhost:8000/mod/lti/view.php?id=<cmid>`                                                              |

## 6. Kịch bản thử (probes)

Thang điểm và luật `timestamp` của Moodle:

```bash
LTI_KEY_FILE=~/classail-moodle/classail-lti-key.pem LTI_CLIENT_ID=<Client ID> node tools/lti-moodle/probes/ags-probe.mjs '<lineitem URL>' <userId Moodle> 7.5 10
```

Lineitem URL và `userId` (`sub`) lấy ở bảng `lti_resource_links`, `lti_resource_link_members` của database `classail_lti`. Đổi điểm tối đa của hoạt động trên Moodle (ví dụ 100) trước khi chạy để thấy quy đổi.

Bàn giao phiên Supabase (`generateLink`) trên GoTrue chạy riêng, database tạm trong `classail-e2e-pg`:

```bash
docker exec classail-e2e-pg createdb -U postgres gotrue_lti
docker exec classail-e2e-pg psql -U postgres -d gotrue_lti -c 'create schema auth'
openssl rand -hex 32 > ~/classail-moodle/gotrue-jwt-secret
docker run -d --name classail-gotrue-lti -p 127.0.0.1:59999:9999 -e GOTRUE_API_HOST=0.0.0.0 -e PORT=9999 -e API_EXTERNAL_URL=http://localhost:59999 -e GOTRUE_DB_DRIVER=postgres -e 'DATABASE_URL=postgres://postgres@host.docker.internal:55432/gotrue_lti?sslmode=disable&search_path=auth' -e GOTRUE_DB_NAMESPACE=auth -e GOTRUE_SITE_URL=http://localhost:3000 -e GOTRUE_JWT_SECRET=$(cat ~/classail-moodle/gotrue-jwt-secret) -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_DISABLE_SIGNUP=true -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_SMTP_HOST=localhost -e GOTRUE_SMTP_PORT=2500 -e GOTRUE_SMTP_ADMIN_EMAIL=noreply@hcmus.edu.vn -e GOTRUE_MAILER_OTP_EXP=3600 supabase/auth:v2.177.0
```

```bash
GOTRUE_JWT_SECRET_FILE=~/classail-moodle/gotrue-jwt-secret node tools/lti-moodle/probes/generatelink-probe.mjs
```

SMTP trỏ vào cổng không có máy chủ: nếu GoTrue thử gửi email thì lệnh lỗi ngay, nên kết quả "ok" cũng chứng minh `generateLink` không gửi email.

## 7. Dọn

```bash
source ~/classail-moodle/env.sh && ~/classail-moodle/moodle-docker/bin/moodle-docker-compose down -v
```

```bash
docker rm -f classail-gotrue-lti; docker exec classail-e2e-pg dropdb -U postgres classail_lti
```
