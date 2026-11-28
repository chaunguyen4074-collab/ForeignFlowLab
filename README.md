# ForeignFlowLab

ForeignFlowLab là dashboard phân tích giao dịch khối ngoại trên HOSE, HNX và UPCoM. Dự án dùng React, TypeScript và Vite cho giao diện. Python thu thập dữ liệu SSI FastConnect, lưu lịch sử vào SQLite và xuất dữ liệu cùng kết quả nghiên cứu để web đọc.

## Mở web

Nhấp đúp `start.bat`, giữ cửa sổ máy chủ mở và truy cập [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Web mở ở **Tổng quan**. Để xem giao dịch trong phiên, bấm **LIVE** trên thanh điều hướng của web. Dùng `Ctrl+C` trong cửa sổ máy chủ để dừng web.

| Màn hình | Cách sử dụng |
| --- | --- |
| Tổng quan | Chọn sàn và kỳ để xem dòng tiền ngoại, VN-Index và xếp hạng mã hoặc ngành. Thẻ USD/VND và TPCP 10 năm ghi ngày và nguồn của số liệu tham chiếu. |
| Phân tích mã | So sánh tối đa 5 cổ phiếu, xem biểu đồ nến, dòng tiền, nhận xét theo kỳ và 10 dòng sổ lệnh gần nhất. Tab Chênh lệch Top N so sánh các nhóm theo vốn hóa niêm yết ở snapshot. |
| Nghiên cứu vĩ mô | Chọn sàn, ngành và kỳ. Đọc bảng so sánh, tương quan, hồi quy theo độ trễ hoặc kiểm định ngoài mẫu T+1. |
| Tài liệu & Dữ liệu | Xem nguồn, độ phủ, từ điển biến, phương pháp và phiên bản nghiên cứu. Tải snapshot JSON hoặc tóm tắt thống kê CSV. |
| Live tích hợp | Xem dòng tiền theo sàn, sổ lệnh và giao dịch gần đây ngay trong ForeignFlowLab. Màn hình thông báo khi ngoài phiên hoặc mất kết nối SSI. |

## Cài đặt trên Windows

Cần Python **3.11+**, Node.js **24.x** kèm npm, Bun và Git LFS. Tài khoản SSI có quyền FastConnect cần thiết cho thu thập dữ liệu mới và Live. Chạy các lệnh sau trong thư mục gốc repository.

```powershell
git lfs pull
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-research.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
bun install --cwd UX/foreign-flow-lab --frozen-lockfile
npm --prefix UX/foreign-flow-lab run build
```

Mở `.env` trên máy và điền `SSI_CLIENT_ID`, `SSI_API_KEY` và `SSI_API_SECRET` của tài khoản bạn. Giữ thông tin xác thực và SQLite ở máy chủ. Nếu chỉ dùng snapshot đã có, Python có thể chạy ở chế độ `--offline`.

```powershell
.\.venv\Scripts\python.exe collector\live.py --port 3000 --offline
```

Chế độ chỉ xem lịch sử cũng có thể chạy bằng `npm start` sau khi đã build React. Chế độ này phục vụ snapshot và artifact sẵn có qua Node.js.

## Cập nhật và vận hành dữ liệu

- **Cập nhật ngay:** nhấp đúp `update-data.bat`. Trên bản cài mới có thể mất thời gian để nạp lịch sử lần đầu. Kết quả nằm trong `collector/daily-status.json` và `collector/daily.log`.
- **Lên lịch hằng ngày:** chạy một lần `powershell -NoProfile -ExecutionPolicy Bypass -File .\install-daily-update.ps1`. Lịch chạy lúc **18:30 và 20:30 giờ Việt Nam** khi máy Windows hoạt động và tài khoản đã đăng nhập. Tên task bắt đầu bằng `ForeignFlowLab-Daily-`.
- **Xuất nghiên cứu:** tác vụ ngày công bố nghiên cứu khớp SHA-256 trước khi đưa snapshot mới ra phục vụ. Nếu chạy collector riêng, tạo nghiên cứu tương ứng bằng `.\.venv\Scripts\python.exe -m research.publish`.
- **Tự tải lại trên web:** tab React đang xem kiểm tra snapshot mỗi phút và khi quay lại tab. Kỳ mặc định cập nhật tới phiên mới, còn kỳ tự chọn và dữ liệu đang xem được giữ khi tải lỗi.
- **Live:** máy chủ bắt đầu kết nối SSI khi có yêu cầu Live. Chiều mua/bán chủ động trong sổ khớp lệnh mô tả bên chủ động của giao dịch. Số liệu khối ngoại dùng các trường mua và bán ngoại riêng của SSI.

## Dữ liệu và kết quả nghiên cứu

- **Lịch sử:** [báo cáo độ phủ](DATA_QUALITY.md) ghi kỳ dữ liệu, số mã và các cờ chất lượng. Ô trống không được lấp bằng dữ liệu mẫu.
- **Nghiên cứu:** so sánh tương quan và hồi quy theo sàn hoặc ngành dùng rổ đồng trọng số với ngưỡng độ phủ 50%. Kiểm định ngoài mẫu so sai số dự báo T+1 của mô hình cơ sở và mô hình có thêm dòng tiền. Xem số dự báo đã chấm và kỳ mẫu trước khi đối chiếu.
- **Số liệu tham chiếu:** tỷ giá trung tâm USD/VND và par yield TPCP 10 năm có nguồn và ngày riêng. Tác vụ SSI hằng ngày cập nhật snapshot và nghiên cứu. Hai mốc tham chiếu được quản lý riêng.
- [Phương pháp và kiểm thử](docs/METHODOLOGY.md)
- [Bảo trì dữ liệu, tải bù và cấu hình Vercel](docs/OPERATIONS.md)

## Cấu trúc dự án

| Đường dẫn | Vai trò |
| --- | --- |
| `UX/foreign-flow-lab/` | Mã nguồn dashboard React và kiểm thử TypeScript. Vite xuất tệp vào `build/` bên trong thư mục này. |
| `collector/` | Thu thập SSI, cập nhật định kỳ, kiểm tra độ phủ, SQLite cục bộ và máy chủ web/Live. |
| `research/` | Xử lý dữ liệu, ước lượng thống kê, kiểm định ngoài mẫu và xuất artifact theo snapshot. |
| `dist/data.json` | Snapshot SSI dùng chung, được quản lý bằng Git LFS. |
| `dist/research/` | Manifest và artifact nghiên cứu tạo từ snapshot đang phục vụ. |
| `vercel.ts` | Cấu hình triển khai React, dữ liệu và Live qua các origin HTTPS. |

## Kiểm thử và build

```powershell
node --test tests/*.test.mjs UX/foreign-flow-lab/tests/*.test.ts
.\.venv\Scripts\python.exe -B -m unittest discover -s tests
npm --prefix UX/foreign-flow-lab run lint
npm --prefix UX/foreign-flow-lab run build
```

Để phát triển frontend, chạy máy chủ Python tại cổng 3000, rồi chạy `npm --prefix UX/foreign-flow-lab run dev` và mở [http://127.0.0.1:5173/react/](http://127.0.0.1:5173/react/).

Nếu trang báo thiếu dữ liệu, kiểm tra `dist/data.json` và xem log cập nhật. Nếu phần nghiên cứu chưa tải được, kiểm tra manifest có khớp snapshot hay không. Cấu hình Vercel dùng origin HTTPS tách khỏi gói frontend. Xem mục triển khai trong tài liệu bảo trì.
