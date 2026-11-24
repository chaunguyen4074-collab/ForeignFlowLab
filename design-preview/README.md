# Foreign Flow Lab · Bản thiết kế riêng

Nhấp đúp `start-preview.bat` rồi mở [bản xem trước trên máy](http://127.0.0.1:3002/). Giữ cửa sổ chạy mở khi chỉnh giao diện và tải lại trình duyệt để xem thay đổi.

- `site/interface.css` chứa màu sắc, bố cục và các quy tắc hiển thị trên điện thoại.
- `site/app.js` dựng trang Tổng quan và các màn hình phân tích.
- `site/live.html` và `site/live.css` điều khiển bố cục trang Trực tiếp.

Bản xem trước đọc chung `dist/data.json` của dự án. Mọi chỉnh sửa trong `site/` áp dụng cho bản xem trước tại cổng 3002. Để xem dữ liệu trong phiên, chạy dịch vụ SSI hiện có bằng `start-live.bat`.
