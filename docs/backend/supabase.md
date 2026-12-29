# Kết nối Supabase

- Trạng thái (03/12/2026): **dự án Supabase dev dùng chung đã nối** (vùng Singapore, dùng từ 21/11/2026); đã áp mọi migration trong `apps/api/prisma/migrations` (mới nhất `20261203120000_quiz_moderation_admin_hide`) và đã seed dữ liệu mẫu HCMUS. `apps/web` đăng nhập bằng Supabase Auth và gọi API thật từ 15/11/2026.
- Thành viên **không làm mục 2 và không cần chạy mục 5** lần đầu: chỉ làm mục 3–4. Project URL và publishable key có sẵn trong `.vscode/settings.json` (biến `supabaseUrl`, `publishableKey`); `DATABASE_URL`, `DIRECT_URL` và `SUPABASE_SECRET_KEY` xin chủ dự án qua trình quản lý mật khẩu của nhóm.
- Database dùng chung cả nhóm: lệnh ghi dữ liệu, `db-seed` hay migration mới ảnh hưởng mọi người.
- Cách viết code backend sau khi nối: `apps/api/README.md`.
- Ba database dev, staging, production dùng vào việc gì và ai được ghi: [databases.md](databases.md).

## 1. Supabase dùng vào việc gì

| Thành phần                              | Dùng                                                                                   | Ai gọi                                                                                        |
| --------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Postgres                                | Toàn bộ dữ liệu nghiệp vụ (quiz, lớp, live, bài giao, tổ chức)                         | Chỉ NestJS, qua Prisma                                                                        |
| Auth                                    | Đăng ký, đăng nhập email, Google/Microsoft, xác minh email, đặt lại mật khẩu, phát JWT | Frontend gọi trực tiếp; NestJS xác thực JWT và dùng Admin API khi mời người chưa có tài khoản |
| Data API (PostgREST), Realtime, Storage | Không dùng ở MVP (realtime của live dùng Socket.IO trong NestJS, ADR-0003)             | Không ai                                                                                      |

Frontend **không** đọc ghi bảng qua Supabase. Mọi dữ liệu nghiệp vụ đi qua REST của NestJS (`docs/backend/rest-api.md`).

## 2. Tạo dự án (đã làm, giữ để tham khảo)

Dự án dev hiện tại do chủ dự án tạo ở vùng Singapore như bước 2, dùng từ 21/11/2026 (dự án dev cũ ở eu-west-1 đã thôi dùng; staging và production cũng ở Singapore, xem [databases.md](databases.md)). Ai còn chuỗi kết nối cũ thì xin lại `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SECRET_KEY` và lấy URL, publishable key mới ở `.vscode/settings.json`. Các bước cấu hình Auth dưới đây (3 đến 6) cần làm xong trước khi frontend nối Supabase Auth; khi làm thì đánh dấu lại ở đây.

1. Vào https://supabase.com/dashboard, tạo organization cho nhóm, mời thành viên ở **Organization → Team**.
2. **New project:** tên `classail-dev`, region **Southeast Asia (Singapore)** cho gần Việt Nam, đặt **Database password** đủ mạnh và lưu vào trình quản lý mật khẩu của nhóm (không gửi qua chat công khai).
3. **Authentication → URL Configuration:**
   - Site URL: `http://localhost:3000`
   - Redirect URLs: thêm `http://localhost:3000/**`, `https://<staging-domain>/auth/callback` và `https://<production-domain>/auth/callback`. Web gửi người dùng về `/auth/callback` sau khi nhà cung cấp xác thực; chỉ thêm domain staging/production thật vào danh sách cho phép.
4. **Authentication → Sign In / Providers → Email:** bật Email và **Confirm email** (BRD BR-TEA-01: xác minh email). Cùng trang: **Email OTP Length** `6`, **Email OTP Expiration** theo mục 10.
5. **Bật Google:** tạo OAuth client dạng Web application trong Google Cloud Console; thêm origin của localhost, staging và production. Ở **Authorized redirect URIs**, thêm callback của Supabase `https://<project-ref>.supabase.co/auth/v1/callback` (hoặc callback hiện trong trang provider). Bật Google trong Supabase **Authentication → Sign In / Providers → Google**, nhập Client ID và Client Secret.
6. **Bật Microsoft** (đăng ký ứng dụng ở [Microsoft Entra](https://entra.microsoft.com), rồi nhập vào Supabase; Supabase gọi nhà cung cấp này là Azure):
   - **Entra ID → App registrations → New registration.** Name là tên người dùng thấy ở màn đồng ý, ghi `Classail`. Supported account types chọn **Any Entra ID Tenant + Personal Microsoft accounts**: tài khoản trường của HCMUS nằm ở nhiều tenant khác nhau (`hcmus.edu.vn`, `student.hcmus.edu.vn`, `clc.fitus.edu.vn`), chọn một tenant thì các tenant còn lại không vào được. Redirect URI loại **Web**: `https://<project-ref>.supabase.co/auth/v1/callback`.
   - **Certificates & secrets → New client secret:** chép cột **Value** (không phải Secret ID), chỉ hiện một lần. Secret có hạn; hết hạn thì mọi người không đăng nhập được bằng Microsoft, nên đặt lịch nhắc thay trước hạn.
   - **Token configuration → Add optional claim → ID:** thêm `email` và `xms_edov`. Không thấy `xms_edov` trong danh sách thì thêm vào `optionalClaims.idToken` ở mục **Manifest**, theo [hướng dẫn của Supabase](https://supabase.com/docs/guides/auth/social-login/auth-azure). Có `xms_edov` thì Supabase mới biết chắc email đã được xác minh trước khi nối vào tài khoản có cùng email (RB-133).
   - **Supabase → Authentication → Sign In / Providers → Azure:** bật, nhập Application (client) ID và secret; **Azure Tenant URL để trống** (Supabase dùng `common`, nhận mọi tenant và tài khoản cá nhân).
   - **API permissions:** có `User.Read` của Microsoft Graph, loại Delegated (Entra thêm sẵn khi tạo ứng dụng).
   - Web xin quyền `email profile User.Read`: thiếu `profile` thì Microsoft không gửi họ tên; `User.Read` để lấy ảnh đại diện ngay sau khi đăng nhập (RB-150). Token của Microsoft không gửi cho API Classail; Supabase giữ nó trong phiên ở `localStorage` của trình duyệt (như token Google) tới lần làm mới phiên hay đăng xuất. Người đã đồng ý trước 28/12/2026 thấy màn đồng ý thêm một lần. Tenant của trường có thể bắt quản trị viên duyệt ứng dụng trước; khi đó người dùng thấy "Need admin approval" và đây không phải lỗi của Classail.
7. Dev và staging dùng chung một client (thêm callback của cả hai dự án Supabase); production dùng client và secret riêng. Secret chỉ nhập ở Dashboard Supabase, không đưa vào repo, biến `NEXT_PUBLIC_*` hay frontend. Kiểm tra cả hai provider trên từng môi trường; email đã xác minh phải nối vào tài khoản có cùng email, tài khoản chờ kích hoạt phải vào đúng tài khoản cũ, lời mời tổ chức vẫn ở trạng thái chờ chấp nhận, còn ORG_ADMIN vẫn chỉ dùng email/mật khẩu (RB-133). Dự án chưa bật nhà cung cấp nào thì nút đó trên web chỉ báo "Tính năng đang được phát triển": web hỏi `GET /auth/v1/settings` mỗi lần bấm, nên bật xong là nút chạy, không cần đổi biến hay deploy lại.
8. **Authentication → Emails:** sửa mẫu email xác minh và đặt lại mật khẩu sang tiếng Việt theo nội dung ở `apps/web/src/screens/common/EmailPreview.tsx`. Liên kết xác minh trỏ về `/verify-email`, liên kết đặt lại mật khẩu trỏ về `/reset-password`. Mẫu có đầu email (logo buồm bốn ô) ở `docs/operations/email.md` mục 2; ảnh lấy theo `{{ .SiteURL }}/email/header.png`. Supabase chỉ cho sửa mẫu sau khi bật SMTP riêng.
9. **Settings → Data API** (bản mới: **Integrations → Data API → Settings**): bỏ schema `public` khỏi **Exposed schemas**, vì frontend không đọc bảng qua Data API. Dashboard có thể không cho tắt hẳn Data API; khi đó vẫn an toàn nhờ RLS: migration bật RLS cho mọi bảng trong `public` (kể cả `_prisma_migrations` do Prisma tự tạo, migration `20261128100000_rls_prisma_migrations`) và không tạo policy nào, nên khoá công khai không đọc ghi được bảng nào. Bảng mới phải bật RLS ngay trong migration tạo bảng; e2e `access/row-level-security.spec.ts` báo lỗi nếu còn bảng tắt RLS. Kiểm tra nhanh: `curl -s "https://<ref>.supabase.co/rest/v1/_prisma_migrations?select=id&limit=1" -H "apikey: <khoá publishable>"` phải trả `[]` hoặc lỗi, không trả dòng nào.

Muốn tách hẳn dữ liệu thử của từng người: tạo thêm dự án riêng, hoặc chạy Supabase trên máy (mục 7).

## 3. Lấy khoá và chuỗi kết nối

| Giá trị                                                                    | Lấy ở đâu                                                                         | Dùng cho                             | Bí mật?                                                  |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------- |
| Project URL `https://<project-ref>.supabase.co`                            | **Project Settings → API Keys** hoặc nút **Connect**                              | Web và API                           | Không                                                    |
| Publishable key (`sb_publishable_…`; dự án cũ gọi là `anon` key)           | **Project Settings → API Keys**                                                   | Web (Supabase Auth trên trình duyệt) | Không, nhưng đừng đăng công khai                         |
| Secret key (`sb_secret_…`; dự án cũ gọi là `service_role` key)             | **Project Settings → API Keys**                                                   | Chỉ API (Admin API khi mời TH2)      | **Có.** Bỏ qua mọi quyền; không bao giờ đưa vào frontend |
| JWKS URL `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` | **Project Settings → JWT Keys**                                                   | API xác thực token đăng nhập         | Không                                                    |
| Legacy JWT secret                                                          | **Project Settings → JWT Keys** (chỉ khi dự án vẫn ký token bằng khoá dùng chung) | API, thay cho JWKS                   | **Có**                                                   |
| `DATABASE_URL`: Transaction pooler, cổng `6543`                            | Nút **Connect → ORMs → Prisma**                                                   | API khi chạy                         | **Có** (chứa mật khẩu database)                          |
| `DIRECT_URL`: Session pooler, cổng `5432`                                  | Nút **Connect → ORMs → Prisma**                                                   | Chạy migration                       | **Có**                                                   |

Dạng chuỗi kết nối (thay phần trong ngoặc nhọn):

```
DATABASE_URL="postgresql://postgres.{project-ref}:{db-password}@{pooler-host}:6543/postgres"
DIRECT_URL="postgresql://postgres.{project-ref}:{db-password}@{pooler-host}:5432/postgres"
```

- `{pooler-host}` có dạng `aws-…-<region>.pooler.supabase.com`, chép đúng từ nút Connect.
- Mật khẩu có ký tự đặc biệt (`@`, `#`, `/`, `:`) phải mã hoá URL, ví dụ `@` thành `%40`.
- API dùng Prisma 7 với driver `pg` (`@prisma/adapter-pg`), không cần thêm tham số `pgbouncer=true` như hướng dẫn Prisma cũ.
- Dùng pooler cho cả hai chuỗi. Chuỗi "Direct connection" (`db.{project-ref}.supabase.co`) chỉ có IPv6, thường không chạy được trong Docker hay mạng chỉ có IPv4.

## 4. Điền biến môi trường

Không commit tệp `.env` thật (đã nằm trong `.gitignore`). Chép từ tệp mẫu rồi điền:

```bash
cp apps/api/.env.example apps/api/.env
```

```bash
cp apps/web/.env.example apps/web/.env.local
```

`apps/api/.env`:

```
PORT=3333
WEB_ORIGIN=http://localhost:3000,http://localhost:3001   # web, rồi trang quản trị; địa chỉ đầu dùng cho liên kết trong email
DATABASE_URL=…            # Transaction pooler, cổng 6543
DIRECT_URL=…              # Session pooler, cổng 5432
SUPABASE_URL=https://{project-ref}.supabase.co
SUPABASE_SECRET_KEY=sb_secret_…
SUPABASE_JWKS_URL=https://{project-ref}.supabase.co/auth/v1/.well-known/jwks.json
# Chỉ khi dự án dùng legacy JWT secret thay cho JWKS:
# SUPABASE_JWT_SECRET=…
```

`apps/web/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:3333/api/v1
NEXT_PUBLIC_SUPABASE_URL=https://{project-ref}.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

Web luôn gọi API thật (không còn chế độ dữ liệu mẫu). Các biến tuỳ chọn khác (`NEXT_PUBLIC_DEV_LOGIN_PASSWORD`, `NEXT_PUBLIC_AUTH_DEV_BYPASS`, Turnstile, Sentry) xem `apps/web/.env.example`.

API kiểm tra biến môi trường khi khởi động (`src/config/env.validation.ts`): thiếu hoặc sai định dạng thì dừng ngay và in tên biến, không chạy nửa vời.

**Chạy bằng Docker** (`docs/docker.md`): service `api` đọc `apps/api/.env`, service `web` đọc `apps/web/.env.local`. Sửa `.env` xong chạy `docker compose restart api web`.

## 5. Tạo bảng và dữ liệu mẫu

Schema nằm ở `apps/api/prisma/schema.prisma` (dựng sẵn, chỉ chủ dự án duyệt thay đổi). Database dev dùng chung đã chạy hai lệnh dưới; chỉ chạy lại khi có migration mới trên `main`, khi cần khôi phục dữ liệu mẫu, hoặc khi nối một database mới (dự án riêng, Supabase trên máy):

```bash
pnpm nx run api:db-migrate
```

```bash
pnpm nx run api:db-seed
```

- `db-migrate` áp dụng mọi migration lên database của `DIRECT_URL`. Migration đầu tiên tạo bảng nghiệp vụ, bật RLS cho mọi bảng, và tạo trigger: khi Supabase Auth có người dùng mới (`auth.users`), tự thêm một dòng `public.accounts` cùng `id`.
- `db-seed` thêm dữ liệu mẫu HCMUS giống bản demo (tổ chức, tài khoản Nguyễn Thu Hà, Lê Quang Vinh, Trần Minh, quiz công khai). Tài khoản mẫu được tạo qua Supabase Admin API nên đăng nhập được bằng mật khẩu `SEED_PASSWORD` đặt trong `apps/api/.env` (bắt buộc khi có Supabase; hỏi chủ dự án, repo và tài liệu công khai nên không ghi lại mật khẩu). Chưa điền `SUPABASE_URL` và `SUPABASE_SECRET_KEY` thì seed chỉ chèn bảng `accounts`, không đăng nhập được.
- Tài khoản test theo vai trò trong seed:

  | Email                                               | Vai trò                                                                                               |
  | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
  | `canhan@hcmus.edu.vn`                               | Soạn quiz ngoài tổ chức, có quiz công khai, riêng tư, nháp và một quiz chờ duyệt                      |
  | `vanhanh@hcmus.edu.vn`                              | Quản trị nền tảng (`is_platform_admin`), hàng chờ có 1 quiz chờ duyệt và 3 báo cáo vi phạm            |
  | `vinh.lq@hcmus.edu.vn`                              | Quản trị tổ chức HCMUS                                                                                |
  | `ha.nt@hcmus.edu.vn`, `huy.pq@hcmus.edu.vn`         | Giảng viên HCMUS, có lớp và bài giao, gói Cá nhân Pro không hết hạn; tài khoản khác dùng gói Miễn phí |
  | `yen.lh@csc.hcmus.edu.vn`                           | Giảng viên Trung tâm Tin học                                                                          |
  | `phong.nt@hcmus.edu.vn`                             | Nhiều vai trò: Giảng viên Trung tâm Tin học và Người học HCMUS                                        |
  | `minh.tran@hcmus.edu.vn`                            | Người học HCMUS, có lời mời đang chờ từ Trung tâm Tin học                                             |
  | `learner01@hcmus.edu.vn` … `learner25@hcmus.edu.vn` | Người học HCMUS trong lớp                                                                             |

- Seed cho mọi tài khoản mẫu đồng ý sẵn điều khoản bản hiện hành (`LEGAL_TERMS_VERSION`), nên đăng nhập xong vào thẳng trang làm việc.
- Đăng nhập nhanh: đặt `NEXT_PUBLIC_DEV_LOGIN_PASSWORD` trong `apps/web/.env.local` bằng mật khẩu seed thì trang đăng nhập hiện các tài khoản trên, bấm một lần là vào. Không đặt biến này ở staging hay production: khung tự ẩn và mật khẩu không nằm trong bundle. Database production cũng không chạy seed nên không có các tài khoản này.
- Chạy trong Docker thì thêm tiền tố `docker compose run --rm workspace`, ví dụ `docker compose run --rm workspace pnpm nx run api:db-migrate`.

Trigger tạo trong migration đầu tiên, bản hiện tại ở `20261225090000_account_name_from_oauth` (để hiểu, không cần chạy tay):

```sql
create function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.accounts (id, email, name, locale)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(btrim(new.raw_user_meta_data->>'name'), ''),
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      split_part(new.email, '@', 1)
    ),
    case when new.raw_user_meta_data->>'locale' = 'EN' then 'EN'::"Locale" else 'VI'::"Locale" end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
```

Frontend gửi tên hiển thị và ngôn ngữ đang hiển thị khi đăng ký qua `options.data.name`, `options.data.locale` của `supabase.auth.signUp`, trigger đọc lại từ `raw_user_meta_data`. Google gửi họ tên ở cả `name` và `full_name`, Microsoft chỉ có `full_name`; không có tên thì lấy phần đầu email.

## 6. Kiểm tra đã nối được

1. Chạy API (`pnpm nx serve api` hoặc `docker compose up`).
2. Mở http://localhost:3333/api/v1/health. Kết quả đúng: `{"status":"ok","database":"up"}`.
3. Mở http://localhost:3333/api/docs, bấm **Authorize**, dán access token lấy từ frontend sau khi đăng nhập (trong DevTools: `(await supabase.auth.getSession()).data.session.access_token`), gọi thử `GET /me`.

## 7. Chạy Supabase trên máy (tuỳ chọn)

Cần Docker. Hợp khi mạng yếu hoặc muốn dữ liệu riêng:

```bash
npx supabase@latest init
```

```bash
npx supabase@latest start
```

`supabase start` in ra API URL (`http://127.0.0.1:54321`), DB URL (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`), publishable và secret key. Điền vào `.env` như mục 4, dùng cùng DB URL cho `DATABASE_URL` và `DIRECT_URL`. Email xác minh khi chạy trên máy không gửi ra ngoài; xem ở Inbucket tại địa chỉ `supabase start` in ra. Dừng bằng `npx supabase@latest stop`.

## 8. Gặp lỗi

| Hiện tượng                                    | Nguyên nhân thường gặp                                                                                               | Cách sửa                                                                                                                                                                |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `P1001: Can't reach database server`          | Dùng chuỗi Direct connection (IPv6) hoặc sai host                                                                    | Dùng chuỗi pooler ở mục 3                                                                                                                                               |
| `Tenant or user not found`                    | User trong chuỗi pooler thiếu phần dự án                                                                             | User phải là `postgres.{project-ref}`, không phải `postgres`                                                                                                            |
| `prepared statement "…" already exists`       | Chạy migration bằng chuỗi Transaction pooler (6543)                                                                  | Migration dùng `DIRECT_URL` (Session pooler, 5432); `DATABASE_URL` cổng 6543 chỉ để API chạy                                                                            |
| `password authentication failed`              | Mật khẩu có ký tự đặc biệt chưa mã hoá                                                                               | Mã hoá URL mật khẩu, hoặc đặt lại mật khẩu database ở **Project Settings → Database**                                                                                   |
| API trả `401 UNAUTHENTICATED` dù đã đăng nhập | Sai `SUPABASE_JWKS_URL`, hoặc dự án dùng legacy JWT secret                                                           | Kiểm tra mục **JWT Keys**; dùng `SUPABASE_JWT_SECRET` nếu dự án chưa chuyển sang khoá ký mới                                                                            |
| Không nhận được email xác minh                | Máy chủ email mặc định của Supabase chỉ gửi tới thành viên trong Team của organization và giới hạn vài email mỗi giờ | Khi phát triển: thêm người thử vào Team, hoặc xác nhận tay ở **Authentication → Users**. Trước pilot: cấu hình SMTP riêng ở **Authentication → Emails → SMTP Settings** |
| Đăng ký xong không có dòng trong `accounts`   | Chưa chạy migration nên thiếu trigger                                                                                | Chạy `pnpm nx run api:db-migrate`                                                                                                                                       |

## 9. Quy tắc an toàn

- Secret key và mật khẩu database chỉ nằm trong `apps/api/.env` trên máy mình và trình quản lý mật khẩu của nhóm. Lỡ đưa lên Git hay chat thì báo chủ dự án để tạo khoá mới ngay (**Project Settings → API Keys**, **Database → Reset password**).
- Không dán chuỗi kết nối hay khoá vào issue Jira, PR hay ảnh chụp màn hình.
- Mỗi môi trường (dev, staging, production) một dự án Supabase riêng; không thử nghiệm trên database của pilot ([databases.md](databases.md)).

## 10. Xác minh email và đặt lại mật khẩu bằng mã

Email xác minh đăng ký và email đặt lại mật khẩu có cả mã 6 số lẫn nút liên kết; mã là cách chính (SCRUM-230). Hộp thư trường (Microsoft 365) có thể mở trước liên kết dùng một lần để quét nên liên kết hết hiệu lực trước khi người dùng bấm; mã thì không bị như vậy, và người đọc email trên điện thoại vẫn gõ mã vào máy tính được. Web chỉ gọi Supabase Auth trên trình duyệt, không có Route Handler hay Server Action.

| Luồng                      | Trang                                   | Web gọi                                             | Nhập đúng mã                                                                                                   |
| -------------------------- | --------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Xác minh email khi đăng ký | `/verify-email?email=…` (C-03)          | `signUp`, gửi lại bằng `resend({ type: 'signup' })` | `verifyOtp({ email, token, type: 'email' })`: email đã xác minh, có phiên; tải `/me` rồi vào app như đăng nhập |
| Quên mật khẩu              | `/forgot-password` (C-05), bước nhập mã | `resetPasswordForEmail`, gửi lại bằng chính hàm này | `verifyOtp({ email, token, type: 'recovery' })`: có phiên khôi phục, sang `/reset-password` đặt mật khẩu mới   |

- Hàm dùng chung: `verifyEmailCode(email, code, type)` trong `libs/shared/web-core/src/supabase.ts`. `type` là `'email'` (thay cho `'signup'` đã cũ trong kiểu `EmailOtpType` của `@supabase/auth-js`) hoặc `'recovery'`. Hàm bỏ khoảng trắng, gạch nối khi người dùng dán mã.
- Mã sai và mã hết hạn Supabase trả cùng một lỗi (`otp_expired`, "Token has expired or is invalid"), nên trang báo chung "Mã không đúng hoặc đã hết hạn" và gợi ý gửi lại. Supabase giới hạn số lần thử mã theo IP; vượt ngưỡng thì trang báo thao tác quá nhanh.
- Liên kết cũ vẫn chạy: nút trong email xác minh mở `/login`, nút trong email đặt lại mở `/reset-password` (Supabase đọc phiên từ URL, `detectSessionInUrl`). Mã và liên kết trong một email dùng chung một lần; gửi lại thì mã và liên kết cũ hết hiệu lực.
- Cấu hình ở **Authentication → Sign In / Providers → Email**: **Email OTP Length** `6` (đổi thì đổi cả `EMAIL_OTP_LENGTH`), **Email OTP Expiration** `3600` (1 giờ, chủ dự án chốt 01/12/2026) là một hạn chung cho mã và liên kết của mọi email dùng OTP, tối đa 86400 giây (24 giờ). Không đặt được hạn riêng cho xác minh và đặt lại; giá trị phải khớp câu "có hiệu lực …" trong mẫu email ([email.md](../operations/email.md) mục 2).
- Mẫu email có `{{ .Token }}` ở [email.md](../operations/email.md) mục 2 bước 4; dán lên từng dự án Supabase (dev, staging, release). Mẫu chưa có `{{ .Token }}` thì người dùng chỉ có liên kết, ô nhập mã không dùng được.
