# Kết quả kiểm thử Foreign Flow Lab

Ngày kiểm tra: **17/11/2026**, theo giờ Việt Nam.

## Kết quả

| Phạm vi | Kết quả |
|---|---|
| Kiểm thử Python | **39/39 đạt** |
| Kiểm thử JavaScript | **32/32 đạt** |
| Cú pháp Python, JavaScript và script cài lịch PowerShell | Đạt |
| HTTP máy chủ Python và Node | 16 đường dẫn trang/tài nguyên đều trả 200 |
| Snapshot qua HEAD, đường dẫn không tồn tại, truy cập `.env` | Hoạt động đúng; `.env` không được phục vụ |
| Live API ngoại tuyến và chính sách truy cập từ website khác | Đạt; không tạo bản tin giả |
| Backend live đang chạy tại cổng 3001 | Phản hồi bình thường, trạng thái chờ ngoài giờ |
| SSI thật, tải thử FPT vào cơ sở dữ liệu riêng | Thành công: 2 bản ghi cổ phiếu, 6 bản ghi chỉ số; không thay dữ liệu chính |
| SQLite và snapshot | Toàn vẹn; 230.811 bản ghi khớp hoàn toàn, không trùng hoặc lệch bản ghi |
| Tác vụ Windows hằng ngày | `Ready`, lần chạy gần nhất có mã kết thúc `0`; vẫn bật thử lại và đánh thức máy |

Bộ kiểm thử bao phủ thống kê, dữ liệu thiếu, xuất snapshot, tải bù/sửa dữ liệu, báo cáo chất lượng, cập nhật tự động, khóa phiên SSI, luồng live, kết nối lại, trang hướng dẫn khi thiếu backend và kết xuất bảy trang phân tích bằng tiếng Việt/Anh với dữ liệu thật/mô phỏng/rỗng.

## Lỗi phát hiện và đã sửa trong lượt kiểm tra này

1. **Các lượt tải live chồng nhau:** timeout của lượt cũ có thể hủy nhầm lượt mới; phản hồi cũ có thể ghi đè dữ liệu mới hoặc tạo thêm lịch tải. Đã tách bộ điều khiển theo từng yêu cầu, bỏ qua phản hồi lỗi thời và chỉ giữ một lịch tải kế tiếp.
2. **SQLite chưa khởi tạo:** file tồn tại nhưng chưa có bảng danh mục làm máy chủ không khởi động dù snapshot vẫn có dữ liệu. Đã cho phép đọc danh mục từ snapshot khi SQLite chưa sẵn sàng; không ghi hoặc xóa cơ sở dữ liệu.

Cả hai lỗi được tái hiện bằng kiểm thử trước khi sửa, sau đó kiểm thử lại thành công.

## Những giới hạn vẫn cần lưu ý

- SSI vẫn không có bản ghi lịch sử cho 57 mã. Không tự điền số hoặc suy ra nguyên nhân.
- BNW ngày 14/04/2026 vẫn có giá OHLC không nhất quán từ nguồn. Đã gắn cờ và loại lợi suất liên quan; xem [báo cáo chất lượng](DATA_QUALITY.md).
- Kiểm thử giao diện trong lượt này dùng DOM mô phỏng và HTTP thực tế; chưa xác nhận bố cục/thao tác bằng trình duyệt thật.
- Hiện ngoài giờ giao dịch, nên chưa xác minh bản tin WebSocket phát sinh và độ trễ trong phiên. Kiểm thử SSI thật ở trên là truy vấn lịch sử.
- Không chạy lại toàn bộ tác vụ cập nhật thị trường trong lượt này: đã xác minh cấu hình và kết quả thành công gần nhất; kiểm thử bổ sung dùng dữ liệu thử riêng.

## Chạy lại kiểm thử

Tại thư mục dự án, dùng PowerShell:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py"
npm test
```

Kiểm tra sự khớp nhau giữa SQLite và snapshot, không gọi SSI:

```powershell
.\.venv\Scripts\python.exe collector\inspect_quality.py
```

Sau khi cập nhật mã, tải lại trang live bằng `Ctrl+F5`. Khi mở lại máy chủ, các thay đổi Python sẽ được áp dụng.
