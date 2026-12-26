# Test case: Phi chức năng (bảo mật, realtime, trợ năng, hiệu năng)

Mô-đun này phủ các yêu cầu xuyên mô-đun của bản v1.0: phân quyền và bảo mật chung (truy cập chéo giữa hai giảng viên, đổi ID, PIN, token hay link, open redirect qua `returnTo`, giới hạn tần suất, không lộ đáp án và email, khoá bí mật, RLS Supabase), realtime Socket.IO (chỉ báo hiệu, dữ liệu lấy qua REST, REST dự phòng 10 giây, Redis nhiều instance), trợ năng, ngôn ngữ, hiệu năng và tải, giám sát lỗi Sentry, nhật ký thao tác, sao lưu và chính sách dữ liệu. Tài khoản mẫu theo seed (`libs/shared/web-core/src/dev-accounts.ts`, `apps/api-e2e/src/support/data.ts`): giảng viên A Nguyễn Thu Hà (ha.nt@hcmus.edu.vn), giảng viên B Phạm Quang Huy (huy.pq@hcmus.edu.vn), giảng viên tổ chức khác Lương Hải Yến (yen.lh@csc.hcmus.edu.vn), người học trong lớp A Trần Minh (minh.tran@hcmus.edu.vn) và Lê Thu Trang (trang.lt@hcmus.edu.vn), người học ngoài lớp Nguyễn Minh Anh (outside@hcmus.edu.vn), quản trị tổ chức Lê Quang Vinh (vinh.lq@hcmus.edu.vn), quản trị nền tảng Đội vận hành Classail (vanhanh@hcmus.edu.vn). Dữ liệu cần có: quiz riêng tư "Ôn tập C++ cơ bản" và một quiz công khai của Hà, lớp CSC10004 của Hà có Minh và Trang, một bài giao đang mở, một phiên live đang chờ, đang chạy và đã kết thúc. Kiểm thử API e2e chạy trên Postgres tạm (`docs/testing/e2e.md`); đo tải, Sentry, sao lưu chạy trên staging, không chạy lên Supabase dev dùng chung.

## Tóm tắt

| Mã         | Tên                                                           | Đối chiếu                       | Ưu tiên | Mức      | Tự động            |
| ---------- | ------------------------------------------------------------- | ------------------------------- | ------- | -------- | ------------------ |
| TC-NFR-001 | Giảng viên B không thao tác quiz riêng tư của A               | AC-08, RB-19, NFR-02            | P1      | API e2e  | Đã có              |
| TC-NFR-002 | Giảng viên B không điều khiển phiên live của A                | AC-08, RB-19, NFR-02            | P1      | API e2e  | Đã có              |
| TC-NFR-003 | Không đọc bài giao, lượt làm của người khác                   | AC-08, RB-19, BR-LRN-07, NFR-02 | P1      | API e2e  | Đã có              |
| TC-NFR-004 | Token người tham gia không dùng chéo phiên                    | AC-08, RB-19, NFR-02            | P1      | API e2e  | Đã có              |
| TC-NFR-005 | Bắt tay Socket.IO từ chối người không có quyền                | RB-19, RB-41, NFR-02            | P1      | Unit     | Đã có              |
| TC-NFR-006 | Đổi ID trên URL web dẫn tới trang Không có quyền              | AC-08, RB-19, NFR-02            | P1      | Web e2e  | Ứng viên           |
| TC-NFR-007 | Không đổi được thông báo, lời mời của người khác              | RB-19, NFR-02                   | P1      | API e2e  | Ứng viên           |
| TC-NFR-008 | Không lộ đáp án trắc nghiệm trước công bố                     | AC-09, RB-16, NFR-02            | P1      | API e2e  | Đã có              |
| TC-NFR-009 | Quét dữ liệu trả về: đáp án mọi dạng câu, giải thích, email   | AC-09, RB-16, RB-45, NFR-02     | P1      | API e2e  | Ứng viên           |
| TC-NFR-010 | Bảng xếp hạng không có email                                  | BR-LIV-02, RB-29, NFR-02        | P1      | API e2e  | Đã có              |
| TC-NFR-011 | returnTo chỉ nhận đường dẫn cùng origin                       | BR-LRN-02, BR-01                | P1      | Unit     | Đã có              |
| TC-NFR-012 | returnTo trên trang đăng nhập web và trang quản trị           | BR-LRN-02, BR-01                | P2      | Web e2e  | Ứng viên           |
| TC-NFR-013 | Dò PIN bị chặn, cả lớp chung IP vẫn vào được                  | AC-25, RB-70, NFR-10            | P1      | Unit     | Gộp vào TC-LIV-013 |
| TC-NFR-014 | Web báo "thử lại sau N giây" khi dò PIN                       | AC-25, RB-70, NFR-10            | P1      | Web e2e  | Ứng viên           |
| TC-NFR-015 | Giới hạn theo tài khoản và request song song                  | RB-70, NFR-10, NFR-03           | P2      | Unit     | Đã có              |
| TC-NFR-016 | Bộ đếm Redis dùng chung, Redis lỗi thì cho qua                | NFR-10, NFR-17                  | P2      | Unit     | Đã có              |
| TC-NFR-017 | Vượt ngưỡng không đổi dữ liệu                                 | RB-70, NFR-10                   | P2      | API e2e  | Ứng viên           |
| TC-NFR-018 | Đếm theo IP thật sau proxy Render                             | RB-70, NFR-10                   | P2      | Kiểm tay | Kiểm tay           |
| TC-NFR-019 | Bản build production không chứa bí mật hay lối tắt dev        | NFR-06, NFR-08, BR-01           | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-020 | Mọi bảng schema public bật RLS                                | NFR-02, BR-01                   | P1      | API e2e  | Đã có              |
| TC-NFR-021 | Data API Supabase không đọc ghi bảng bằng publishable key     | NFR-02, BR-01                   | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-022 | Token người tham gia lưu dạng băm, không ra log               | NFR-06                          | P1      | API e2e  | Ứng viên           |
| TC-NFR-023 | Lỗi API không lộ chi tiết, trường lạ bị từ chối               | NFR-02, NFR-06                  | P2      | Unit     | Đã có              |
| TC-NFR-024 | Không leo quyền bằng trường lạ trong body                     | RB-98, NFR-02                   | P1      | API e2e  | Ứng viên           |
| TC-NFR-025 | Nhật ký thao tác chỉ ghi trường cho phép                      | AC-25, RB-69, DR-19, NFR-07     | P1      | Unit     | Đã có              |
| TC-NFR-026 | Nhật ký có dòng cho năm thao tác của AC-25                    | AC-25, RB-69, NFR-07            | P1      | API e2e  | Ứng viên           |
| TC-NFR-027 | Lỗi cố ý ở web và API hiện trên Sentry                        | AC-25, NFR-11                   | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-028 | Sự kiện Sentry của API được làm sạch                          | NFR-11, NFR-06                  | P1      | Unit     | Đã có              |
| TC-NFR-029 | Kiểm tra sức khoẻ định kỳ báo người trực                      | NFR-11                          | P2      | Kiểm tay | Kiểm tay           |
| TC-NFR-030 | Tín hiệu realtime chỉ kèm dữ liệu đúng lý do, không lộ đáp án | NFR-02, NFR-09                  | P1      | Unit     | Đã có              |
| TC-NFR-031 | Tín hiệu tới đúng người, không phát khi kết nối hay ngắt      | RB-19, NFR-04                   | P1      | Unit     | Đã có              |
| TC-NFR-032 | Nối lại socket sau 30 giây đồng bộ qua REST                   | AC-09, BR-08, NFR-04            | P1      | API e2e  | Đã có              |
| TC-NFR-033 | Web dùng REST dự phòng 3 giây khi socket hỏng quá 5 giây      | NFR-04, NFR-01                  | P1      | Web e2e  | Ứng viên           |
| TC-NFR-034 | Mất mạng, refresh, lệch giờ trên thiết bị thật                | AC-09, BR-08, NFR-04, NFR-09    | P1      | Kiểm tay | Gộp vào TC-LIV-027 |
| TC-NFR-035 | Hai instance API nhận tín hiệu qua Redis adapter              | NFR-17                          | P2      | Kiểm tay | Kiểm tay           |
| TC-NFR-036 | Đo tải 9 phòng, 1008 người trên staging                       | AC-39, NFR-01, NFR-17, RB-100   | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-037 | p95 lưu, nộp bài tự làm khi tải hỗn hợp                       | NFR-01, NFR-17                  | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-038 | Lighthouse các trang người học và khách                       | NFR-01, NFR-05                  | P3      | Kiểm tay | Kiểm tay           |
| TC-NFR-039 | Dùng hoàn toàn bằng bàn phím ở luồng chính                    | NFR-05                          | P1      | Web e2e  | Ứng viên           |
| TC-NFR-040 | Nhãn điều khiển, tương phản, quét axe                         | NFR-05, RB-97                   | P2      | Web e2e  | Một phần           |
| TC-NFR-041 | Lỗi không chỉ thể hiện bằng màu                               | NFR-05                          | P2      | Web e2e  | Ứng viên           |
| TC-NFR-042 | Dùng được ở bề ngang 360px và 1024px                          | NFR-05                          | P1      | Web e2e  | Ứng viên           |
| TC-NFR-043 | Không có chữ tiếng Việt viết cứng ở frontend                  | RB-96, BR-20                    | P2      | Unit     | Đã có              |
| TC-NFR-044 | Thông báo lỗi máy chủ hiện tiếng Anh theo mã                  | RB-96, BR-20                    | P3      | Web e2e  | Ứng viên           |
| TC-NFR-045 | Sao lưu và thử khôi phục                                      | AC-10, NFR-06                   | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-046 | Chính sách dữ liệu được duyệt và hiện cho người dùng          | AC-10, NFR-12, RB-62            | P1      | Kiểm tay | Kiểm tay           |
| TC-NFR-047 | Bàn giao: hướng dẫn, cấu hình mẫu, dữ liệu mẫu, CI            | AC-10, NFR-08                   | P2      | Kiểm tay | Kiểm tay           |

## TC-NFR-001: Giảng viên B không thao tác quiz riêng tư của A

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Truy cập chéo > Quiz của giảng viên khác > "giảng viên B không đọc, sửa, xuất bản, xoá hay nhân bản quiz riêng tư của A", "người học và tài khoản tổ chức khác cũng không đọc được", "thư viện của B không chứa quiz của A")
- Liên quan: TC-QZ-025 (giảng viên khác không thao tác được quiz)
- Tiền điều kiện: Hà có quiz riêng tư đã xuất bản "Ôn tập C++ cơ bản" và một quiz nháp. Huy, Minh, Yến đăng nhập.
- Bước:
  1. Đối chứng: Hà gọi `GET /api/v1/quizzes/{quizId}`.
  2. Huy gọi lần lượt bằng đúng `quizId` của Hà: `GET /quizzes/{id}`, `PUT /quizzes/{draftId}`, `PATCH /quizzes/{id}` với `visibility: PUBLIC`, `DELETE /quizzes/{draftId}`, `GET /quizzes/{draftId}/validation`, `POST /quizzes/{draftId}/publish`, `POST /quizzes/{id}/duplicate`, `GET` và `POST /quizzes/{id}/revision`, `POST /quizzes/{id}/revision/publish`.
  3. Minh và Yến gọi `GET /quizzes/{id}`.
  4. Huy gọi `GET /quizzes`.
- Kết quả mong đợi: Bước 1 trả 200. Mọi lời gọi ở bước 2 và 3 trả 403 `NOT_OWNER` hoặc 404, quiz của Hà không đổi (tên, trạng thái, `visibility`). Thư viện của Huy không chứa id quiz của Hà.

## TC-NFR-002: Giảng viên B không điều khiển phiên live của A

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Phiên live > "giảng viên B không điều khiển hay xem báo cáo phiên của A")
- Liên quan: TC-LIV-043 (phân quyền điều khiển phiên)
- Tiền điều kiện: Hà có phiên live đang chờ, đang chạy và đã kết thúc. Huy đăng nhập.
- Bước:
  1. Đối chứng: Hà gọi `GET /live-sessions/{endedId}` và `GET /live-sessions/{endedId}/report`.
  2. Huy gọi bằng id phiên của Hà: `GET /live-sessions/{id}`, `PATCH /live-sessions/{waitingId}` với `hideAvatars: true`, `POST .../start`, `POST .../next-question` với `fromIndex: 0`, `POST .../end`, `GET .../participants`, `DELETE .../participants/{participantId}`, `GET .../report`, `GET .../report.csv`, `GET .../leaderboard`.
- Kết quả mong đợi: Bước 1 trả 200. Mọi lời gọi ở bước 2 trả 403 hoặc 404. Phiên đang chờ vẫn ở trạng thái chờ, phiên đang chạy vẫn ở câu cũ, người tham gia không bị loại.

## TC-NFR-003: Không đọc bài giao, lượt làm của người khác

- Đối chiếu: AC-08, RB-19, BR-LRN-07, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Bài giao và lượt làm > "giảng viên B không theo dõi, đóng hay xem báo cáo bài của A", "người học được giao không mở được màn theo dõi hay báo cáo của giáo viên", "người học không đọc, lưu, nộp hay xem kết quả lượt làm của người khác")
- Liên quan: TC-ASG-030 (đổi ID không đọc được lượt của người khác)
- Tiền điều kiện: Bài giao đang mở của Hà cho lớp CSC10004. Minh có lượt làm đang dở. Trang, Huy đăng nhập.
- Bước:
  1. Huy gọi `GET /assignments/{id}`, `POST /assignments/{id}/close`, `GET /assignments/{id}/report`, `GET /assignments/{id}/report.csv`.
  2. Minh gọi `GET /assignments/{id}` và `GET /assignments/{id}/report`.
  3. Trang gọi bằng `attemptId` của Minh: `GET /attempts/{id}`, `PUT /attempts/{id}/answers/1` với `{ choice: 2, version: 2 }`, `PATCH /attempts/{id}`, `POST /attempts/{id}/submit`, `GET /attempts/{id}/result`.
  4. Huy gọi `GET /attempts/{id}` của Minh.
  5. Đối chứng: Minh gọi `GET /attempts/{id}` của mình.
- Kết quả mong đợi: Bước 1 đến 4 đều trả 403 hoặc 404; bài vẫn mở, lượt làm của Minh không đổi đáp án, không bị nộp. Bước 5 trả 200.

## TC-NFR-004: Token người tham gia không dùng chéo phiên

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Phiên live > "token người tham gia của phiên này không dùng được cho phiên khác", "người tham gia đọc được trạng thái của mình (đối chứng)")
- Liên quan: TC-LIV-028 (token người tham gia không dùng chéo phiên)
- Tiền điều kiện: Khách đã vào phiên đang chạy của Hà, có `participantToken`. Hà có thêm một phiên đang chờ.
- Bước:
  1. Gửi `GET /live-sessions/{runningId}/participants/me` với `X-Participant-Token` của khách.
  2. Gửi `GET /live-sessions/{waitingId}/participants/me` với cùng token.
- Kết quả mong đợi: Bước 1 trả 200 đúng người. Bước 2 trả 401, 403 hoặc 404, không trả dữ liệu của phiên đang chờ.

## TC-NFR-005: Bắt tay Socket.IO từ chối người không có quyền

- Đối chiếu: RB-19, RB-41, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.gateway.spec.ts` (LiveGateway (Socket.IO thật) > bắt tay > "từ chối khi %s", "lý do từ chối viết tiếng Việt để giao diện hiện được"); `apps/api-e2e/src/realtime/live-socket.spec.ts` (bắt tay qua API chạy thật: không xác thực, token người tham gia sai hay của phiên khác, giảng viên không phải chủ phiên đều bị ngắt; người bị loại không nối lại được)
- Tiền điều kiện: Phiên live của Hà; một khách đã bị loại khỏi phòng.
- Bước:
  1. Kết nối namespace `/live`, path `/api/socket.io` với `auth` lần lượt: `participantToken` sai; `participantToken` của phiên khác; token của người đã bị loại; không gửi token; JWT hết hạn; JWT của Huy (không phải chủ phiên); `sessionId` không tồn tại; `sessionId` là PIN "482913".
- Kết quả mong đợi: Mọi kết nối bị từ chối bằng `connect_error` với `data.code` lần lượt `PARTICIPANT_NOT_FOUND`, `PARTICIPANT_NOT_FOUND` (không tiết lộ phiên kia tồn tại), `PARTICIPANT_KICKED`, `UNAUTHENTICATED`, `UNAUTHENTICATED`, `NOT_OWNER`, `LIVE_NOT_FOUND`, `LIVE_NOT_FOUND`. Người bị loại nhận `message` "Bạn đã bị loại khỏi phòng."

## TC-NFR-006: Đổi ID trên URL web dẫn tới trang Không có quyền

- Đối chiếu: AC-08, RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Huy đăng nhập web. Có id quiz riêng tư, phiên live, bài giao, lớp CSC10004 của Hà.
- Bước:
  1. Huy mở `/quizzes/{quizId của Hà}`.
  2. Huy mở `/host/{sessionId của Hà}`.
  3. Huy mở `/activities/{id phiên live của Hà}/report` và `/teacher/assignments/{assignmentId của Hà}`.
  4. Huy mở `/groups/{classId của Hà}`.
  5. Minh đăng nhập, mở `/learn/assignments/{id bài giao lớp khác}`.
  6. Kiểm tra tab Network trong cả quá trình.
- Kết quả mong đợi: Trang nhóm báo "Bạn chưa ở trong nhóm này" tại chỗ; các trang khác chuyển tới `/forbidden` với thông báo theo ngữ cảnh. Không nháy dữ liệu của Hà trước khi chuyển. Không có response 200 nào chứa tên câu hỏi, danh sách người học hay điểm của Hà.

## TC-NFR-007: Không đổi được thông báo, lời mời của người khác

- Đối chiếu: RB-19, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Minh có ít nhất một thông báo chưa đọc và một lời mời tổ chức đang chờ (seed: "có lời mời tổ chức khác"). Trang đăng nhập.
- Bước:
  1. Lấy `notificationId` của Minh từ database tạm.
  2. Trang gọi `PATCH /me/notifications/{notificationId}` với `{ read: true }`.
  3. Trang gọi `POST /me/notifications/mark-all-read`.
  4. Trang gọi `GET /invitations/{memberId}` của lời mời gửi Minh, rồi `POST /invitations/{memberId}/accept` và `POST /invitations/{memberId}/decline`.
  5. Minh gọi `GET /me/notifications?unread=true` và `GET /me/invitations`.
- Kết quả mong đợi: Bước 2 trả 403 `NOT_OWNER` hoặc 404. Bước 3 trả 204 nhưng không đổi thông báo của Minh. Bước 4 trả 403 hoặc 404. Bước 5: thông báo của Minh vẫn chưa đọc, lời mời vẫn đang chờ.

## TC-NFR-008: Không lộ đáp án trắc nghiệm trước công bố

- Đối chiếu: AC-09, RB-16, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Không lộ đáp án và email > "người làm bài không nhận đáp án đúng trước khi công bố", "khách tự chơi quiz công khai không nhận đáp án đúng", "người tham gia live không nhận đáp án của câu đang mở")
- Liên quan: TC-LIV-019 (không lộ đáp án)
- Tiền điều kiện: Minh có lượt làm bài đang mở. Quiz công khai của Hà. Khách trong phiên live đang chạy.
- Bước:
  1. Minh gọi `GET /attempts/{attemptId}`.
  2. Khách chưa đăng nhập gọi `GET /public-quizzes/{quizId}`.
  3. Khách live gọi `GET /live-sessions/{id}/participants/me`.
- Kết quả mong đợi: Cả ba trả 200. Chuỗi JSON của body không chứa `correctIndex`, `correctIndexes` hay `"correct"`.

## TC-NFR-009: Quét dữ liệu trả về: đáp án mọi dạng câu, giải thích, email

- Đối chiếu: AC-09, RB-16, RB-45, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Quiz của Hà có đủ 8 dạng câu, mỗi câu có giải thích; dùng cho một bài giao đang mở, một phiên live đang chạy và bật công khai. Minh có lượt làm đang dở.
- Bước:
  1. Minh gọi `GET /attempts/{attemptId}`.
  2. Khách live gọi `GET /live-sessions/{id}/participants/me` ở từng câu.
  3. Khách chưa đăng nhập gọi `GET /public-quizzes`, `GET /public-quizzes/{quizId}`.
  4. Người nghe socket của khách ghi lại mọi gói `live.changed` trong phiên.
  5. Quét body của bước 1 đến 4.
- Kết quả mong đợi: Không body nào chứa `acceptedAnswers`, `correctIndexes`, `correctIndex`, `pairs` theo thứ tự đúng, `rightOrder`, `explanation` hay chuỗi giải thích đã nhập. Câu sắp xếp và ghép cặp chỉ có `items`, `right` đã trộn. Không body nào ở bước 2 đến 4 chứa ký tự `@` (email tác giả hay người tham gia).
- Ghi chú: test hiện có chỉ dò `correctIndex|"correct"`, chưa phủ đáp án câu điền, ghép cặp và giải thích.

## TC-NFR-010: Bảng xếp hạng không có email

- Đối chiếu: BR-LIV-02, RB-29, NFR-02
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/cross-access.spec.ts` (Không lộ đáp án và email > "bảng xếp hạng không chứa email")
- Tiền điều kiện: Phiên live đã kết thúc của Hà, khách có token của phiên.
- Bước:
  1. Khách gọi `GET /live-sessions/{endedId}/leaderboard` với `X-Participant-Token`.
- Kết quả mong đợi: Trả 200. Body không chứa ký tự `@`.

## TC-NFR-011: returnTo chỉ nhận đường dẫn cùng origin

- Đối chiếu: BR-LRN-02, BR-01
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `libs/shared/web-core/src/return-to.test.ts` (safeReturnTo > "từ chối %j", "giữ đường dẫn hợp lệ kèm query và hash", "dấu gạch ngược đã mã hoá vẫn là đường dẫn cùng origin")
- Liên quan: TC-ACC-011 (cùng ca kiểm returnTo)
- Tiền điều kiện: Không.
- Bước:
  1. Gọi `safeReturnTo` với `//evil.com`, `/\evil.com`, `https://evil.com`, `HTTPS://evil.com`, `javascript:alert(1)`, `/\t/evil.com`, `/.//evil.com`, `/a/..//evil.com`, `teacher/quizzes`, chuỗi rỗng, `null`.
  2. Gọi với `/teacher/quizzes?tab=mine#x` và `/`.
- Kết quả mong đợi: Bước 1 trả `null` cho mọi giá trị. Bước 2 trả nguyên đường dẫn kèm query và hash.

## TC-NFR-012: returnTo trên trang đăng nhập web và trang quản trị

- Đối chiếu: BR-LRN-02, BR-01
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Minh có bài giao đang mở. Vinh có tài khoản quản trị tổ chức.
- Bước:
  1. Chưa đăng nhập, mở `/learn/assignments/{id}`; web chuyển tới `/login?returnTo=...`. Đăng nhập bằng Minh.
  2. Đăng xuất, mở `/login?returnTo=https://evil.com` và đăng nhập bằng Minh.
  3. Mở `/login?returnTo=%2F%2Fevil.com` và đăng nhập.
  4. Ở trang quản trị (cổng 3001), mở `/login?returnTo=//evil.com` và đăng nhập bằng Vinh.
- Kết quả mong đợi: Bước 1 quay lại đúng `/learn/assignments/{id}`. Bước 2 đến 4 ở lại origin của app (trang mặc định sau đăng nhập), không có request điều hướng tới `evil.com`.

## TC-NFR-013: Dò PIN bị chặn, cả lớp chung IP vẫn vào được

- Đối chiếu: AC-25, RB-70, NFR-10
- Ưu tiên: P1
- Gộp vào: TC-LIV-013. Cùng 20 PIN sai rồi 429, IP khác vẫn vào. Chạy và ghi kết quả ở TC-LIV-013; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-NFR-014: Web báo "thử lại sau N giây" khi dò PIN

- Đối chiếu: AC-25, RB-70, NFR-10
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: API chạy thật (không giả lập), Hà có phòng đang chờ với PIN hợp lệ.
- Bước:
  1. Mở `/join`, nhập 21 PIN sai liên tiếp trong một phút.
  2. Nhập PIN đúng ngay sau đó.
  3. Chờ hết số giây được báo, nhập lại PIN đúng.
- Kết quả mong đợi: Lần thứ 21 hiện "Bạn thao tác quá nhanh, thử lại sau N giây." với N bằng `Retry-After`. Bước 2 vẫn bị chặn, không vào sảnh, không tạo người tham gia. Bước 3 vào được sảnh. Thông báo không nói PIN nào tồn tại.

## TC-NFR-015: Giới hạn theo tài khoản và request song song

- Đối chiếu: RB-70, NFR-10, NFR-03
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/http/rate-limit.spec.ts` (RateLimitInterceptor > "vượt ngưỡng theo tài khoản thì 429 RATE_LIMITED kèm Retry-After; tài khoản khác không bị ảnh hưởng", "nhiều request song song chỉ cho đúng limit lần qua, bộ đếm trong bộ nhớ (SCRUM-286)", "nhiều request song song chỉ cho đúng limit lần qua, bộ đếm ở Redis (SCRUM-286)"); `apps/api-e2e/src/security/rate-limit.spec.ts` (`/me/export` qua HTTP thật vượt ngưỡng trả 429 `RATE_LIMITED`, `Retry-After` trong cửa sổ, CORS cho đọc header này)
- Tiền điều kiện: Ngưỡng `exportData` 3 lần mỗi giờ theo tài khoản.
- Bước:
  1. Tài khoản A gọi tải dữ liệu 3 lần, rồi lần thứ 4.
  2. Tài khoản B cùng IP gọi một lần.
  3. Qua hết cửa sổ, A gọi lại.
  4. Gửi song song 12 request của cùng một tài khoản.
- Kết quả mong đợi: Lần 4 của A trả 429 `RATE_LIMITED`, `Retry-After` bằng số giây còn lại của cửa sổ. B qua được. Bước 3 qua được. Bước 4 đúng 3 request qua, 9 request còn lại nhận `RATE_LIMITED`.

## TC-NFR-016: Bộ đếm Redis dùng chung, Redis lỗi thì cho qua

- Đối chiếu: NFR-10, NFR-17
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/http/rate-limit.spec.ts` (RedisRateLimitStore (F56) > "đếm bằng khoá rl:<khoá> có hạn theo cửa sổ, dùng chung giữa các instance", "Redis lỗi thì cho qua và ghi log, không chặn người dùng", "interceptor dùng Redis khi có REDIS_URL")
- Tiền điều kiện: Hai instance cùng trỏ một Redis.
- Bước:
  1. Instance một tăng bộ đếm `exportData:account:a`, instance hai tăng tiếp.
  2. Đọc bộ đếm và TTL khoá `rl:exportData:account:a`.
  3. Cho Redis trả lỗi kết nối, gọi tăng bộ đếm.
- Kết quả mong đợi: Bước 1 cho số đếm 1 rồi 2. Bước 2 thấy số đếm 2, TTL lớn hơn 0. Bước 3 không chặn người dùng (số đếm 0) và ghi log lỗi.

## TC-NFR-017: Vượt ngưỡng không đổi dữ liệu

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Quiz công khai của Hà, biết `plays` hiện tại. Mã lớp CSC10004 hợp lệ.
- Bước:
  1. Trang gọi `POST /public-quizzes/{quizId}/plays` 61 lần trong 10 phút.
  2. Đọc `plays` qua `GET /public-quizzes/{quizId}`.
  3. Nguyễn Minh Anh (outside@hcmus.edu.vn) gọi `GET /class-enrollments/{mã sai}` 20 lần, rồi `POST /class-enrollments` với mã đúng.
- Kết quả mong đợi: Lần 61 trả 429 `RATE_LIMITED` kèm `Retry-After`; `plays` chỉ tăng 60. Bước 3 lần cuối trả 429, không tạo dòng thành viên lớp, body không cho biết mã lớp có tồn tại hay không.

## TC-NFR-018: Đếm theo IP thật sau proxy Render

- Đối chiếu: RB-70, NFR-10
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: API staging trên Render có `TRUST_PROXY=1`, `NODE_ENV=production`. Hai máy ở hai mạng khác nhau (Wi-Fi trường và 4G).
- Bước:
  1. Máy một nhập PIN sai 21 lần ở `/join` trên web staging.
  2. Máy hai nhập PIN đúng.
  3. Trên một bản xem trước, bỏ `TRUST_PROXY` và khởi động API ở `NODE_ENV=production`.
- Kết quả mong đợi: Máy một bị chặn tạm thời, máy hai vào được (hai IP đếm riêng). Bước 3: API báo lỗi "TRUST_PROXY: bắt buộc ở production" và không khởi động.

## TC-NFR-019: Bản build production không chứa bí mật hay lối tắt dev

- Đối chiếu: NFR-06, NFR-08, BR-01
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Liên quan: TC-TEC-014 (chặn bypass ở production)
- Liên quan: TC-TEC-043 (production không có bypass hay đăng nhập nhanh)
- Tiền điều kiện: Bản build web và trang quản trị dùng biến môi trường của staging hoặc production.
- Bước:
  1. Tải các tệp `/_next/static/**/*.js` của web và trang quản trị (hoặc quét thư mục `.next` sau `build`).
  2. Tìm `sb_secret_`, chuỗi JWT `eyJ...eyJ...`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `postgresql://...:...@`, `GEMINI_API_KEY`, mật khẩu seed.
  3. Mở `/login` trên staging.
  4. Gửi `GET /api/v1/me` tới API staging chỉ với header `X-Dev-Account-Id: 0b000000-0000-4000-8000-000000000001`.
- Kết quả mong đợi: Bước 2 không có kết quả nào; chỉ có `sb_publishable_...`. Bước 3 không có khung "Đăng nhập nhanh". Bước 4 trả 401 `UNAUTHENTICATED`.
- Ghi chú: CI hiện chỉ quét bí mật cho trang tài liệu (`apps/docs/scripts/check-secrets.mjs`), chưa quét bundle web và trang quản trị; nên thêm bước tương tự.

## TC-NFR-020: Mọi bảng schema public bật RLS

- Đối chiếu: NFR-02, BR-01
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/access/row-level-security.spec.ts` (RLS trên schema public > "không còn bảng nào tắt RLS sau khi migrate")
- Tiền điều kiện: Database tạm đã chạy mọi migration.
- Bước:
  1. Truy vấn `select tablename from pg_tables where schemaname = 'public' and not rowsecurity`.
- Kết quả mong đợi: Kết quả rỗng, kể cả bảng `_prisma_migrations`.

## TC-NFR-021: Data API Supabase không đọc ghi bảng bằng publishable key

- Đối chiếu: NFR-02, BR-01
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Dự án Supabase staging; lấy publishable key từ bundle web (người ngoài cũng lấy được). Một access token của Minh.
- Bước:
  1. Gọi `GET https://<ref>.supabase.co/rest/v1/accounts?select=*` với header `apikey` là publishable key.
  2. Lặp lại với `Authorization: Bearer <token của Minh>`.
  3. Gọi `GET .../rest/v1/live_participants?select=*`, `.../rest/v1/attempts?select=*`.
  4. Gọi `POST .../rest/v1/accounts` với body `{ "is_platform_admin": true }`.
- Kết quả mong đợi: Mọi lời gọi bị từ chối (schema không được mở) hoặc trả mảng rỗng; không lộ email, token băm hay đáp án. Bước 4 không tạo hay sửa dòng nào.

## TC-NFR-022: Token người tham gia lưu dạng băm, không ra log

- Đối chiếu: NFR-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Phiên live đang chờ của Hà.
- Bước:
  1. Khách vào phòng bằng `POST /live-sessions/{id}/participants`, ghi lại `participantToken`.
  2. Truy vấn mọi cột của dòng người tham gia trong `live_participants`.
  3. Gửi một request lỗi có `X-Participant-Token` và `Authorization`, đọc log của API.
- Kết quả mong đợi: Bước 2 không có cột nào bằng token thô; chỉ có giá trị băm SHA-256. Bước 3 log không chứa token, header `Authorization` hay `X-Participant-Token`.
- Ghi chú: `live.gateway.spec.ts` đã kiểm bắt tay tra cứu bằng `hashToken`, chưa kiểm dữ liệu lưu và log.

## TC-NFR-023: Lỗi API không lộ chi tiết, trường lạ bị từ chối

- Đối chiếu: NFR-02, NFR-06
- Ưu tiên: P2
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/errors/problem-details.filter.spec.ts` (ProblemDetailsFilter > "lỗi không lường trước: 500 INTERNAL_ERROR, không lộ thông tin bên trong", "trường lạ trong body bị từ chối, không âm thầm bỏ qua")
- Liên quan: TC-TEC-012 (phần lỗi API không lộ chi tiết)
- Tiền điều kiện: Không.
- Bước:
  1. Cho một handler ném `Error('connect ECONNREFUSED 10.0.0.5:6543 password=...')`.
  2. Gửi body có trường không khai báo trong DTO.
- Kết quả mong đợi: Bước 1 trả 500, `code: INTERNAL_ERROR`, `detail: "Máy chủ gặp lỗi. Thử lại sau."`, không có địa chỉ, mật khẩu hay stack. Bước 2 trả 400 `VALIDATION_FAILED` có lỗi ở trường lạ.

## TC-NFR-024: Không leo quyền bằng trường lạ trong body

- Đối chiếu: RB-98, NFR-02
- Ưu tiên: P1
- Loại: Phân quyền
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Minh đăng nhập, không phải quản trị nền tảng.
- Bước:
  1. Minh gọi `PATCH /me` với `{ "displayName": "Trần Minh", "isPlatformAdmin": true }`.
  2. Minh gọi `PATCH /me/preferences` với `{ "theme": "DARK", "isPlatformAdmin": true }`.
  3. Minh gọi `GET /me`, rồi `GET /platform-admin/moderation-queue`.
- Kết quả mong đợi: Bước 1, 2 trả 400 `VALIDATION_FAILED`. Bước 3: `isPlatformAdmin` vẫn `false`; hàng chờ trả 403 `PLATFORM_ADMIN_ONLY`.

## TC-NFR-025: Nhật ký thao tác chỉ ghi trường cho phép

- Đối chiếu: AC-25, RB-69, DR-19, NFR-07
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/infrastructure/audit/audit.listener.spec.ts` (AuditListener > "ghi %s với thời điểm từ clock", "chỉ lấy trường cho phép, kể cả khi payload có email/token/đáp án", "lỗi ghi chỉ log action, không ném hoặc lộ nội dung lỗi database")
- Liên quan: TC-TEC-032 (trường được ghi trong nhật ký)
- Tiền điều kiện: Không.
- Bước:
  1. Phát sự kiện ghi nhật ký có thêm `email`, `name`, `token`, `answers` trong payload.
  2. Cho database ném lỗi có chuỗi email và token.
- Kết quả mong đợi: Bước 1 chỉ ghi `actorId`, `action`, `targetId`, `orgId`, `at` lấy từ đồng hồ máy chủ. Bước 2 không ném lỗi ra thao tác chính; log có tên action, không có email hay token.

## TC-NFR-026: Nhật ký có dòng cho năm thao tác của AC-25

- Đối chiếu: AC-25, RB-69, NFR-07
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: API e2e
- Tự động: Ứng viên: API e2e
- Tiền điều kiện: Vinh (quản trị HCMUS), Hà, một tài khoản người học mới tạo cho test có thể xoá. Đội vận hành Classail là quản trị nền tảng. API có `SUPABASE_URL`, `SUPABASE_SECRET_KEY` để `DELETE /me` xoá được Supabase Auth.
- Bước:
  1. Vinh mời `sv.moi@hcmus.edu.vn` vai trò Người học.
  2. Hà xuất bản một quiz nháp hợp lệ.
  3. Hà đóng một bài giao đang mở.
  4. Hà kết thúc một phiên live đang chạy.
  5. Tài khoản người học mới gọi `DELETE /me` với `confirmEmail` đúng.
  6. Đội vận hành gọi `GET /platform-admin/audit-logs?from=<lúc bắt đầu test>`.
- Kết quả mong đợi: Có đúng một dòng cho mỗi action `org.invite`, `quiz.publish`, `assignment.close`, `live.end`, `account.delete` với `targetId` đúng tài nguyên. Body không chứa `@`, tên người, đáp án hay token.

## TC-NFR-027: Lỗi cố ý ở web và API hiện trên Sentry

- Đối chiếu: AC-25, NFR-11
- Ưu tiên: P1
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging có `SENTRY_DSN` (classail-api), `NEXT_PUBLIC_SENTRY_DSN` (classail-web), quy tắc cảnh báo "A new issue is created" gửi email người trực.
- Bước:
  1. Trên một bản xem trước, đặt `DATABASE_URL` sai rồi gọi một route cần database bằng tài khoản Hà.
  2. Gọi một route trả lỗi nghiệp vụ 4xx (ví dụ PIN sai).
  3. Mở `/activate/<token mẫu>?x=1` trên web, chạy `throw new Error('thử Sentry')` trong console.
  4. Lặp bước 3 trên trang quản trị.
  5. Mở hai issue mới trên Sentry.
- Kết quả mong đợi: Có issue mới ở classail-api (bước 1) và classail-web (bước 3, 4); người trực nhận email. Bước 2 không tạo issue. Issue không chứa email, tên, đáp án, `Authorization`, `X-Participant-Token`, body hay query; URL web không còn phần `?` và `#`.

## TC-NFR-028: Sự kiện Sentry của API được làm sạch

- Đối chiếu: NFR-11, NFR-06
- Ưu tiên: P1
- Loại: Bảo mật
- Mức: Unit
- Tự động: Đã có: `apps/api/src/common/errors/problem-details.filter.spec.ts` (scrubEvent (F37, NFR-06) > "bỏ người dùng, body, cookie, query và header chứa token trước khi gửi Sentry")
- Tiền điều kiện: Không.
- Bước:
  1. Gọi `scrubEvent` với sự kiện có `user.email` sv@hcmus.edu.vn, `request.data`, `cookies`, `query_string`, header `Authorization`, `X-Participant-Token`, `user-agent`.
- Kết quả mong đợi: Sự kiện trả về không có `user`, `data`, `cookies`, `query_string`; header chỉ còn `user-agent`.

## TC-NFR-029: Kiểm tra sức khoẻ định kỳ báo người trực

- Đối chiếu: NFR-11
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Biến repo `HEALTH_CHECK_URLS` có địa chỉ API staging. Người trực bật thông báo Actions.
- Bước:
  1. Gọi `GET /api/v1/health` của staging.
  2. Thêm một địa chỉ không phản hồi vào `HEALTH_CHECK_URLS`, chạy workflow `health-check` bằng tay.
  3. Đo thời gian từ lúc chạy tới lúc có email báo lỗi.
- Kết quả mong đợi: Bước 1 trả `"status":"ok"`, `"database":"up"`. Bước 2 job đỏ sau 5 lần thử cách nhau 60 giây, người trực nhận email trong khoảng 5 đến 10 phút.
- Ghi chú: code hiện dựa vào lịch cron GitHub; runbook ghi workflow thực tế chỉ chạy vài lần mỗi ngày, nên chưa bảo đảm báo khi lỗi kéo dài quá 5 phút như NFR-11.

## TC-NFR-030: Tín hiệu realtime chỉ kèm dữ liệu đúng lý do, không lộ đáp án

- Đối chiếu: NFR-02, NFR-09
- Ưu tiên: P1
- Loại: Realtime
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.gateway.spec.ts` (LiveGateway (Socket.IO thật) > tín hiệu > "tín hiệu không có dữ liệu kèm: payload chỉ có sessionId, reason và serverTime theo giờ máy chủ (RISK-04, NFR-09)", "answer.received kèm answered chỉ tới chủ phiên (mọi tab); người tham gia không nhận gì (ADR-0016, RISK-04)", "sự kiện gắn nhầm dữ liệu kèm: Gateway lọc theo lý do trước khi gửi, không lọt sang phòng khác (RISK-04)"); `apps/api/src/modules/live/live.service.spec.ts` (mục "LiveService: tín hiệu kèm trạng thái và response kèm state (ADR-0016)": câu hỏi trong `state` không có đáp án với mọi dạng câu); `apps/api-e2e/src/realtime/live-socket.spec.ts` ("tín hiệu tới đúng người; chỉ kèm trạng thái chung của phòng và số đã trả lời cho chủ phiên (ADR-0016, RISK-04)")
- Tiền điều kiện: Chủ phiên đã kết nối socket.
- Bước:
  1. Phát sự kiện `participant.joined` cho phiên.
  2. Chủ phiên bắt đầu phiên rồi chuyển câu; một người chơi gửi đáp án.
- Kết quả mong đợi: Bước 1: chủ phiên nhận đúng `{ sessionId, reason: "participant.joined", serverTime }`, `serverTime` là giờ máy chủ; không có tên, email, đáp án hay điểm. Bước 2 (ADR-0016): `session.started`, `question.opened` tới cả phòng kèm `state` gồm trạng thái phiên, câu vừa mở ở dạng người chơi (không có `correctIndex`, đáp án chấp nhận hay giải thích) và `questionEndsAt`; `answer.received` chỉ tới chủ phiên, kèm `answered { questionIndex, count }`; người chơi không nhận `answered`.

## TC-NFR-031: Tín hiệu tới đúng người, không phát khi kết nối hay ngắt

- Đối chiếu: RB-19, NFR-04
- Ưu tiên: P1
- Loại: Realtime
- Mức: Unit
- Tự động: Đã có: `apps/api/src/modules/live/live.gateway.spec.ts` (tín hiệu > "participant.joined, participant.updated, answer.received, session.updated chỉ tới chủ phiên (mọi tab)", "session.started, question.opened tới cả phòng; người ở phiên khác không nhận (RB-19)", "không phát gì khi có người kết nối hay ngắt kết nối (NFR-04)"); `apps/api-e2e/src/realtime/live-socket.spec.ts` (qua API chạy thật: `participant.joined` chỉ tới chủ phiên, `session.started` tới cả phòng, người bị loại nhận `participant.left` rồi bị ngắt)
- Tiền điều kiện: Hai tab chủ phiên, hai người chơi An, Bình cùng phiên, một người ở phiên khác.
- Bước:
  1. Phát lần lượt `participant.joined`, `participant.updated`, `answer.received`, `session.updated`.
  2. Phát `session.started`, `question.opened`.
  3. Một người chơi ngắt kết nối, một người khác kết nối.
- Kết quả mong đợi: Bước 1 chỉ hai tab chủ phiên nhận. Bước 2 chủ phiên và người chơi cùng phiên nhận, người ở phiên khác không nhận gì. Bước 3 chủ phiên không nhận tín hiệu nào.

## TC-NFR-032: Nối lại socket sau 30 giây đồng bộ qua REST

- Đối chiếu: AC-09, BR-08, NFR-04
- Ưu tiên: P1
- Loại: Realtime
- Mức: API e2e
- Tự động: Đã có: `apps/api-e2e/src/live/class-join.spec.ts` (Live lớp: PIN, quyền thành viên và kết nối lại > "F34: socket nối lại sau mất mạng 30 giây đồng bộ bằng REST và không tạo người mới")
- Liên quan: TC-LIV-026 (cùng ca F34 trong `class-join.spec.ts`)
- Tiền điều kiện: Phiên live mở của Hà, quiz "Ôn tập C++ cơ bản", 120 giây mỗi câu. Khách "Trần Minh" đã vào phòng.
- Bước:
  1. Khách kết nối socket rồi ngắt.
  2. Hà bắt đầu phiên; chờ 30 giây.
  3. Khách nối lại socket bằng token cũ, gọi `GET .../participants/me`.
  4. Hà chuyển câu với `fromIndex: 0`.
  5. Hà gọi `GET .../participants`.
- Kết quả mong đợi: Bước 3 trong dưới 15 giây trả câu `index` 0 và cùng `participant.id`. Bước 4: khách nhận `question.opened`, REST trả câu 1 trong dưới 1 giây. Bước 5 chỉ có một người tham gia.

## TC-NFR-033: Web dùng REST dự phòng 3 giây khi socket hỏng quá 5 giây

- Đối chiếu: NFR-04, NFR-01
- Ưu tiên: P1
- Loại: Realtime
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Phiên live mở của Hà đang chạy, một khách ở `/room/{sessionId}` trên trình duyệt.
- Bước:
  1. Chặn mọi request tới `/api/socket.io` của trình duyệt khách (route bị huỷ).
  2. Hà bấm "Câu tiếp".
  3. Đo thời gian tới khi màn khách hiện câu mới.
  4. Bỏ chặn socket.
  5. Hà bấm "Câu tiếp" lần nữa.
- Kết quả mong đợi: Bước 3: câu mới hiện trong khoảng 3 giây mà không tải lại trang (socket đã mất quá 5 giây nên màn hiện dải "Mất kết nối trực tiếp"); tab Network thấy `GET .../participants/me` lặp khoảng mỗi 3 giây (ADR-0016 mục 5; trước 25/12/2026 là mỗi 10 giây). Bước 4: socket nối lại và đồng bộ ngay. Bước 5: câu mới hiện trong dưới 3 giây, không còn gọi REST định kỳ.

## TC-NFR-034: Mất mạng, refresh, lệch giờ trên thiết bị thật

- Đối chiếu: AC-09, BR-08, NFR-04, NFR-09
- Ưu tiên: P1
- Gộp vào: TC-LIV-027. Cùng các bước chế độ máy bay, lùi giờ và refresh trên thiết bị thật. Chạy và ghi kết quả ở TC-LIV-027; mã này giữ lại để các tài liệu đã dẫn không lệch số.

## TC-NFR-035: Hai instance API nhận tín hiệu qua Redis adapter

- Đối chiếu: NFR-17
- Ưu tiên: P2
- Loại: Realtime
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Hai tiến trình API cổng 3333 và 3334 cùng `REDIS_URL` và cùng Postgres tạm.
- Bước:
  1. Hà mở host qua instance 3333; khách kết nối socket qua instance 3334.
  2. Hà bắt đầu phiên và chuyển câu qua instance 3333.
  3. Tắt `REDIS_URL`, khởi động lại hai instance, lặp bước 1 và 2.
- Kết quả mong đợi: Bước 2: khách nhận `session.started`, `question.opened` từ instance 3334. Bước 3: khách không nhận tín hiệu, vẫn thấy câu mới nhờ REST dự phòng (mỗi 3 giây sau khi mất socket quá 5 giây).

## TC-NFR-036: Đo tải 9 phòng, 1008 người trên staging

- Đối chiếu: AC-39, NFR-01, NFR-17, RB-100
- Ưu tiên: P1
- Loại: Hiệu năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging có Render Key Value (Redis), bản API đã ghi mã commit. Kịch bản `apps/api-e2e/load/live-load-rooms.mjs`. Máy tạo tải đặt `ulimit -n 65536`.
- Bước:
  1. Chạy `MODE=socket node apps/api-e2e/load/live-load-rooms.mjs 9 112 <API staging>`.
  2. Ghi p95 "Thấy câu mới" và "Gửi đáp án" lớn nhất giữa 9 phòng, tổng lỗi theo mã.
  3. Trong một phòng đã có 120 người, cho người thứ 121 vào bằng `POST /live-sessions/{id}/participants` và trên web `/join`.
  4. Ghi kết quả vào bảng mục 5 của `docs/testing/load-test.md`.
- Kết quả mong đợi: Không lỗi API. p95 thấy câu mới không quá 3000 ms, p95 gửi đáp án không quá 2000 ms. Người thứ 121 nhận 409 `LIVE_ROOM_FULL`, web hiện "Phòng đã đủ 120 người".
- Ghi chú: unit `apps/api/src/modules/live/live.service.spec.ts` ("người thứ 121 bị chặn LIVE_ROOM_FULL, đếm trong giao dịch đang khoá phiên (RB-100)") đã kiểm giới hạn; số đo staging chưa có.

## TC-NFR-037: p95 lưu, nộp bài tự làm khi tải hỗn hợp

- Đối chiếu: NFR-01, NFR-17
- Ưu tiên: P1
- Loại: Hiệu năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Staging. Bài giao mở cho lớp có 300 tài khoản người học mẫu HCMUS. Đồng thời chạy 6 phòng live, mỗi phòng 112 người.
- Bước:
  1. 300 người học bắt đầu lượt, lưu đáp án mỗi 5 đến 10 giây bằng `PUT /attempts/{id}/answers/{index}`, rồi `POST /attempts/{id}/submit`.
  2. Ghi thời gian từng request.
- Kết quả mong đợi: p95 lưu và p95 nộp không quá 2000 ms; không có 5xx; không lượt làm nào trùng hay mất đáp án đã nhận.
- Ghi chú: repo chưa có kịch bản tải cho bài tự làm; `live-load.mjs` chỉ đo live.

## TC-NFR-038: Lighthouse các trang người học và khách

- Đối chiếu: NFR-01, NFR-05
- Ưu tiên: P3
- Loại: Hiệu năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Web staging (bản build production), Chrome chế độ ẩn danh, mô phỏng điện thoại.
- Bước:
  1. Chạy Lighthouse (Mobile) cho `/`, `/explore`, `/join`, `/learn/assignments/{id}/attempt` (đăng nhập bằng Minh).
  2. Ghi điểm Performance, Accessibility, Best Practices và LCP, CLS.
- Kết quả mong đợi: Ngưỡng đề xuất: Accessibility từ 90, LCP dưới 2,5 giây, CLS dưới 0,1; không có lỗi console. Kết quả lưu làm bằng chứng nghiệm thu.
- Ghi chú: BRD không đặt ngưỡng Lighthouse; ngưỡng trên là đề xuất, cần chủ sản phẩm chốt.

## TC-NFR-039: Dùng hoàn toàn bằng bàn phím ở luồng chính

- Đối chiếu: NFR-05
- Ưu tiên: P1
- Loại: Trợ năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Phòng live đang chờ của Hà. Minh có bài giao đang mở với câu sắp xếp và ghép cặp.
- Bước:
  1. Chỉ dùng Tab, Shift+Tab, Enter, Space, phím mũi tên: mở `/join`, nhập PIN, tên, chọn nhân vật, vào sảnh, trả lời câu khi phiên chạy.
  2. Minh đăng nhập bằng bàn phím, mở bài, trả lời câu một đáp án, sắp xếp lại mục, ghép cặp, nộp bài và xác nhận.
- Kết quả mong đợi: Mọi bước làm được không cần chuột. Vòng focus luôn nhìn thấy, thứ tự focus theo thứ tự đọc, không kẹt focus trong hộp thoại; Esc đóng hộp xác nhận nộp.

## TC-NFR-040: Nhãn điều khiển, tương phản, quét axe

- Đối chiếu: NFR-05, RB-97
- Ưu tiên: P2
- Loại: Trợ năng
- Mức: Web e2e
- Tự động: Một phần: `apps/web-e2e/src/a11y.spec.ts` (axe WCAG 2.1 A, AA ở `/`, `/login`, `/join`, `/explore`, `/quizzes`, `/learn`; lỗi đã biết ghi trong `KNOWN` kèm lý do). Màn live, làm bài, soạn quiz: Ứng viên: Web e2e
- Tiền điều kiện: Web chạy với dữ liệu seed.
- Bước:
  1. Chạy axe-core trên `/`, `/login`, `/join`, `/room/{id}`, `/learn`, `/learn/assignments/{id}/attempt`, `/quizzes`, `/host/{id}` ở giao diện Sáng.
  2. Lặp bước 1 ở giao diện Tối (Cài đặt, mục Giao diện).
  3. Kiểm tra màn live (Sân khấu).
- Kết quả mong đợi: Không còn vi phạm mức critical hay serious. Nút chỉ có biểu tượng có tên truy cập (`aria-label`), ô nhập có nhãn. Tương phản chữ thường từ 4,5:1 ở Sáng, Tối và Sân khấu.

## TC-NFR-041: Lỗi không chỉ thể hiện bằng màu

- Đối chiếu: NFR-05
- Ưu tiên: P2
- Loại: Trợ năng
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Web chạy với API thật.
- Bước:
  1. Đăng nhập sai mật khẩu.
  2. Nhập PIN "000000" không tồn tại ở `/join`.
  3. Vào phòng với tên toàn khoảng trắng.
  4. Bấm đáp án sau khi hết giờ.
  5. Bật chế độ thang xám của hệ điều hành, xem lại các màn trên.
- Kết quả mong đợi: Mỗi lỗi có chữ mô tả (hoặc biểu tượng kèm chữ) đặt cạnh ô liên quan và được trình đọc màn hình đọc (vùng `role="alert"` hoặc `aria-describedby`). Ở thang xám vẫn phân biệt được trạng thái lỗi.

## TC-NFR-042: Dùng được ở bề ngang 360px và 1024px

- Đối chiếu: NFR-05
- Ưu tiên: P1
- Loại: Giao diện
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Web chạy với dữ liệu seed.
- Bước:
  1. Đặt khung nhìn 360×740, mở `/join`, `/room/{id}` (mỗi trạng thái), `/learn`, `/learn/assignments/{id}/attempt`, `/learn/grades`, `/practice/{quizId}`.
  2. Đặt khung nhìn 1024×768, mở `/quizzes`, `/quizzes/{id}`, `/host/{id}`, `/groups/{id}`.
- Kết quả mong đợi: Không có thanh cuộn ngang (`document.documentElement.scrollWidth` không vượt bề ngang khung nhìn). Nút chính không bị che, vùng bấm tối thiểu 44px ở 360px.

## TC-NFR-043: Không có chữ tiếng Việt viết cứng ở frontend

- Đối chiếu: RB-96, BR-20
- Ưu tiên: P2
- Loại: Ngôn ngữ
- Mức: Unit
- Tự động: Đã có: `apps/web/scripts/check-i18n.mjs` (target `check-i18n` của web, admin, ui, web-core, chạy trong `.github/workflows/ci.yml`)
- Tiền điều kiện: Không.
- Bước:
  1. Chạy `pnpm nx run-many -t check-i18n`.
  2. Thêm tạm chuỗi "Lưu bài" viết cứng trong một tệp `.tsx` của `apps/admin/src`, chạy lại.
- Kết quả mong đợi: Bước 1 xanh. Bước 2 báo lỗi kèm tệp và dòng; chuỗi có chú thích `i18n-ignore` không bị báo.

## TC-NFR-044: Thông báo lỗi máy chủ hiện tiếng Anh theo mã

- Đối chiếu: RB-96, BR-20
- Ưu tiên: P3
- Loại: Ngôn ngữ
- Mức: Web e2e
- Tự động: Ứng viên: Web e2e
- Tiền điều kiện: Khách chọn tiếng Anh ở đầu trang công khai. Phòng của Hà đã có 120 người.
- Bước:
  1. Nhập 21 PIN sai ở `/join`.
  2. Vào phòng đã đủ người.
  3. Nhập PIN của phiên đã kết thúc.
- Kết quả mong đợi: Bước 1 hiện "You're going too fast. Try again in N seconds." Bước 2 hiện "The room is full (120 people). You can't join right now." Không có câu tiếng Việt từ `detail` của máy chủ trên màn hình.

## TC-NFR-045: Sao lưu và thử khôi phục

- Đối chiếu: AC-10, NFR-06
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: Dự án Supabase `classail-prod` gói Pro (hoặc staging có sao lưu). Người trực có quyền dashboard.
- Bước:
  1. Supabase, Database, Backups: xác nhận có bản sao lưu hằng ngày trong 24 giờ gần nhất.
  2. Ghi số dòng của `accounts`, `quizzes`, `classes`, `attempts`, `live_participants`, `audit_logs`.
  3. Khôi phục bản sao lưu vào một dự án tạm.
  4. Đếm lại số dòng, trỏ một API tạm vào dự án đó, gọi `/api/v1/health` và đăng nhập bằng Hà.
  5. Ghi biên bản (thời gian khôi phục, chênh lệch) vào task Jira; xoá dự án tạm.
- Kết quả mong đợi: Khôi phục thành công; số dòng khớp thời điểm sao lưu; `/health` trả `"database":"up"`; Hà thấy quiz và lớp của mình. Biên bản có trước pilot dữ liệu thật.

## TC-NFR-046: Chính sách dữ liệu được duyệt và hiện cho người dùng

- Đối chiếu: AC-10, NFR-12, RB-62
- Ưu tiên: P1
- Loại: Dữ liệu
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Tiền điều kiện: `docs/operations/data-policy.md` bản mới nhất.
- Bước:
  1. Kiểm bảng duyệt cuối tệp có người duyệt và ngày; mọi mục "[Cần chốt]" đã có quyết định.
  2. Mở `/privacy` và `/terms` trên web staging, so nội dung và phiên bản với tài liệu.
  3. Khách mở `/join`, kiểm liên kết Điều khoản và Quyền riêng tư ở màn vào phòng.
  4. Đối chiếu danh sách dữ liệu thu thập với form vào phòng và form đăng ký.
- Kết quả mong đợi: Chính sách đã được chủ sản phẩm duyệt và giảng viên hướng dẫn xem lại. Trang công khai hiện đúng phiên bản. Màn vào phòng có liên kết tới hai trang. Form không thu dữ liệu ngoài danh sách đã nêu.
- Ghi chú: tài liệu hiện là bản nháp v0.2, bảng duyệt chưa có người duyệt.

## TC-NFR-047: Bàn giao: hướng dẫn, cấu hình mẫu, dữ liệu mẫu, CI

- Đối chiếu: AC-10, NFR-08
- Ưu tiên: P2
- Loại: Chức năng
- Mức: Kiểm tay
- Tự động: Kiểm tay
- Liên quan: TC-TEC-045 (tài liệu bàn giao)
- Tiền điều kiện: Một thành viên chưa từng cài dự án, máy mới.
- Bước:
  1. Làm theo `docs/onboarding.md` mục 3 và `docs/operations/runbook.md` mục 2, không hỏi người khác.
  2. Mở `apps/api/.env.example`, `apps/web/.env.example`, `apps/admin/.env.example`.
  3. Chạy e2e theo `docs/testing/e2e.md` mục 2 với `E2E_STRICT=true`.
  4. Đăng nhập nhanh bằng các tài khoản mẫu HCMUS trên máy.
- Kết quả mong đợi: Dựng được API, web, trang quản trị; `GET /api/v1/health` trả `"database":"up"`. Tệp mẫu không có giá trị bí mật thật. E2e xanh, không còn kiểm tra chờ endpoint. Dữ liệu mẫu chỉ có email `@hcmus.edu.vn` và mã môn `CSC…`.

## Ngoài phạm vi

- Bài kiểm tra giấy, phiếu tự luận, AI gợi ý điểm (NFR-13, NFR-14, NFR-15, AC-26 đến AC-28), trò chơi lớp học, phòng thi, đồng hồ phòng thi (NFR-16, AC-29 đến AC-34) và app di động: v1.1, ẩn sau cờ `NEXT_PUBLIC_PAPER_EXAMS`, `NEXT_PUBLIC_GAMES`, `NEXT_PUBLIC_EXAM_ROOMS`.
- Kiểm tra quyền riêng của từng mô-đun (vai trò trong tổ chức RB-43, RB-46, quản trị tổ chức vào trang soạn quiz, giảng viên vào trang quản trị AC-17, hàng chờ duyệt chỉ cho quản trị nền tảng AC-38, roster lớp AC-11): thuộc mô-đun tổ chức, lớp, quản trị nền tảng.
- Không lộ giải thích đáp án theo từng chế độ (AC-42), ẩn kết quả khi mở lại bài (AC-44): thuộc mô-đun quiz và bài tự làm.
- Timer, gửi lặp, chuyển câu lặp, giới hạn 120 người ở mức chức năng (AC-03, AC-13, RB-100): thuộc mô-đun live; ở đây chỉ đo tải.
- CAPTCHA ở đăng ký, quên mật khẩu và gửi lại kích hoạt không lộ email (RB-57, RB-70): thuộc mô-đun tài khoản và tổ chức.
- Đổi ngôn ngữ, giao diện Sáng, Tối theo tài khoản (AC-37), xoá tài khoản, tải dữ liệu của tôi (AC-23): thuộc mô-đun tài khoản.
- Thời hạn giữ nhật ký 12 tháng và tác vụ xoá định kỳ: BRD còn "[Cần chốt]", chưa có cài đặt để kiểm.
