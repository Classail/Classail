# Kế hoạch kiểm thử bản phát hành v1.0

Kế hoạch kiểm thử Classail từ nay tới bản phát hành v1.0 ngày 25/12/2026. Nghiệp vụ theo `docs/brd/IAP_BRD_MVP_v1.0.md`; mọi test case dẫn mã BR, RB, AC, NFR của BRD. Test case nằm ở [test-cases/](test-cases/), cách chạy từng bộ tự động ở [e2e.md](e2e.md), [web-e2e.md](web-e2e.md), [ci-cd.md](ci-cd.md).

## 1. Phạm vi

Trong phạm vi: mọi tính năng thuộc v1.0 ở BRD mục 7 (trừ mục 7.7), trên web `apps/web`, trang quản trị và API `apps/api`, cùng database, realtime và đường ống CI/CD.

Ngoài phạm vi:

- Tính năng v1.1 (BRD mục 7.7): trò chơi, phòng thi, đồng hồ phòng thi, bài kiểm tra giấy, AI chấm tự luận, app di động (repo `Classail/classail-mobile`).
- So ảnh giao diện (visual regression), chạy trên nhiều trình duyệt (bộ web e2e chỉ dùng Chromium), đo tải theo lịch. Đo tải chạy tay theo [load-test.md](load-test.md) trước nghiệm thu.
- Kiểm thử xâm nhập bởi bên ngoài. Bảo mật chỉ kiểm các lớp ở mục 2.6.

## 2. Các miền kiểm thử

Bảy miền kỹ thuật, cộng kiểm thử chức năng theo mô-đun (mục 4). Mỗi miền nói rõ kiểm gì, bằng gì và chạy khi nào.

| Miền            | Công cụ                                                                | Chạy ở đâu                                      | Khi nào                                              |
| --------------- | ---------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| API và hợp đồng | Jest + axios trong `apps/api-e2e`, Swagger `/api/docs-json`            | Postgres tạm trong CI, Postgres Docker trên máy | Mọi PR đổi `api`, `contracts`                        |
| Tự động hoá web | Playwright trong `apps/web-e2e`                                        | Bản build `next start` + API build trong CI     | Mọi PR đổi `web`, `api`, `contracts`                 |
| CI/CD           | actionlint, bước chặn sửa migration, smoke sau deploy                  | GitHub Actions                                  | PR đổi workflow; mọi PR; sau mỗi lần deploy          |
| Database        | `api-e2e:db-check`, `apps/api-e2e/src/database`                        | Postgres tạm                                    | Mọi PR đổi `api`                                     |
| Realtime        | `apps/api-e2e/src/realtime`, unit `live.gateway.spec.ts`               | Postgres tạm, Socket.IO thật                    | Mọi PR đổi `api`                                     |
| Bảo mật         | `apps/api-e2e/src/security`, `src/access`, unit của guard              | Postgres tạm                                    | Mọi PR đổi `api`                                     |
| Trợ năng (a11y) | `@axe-core/playwright` trong `apps/web-e2e/src/a11y.spec.ts`, kiểm tay | Bản build trong CI; trình đọc màn hình trên máy | Mọi PR đổi `web`; một vòng kiểm tay trước nghiệm thu |

### 2.1. API và hợp đồng

- Swagger và `docs/backend/rest-api.md` khớp hai chiều: route nào có trong API cũng có dòng trong tài liệu, không có dòng thừa hay trùng (`contract/openapi-vs-docs.spec.ts`).
- Lỗi theo RFC 9457: `application/problem+json` đủ `type`, `title`, `status`, `code`; `code` thuộc `ERROR_CODES` của `@classail/contracts`.
- Luồng nghiệp vụ qua HTTP thật: live, bài giao, lớp, tổ chức, quyền truy cập chéo (các thư mục khác trong `apps/api-e2e/src`).
- Đổi request hay response thì sửa `libs/shared/contracts`, `rest-api.md` và `apps/api/http/*.http` trong cùng PR (`AGENTS.md`); test hợp đồng đỏ khi quên tài liệu.

### 2.2. Tự động hoá web

- Luồng chính từ đầu tới cuối trên trình duyệt: khách vào live bằng PIN và trả lời, người học làm và nộp bài giao, giảng viên soạn quiz có lưu tự động, trang công khai không lỗi, giao diện Tối lưu theo tài khoản.
- Đăng nhập bằng chế độ bypass dev (`aq-dev-account`), không qua Supabase Auth. Đăng nhập thật, quên mật khẩu, mã OTP kiểm tay trên staging (rủi ro R-03).
- Ca ứng viên ưu tiên tiếp theo: TC-ACC-010 (returnTo), TC-ASG-008, TC-PUB-028 (khách tự chơi), TC-NFR-006 (đổi ID trên URL), TC-NFR-033 (REST dự phòng khi mất socket).

### 2.3. CI/CD

- Workflow sai cú pháp, tham chiếu output không có, lỗi shell: `actionlint.yml`.
- Migration đã có bị sửa, xoá, đổi tên: bước "Không sửa migration đã có" trong `ci.yml`.
- Bản deploy lên nhưng hỏng: `tools/scripts/smoke-after-deploy.mjs` sau `deploy-staging` và trước khi đẩy nhánh `release` ở `deploy-production`.
- Các workflow còn lại (deploy, quay lại bản cũ, Jira) kiểm tay theo TC-TEC-034 đến TC-TEC-042 trước khi dựng production.

### 2.4. Database

- `schema.prisma` không lệch migration, seed chạy lại không đổi dữ liệu (`api-e2e:db-check`).
- Ràng buộc unique, unique có điều kiện, khoá ngoại, check chặn dữ liệu sai ngay ở database (`database/constraints.spec.ts`); mỗi ca chạy trong giao dịch rồi rollback.
- RLS bật trên mọi bảng `public`, publishable key không đọc ghi được bảng (TC-NFR-020, TC-NFR-021).
- Sao lưu và thử khôi phục một lần trước nghiệm thu (TC-NFR-045).

### 2.5. Realtime

- Bắt tay Socket.IO từ chối người không có quyền; tín hiệu `live.changed` tới đúng người và chỉ kèm `state` (ba lý do cả phòng) hoặc `answered` (chỉ chủ phiên), không có đáp án (ADR-0016; `realtime/live-socket.spec.ts`).
- Nối lại sau mất mạng và REST dự phòng (TC-LIV-026, TC-NFR-032, TC-NFR-033). Mất mạng và lệch đồng hồ trên thiết bị thật kiểm tay theo [network-and-clock.md](network-and-clock.md).
- Hai instance qua Redis adapter và đo tải 1000 người kiểm tay trên staging (TC-NFR-035, TC-NFR-036).

### 2.6. Bảo mật

- Mọi route cần đăng nhập trả 401 khi không có token, không route nào 5xx (`security/unauthenticated.spec.ts`).
- Quyền truy cập chéo giữa giảng viên, người học, khách (`access/cross-access.spec.ts`, TC-NFR-001 đến TC-NFR-004).
- Giới hạn tần suất trả 429 kèm `Retry-After` (`security/rate-limit.spec.ts`).
- Không lộ đáp án trước khi công bố, không lộ email ở bảng xếp hạng, log và Sentry đã làm sạch (TC-NFR-008 đến TC-NFR-010, TC-NFR-028).
- Bản build production không có bypass hay đăng nhập nhanh (TC-NFR-019, kiểm tay trước khi phát hành).

### 2.7. Trợ năng

- axe WCAG 2.1 A, AA trên trang chủ, đăng nhập, vào phòng, Khám phá, thư viện quiz, trang học. Lỗi đã biết ghi trong `KNOWN` của `a11y.spec.ts` kèm lý do; lỗi mới làm CI đỏ.
- Bàn phím, trình đọc màn hình, bề ngang 360px, lỗi không chỉ bằng màu: kiểm tay theo TC-NFR-039 đến TC-NFR-042 (NFR-05).

## 3. Mức kiểm thử và quy ước test case

Mỗi test case có các trường: Đối chiếu (mã BRD), Ưu tiên, Loại, Mức, Tự động, Tiền điều kiện, Bước, Kết quả mong đợi.

| Trường  | Giá trị                                                                                                                                                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ưu tiên | P1: chặn phát hành nếu lỗi. P2: phải chạy trước nghiệm thu. P3: chạy khi còn thời gian.                                                                                                                                                  |
| Mức     | Unit (`*.spec.ts` trong `apps/api`, `apps/web`), API e2e (`apps/api-e2e`), Web e2e (`apps/web-e2e`), CI (bước trong `.github/workflows`), Kiểm tay.                                                                                      |
| Tự động | Đã có: có test tự động, ghi tệp và tên ca. Một phần: test tự động phủ một số bước, phần còn lại ghi rõ. Ứng viên: nên viết test tự động ở mức ghi kèm. Kiểm tay: chỉ kiểm được bằng tay. Gộp vào TC-…: trùng với ca khác, chạy ở ca kia. |
| Loại    | Chức năng, Kiểm tra đầu vào, Phân quyền, Bảo mật, Dữ liệu, Realtime, Giao diện, Ngôn ngữ, Trợ năng, Hiệu năng, CI/CD.                                                                                                                    |

Mã test case giữ cố định: ca trùng không xoá mà ghi "Gộp vào", để tài liệu và Bug đã dẫn mã không lệch. Thêm ca mới thì lấy số tiếp theo của tệp.

Dữ liệu mẫu chỉ dùng HCMUS theo seed (`apps/api/prisma/seed.ts`): email `@hcmus.edu.vn`, mã môn `CSC…`. Tài khoản `yen.lh@csc.hcmus.edu.vn` thuộc tổ chức thứ hai của seed (tên miền con của HCMUS), dùng cho ca hai tổ chức.

## 4. Test case theo mô-đun

| Tệp                                                           | Mô-đun                                           | Số ca | P1  | Đã có | Một phần | Ứng viên | Kiểm tay | Gộp |
| ------------------------------------------------------------- | ------------------------------------------------ | ----- | --- | ----- | -------- | -------- | -------- | --- |
| [tai-khoan.md](test-cases/tai-khoan.md)                       | Tài khoản, cá nhân hoá, ngôn ngữ, giao diện      | 46    | 18  | 13    | 1        | 26       | 6        | 0   |
| [to-chuc.md](test-cases/to-chuc.md)                           | Tổ chức, thành viên, trang quản trị              | 46    | 18  | 22    | 0        | 19       | 4        | 1   |
| [soan-quiz.md](test-cases/soan-quiz.md)                       | Soạn và xuất bản quiz, 8 dạng câu                | 50    | 18  | 25    | 1        | 18       | 6        | 0   |
| [live.md](test-cases/live.md)                                 | Quiz trực tiếp                                   | 51    | 26  | 35    | 0        | 14       | 2        | 0   |
| [bai-tu-lam.md](test-cases/bai-tu-lam.md)                     | Bài tự làm, giao bài, theo dõi                   | 47    | 26  | 17    | 2        | 26       | 2        | 0   |
| [lop-mon.md](test-cases/lop-mon.md)                           | Lớp, môn, bảng điểm                              | 50    | 28  | 27    | 0        | 21       | 2        | 0   |
| [cong-khai-kiem-duyet.md](test-cases/cong-khai-kiem-duyet.md) | Quiz công khai, kiểm duyệt, quản trị nền tảng    | 49    | 19  | 21    | 0        | 27       | 1        | 0   |
| [phi-chuc-nang.md](test-cases/phi-chuc-nang.md)               | Bảo mật, realtime, trợ năng, hiệu năng, vận hành | 47    | 33  | 18    | 1        | 14       | 12       | 2   |
| [ky-thuat.md](test-cases/ky-thuat.md)                         | Hợp đồng API, database, CI/CD                    | 48    | 20  | 17    | 3        | 10       | 12       | 6   |
| Tổng                                                          |                                                  | 434   | 206 | 195   | 8        | 175      | 47       | 9   |

## 5. Môi trường và dữ liệu

| Môi trường  | Dùng cho                                                    | Database                                                   | Ghi chú                                                                                                           |
| ----------- | ----------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Máy cá nhân | Viết và chạy unit, API e2e, web e2e, db-check               | Postgres Docker cục bộ (ví dụ cổng 55432), migrate và seed | Không chạy test ghi dữ liệu lên Supabase dev dùng chung (`AGENTS.md`). `db-check` từ chối host không phải cục bộ. |
| CI          | Mọi bộ tự động ở mục 2                                      | Postgres service tạm của từng job                          | `E2E_STRICT=true`; web e2e chạy trên bản build.                                                                   |
| Staging     | Kiểm tay theo test case, buổi thử người dùng, đo tải, smoke | Dự án Supabase staging                                     | Smoke chỉ đọc. Ca kiểm tay ghi dữ liệu dùng tài khoản mẫu HCMUS của staging (`docs/staging.md`).                  |
| Production  | Smoke sau phát hành                                         | Dự án Supabase production                                  | Chỉ smoke đọc; không chạy test ghi dữ liệu.                                                                       |

## 6. Tiêu chí

Bắt đầu vòng kiểm tay trên staging khi:

- CI xanh trên `main`, staging đã deploy commit đó và smoke đạt.
- Các tính năng của vòng đã merge; task ở trạng thái Testing trên Jira.

Kết thúc kiểm thử, đủ điều kiện phát hành v1.0 khi:

- Mọi ca P1 đạt, hoặc lỗi còn lại đã được chủ dự án chấp nhận và ghi trong Bug.
- Không còn Bug S1, S2 mở (`docs/bug-workflow.md` mục 3).
- Mỗi AC thuộc v1.0 có ít nhất một ca đạt trong vòng cuối (bảng ở mục 9).
- CI xanh, gồm API e2e, web e2e, db-check, a11y; smoke staging đạt với bản sẽ phát hành.
- Đã làm xong các ca kiểm tay bắt buộc: sao lưu và khôi phục, đo tải, mất mạng trên thiết bị thật, production không có bypass.

## 7. Lịch

Theo mốc ở `docs/onboarding.md` mục 2; người nhận từng việc xem Jira.

| Thời gian | Việc                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 05–13/12  | Merge các bộ kiểm thử mới; viết test tự động cho ca Ứng viên P1 theo mô-đun; mỗi người làm task tính năng thêm test cho phần mình.   |
| 14–16/12  | Buổi thử với giảng viên và sinh viên HCMUS trên staging ([user-trial.md](user-trial.md)); song song chạy tay ca P1, P2 trên staging. |
| 17–19/12  | Sửa lỗi theo Bug; chạy lại ca liên quan; đo tải, mất mạng trên thiết bị thật, sao lưu và khôi phục.                                  |
| 20–23/12  | Đóng băng tính năng; vòng hồi quy cuối: toàn bộ P1, P2 kiểm tay chưa tự động, đối chiếu AC.                                          |
| 24/12     | Nghiệm thu với bảng ở mục 9; dựng production, kiểm TC-TEC-040 đến TC-TEC-043.                                                        |
| 25/12     | Phát hành v1.0; smoke production.                                                                                                    |

## 8. Vai trò, ghi kết quả và lỗi

- Chủ dự án: duyệt kế hoạch, phân loại Bug mỗi sáng, chấp nhận lỗi còn lại khi nghiệm thu.
- Người làm task tính năng: thêm hoặc sửa test case và test tự động cho phần mình trong cùng PR; sửa lỗi phải có test tái hiện (`docs/bug-workflow.md`).
- Người kiểm khu vực trên staging: chạy ca kiểm tay của mô-đun được giao, ghi kết quả vào task kiểm thử trên Jira (mã ca, đạt hay lỗi, ngày, commit staging).
- Lỗi ghi thành Bug trên Jira theo `docs/bug-workflow.md`, mục "Liên quan" ghi mã test case.

## 9. Rủi ro

| Mã   | Rủi ro                                                                                                                                                           | Cách giảm                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| R-01 | Còn 175 ca Ứng viên chưa tự động, hồi quy cuối phải chạy tay nhiều                                                                                               | Ưu tiên tự động ca P1 trước 13/12; ca P3 chỉ chạy khi còn thời gian                                 |
| R-02 | Test realtime và web e2e chập chờn trên CI                                                                                                                       | Web e2e chạy một worker, thử lại một lần, giữ trace khi lỗi; không chờ cố định, chờ theo trạng thái |
| R-03 | Bộ tự động đăng nhập bằng bypass dev, không phủ Supabase Auth                                                                                                    | Kiểm tay đăng ký, đăng nhập, quên mật khẩu, OTP trên staging mỗi vòng (TC-ACC-001 đến TC-ACC-017)   |
| R-04 | Ghi nhầm dữ liệu test lên Supabase dev dùng chung                                                                                                                | Test chạy trên Postgres Docker; `db-check` chặn host không phải cục bộ                              |
| R-05 | Staging trên Render ngủ khi không dùng, lần gọi đầu chậm                                                                                                         | Workflow deploy chờ `/health` trước smoke; buổi thử gọi trước vài phút                              |
| R-06 | Các tính năng từ góp ý người dùng (giải thích đáp án, thêm đáp án chấp nhận, sửa bài đã giao, cảnh báo Công khai, thêm một sinh viên) còn TODO, endpoint trả 501 | Ca liên quan (ví dụ TC-LIV-048, TC-ASG-031 đến TC-ASG-034) để Ứng viên, viết test khi code xong     |
| R-07 | Phạm vi AI kiểm duyệt có thể đổi giữa v1.0 và v1.1                                                                                                               | TC-PUB-046 đến TC-PUB-049 tách riêng; các ca duyệt tay khác chạy được khi không có khoá AI          |

Khi soạn test case, đọc code thấy 26 điểm có thể lệch BRD. Ngày 05/12/2026 mỗi điểm được xác minh trên commit `72dfe73` (bản đang chạy trên staging) và phản biện độc lập; 18 điểm là lỗi thật và đã ghi Bug ở trạng thái Idea, nhãn `qa`. Ca kiểm thử liên quan chạy lại sau khi Bug được sửa.

| Bug       | Mức | Hiện tượng                                                                                       |
| --------- | --- | ------------------------------------------------------------------------------------------------ |
| SCRUM-293 | S3  | API không chặn tài khoản chưa đồng ý điều khoản (RB-62), chỉ web chặn                            |
| SCRUM-294 | S3  | Lời mời Người học của quản trị viên tự thành JOINED, người nhận không được chấp nhận hay từ chối |
| SCRUM-295 | S3  | Trang kích hoạt ghi "tối đa 3 lần" gửi lại email, RB-57 là 5                                     |
| SCRUM-296 | S3  | Ảnh bìa, tệp nhập quá 2 MB trả 413 tiếng Anh; ảnh GIF, SVG đổi đuôi vẫn được nhận                |
| SCRUM-297 | S3  | Màn host, mã QR live lớp ghi cần tài khoản, trái RB-22, RB-58                                    |
| SCRUM-298 | S3  | Người bị loại ở live lớp không vào lại được bằng MSSV (RB-41, RB-58)                             |
| SCRUM-299 | S3  | Không lưu được quiz hợp lệ có body trên 100 KB (TC-TEC-011)                                      |
| SCRUM-300 | S4  | Route POST tạo mới không trả header `Location`                                                   |
| SCRUM-301 | S3  | Chạy tay `deploy-staging` nhận SHA không thuộc `main`                                            |
| SCRUM-302 | S3  | Xoá tài khoản trả 204 dù Supabase Admin lỗi, email không đăng ký lại được (RB-63)                |
| SCRUM-303 | S3  | Màn điều khoản ghi "đã được cập nhật" cho tài khoản mới; chú thích Đăng xuất sai                 |
| SCRUM-304 | S3  | Trang quản trị: nhãn TH1 hứa gửi email (RB-95), ghi chú vai trò trái RB-46                       |
| SCRUM-305 | S3  | Nhập danh sách lớp nhận MSSV không đủ 8 chữ số (RB-56)                                           |
| SCRUM-306 | S3  | Giới hạn gửi lại kích hoạt đếm theo giảng viên, không theo từng sinh viên (RB-57)                |
| SCRUM-307 | S3  | Năm học nhận giá trị không liên tiếp như "2026-2028"                                             |
| SCRUM-308 | S3  | Trang tự chơi bỏ qua 5 dạng câu dù API chấm được mọi dạng (BR-GST-06)                            |
| SCRUM-309 | S3  | Tên quá 16 ký tự ở live mở trả `VALIDATION_FAILED` thay vì `NAME_INVALID`                        |
| SCRUM-310 | S3  | Lỗi UUID sai và route không tồn tại trả thông báo tiếng Anh                                      |

Tám điểm còn lại không ghi Bug:

- Đã có task: gỡ thành viên xoá hẳn dòng (task giữ MSSV khi loại, đang làm); kết quả cá nhân sau live và giải thích đáp án (task giải thích đáp án); hộp đóng bài ghi "không mở lại được" (task mở lại bài giao, PR #218).
- Đúng thiết kế: nhập tối đa 100 câu mỗi lần vì một lần nhập ghi vào một quiz và RB-01 chỉ cho quiz tối đa 100 câu (đã hạ từ 200 có chủ ý; câu chữ RB-61 cần cập nhật); giới hạn vào phòng bằng PIN đếm theo IP; không lộ đáp án các dạng câu mới trước công bố.
- Quyết định đã có: công cụ chọn người, chia nhóm của lớp hiện ở v1.0 theo quyết định 29/11; BRD còn ghi v1.1, cần sửa BRD cho khớp.
- Giới hạn vận hành đã ghi nhận: `health-check` chạy theo lịch của GitHub nên có thể trễ hơn 5 phút (`docs/operations/runbook.md`).

## 10. Bảng đối chiếu AC và test case

Cột "Tự động" đếm số ca Đã có trên tổng số ca dẫn AC đó (không tính ca đã gộp). Sinh lại bảng khi thêm ca bằng cách đếm cột Đối chiếu trong các tệp `test-cases/*.md`.

| AC    | Test case                                                                                                                                                                                     | Tự động               |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| AC-01 | TC-QZ-008, TC-QZ-009, TC-QZ-010, TC-QZ-011, TC-QZ-012, TC-QZ-015, TC-QZ-019                                                                                                                   | 5/7 đã có             |
| AC-02 | TC-LIV-006, TC-LIV-014, TC-LIV-015, TC-LIV-018, TC-LIV-022, TC-LIV-035, TC-LIV-042                                                                                                            | 7/7 đã có             |
| AC-03 | TC-LIV-020, TC-LIV-021, TC-LIV-023                                                                                                                                                            | 2/3 đã có             |
| AC-04 | TC-ASG-008, TC-ASG-009, TC-ASG-010, TC-ASG-011, TC-ACC-010                                                                                                                                    | 2/5 đã có             |
| AC-05 | TC-ASG-017, TC-ASG-018, TC-ASG-019                                                                                                                                                            | 3/3 đã có             |
| AC-06 | TC-ASG-020, TC-ASG-021                                                                                                                                                                        | 1/2 đã có             |
| AC-07 | TC-ASG-024, TC-LIV-049                                                                                                                                                                        | 1/2 đã có             |
| AC-08 | TC-ASG-007, TC-ASG-030, TC-TEC-028, TC-LIV-028, TC-LIV-043, TC-NFR-001, TC-NFR-002, TC-NFR-003, TC-NFR-004, TC-NFR-006, TC-QZ-018, TC-QZ-025                                                  | 8/12 đã có            |
| AC-09 | TC-LIV-019, TC-LIV-026, TC-LIV-027, TC-NFR-008, TC-NFR-009, TC-NFR-032                                                                                                                        | 4/6 đã có             |
| AC-10 | TC-TEC-019, TC-TEC-023, TC-TEC-037, TC-TEC-045, TC-NFR-045, TC-NFR-046, TC-NFR-047                                                                                                            | 1/7 đã có, 1 một phần |
| AC-11 | TC-CLS-008, TC-CLS-012, TC-CLS-013, TC-CLS-015, TC-CLS-016                                                                                                                                    | 4/5 đã có             |
| AC-12 | TC-ASG-006, TC-ASG-040, TC-ASG-043, TC-CLS-006, TC-CLS-030, TC-CLS-031                                                                                                                        | 2/6 đã có             |
| AC-13 | TC-LIV-025, TC-LIV-026, TC-LIV-027                                                                                                                                                            | 2/3 đã có             |
| AC-14 | TC-LIV-008, TC-LIV-036, TC-LIV-037, TC-LIV-038, TC-LIV-039                                                                                                                                    | 5/5 đã có             |
| AC-15 | TC-LIV-029, TC-LIV-030, TC-LIV-031                                                                                                                                                            | 2/3 đã có             |
| AC-16 | TC-LIV-010, TC-LIV-040                                                                                                                                                                        | 1/2 đã có             |
| AC-17 | TC-CLS-003, TC-QZ-004, TC-ORG-001, TC-ORG-002, TC-ORG-009, TC-ORG-010, TC-ORG-011, TC-ORG-014, TC-ORG-019, TC-ORG-027, TC-ORG-028, TC-ORG-035, TC-ORG-036, TC-ORG-037, TC-ORG-038, TC-ORG-046 | 8/16 đã có            |
| AC-18 | TC-PUB-004, TC-PUB-024, TC-PUB-028, TC-PUB-045, TC-CLS-003                                                                                                                                    | 2/5 đã có             |
| AC-19 | TC-ASG-026, TC-ASG-046, TC-ASG-047, TC-LIV-046, TC-LIV-047, TC-QZ-013, TC-QZ-014, TC-QZ-016                                                                                                   | 2/8 đã có             |
| AC-21 | TC-CLS-023, TC-CLS-025, TC-CLS-038                                                                                                                                                            | 2/3 đã có             |
| AC-22 | TC-LIV-032, TC-LIV-033, TC-LIV-034, TC-CLS-041, TC-CLS-042, TC-CLS-043, TC-CLS-044                                                                                                            | 5/7 đã có             |
| AC-23 | TC-TEC-030, TC-ACC-019, TC-ACC-020, TC-ACC-025, TC-ACC-026, TC-ACC-027, TC-ACC-028, TC-ACC-031                                                                                                | 1/8 đã có             |
| AC-24 | TC-PUB-016, TC-PUB-017, TC-PUB-018, TC-PUB-041, TC-TEC-026                                                                                                                                    | 2/5 đã có             |
| AC-25 | TC-PUB-021, TC-LIV-013, TC-LIV-044, TC-NFR-014, TC-NFR-025, TC-NFR-026, TC-NFR-027, TC-ACC-027, TC-ORG-043                                                                                    | 2/9 đã có             |
| AC-35 | TC-CLS-026                                                                                                                                                                                    | 0/1 đã có             |
| AC-36 | TC-CLS-032                                                                                                                                                                                    | 1/1 đã có             |
| AC-37 | TC-ACC-036, TC-ACC-037, TC-ACC-039                                                                                                                                                            | 0/3 đã có, 1 một phần |
| AC-38 | TC-PUB-001, TC-PUB-007, TC-PUB-008, TC-PUB-012, TC-PUB-046, TC-PUB-047, TC-PUB-049                                                                                                            | 3/7 đã có             |
| AC-39 | TC-LIV-011, TC-LIV-012, TC-NFR-036                                                                                                                                                            | 1/3 đã có             |
| AC-40 | TC-TEC-010, TC-QZ-035, TC-QZ-036, TC-QZ-038, TC-QZ-039                                                                                                                                        | 2/5 đã có             |
| AC-41 | TC-PUB-036, TC-PUB-037, TC-PUB-038                                                                                                                                                            | 2/3 đã có             |
| AC-42 | TC-ASG-028, TC-ASG-029, TC-PUB-034, TC-QZ-041, TC-QZ-043                                                                                                                                      | 0/5 đã có             |
| AC-43 | TC-ASG-031, TC-ASG-032, TC-ASG-033, TC-ASG-034, TC-LIV-048                                                                                                                                    | 0/5 đã có             |
| AC-44 | TC-ASG-035, TC-ASG-037, TC-ASG-038                                                                                                                                                            | 0/3 đã có             |
| AC-45 | TC-PUB-005                                                                                                                                                                                    | 0/1 đã có             |
| AC-46 | TC-CLS-017, TC-CLS-018, TC-CLS-019                                                                                                                                                            | 0/3 đã có             |
| AC-90 | TC-QZ-047, TC-QZ-048                                                                                                                                                                          | 1/2 đã có             |
