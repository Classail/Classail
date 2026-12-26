# ADR-0013: Tích hợp LMS qua LTI 1.3, cấu hình trong trang quản trị

- Ngày: 11/12/2026
- Trạng thái: **đề xuất** (chờ chủ dự án duyệt cùng PR SCRUM-351)
- Căn cứ: báo cáo khả thi [docs/research/lti-moodle.md](../research/lti-moodle.md) (mục 2 đến 5, kết quả bản thử ở mục 10); BRD v1.0 RB-16 (điểm thang 10), RB-60 (không làm bài thì không có điểm), RB-62 đến RB-66 (quyền riêng tư); ADR-0002 (khung backend, Adapter cho dịch vụ ngoài), ADR-0009 (trang quản trị riêng)
- Mã nguồn: `apps/api/src/modules/lti/` (`LtiService` luồng LTI, `LtiAdminService` quản trị, `LtiToolKeys` khoá của Classail), `apps/admin/src/screens/system/SystemLti.tsx`, `apps/web/src/app/(public)/lti/`, migration `20261211120000_lti_integration`
- Task Jira: SCRUM-351
- Bổ sung 23/12/2026: người dùng gói Cá nhân Pro tự khai báo LMS; quyết định 3, 4, 6, 7 đọc cùng [ADR-0015](0015-quyen-theo-goi-va-lms-tu-khai-bao.md)

## Bối cảnh

Bản thử trên nhánh riêng (SCRUM-349) đã chạy đủ luồng với Moodle 5.3: mở bài từ Moodle, giảng viên chọn bài (Deep Linking 2.0), điểm thang 10 về sổ điểm Moodle (AGS 2.0). Bản thử cấu hình bằng biến môi trường (`LTI_PLATFORM_*`, `LTI_PLATFORMS`), giữ state trong bộ nhớ và liên kết cột điểm trong tệp JSON, nên:

- bật, tắt hay thêm một Moodle phải sửa biến môi trường rồi deploy lại;
- chỉ chạy đúng trên một instance API, mất liên kết khi Render khởi động lại;
- gắn với Moodle, trong khi trường và đối tác dùng cả Canvas, Blackboard, Brightspace.

Chủ dự án yêu cầu đưa vào `main` với điều kiện: quản trị Classail bật tắt được mà không sửa code, và thêm được LMS khác sau này.

## Quyết định

1. **Một luồng LTI 1.3 chuẩn cho mọi LMS.** Không viết code riêng cho Moodle hay Canvas. Mỗi LMS là một dòng `lti_platforms` gồm các giá trị chuẩn của LTI 1.3: Platform ID (`issuer`), Client ID, danh sách Deployment ID, Authentication request URL, Access token URL, Public keyset URL. Cột `vendor` (`MOODLE`, `CANVAS`, `BLACKBOARD`, `BRIGHTSPACE`, `SCHOOLOGY`, `SAKAI`, `OTHER`) chỉ đổi nhãn và gợi ý điền form. Thêm loại LMS mới là thêm một giá trị enum, không thêm luồng.
2. **Hai lớp bật tắt, đọc từ database mỗi request.** Công tắc chung là dòng `feature_flags` khoá `lti`; chưa có dòng nghĩa là **tắt**, nên merge PR không bật gì trên staging hay production. Mỗi LMS có cột `enabled` riêng. Tắt thì login, launch, đổi vé, chọn nội dung trả `503 LTI_DISABLED` (trang HTML cho LMS, nêu tên LMS) và Classail không gửi điểm. Đọc database ở mỗi request nên bật tắt có hiệu lực ngay, không cần deploy hay khởi động lại.
3. **Quản trị nền tảng cấu hình ở `apps/admin`** (màn "Tích hợp LMS", `/system/lti`): công tắc chung, địa chỉ của Classail để dán vào LMS (kèm cảnh báo khi máy chủ chưa có khoá), thêm, sửa, bật tắt, xoá LMS. API `GET|PATCH /platform-admin/lti`, `POST|PATCH|DELETE /platform-admin/lti/platforms/...`, chỉ quản trị nền tảng; mọi thay đổi ghi nhật ký (`lti.settings_update`, `lti.platform_create`, `lti.platform_update`, `lti.platform_delete`). Quản trị tổ chức chưa tự khai báo LMS ở v1.0 (xem mục Chưa làm).
4. **Khoá riêng của Classail chỉ ở biến môi trường** (`LTI_PRIVATE_KEY`, `LTI_KEY_ID`, `LTI_TOOL_URL`), không lưu trong database hay trang quản trị: một khoá cho mọi LMS, xoay khoá bằng cách đổi biến và `LTI_KEY_ID`. Thiếu khoá thì luồng trả `503 AUTH_NOT_CONFIGURED`, JWKS trả danh sách rỗng, trang quản trị báo "Máy chủ chưa có khoá LTI". Từ 24/12/2026, khoá này chỉ dùng cho LMS đội vận hành khai báo; mỗi người tự khai báo LMS có khoá riêng lưu mã hoá trong database (`docs/backend/lti.md` mục 3).
5. **State, vé, phiên chọn nội dung ở bảng `lti_sessions`** (loại `STATE` 10 phút, `TICKET` 60 giây, `DEEP_LINK` 30 phút), đọc và xoá trong một câu (`deleteMany` đếm đúng 1 dòng) nên dùng một lần kể cả khi chạy nhiều instance. Phiên hết hạn được dọn khi tạo phiên mới.
6. **Ghép tài khoản theo thứ tự:** (nền tảng, `sub`) đã ghép (`lti_user_links`), từ chối nếu email hiện tại của tài khoản không còn thuộc tên miền đã khai báo (bổ sung 26/12/2026) → email thuộc tên miền đã khai báo của LMS đó, kể cả tên miền con, khớp nguyên văn chữ thường: chủ tài khoản đăng nhập và xác nhận một lần rồi mới ghép (sửa 24/12/2026; trước đó ghép ngay) → chưa có thì tạo người dùng Supabase đã xác minh email (`user_metadata.created_via = 'lti'`). Tài khoản quản trị tổ chức, quản trị nền tảng không ghép. Email ngoài tên miền bị từ chối, để một LMS không tạo được tài khoản cho người ngoài trường. Phiên web chuyển bằng `generateLink` của Supabase lúc đổi vé (phương án A ở báo cáo mục 4.4, đã thử ở mục 10.6).
7. **Người học vào đúng chỗ tự động, giảng viên không tự nâng quyền.** Người học mở hoạt động: được thêm vào tổ chức của lớp (hoặc tổ chức gắn với LMS khi bài giao bằng link) với vai trò Người học nếu chưa có dòng thành viên ở tổ chức đó, và vào danh sách được giao nếu bài theo lớp còn mở. Giảng viên mở hoạt động chỉ được chuyển tới màn theo dõi bài; trang Classail tự kiểm chủ bài như mọi lần.
8. **Điểm gửi theo sự kiện có sẵn**: `assignment.closed` gửi Score cho người học đã mở hoạt động có cột điểm; `activity.regraded` (bài đã đóng) gửi lại cho người được tăng điểm. Điểm là `grade10` thang 10, `FullyGraded`, `timestamp` lấy từ `ClockService`. Lỗi từ LMS chỉ ghi log và lưu mã trả về ở `lti_resource_link_members.score_status`, không làm hỏng thao tác đóng bài.

## Phương án đã cân nhắc

| Phương án                                                  | Lý do không chọn                                                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ cấu hình bằng biến môi trường như bản thử              | Bật tắt, thêm LMS phải deploy lại; không đáp ứng yêu cầu "không cần sửa code". Biến môi trường chỉ giữ cho khoá riêng (quyết định 4)                                |
| Bật tắt bằng biến môi trường `LTI_ENABLED`                 | Phải deploy lại; không tắt được từng LMS                                                                                                                            |
| Lưu khoá riêng trong database, sinh khoá từ trang quản trị | Khoá riêng nằm trong bản sao lưu database và màn hình quản trị; Render đã có nơi giữ bí mật. Có thể làm sau nếu cần khoá riêng cho từng LMS                         |
| Mỗi LMS một module (`MoodleAdapter`, `CanvasAdapter`)      | LTI 1.3 đã chuẩn hoá các điểm khác nhau; khác biệt thật (Canvas nhiều Deployment ID, issuer chung `canvas.instructure.com`) nằm trong dữ liệu, không cần code riêng |
| Thư viện `ltijs`                                           | Kéo theo MongoDB hoặc tầng lưu riêng, trùng với Prisma; bản thử cho thấy `jose` đủ (báo cáo mục 5.9, 10.2)                                                          |

## Hệ quả

- Merge không đổi hành vi: công tắc chung tắt cho tới khi quản trị nền tảng bật. Migration chỉ thêm bảng và enum, không đụng bảng cũ (trừ khoá ngoại tới `accounts`, `organizations`, `assignments`).
- Thêm sáu bảng (bật RLS như mọi bảng): `feature_flags`, `lti_platforms`, `lti_user_links`, `lti_resource_links`, `lti_resource_link_members`, `lti_sessions`. Xoá LMS xoá luôn ghép người dùng, liên kết hoạt động (CASCADE); tài khoản Classail giữ nguyên.
- Bảng `feature_flags` dùng được cho tính năng khác cần bật tắt lúc chạy; mỗi tính năng một khoá, service tự đọc.
- Bốn route LMS gọi bằng trình duyệt (`/lti/login`, `/lti/launch`, `/lti/jwks`, `/lti/tickets/redeem`) công khai, giới hạn 30 lần lỗi mỗi phút theo IP (`RATE_LIMITS.ltiLaunch`).
- Hướng dẫn đăng ký Classail trên LMS, biến môi trường và xử lý lỗi: [docs/backend/lti.md](../backend/lti.md).

## Chưa làm

- Hạn mức thành viên của gói tổ chức (RB-117) chưa kiểm khi thêm người học từ LMS.
- Chưa có nút gửi lại điểm, chưa có outbox thử lại khi LMS lỗi; trang quản trị mới chỉ hiện số người, số hoạt động.
- Chọn nội dung mới chọn được bài giao đang mở, một bài mỗi lần; chưa chọn quiz rồi tạo bài, chưa gắn khoá học LMS với lớp Classail; chưa có NRPS (danh sách lớp).
- Quản trị tổ chức chưa tự khai báo LMS của trường mình; khi cần thì thêm quyền theo `lti_platforms.org_id`.
- Chưa thử trên Canvas, Blackboard thật; chưa thử cookie bên thứ ba trên Safari khi nhúng iframe (báo cáo mục 5.3).
