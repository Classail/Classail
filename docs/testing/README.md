# Kiểm thử và nghiệm thu

Tài liệu kiểm thử với người dùng và nghiệm thu MVP theo BRD v0.5 mục 12.

| Tệp                                                          | Nội dung                                                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| [user-trial.md](user-trial.md)                               | Buổi thử với giáo viên và người học: điều kiện, lịch, nhiệm vụ, phiếu ghi, cách tính KPI-04 đến KPI-06, danh sách vấn đề. |
| [e2e.md](e2e.md)                                             | Bộ e2e của API chạy trong CI trên Postgres tạm: cách chạy, cách viết test, bảng đối chiếu AC-01 đến AC-18.                |
| [network-and-clock.md](network-and-clock.md)                 | Biên bản thủ công mất mạng, kết nối lại và lệch đồng hồ (NFR-04, NFR-09).                                                 |
| [load-test.md](load-test.md)                                 | Đo tải phiên live: tốc độ cập nhật realtime, số người tham gia tối đa, điểm nghẽn (NFR-01).                               |
| [soat-nghiep-vu-2026-11-21.md](soat-nghiep-vu-2026-11-21.md) | Soát nghiệp vụ toàn bộ mã nguồn so với BRD v0.9 (21/11/2026): 81 phát hiện theo mảng, việc cần xử lý trước, task Jira.    |
| [do-chinh-xac-nhan-dang.md](do-chinh-xac-nhan-dang.md)       | Đo nhận dạng phiếu trắc nghiệm và gợi ý điểm tự luận (F31, NFR-15): thu bộ ảnh, đáp án chuẩn, chạy script, kết quả.       |

Kiểm thử tự động (unit, e2e) chạy trong CI; cách viết unit test backend ở `apps/api/README.md`, e2e ở [e2e.md](e2e.md).
