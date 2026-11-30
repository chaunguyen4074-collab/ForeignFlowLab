# Phục vụ lịch sử và nghiên cứu khi máy cá nhân tắt

Vercel phục vụ giao diện và Cloudflare Pages Free phục vụ bộ dữ liệu gần nhất đã xuất bản. Windows thu thập dữ liệu SSI và chạy các mô hình. Sau một lượt thành công, tác vụ hiện có sẽ đóng gói bộ dữ liệu và triển khai lên Pages. Nếu lần cập nhật thất bại, Pages tiếp tục phục vụ lần triển khai trước.

## Thiết lập lần đầu

1. Cài Node.js và Wrangler. Đăng nhập Cloudflare bằng `wrangler login --scopes account:read user:read pages:write` dưới tài khoản Windows chạy tác vụ, hoặc lưu token riêng có quyền Pages Edit trong tệp cấu hình local.
2. Tạo dự án Pages theo chế độ [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) với `wrangler pages project create <tên-dự-án> --production-branch main`. Nếu Wrangler báo chuyển lệnh tạo dự án sang Workers, thêm `--force` cho riêng lệnh tạo để dùng Pages.
3. Tạo `.env.pages` ở thư mục gốc. Mẫu sau dùng đường dẫn minh họa và có thể dùng dấu `/` trên Windows.

```dotenv
FFL_PAGES_PROJECT=foreignflowlab-history
FFL_PAGES_NODE=C:/duong-dan/node.exe
FFL_PAGES_WRANGLER=C:/duong-dan/node_modules/wrangler/bin/wrangler.js
```

`CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID` có thể khai báo trong `.env.pages` nếu dùng token thay cho đăng nhập cục bộ hoặc cần chọn đúng tài khoản. Git và Vercel bỏ qua tệp này.

4. Xuất bản lần đầu từ thư mục gốc bằng `./.venv/Scripts/python.exe -m collector.publish_pages --deploy`. Để kiểm tra gói cục bộ, dùng `--package` với một thư mục trống.
5. Sau khi kiểm tra `https://<tên-dự-án>.pages.dev/data.json.gz` và `/research/manifest.json`, đặt `FOREIGNFLOW_DATA_ORIGIN` trên Vercel thành URL Pages và triển khai lại production một lần. Vercel nhận dạng origin `.pages.dev` để phục vụ snapshot gzip và trạng thái Live tắt trên web. Các lượt cập nhật dữ liệu sau đó chỉ triển khai Pages.

## Vận hành

- Tác vụ Windows chạy lúc 18:30 và 20:30 giờ Việt Nam. Khi đăng nhập Windows, tác vụ chạy bù sẽ kiểm tra và cập nhật nếu đã lỡ lịch. Chạy `update-data.bat` nếu muốn cập nhật thủ công trước lịch.
- Tập xuất bản chỉ chứa snapshot gzip, manifest, các artifact được manifest liệt kê và trạng thái Live tắt. SQLite, log, bản sao lưu và khóa SSI ở lại máy cá nhân.
- Publisher xác minh SHA-256, giữ hai bộ research gần nhất bên cạnh bộ hiện tại và dừng nếu gói vượt giới hạn Pages Free. Nếu xuất bản thất bại, Task Scheduler thử lại sau 15 phút, tối đa 3 lần. Xem `pages_exit_code` trong `collector/daily-status.json` hoặc kết quả Wrangler trong `collector/daily.log`. Kiểm tra lại quyền Cloudflare nếu đăng nhập hết hiệu lực.
