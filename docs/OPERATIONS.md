# Bảo trì dữ liệu và triển khai

[Quay lại hướng dẫn sử dụng](../README.md)

Chỉ cần tài liệu này khi muốn tải lại lịch sử, xử lý dữ liệu thiếu hoặc đưa website lên mạng. Các thao tác hằng ngày nằm trong README.

Tất cả lệnh PowerShell bên dưới chạy tại thư mục dự án. Cần hoàn tất cài đặt `.venv` và cấu hình `.env` trước khi gọi SSI. Không chạy hai lượt thu thập/sửa dữ liệu cùng lúc.

## 1. Thử kết nối SSI bằng dữ liệu riêng

Lệnh sau tải một mã vào cơ sở dữ liệu thử, không thay snapshot website đang dùng:

```powershell
.\.venv\Scripts\python.exe collector\sync.py --symbols SSI --db collector\pilot.sqlite --output collector\pilot-data.json
```

Kết quả cần thấy: thông báo `Exported ... records`, không có lỗi xác thực. Mặc định lấy khoảng 365 ngày đến hôm nay. Chạy thử thành công rồi quay lại README để cập nhật dữ liệu chính.

## 2. Chọn khoảng ngày hoặc nhóm mã

Ví dụ dưới đây dùng ngày minh họa. Thay bằng khoảng bạn cần, định dạng `YYYY-MM-DD`:

```powershell
.\.venv\Scripts\python.exe collector\sync.py --symbols SSI,FPT,HPG --from 2026-11-01 --to 2026-11-17
```

Lệnh cập nhật dữ liệu chính và xuất lại `dist/data.json`; lịch sử đã có của các mã khác vẫn được giữ. Không dùng `--symbols` nếu muốn thu thập toàn bộ danh mục.

Mặc định chương trình cập nhật tăng dần, tải chồng lại 7 ngày gần nhất để nhận các sửa đổi của SSI. Thêm `--full` để truy vấn lại toàn bộ khoảng đã chọn.

## 3. Tải bù lịch sử theo các mốc đã lưu

```powershell
.\.venv\Scripts\python.exe collector\sync.py --backfill --from 2025-11-13 --to 2026-11-17
```

Thay khoảng ngày trước khi chạy. `--backfill` kiểm tra từ đầu khoảng, bỏ qua cửa sổ 30 ngày đã gọi thành công hoặc có đủ bản ghi theo các phiên đang quan sát. Cửa sổ lỗi được thử lại khi chạy lại cùng lệnh.

Cửa sổ trả rỗng vẫn được lưu mốc tiến độ; điều này không chứng minh dữ liệu đầy đủ. Để truy vấn lại cả cửa sổ rỗng của một mã:

```powershell
.\.venv\Scripts\python.exe collector\sync.py --backfill --retry-empty --symbols FPT --from 2025-11-13 --to 2026-11-17
```

Không ghép `--full` với `--backfill`. Giữ nguyên `collector/market.sqlite` để tiếp tục lịch sử và tiến độ đã lưu.

## 4. Đối chiếu lại toàn bộ lịch sử với SSI

Đây là thao tác bảo trì, không cần chạy hằng ngày. Chương trình sao lưu SQLite rồi truy vấn lại từng mã; có thể tốn nhiều thời gian và hạn mức API.

**Bước 1 — Tải lại và bổ sung bản ghi SSI trả về:**

```powershell
.\.venv\Scripts\python.exe collector\repair_data.py
```

Đợi lệnh kết thúc và terminal trở lại dấu nhắc PowerShell. Kết quả gồm:

- Bản sao trước sửa: `collector/backups/quality-*.sqlite`.
- Dữ liệu chính và snapshot đã cập nhật.
- Nhật ký kết quả: `collector/quality-repair-result.json`.

**Bước 2 — Thử lại mã lỗi, đối chiếu với bản sao và chốt báo cáo:**

```powershell
.\.venv\Scripts\python.exe collector\finalize_quality.py
```

Không chạy bước 2 khi bước 1 còn hoạt động. Xem số bản ghi thêm/sửa/xóa và lỗi còn lại trong kết quả cuối; mở [DATA_QUALITY.md](../DATA_QUALITY.md) để đọc báo cáo.

Chương trình chỉ thêm/cập nhật bản ghi nguồn. Không xóa lịch sử vì một phản hồi rỗng, không nội suy giá và không thay dữ liệu thiếu bằng 0. Nếu chính SSI trả giá không nhất quán, bản ghi được gắn cờ thay vì tự đoán giá đúng.

## 5. Kiểm tra dữ liệu mà không gọi SSI

| Bạn muốn kiểm tra | Lệnh |
|---|---|
| Số bản ghi, độ phủ và phiên gần nhất | `.\.venv\Scripts\python.exe collector\status.py` |
| Tạo lại báo cáo chất lượng | `.\.venv\Scripts\python.exe collector\audit.py` |
| Tính toàn vẹn SQLite và sự khớp nhau với snapshot | `.\.venv\Scripts\python.exe collector\inspect_quality.py` |

Để chỉ xuất lại dữ liệu đang lưu, không tải thêm:

```powershell
.\.venv\Scripts\python.exe collector\sync.py --export-only
```

Lần xuất này ghi trạng thái độ đầy đủ là `unknown`: việc xuất file thành công không chứng minh lần thu thập trước đã đầy đủ.

Để chỉ tải sự kiện doanh nghiệp và chỉ số cho khoảng đã chọn:

```powershell
.\.venv\Scripts\python.exe collector\sync.py --skip-prices --from 2025-11-13 --to 2026-11-17
```

## 6. Hiểu tiến độ và dữ liệu bị loại

- Collector chia lịch sử thành cửa sổ 30 ngày; SDK tự phân trang. Dữ liệu được lưu sau từng cửa sổ.
- Snapshot xuất sau mỗi 100 mã khi cập nhật thông thường, mỗi 25 mã khi tải bù, sau bước tải giá và khi hoàn tất.
- `in_progress` nghĩa là còn đang chạy; kiểm tra sự kiện và chỉ số có thể chưa xong.
- Khi dừng bằng `Ctrl+C` ở cửa sổ collector, chương trình cố xuất dữ liệu đã lưu. Sau 5 mã lỗi liên tiếp, collector dừng để tránh tiếp tục gọi hàng loạt.
- Nếu chỉ đang xem log bằng `Get-Content ... -Wait`, `Ctrl+C` chỉ dừng xem log.
- Phiên xác thực được làm mới khi hết hạn. HTTP 401 được thử lại một lần bằng phiên mới; HTTP 403 không được coi là hết hạn phiên.

Lợi suất cần giá, giao dịch và kiểm tra sự kiện hợp lệ. Phiên có sự kiện, thiếu phiên trung gian hoặc có cờ lỗi giá được loại khỏi phép tính liên quan; dữ liệu gốc vẫn được giữ. Số phiên thiếu dựa trên ngày quan sát, chưa phải lịch giao dịch độc lập.

SDK SSI mặc định một số trường bị thiếu thành 0. Với bản ghi cũ chỉ lưu mô hình SDK, không thể phân biệt chắc chắn số 0 thật và trường nguồn bị thiếu. Không tự đổi toàn bộ số 0 thành ô trống.

### Khi nào được bật ForeignIntensity?

Chỉ dùng `--verify-flow-scope` sau khi đã được SSI xác nhận rằng giá trị mua/bán nước ngoài và `total_match_value` cùng phạm vi giao dịch. Nếu chưa xác nhận, để nguyên mặc định: chỉ số tỷ lệ và hồi quy có kiểm soát liên quan sẽ để trống; hồi quy đơn biến giá trị ròng vẫn chạy khi đủ quan sát hợp lệ.

Sự kiện doanh nghiệp được truy vấn theo cửa sổ 5 ngày. Chỉ số tham chiếu dùng VNINDEX, HNXINDEX và UPCOMINDEX theo từng phiên; không thay bằng giá một cổ phiếu. Xem thêm [phương pháp tính](METHODOLOGY.md).

## 7. Đưa website lên Vercel

Vercel phục vụ giao diện. Cloudflare Pages Free lưu bản lịch sử và nghiên cứu gần nhất để người xem vẫn mở được khi máy cá nhân tắt. Cách thiết lập và xuất bản dữ liệu có trong [hướng dẫn Cloudflare Pages](../deploy/static/README.md).

`vercel.ts` chạy từ thư mục gốc dự án. Bun 1.4.0 cài dependency theo định dạng v2 của `bun.lock`, npm gọi Vite qua Node.js, rồi script đóng gói web tĩnh vào `build-vercel/`. Dashboard React phục vụ tại `/`. Đường dẫn `/react/` vẫn mở được dashboard, còn `/live.html` mở bảng Live riêng.

| Mục | Giá trị |
|---|---|
| Root Directory | Gốc repository |
| Framework | Other |
| Node.js | 24.x |
| Output Directory | `build-vercel` |
| `FOREIGNFLOW_DATA_ORIGIN` | URL gốc HTTPS của dự án Cloudflare Pages, ví dụ `https://foreignflowlab-history.pages.dev` |

Đặt URL Cloudflare Pages trong Project Settings hoặc môi trường build. Vercel chuyển các yêu cầu dữ liệu sang Pages. Collector, SQLite, bản sao lưu và khóa SSI nằm trên máy cá nhân. Live trên web công khai hiển thị trạng thái chỉ có dữ liệu lịch sử.

Trên bản Preview, kiểm tra `/` mở Tổng quan và `/react/` mở cùng dashboard. Đối chiếu SHA-256 của snapshot sau giải nén từ `/data.json` với `/research/manifest.json`. Kiểm tra `/api/live` trả về trạng thái `disabled`. Tác vụ Windows xuất bản các bản cập nhật thẳng lên Pages, nên Vercel chỉ cần triển khai lại khi thay đổi giao diện hoặc cấu hình.

Lịch nghỉ giao dịch Live lấy từ các thông báo của sàn trong `collector/trading_calendar.py`. Bổ sung ngày nghỉ thị trường cho năm mới hoặc khi Sở công bố điều chỉnh. Ngày thường chưa được khai báo dùng giờ giao dịch thông thường.

## 8. Tài liệu tham khảo

- [SSI SDK — Service classes](https://developers.ssi.com.vn/en/docs/sdk/python/service-classes)
- [SSI WebSocket market data](https://developers.ssi.com.vn/en/docs/tutorials/websocket-data)
