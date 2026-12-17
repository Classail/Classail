# Âm thanh live: nguồn và giấy phép

Bộ âm thanh của quiz live (SCRUM-344). Web phát các tệp này tĩnh qua CDN của Vercel, không qua API, R2 hay Supabase. Giảng viên không tải nhạc riêng.

## Nguồn

Mọi tệp do nhóm Classail **tự tạo bằng tổng hợp số** với script [`apps/web/scripts/generate-sounds.mjs`](../../scripts/generate-sounds.mjs):

- Không dùng mẫu thu âm, thư viện âm thanh hay tệp tải từ nơi khác.
- Mỗi tiếng được tính từ sóng sin, nhiễu giả ngẫu nhiên có hạt giống cố định và đường bao âm lượng viết trong script.
- Giai điệu do nhóm tự soạn từ vòng hợp âm phổ thông (Fa trưởng I–vi–IV–V, La thứ i–VI–III–VII), không chép, không mô phỏng nhạc của Kahoot, Wayground (Quizizz) hay app nào khác.

Tạo lại (cần `ffmpeg` có `libopus` và `libmp3lame`; chạy lại cho ra cùng âm thanh):

```bash
node apps/web/scripts/generate-sounds.mjs
```

Mỗi tiếng có hai tệp: `.ogg` (Opus, 48 kHz, mono) cho trình duyệt đọc được Opus, `.mp3` (44,1 kHz, mono) dự phòng cho trình duyệt còn lại. Tổng dung lượng khoảng 370 KB, giới hạn 1,5 MB (script báo lỗi nếu vượt).

## Giấy phép

Nhóm Classail dành các tệp âm thanh này cho phạm vi công cộng theo **CC0 1.0 Universal** (<https://creativecommons.org/publicdomain/zero/1.0/>). Script tạo âm thanh theo giấy phép MIT của repo (`package.json`).

## Từng tệp

| Tệp                                  | Dùng ở                                      | Cách tạo                                                                                                                                                         | Giấy phép       |
| ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `lobby.ogg`, `lobby.mp3`             | Màn chiếu, phòng chờ, phát lặp              | 90 nhịp/phút, 4 ô nhịp Fa trưởng (F – Dm – Bb – C): marimba rải hợp âm, nền êm, trầm, vài tiếng chuông; đuôi nốt cộng vòng về đầu nên lặp liền mạch (~10,7 giây) | CC0 1.0, tự tạo |
| `question.ogg`, `question.mp3`       | Màn chiếu, đang trả lời, phát lặp           | 120 nhịp/phút, 4 ô nhịp La thứ (Am – F – C – G): trầm móc đều, hợp âm ngắn, gõ nhiễu nhẹ (~8 giây)                                                               | CC0 1.0, tự tạo |
| `tick.ogg`, `tick.mp3`               | Màn chiếu, mỗi giây trong 5 giây cuối       | Mõ gỗ 1568 Hz tắt rất nhanh cộng tiếng nhiễu ngắn                                                                                                                | CC0 1.0, tự tạo |
| `join.ogg`, `join.mp3`               | Màn chiếu, có người vào phòng               | Hai tiếng bọt nước (sin trượt tần số lên)                                                                                                                        | CC0 1.0, tự tạo |
| `time-up.ogg`, `time-up.mp3`         | Màn chiếu, hết giờ                          | Hai nốt marimba đi xuống (G4, D4) rồi chuông trầm G3                                                                                                             | CC0 1.0, tự tạo |
| `reveal.ogg`, `reveal.mp3`           | Màn chiếu, công bố đáp án                   | Chuông rải hợp âm Đô trưởng (C5, E5, G5)                                                                                                                         | CC0 1.0, tự tạo |
| `leaderboard.ogg`, `leaderboard.mp3` | Màn chiếu, hiện bảng xếp hạng               | Marimba đi lên C4–E5 rồi hợp âm chuông                                                                                                                           | CC0 1.0, tự tạo |
| `end.ogg`, `end.mp3`                 | Màn chiếu, kết thúc phiên                   | Câu kết IV – V – I Fa trưởng, chuông F5                                                                                                                          | CC0 1.0, tự tạo |
| `tap.ogg`, `tap.mp3`                 | Máy người học, bấm gửi đáp án               | Tiếng gõ 880 Hz rất ngắn                                                                                                                                         | CC0 1.0, tự tạo |
| `correct.ogg`, `correct.mp3`         | Máy người học, kết quả tốt khi công bố      | Hai nốt chuông đi lên (E5, A5)                                                                                                                                   | CC0 1.0, tự tạo |
| `wrong.ogg`, `wrong.mp3`             | Máy người học, kết quả chưa tốt khi công bố | Hai nốt marimba trầm đi xuống (A3, F3), nhỏ                                                                                                                      | CC0 1.0, tự tạo |

Thêm hay thay tệp: chỉ dùng tệp CC0 hoặc tự tạo, thêm một dòng vào bảng trên với nguồn (đường dẫn gốc nếu tải về), tác giả và giấy phép.
