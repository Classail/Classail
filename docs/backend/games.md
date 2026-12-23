# Trò chơi lớp học trình chiếu (E14, F42, F43)

Căn cứ: BRD v1.0 mục 7.7, BR-18, BR-TEA-16, BR-TEA-17, RB-83 đến RB-86, DR-23, NFR-16, AC-29, AC-30. Phạm vi bản v1.1. Đợt sau (F44, v1.2) cho sinh viên chơi bằng PIN; đợt này chỉ trình chiếu trên máy giảng viên.

## 1. Hai trò chơi

| Loại      | Tên           | Nội dung                                                                                                             |
| --------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `KEYWORD` | Ô chữ từ khoá | Từ khoá chính 3 đến 15 chữ; mỗi chữ một hàng (câu hỏi, đáp án chứa chữ đó); bảng căn để các chữ từ khoá cùng một cột |
| `PICTURE` | Lật tranh     | Một ảnh, lưới 2×2 đến 5×5 ô che ảnh, mỗi ô một câu; từ khoá của bức tranh và tối đa 5 cách viết khác                 |

Đáp án và từ khoá so khớp sau chuẩn hoá (`normalizeAnswer` ở `@classail/contracts`): viết hoa, bỏ dấu (Đ thành D), bỏ khoảng trắng và ký tự không phải chữ hay số. "Hash map" chơi là `HASHMAP`, "Hà Nội" khớp "ha noi".

## 2. Quy tắc (code ở `libs/shared/contracts/src/lib/games.ts` và `apps/api/src/modules/games`)

- Quyền (RB-83): mọi tài khoản thường, không cần thuộc tổ chức (RB-46); chỉ chủ trò chơi xem, sửa, xoá, trình chiếu. Tài khoản quản trị tổ chức thì `403 REGULAR_ACCOUNT_ONLY`, trò chơi của người khác thì `403 NOT_OWNER`.
- Kiểm tra nội dung (`validateGame`, dùng chung web và API): web báo lỗi tại chỗ khi soạn; API trả cùng danh sách `issues` trong response. Bản nháp lưu được khi còn lỗi; chỉ trình chiếu khi `valid`.
- Ô chữ (RB-84): số hàng bằng số chữ của từ khoá (web tự thêm, bớt hàng khi đổi từ khoá); đáp án 2 đến 20 chữ sau chuẩn hoá và phải chứa chữ tương ứng; chữ xuất hiện nhiều lần thì giảng viên chọn ô (`keyIndex`, mặc định lần đầu). `keywordLayout` tính cột bắt đầu của từng hàng.
- Lật tranh (RB-85): ảnh JPEG hoặc PNG tối đa 5 MB, lưu ở kho riêng tư `paper-sheets` với đường dẫn `games/<id>/<uuid>.jpg` sau khi xoay theo EXIF, thu nhỏ cạnh dài về 2000 điểm ảnh, bỏ metadata; URL ký có hạn 10 phút chỉ trả cho chủ trò chơi. Số ô bằng hàng × cột; chưa có ảnh thì chưa hợp lệ. Màn chiếu không để khe giữa các ô che để không lộ ảnh.
- Cấu trúc gửi lên sai (sai loại, quá 15 hàng hay 25 ô, kiểu dữ liệu sai) thì `400 VALIDATION_FAILED` kèm từng trường (`parseContent` ở service).
- Xoá trò chơi thì xoá luôn ảnh; tải ảnh mới thì xoá ảnh cũ.

## 3. Trình chiếu (RB-86, NFR-16), chỉ ở web

`/teacher/games/{id}/play`, màn nền tối chữ lớn:

1. Thiết lập: không chia đội hoặc 2 đến 8 đội (đặt tên, hoặc lấy tên các nhóm đã chia ở trang lớp trên máy này, F49, RB-94; lớp chia quá 8 nhóm thì chỉ lấy 8 nhóm đầu), đếm giờ mỗi câu (không đếm, 10 đến 120 giây).
2. Chọn hàng hay ô (bấm hoặc phím số 1 đến 9): câu hỏi hiện chữ lớn kèm số chữ của đáp án và đồng hồ. Bấm tên đội trả lời đúng (hoặc "Đúng" khi không chia đội) để mở hàng hay lật ô và cộng `GAME_SCORING.correct` (10) điểm; "Sai" đánh dấu đỏ, chọn lại được về sau; "Xem đáp án" chỉ hiện chữ, không mở; "Bỏ qua" đóng.
3. Đoán từ khoá bất kỳ lúc nào (nút hoặc phím K): gõ từ khoá đội đọc, "Kiểm tra" so bằng `answerMatches`; đúng thì chọn đội để mở toàn bộ và cộng `keywordPoints(số chưa mở)` = 20 + 10 × số hàng hay ô chưa mở.
4. Bảng điểm đội xếp theo điểm. "Chơi lại" xoá tiến độ.

Tiến độ (đội, điểm, hàng đã mở, hàng sai, đã giải) lưu ở localStorage khoá `aq-game-play:<id>:<updatedAt>`: tải lại trang vẫn tiếp tục; sửa trò chơi thì bắt đầu lượt mới. Không gọi máy chủ trong lúc chơi, không ghi bảng điểm. Phím tắt: số chọn câu, K đoán từ khoá, F toàn màn hình, Esc đóng.

Điểm mặc định và số đội tối đa còn [Cần chốt] ở BRD (RB-86); đổi ở `GAME_SCORING`, `GAME_LIMITS.teams`.

## 4. Dữ liệu

Bảng `games` (DR-23): chủ, loại (`GameKind`), tên, `content` (JSON `GameContent`), `image_path`, thời điểm tạo và sửa. Bật RLS như mọi bảng; chỉ API đọc ghi. Migration `20261122160000_games`.

## 5. Màn hình web

| Đường dẫn                  | Màn                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `/teacher/games`           | Danh sách, tạo Ô chữ hay Lật tranh (mục "Trò chơi" ở thanh bên, chỉ Giảng viên trong tổ chức) |
| `/teacher/games/{id}`      | Soạn: báo lỗi tại chỗ, xem trước bảng ô chữ, tải ảnh và chọn lưới                             |
| `/teacher/games/{id}/play` | Trình chiếu                                                                                   |
