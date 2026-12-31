# Bản đồ mô-đun

Tra nhanh: một chức năng nằm ở mô-đun nào của `apps/api/src/modules`, giữ bảng nào, phát và nghe sự kiện nào, màn nào dùng. Đối chiếu với code ngày 30/12/2026. Bức tranh chung ở [Kiến trúc hệ thống](README.md); danh sách endpoint đầy đủ ở [REST API](../backend/rest-api.md).

Cột **Bảng chính** chỉ ghi bảng mà mô-đun là nơi quyết định quy tắc. Mô-đun khác vẫn có thể đọc bảng đó.

## Người và nhóm

| Mô-đun          | Làm gì                                                                               | Bảng chính                     | Tài liệu                                                                                  |
| --------------- | ------------------------------------------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------------------------- |
| `accounts`      | Hồ sơ, ảnh đại diện, ngôn ngữ và giao diện, đồng ý điều khoản, xoá tài khoản (`/me`) | `accounts`                     | [Chính sách dữ liệu](../operations/data-policy.md)                                        |
| `classes`       | Nhóm (trong code là lớp): tạo, lưu trữ, mã vào nhóm, danh sách, nhập từ tệp          | `classes`, `class_members`     | [Nhóm](../backend/groups.md), [ADR-0017](../adr/0017-nhom-vai-tro-va-pham-vi-hien-thi.md) |
| `organizations` | Tổ chức, thành viên, lời mời, kích hoạt tài khoản                                    | `organizations`, `org_members` | BRD v1.0 RB-43, RB-57                                                                     |
| `notifications` | Thông báo trong web. Không ai gọi thẳng để tạo: mô-đun này nghe sự kiện              | `notifications`                | [REST API](../backend/rest-api.md)                                                        |

## Nội dung

| Mô-đun           | Làm gì                                                                                | Bảng chính                                   | Tài liệu                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `quizzes`        | Thư viện, soạn, nhập và xuất câu hỏi, ảnh bìa, xuất bản, xin công khai, AI kiểm duyệt | `quizzes`, `questions`, `quiz_moderations`   | [Dạng câu hỏi](../backend/question-types.md), [ADR-0010](../adr/0010-mo-hinh-ai-kiem-duyet-quiz.md) |
| `public-quizzes` | Thư viện công khai, tự chơi, đánh giá sao, báo vi phạm. Có route không cần đăng nhập  | `quiz_plays`, `quiz_ratings`, `quiz_reports` | [REST API](../backend/rest-api.md)                                                                  |
| `subjects`       | Môn học, gắn quiz vào môn                                                             | `subjects`, `subject_quizzes`                | [REST API](../backend/rest-api.md)                                                                  |

## Dạy, thi và chấm

| Mô-đun        | Làm gì                                                                                                 | Bảng chính                                                                                              | Cờ web        | Tài liệu                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `assignments` | Bài tự làm: giao, lưu đáp án, nộp, giới hạn giờ, chống gian lận, đóng và mở lại, công bố, chấm lại     | `assignments`, `assignment_recipients`, `attempts`, `attempt_answers`, `attempt_violations`             | Không         | [Hạn nộp và ảnh câu hỏi](../backend/due-date-and-question-images.md)                                                            |
| `live`        | Phòng live: PIN, sảnh chờ, chuyển câu, chấm, xếp hạng, ghép khách với danh sách lớp. Gateway Socket.IO | `live_sessions`, `live_participants`, `live_answers`                                                    | Không         | ADR [0003](../adr/0003-realtime-live.md), [0008](../adr/0008-redis-realtime.md), [0016](../adr/0016-tin-hieu-kem-trang-thai.md) |
| `gradebook`   | Bảng điểm nhóm, thang 10. Chỉ đọc, không có bảng riêng                                                 | Không                                                                                                   | Không         | [REST API](../backend/rest-api.md)                                                                                              |
| `reports`     | Danh sách hoạt động, báo cáo từng câu, CSV. Chỉ đọc                                                    | Không                                                                                                   | Không         | [REST API](../backend/rest-api.md)                                                                                              |
| `paper-exams` | Trắc nghiệm giấy: mã đề, phiếu PDF, nhận dạng ảnh phiếu, chấm                                          | `paper_exams`, `paper_exam_versions`, `paper_sheets`                                                    | `PAPER_EXAMS` | [Kiểm tra giấy](../backend/paper-exams.md), [ADR-0005](../adr/0005-nhan-dang-phieu-o-api.md)                                    |
| `essay-exams` | Tự luận giấy: phiếu, ghép trang, hàng chấm AI, người chấm duyệt                                        | `essay_exams`, `essay_questions`, `essay_scripts`, `essay_pages`, `essay_answers`, `essay_score_events` | `PAPER_EXAMS` | [Tự luận](../backend/essay-exams.md), [ADR-0007](../adr/0007-mo-hinh-ai-cham-tu-luan.md)                                        |
| `exam-rooms`  | Phòng thi, xếp chỗ, thí sinh, sự cố, đồng hồ                                                           | `exam_rooms`, `exam_seatings`, `exam_participants`, `exam_incidents`                                    | `EXAM_ROOMS`  | [Phòng thi](../backend/exam-rooms.md)                                                                                           |
| `games`       | Trò chơi trình chiếu: Lật tranh, Ô chữ                                                                 | `games`                                                                                                 | `GAMES`       | [Trò chơi](../backend/games.md)                                                                                                 |
| `tournaments` | Giải đấu nhiều vòng, người dẫn, vòng đấu bằng live hay bài tự làm                                      | `tournaments`, `tournament_hosts`, `tournament_participants`, `tournament_rounds`                       | `TOURNAMENTS` | BRD v1.0 RB-111 đến RB-113                                                                                                      |

## Kết nối và vận hành

| Mô-đun            | Làm gì                                                                                               | Bảng chính                                                                                                            | Tài liệu                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `lti`             | Mở bài từ LMS, chọn bài (Deep Linking), gửi điểm. LMS do đội vận hành hoặc người có gói Pro khai báo | `lti_platforms`, `lti_tool_keys`, `lti_user_links`, `lti_resource_links`, `lti_resource_link_members`, `lti_sessions` | [LTI](../backend/lti.md), ADR [0013](../adr/0013-tich-hop-lms-lti.md), [0015](../adr/0015-quyen-theo-goi-va-lms-tu-khai-bao.md) |
| `platform-admin`  | Duyệt quiz công khai, xử lý báo cáo, ẩn quiz, xem nhật ký                                            | `audit_logs` (chỉ đọc)                                                                                                | [Sổ tay vận hành mục 7](../operations/runbook.md)                                                                               |
| `platform-system` | Tổng quan, tổ chức, tài khoản, gói và hạn mức, thông báo hệ thống, chi phí AI. Xuất `PlansService`   | `plans`, `org_subscriptions`, `system_notices`                                                                        | [ADR-0015](../adr/0015-quyen-theo-goi-va-lms-tu-khai-bao.md)                                                                    |
| `health`          | `/health`: tình trạng API, database, commit đang chạy                                                | Không                                                                                                                 | [Staging](../staging.md)                                                                                                        |

`audit_logs` do `infrastructure/audit` ghi. `ai_calls` ghi mỗi lần gọi AI, cả chấm tự luận và kiểm duyệt quiz. `feature_flags` giữ công tắc bật LTI toàn hệ thống.

## Sự kiện giữa các mô-đun

Khai báo ở `apps/api/src/common/events.ts`. Mọi sự kiện phát **sau khi** ghi database xong. Người nghe lỗi thì ghi log, không làm hỏng thao tác gốc.

| Sự kiện                | Phát từ                                     | Người nghe và việc làm                                             |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------ |
| `invitationCreated`    | `organizations`, `classes`                  | `organizations` gửi email kích hoạt; `notifications` báo trong web |
| `classMemberAdded`     | `classes`                                   | `notifications` báo người được thêm                                |
| `assignmentClosed`     | `assignments`                               | `notifications` báo có kết quả; `lti` gửi điểm về LMS              |
| `activityRegraded`     | `assignments`, `live`                       | `notifications` báo người đổi điểm; `lti` gửi lại điểm             |
| `essayAiBudgetReached` | `essay-exams`                               | `notifications` báo hết hạn mức AI                                 |
| `liveChanged`          | `live`                                      | `live.gateway` phát `live.changed` tới phòng                       |
| `liveParticipantToken` | `live`                                      | `live.gateway` ngắt kết nối dùng vé cũ                             |
| `auditAction`          | Các mô-đun có thao tác cần lưu vết (NFR-07) | `infrastructure/audit` ghi `audit_logs`                            |

## Việc chạy nền

API không có hàng đợi riêng. Hiện chỉ `essay-exams` có vòng quét mỗi phút, giữ lượt trong database để hai instance không chấm trùng (`essay-exams.grading.ts`). Tự đóng bài đúng hạn và nhắc trước 24 giờ sẽ theo cùng mẫu ([nghiên cứu](../research/tinh-nang-sprint-3-4.md#1-hạn-nộp-tự-động)).

Mọi mốc giờ khác (hết giờ câu live, hết giờ bài tự làm, hết hạn lời mời) tính lúc có người đọc hoặc ghi.

## Màn nào dùng mô-đun nào

| Khu trên web                  | Đường dẫn                                | Mô-đun chính                                          |
| ----------------------------- | ---------------------------------------- | ----------------------------------------------------- |
| Trang chủ                     | `/`                                      | `assignments`, `classes`, `reports`                   |
| Hoạt động                     | `/activities`, `/activities/[id]/report` | `reports`, `assignments`, `live`                      |
| Nhóm                          | `/groups/…`                              | `classes`, `gradebook`, `paper-exams`, `essay-exams`  |
| Quiz                          | `/quizzes/…`                             | `quizzes`, `assignments`, `live`                      |
| Cộng đồng                     | `/explore/…`                             | `classes` (nhóm công khai, chờ API), `public-quizzes` |
| Làm bài, xem kết quả          | `/learn/assignments/…`                   | `assignments`                                         |
| Phòng live                    | `/join`, `/room/[sid]`, `/host/[sid]`    | `live`                                                |
| Tự chơi                       | `/practice/[slug]`, `/play/[quizId]`     | `public-quizzes`, `live`                              |
| Mở từ LMS                     | `/lti/launch`, `/lti/deep-link`          | `lti`                                                 |
| Giải đấu, trò chơi, phòng thi | `/tournaments/…`, `/teacher/…`           | `tournaments`, `games`, `exam-rooms`                  |
| Trang quản trị (`apps/admin`) | `/platform/…`, `/system/…`               | `platform-admin`, `platform-system`, `lti`            |
