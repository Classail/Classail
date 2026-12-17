# Đặc tả yêu cầu phần mềm (SRS)

Trạng thái: **chưa viết**. BRD trả lời _cần gì và vì sao_; SRS trả lời _hệ thống phải hành xử chính xác thế nào_ để đội phát triển và kiểm thử dùng trực tiếp.

## Cách tổ chức

Mỗi lát cắt (slice) của MVP là một file trong thư mục này, ví dụ `01-tai-khoan.md`, `02-soan-quiz.md`, `03-live.md`, `04-bai-tu-lam.md`. Mỗi file gồm:

1. **Phạm vi**: các mã BR/RB trong BRD mà lát cắt này đáp ứng.
2. **Use case**: tác nhân, tiền điều kiện, luồng chính, luồng thay thế, hậu điều kiện.
3. **Yêu cầu chức năng**: mã `FR-<slice>-NN`, mỗi yêu cầu kiểm chứng được.
4. **Dữ liệu**: thực thể, trường, ràng buộc, vòng đời trạng thái (khớp `@classail/contracts`).
5. **API**: endpoint, request/response, mã lỗi.
6. **Yêu cầu phi chức năng** riêng của lát cắt (hiệu năng, đồng thời, bảo mật).
7. **Tiêu chí nghiệm thu**: kịch bản Given/When/Then, truy ngược về AC trong BRD.

## Quy ước mã

| Tiền tố                            | Ý nghĩa                                   |
| ---------------------------------- | ----------------------------------------- |
| `FR-`                              | Yêu cầu chức năng (SRS)                   |
| `UC-`                              | Use case (SRS)                            |
| `BR-`, `RB-`, `DR-`, `NFR-`, `AC-` | Mã từ BRD, chỉ tham chiếu, không đánh lại |
