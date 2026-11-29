# ForeignFlowLab

**[Mở bản web công khai trên Vercel](https://foreign-flow-lab.vercel.app/)**

## Mô tả dự án

ForeignFlowLab giúp theo dõi khối ngoại mua ròng hay bán ròng trên **HOSE, HNX và UPCoM**, dòng tiền tập trung ở nhóm nào và biến động ra sao cùng lợi suất cổ phiếu. Bạn có thể bắt đầu từ toàn thị trường, sau đó thu hẹp theo sàn, ngành ICB, mã cổ phiếu và khoảng thời gian.

Phần **Nghiên cứu vĩ mô** dùng tương quan và hồi quy theo độ trễ để mô tả mối liên hệ giữa dòng tiền và lợi suất. Kiểm định ngoài mẫu T+1 so sánh sai số của mô hình cơ sở với mô hình có thêm dòng tiền khối ngoại. Phần **Tài liệu & Dữ liệu** ghi nguồn, kỳ mẫu và độ phủ để người đọc có thể đối chiếu kết quả.

Backend Python thu thập dữ liệu qua **SSI FastConnect**, lưu lịch sử vào SQLite rồi xuất snapshot và kết quả nghiên cứu tương ứng. Dashboard React, TypeScript và Vite đọc các tệp đã xuất cho phân tích lịch sử và dùng backend SSI để cập nhật màn hình **Live** trong phiên.

## Bản web công khai trên Vercel

Mở đường dẫn ở đầu README để xem **Tổng quan**, **Phân tích mã**, **Nghiên cứu vĩ mô** và **Tài liệu & Dữ liệu** bằng bản dữ liệu lịch sử đã công bố. Người xem chỉ cần trình duyệt.

1. **Máy Windows thu thập và tính toán.** Tác vụ cập nhật lấy dữ liệu từ SSI FastConnect, lưu vào SQLite, rồi tạo snapshot và kết quả nghiên cứu tương ứng. Khi đã cấu hình Cloudflare Pages, tác vụ xuất bản bộ dữ liệu sau khi cập nhật thành công. Khóa SSI và SQLite được lưu trên máy chạy collector.
2. **Vercel phục vụ giao diện React.** Theo cấu hình trong [`vercel.ts`](vercel.ts), yêu cầu `/data.json` được chuyển đến snapshot gzip trên Cloudflare Pages. Các yêu cầu `/research/…` lấy manifest và kết quả phân tích từ cùng nguồn. Dashboard kiểm tra mã SHA-256 trong manifest để xác định nghiên cứu có khớp snapshot đang mở hay không.
3. **Cloudflare Pages giữ bộ dữ liệu đã công bố gần nhất.** Website vẫn xem được lịch sử và nghiên cứu khi máy chạy collector tắt. Ngày cập nhật trên dashboard cho biết phiên mới nhất trong snapshot. Các lần cập nhật dữ liệu chỉ cần xuất bản lên Pages. Triển khai lại Vercel khi thay đổi giao diện hoặc cấu hình Vercel.

**Live trên bản web công khai đang tắt.** `/api/live` trả trạng thái `disabled`. Để xem dữ liệu SSI trực tiếp, cấu hình quyền streaming, chạy `start.bat` và mở **LIVE** trong phiên giao dịch theo [bước 6](#6-mở-foreignflowlab).

Xem [hướng dẫn triển khai Vercel](docs/OPERATIONS.md#7-đưa-website-lên-vercel) và [cách xuất bản dữ liệu lên Cloudflare Pages](deploy/static/README.md).

## Chọn cách chạy

| Mục đích | Các bước cần làm |
| --- | --- |
| Xem bản web công khai | Mở [ForeignFlowLab trên Vercel](https://foreign-flow-lab.vercel.app/) để xem lịch sử và nghiên cứu đã công bố. |
| Xem giao diện và dữ liệu lịch sử có sẵn | Làm bước 1–3, rồi mở bằng `npm.cmd start`. Cần snapshot tải qua Git LFS hoặc bản snapshot đã được cung cấp. Có thể xem kết quả nghiên cứu nếu đi kèm thư mục `dist/research/` khớp snapshot. |
| Chạy đầy đủ với dữ liệu cập nhật, nghiên cứu và Live | Làm bước 1–6. Cần môi trường Python và tài khoản SSI FastConnect có quyền lấy dữ liệu lịch sử và nhận dữ liệu trực tuyến. |
| Đưa web lên mạng | Làm theo [hướng dẫn Vercel và origin dữ liệu](docs/OPERATIONS.md#7-đưa-website-lên-vercel). |

- [Cài đặt trên Windows](#1-cài-công-cụ-trên-windows)
- [Cấu hình SSI FastConnect](#4-cài-backend-và-cấu-hình-ssi)
- [Chạy chương trình](#6-mở-foreignflowlab)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Cấu trúc dữ liệu](#cấu-trúc-dữ-liệu)
- [Giới hạn đã biết](#giới-hạn-đã-biết)

## 1. Cài công cụ trên Windows

| Công cụ | Yêu cầu |
| --- | --- |
| Git và Git LFS | Git để tải mã nguồn. Git LFS để tải nội dung thật của `dist/data.json`. [Tải Git](https://git-scm.com/download/win) · [Git LFS](https://git-lfs.com/) |
| Node.js và npm | Dùng Node.js **24.x**. npm đi kèm Node.js. [Tải Node.js 24](https://nodejs.org/en/download/archive/v24) |
| Bun | Dùng để cài đúng phiên bản thư viện frontend theo `bun.lock`. [Cài Bun](https://bun.com/docs/installation) |
| Python | Cần **3.11 trở lên** cho backend và nghiên cứu. Hướng dẫn bên dưới dùng **3.14**, phiên bản đã kiểm thử trên Windows. [Tải Python cho Windows](https://www.python.org/downloads/windows/) |

Mở PowerShell mới sau khi cài và kiểm tra phiên bản các công cụ. Nếu chỉ xem dữ liệu lịch sử bằng Node.js, có thể bỏ qua lệnh kiểm tra Python.

```powershell
git --version
git lfs version
node --version
npm.cmd --version
bun --version
py -3.14 --version
```

Nếu máy đã có phiên bản Python khác từ 3.11 và bộ thư viện bên dưới cài được, thay `-3.14` bằng phiên bản đó khi tạo môi trường. Khi PowerShell báo lệnh chưa được nhận diện, mở lại cửa sổ terminal và kiểm tra công cụ đã được thêm vào PATH.

## 2. Tải dự án và snapshot SSI

Chạy các lệnh sau từ thư mục bạn muốn đặt dự án. Nếu đã có thư mục ForeignFlowLab, mở PowerShell ngay trong thư mục đó rồi chạy `git lfs install` và `git lfs pull`.

```powershell
git lfs install
git clone https://github.com/chaunguyen4074-collab/ForeignFlowLab.git
Set-Location ForeignFlowLab
git lfs pull
Get-Item .\dist\data.json | Select-Object Name, Length
```

Từ bước này, chạy các lệnh tại **thư mục gốc ForeignFlowLab**, nơi có `README.md`, `start.bat` và `requirements.txt`. Snapshot thật thường có dung lượng lớn. Nếu `data.json` chỉ khoảng vài trăm byte, đó thường là con trỏ Git LFS. Kiểm tra quyền truy cập repository và thử lại `git lfs pull`. Khi chạy đầy đủ, bước 5 cũng có thể tạo snapshot mới từ SSI.

`collector/market.sqlite`, các kết quả trong `dist/research/` và bản build React được tạo trong quá trình chạy. Chúng thường chưa có trên máy vừa tải repository.

## 3. Cài và build giao diện React

```powershell
bun install --cwd UX/foreign-flow-lab --frozen-lockfile
npm.cmd --prefix UX/foreign-flow-lab run build
Test-Path .\UX\foreign-flow-lab\build\index.html
```

Lệnh cuối cần trả về `True`. Vite viết bản build vào `UX/foreign-flow-lab/build/`. Chạy lại lệnh build khi bạn sửa mã frontend hoặc tải phiên bản mã mới.

**Nếu chỉ muốn xem dữ liệu đã lưu**, chạy:

```powershell
npm.cmd start
```

Giữ terminal mở và truy cập [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Chế độ này phục vụ snapshot và các tệp nghiên cứu có sẵn. Dùng `Ctrl+C` để dừng máy chủ trước khi chuyển sang chạy đầy đủ bằng Python trên cùng cổng.

## 4. Cài backend và cấu hình SSI

Tạo môi trường Python riêng trong dự án. Các lệnh gọi trực tiếp Python trong `.venv`, nên bạn có thể chạy từ PowerShell mà không cần kích hoạt môi trường.

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-research.txt
.\.venv\Scripts\python.exe -c "import dotenv, ssi_sdk, numpy, scipy; from zoneinfo import ZoneInfo; ZoneInfo('Asia/Ho_Chi_Minh'); print('Python OK')"
```

Khi thấy `Python OK`, tạo cấu hình từ tệp mẫu nếu chưa có `.env`, rồi mở bằng Notepad.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Điền ba giá trị do SSI cung cấp cho tài khoản FastConnect của bạn.

| Biến | Giá trị điền |
| --- | --- |
| `SSI_CLIENT_ID` | Client ID của tài khoản hoặc ứng dụng SSI FastConnect |
| `SSI_API_KEY` | API key dùng để xác thực FastConnect |
| `SSI_API_SECRET` | API secret tương ứng với key |

Lưu tệp ở gốc dự án với đúng tên `.env`. Git bỏ qua tệp này theo `.gitignore`. Giữ các giá trị SSI trên máy chạy Python và để trống các giá trị trong `.env.example` khi chia sẻ mã nguồn. Collector cần quyền dữ liệu lịch sử. Màn hình Live cần quyền streaming SSI FastConnect.

## 5. Nạp dữ liệu và công bố nghiên cứu lần đầu

Chạy `update-data.bat` hoặc dùng lệnh sau trong PowerShell.

```powershell
.\.venv\Scripts\python.exe .\collector\daily.py
```

Nếu chưa có SQLite, tác vụ bắt đầu nạp khoảng một năm lịch sử. Lần đầu có thể chạy lâu tùy phạm vi dữ liệu, tốc độ mạng và quyền SSI. Tác vụ sẽ đồng bộ SQLite, tạo snapshot, xuất nghiên cứu khớp snapshot và tạo báo cáo chất lượng.

Bạn có thể xem tiến độ từ **một cửa sổ PowerShell khác** trong thư mục gốc.

```powershell
Get-Content .\collector\daily.log -Tail 20 -Wait
```

Khi tác vụ dừng, kiểm tra trạng thái và ba tệp đầu ra.

```powershell
Get-Content .\collector\daily-status.json -Raw | ConvertFrom-Json |
    Select-Object state, exit_code, last_success_at, sync_exit_code, research_exit_code, audit_exit_code
Get-Item .\collector\market.sqlite, .\dist\data.json, .\dist\research\manifest.json |
    Select-Object Name, LastWriteTime
```

Một lượt đầy đủ thành công sẽ có `state = success`, `exit_code = 0` và ba tệp trên. Nếu đã có SQLite khớp với snapshot và chỉ cần tạo lại kết quả nghiên cứu, chạy `.\.venv\Scripts\python.exe -m research.publish`. Trên máy mới chỉ có snapshot LFS, hãy dùng quy trình cập nhật đầy đủ để tạo SQLite tương ứng.

## 6. Mở ForeignFlowLab

Chạy `start.bat` từ Explorer hoặc PowerShell.

```powershell
.\start.bat
```

Giữ cửa sổ máy chủ mở và vào [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Trang mặc định là **Tổng quan**. Để kiểm tra kết nối SSI trực tuyến, bấm **LIVE** trên thanh điều hướng trong phiên giao dịch. Nếu cổng đã được dùng trong chế độ xem lịch sử, dừng cửa sổ `npm.cmd start` trước.

`start.bat` mở chung dashboard và backend Live. Nếu launcher báo `Starting in history-only mode`, hãy hoàn tất bước 4 để bật Live tích hợp rồi chạy lại `start.bat`.

| Màn hình | Cách sử dụng |
| --- | --- |
| Tổng quan | Chọn sàn và kỳ để xem dòng tiền ngoại, VN-Index, xếp hạng mã hoặc ngành. USD/VND và TPCP 10 năm là mốc tham chiếu có nguồn và ngày công bố riêng. |
| Phân tích mã | Chọn tối đa 5 cổ phiếu để xem biểu đồ nến, dòng tiền và đánh giá theo kỳ. Có thể chuyển sang Chênh lệch Top N theo vốn hóa niêm yết. |
| Nghiên cứu vĩ mô | Chọn sàn, ngành và khoảng ngày để đọc tương quan, hồi quy hoặc kiểm định ngoài mẫu T+1. Đọc kỳ mẫu và số dự báo đã chấm khi so sánh các nhóm. |
| Tài liệu & Dữ liệu | Xem độ phủ, từ điển biến và phiên bản nghiên cứu. Tải snapshot JSON hoặc tóm tắt thống kê CSV. |
| Live tích hợp | Xem dòng tiền theo sàn, sổ lệnh và khớp lệnh gần đây. Web báo trạng thái ngoài phiên hoặc mất kết nối. Cột chiều chủ động mô tả bên chủ động của giao dịch. Giá trị giao dịch khối ngoại lấy từ các trường riêng của SSI. |

Dừng máy chủ bằng `Ctrl+C` trong cửa sổ chạy web. Lần sau chỉ cần mở lại `start.bat`.

Để kiểm tra giao diện bằng backend Python và snapshot có sẵn trong khi SSI ngắt kết nối, mở máy chủ ở chế độ offline. Dừng máy chủ cũ trước nếu đang dùng cổng 3000.

```powershell
.\.venv\Scripts\python.exe -B .\collector\live.py --offline --port 3000
```

## Bật cập nhật tự động hằng ngày

Sau lần đồng bộ thành công đầu tiên, chạy một lần từ thư mục gốc.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-daily-update.ps1
Get-ScheduledTask -TaskName 'ForeignFlowLab-Daily-*' |
    Select-Object TaskName, State
```

Windows Task Scheduler chạy lúc **18:30 và 20:30 giờ Việt Nam** khi máy hoạt động và tài khoản Windows đã đăng nhập. Trình duyệt đang xem dashboard kiểm tra phiên bản snapshot mỗi phút và khi quay lại tab. Kỳ mặc định cập nhật tới phiên mới. Kỳ tự chọn được giữ lại.

## Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| `React build missing` | Chạy lại bước 3 và xác nhận `build/index.html` tồn tại. |
| Web báo không tải được snapshot SSI | Kiểm tra kích thước `dist/data.json`. Tải qua Git LFS hoặc chạy bước 5 để lấy dữ liệu mới. |
| Tác vụ báo lỗi xác thực SSI | Xem `collector/daily-status.json` và `collector/daily.log`. Kiểm tra tệp `.env` ở gốc dự án, ba biến FastConnect và quyền truy cập dữ liệu. |
| Trang Nghiên cứu báo manifest thiếu hoặc lệch snapshot | Kiểm tra `research_exit_code` trong trạng thái tác vụ. Chạy lại bước 5 nếu SQLite và snapshot đang thuộc hai lần cập nhật khác nhau. |
| Live không nhận dữ liệu | Xem trạng thái phiên. Kiểm tra máy chủ được mở bằng `start.bat` với backend Python và tài khoản SSI có quyền dữ liệu trực tuyến. |
| Cổng 3000 đang được sử dụng | Dừng cửa sổ ForeignFlowLab cũ hoặc máy chủ xem lịch sử đang dùng cổng đó trước khi chạy `start.bat`. |

## Cấu trúc dự án

```text
ForeignFlowLab/
├── .vscode/                          # Thiết lập VS Code dùng chung trong repo
├── build-vercel/                     # Gói web tĩnh sinh khi đóng gói cho Vercel
│   └── react/
│       └── assets/                    # JavaScript, CSS và tài nguyên đã build
│           └── aistudio/              # Hình ảnh đi kèm gói Vercel
├── collector/                        # Đồng bộ SSI, kiểm tra dữ liệu, phục vụ Live và xuất lên Pages
├── deploy/
│   └── static/                       # Hướng dẫn xuất bản dữ liệu lên Cloudflare Pages
├── design-preview/                   # Máy chủ và lệnh mở bản xem trước thiết kế
│   └── site/                          # HTML, CSS và JavaScript của bản xem trước
├── dist/                             # Snapshot SSI qua Git LFS và tài nguyên web tĩnh
│   └── research/                      # Manifest và kết quả sinh theo từng snapshot
│       └── <phiên-bản>/
│           ├── groups/                # Kết quả theo sàn và ngành
│           └── stocks/                # Kết quả theo mã cổ phiếu
├── docs/                             # Phương pháp nghiên cứu, vận hành và triển khai
├── research/                         # Tính toán và xuất bản kết quả nghiên cứu
│   ├── data/                          # Đọc SQLite và xác minh snapshot
│   └── finance/                       # Lợi suất, dòng tiền, hồi quy HAC và kiểm định T+1
├── scripts/                          # Đóng gói bản triển khai Vercel
├── tests/                            # Kiểm thử Python, JavaScript và dữ liệu tham chiếu
└── UX/
    └── foreign-flow-lab/              # Ứng dụng React, TypeScript và Vite
        ├── build/                     # Bản build React sinh cục bộ
        │   └── assets/                # Tài nguyên đầu ra của Vite
        │       └── aistudio/          # Hình ảnh sao chép từ public/
        ├── design/                    # Bản thiết kế và tài liệu thiết kế gốc
        ├── node_modules/              # Thư viện frontend sinh khi cài đặt
        ├── public/
        │   └── assets/
        │       └── aistudio/          # Tài nguyên hình ảnh tĩnh
        ├── src/
        │   ├── data-access/           # Web Worker, adapter và kết nối API
        │   │   └── contracts/         # Kiểu dữ liệu lịch sử và nghiên cứu
        │   ├── demo/                 # Dữ liệu mẫu của bản thiết kế
        │   ├── finance/              # Tính toán và tổng hợp chỉ số cho giao diện
        │   └── ui/                   # Màn hình, điều hướng, bản dịch và kiểu giao diện
        │       ├── components/       # Thành phần giao diện và biểu đồ
        │       └── hooks/             # Nạp dữ liệu và quản lý trạng thái
        └── tests/                     # Kiểm thử TypeScript của frontend
```

Các thư mục sinh khi cài đặt, build hoặc cập nhật dữ liệu xuất hiện sau khi chạy bước tương ứng. Các lệnh chính ở gốc repo gồm `start.bat` để mở dashboard, `update-data.bat` để đồng bộ dữ liệu và `install-daily-update.ps1` để đặt lịch. `vercel.ts` cấu hình bản web công khai, còn `research/publish.py` tạo manifest và các tệp kết quả.

## Cấu trúc dữ liệu

Collector lưu dữ liệu lịch sử từ SSI FastConnect vào `collector/market.sqlite`, rồi xuất `dist/data.json`. Quy trình nghiên cứu đọc SQLite và snapshot để tạo kết quả tương ứng. Luồng Live dùng WebSocket SSI ở backend Python và phục vụ trạng thái cùng bản tin gần nhất qua `GET /api/live` cho React.

### SQLite và snapshot

Các bảng dữ liệu nguồn trong SQLite giữ bản ghi dưới dạng JSON trong cột `payload`. Snapshot dùng ngày giao dịch `YYYY-MM-DD` và nối danh mục với lịch sử theo `symbol`.

| Bảng SQLite | Trường cấp cao trong `data.json` | Khóa và nội dung |
| --- | --- | --- |
| `securities` | `securities` | Khóa `symbol`. Có sàn (`board`), tên mã, số cổ phiếu niêm yết và phân ngành ICB. |
| `bars` | `rows` | Khóa `(symbol, day)`. Trong JSON, ngày là `trading_date`. Có giá OHLC, khối lượng và giá trị khớp lệnh, khối lượng và giá trị mua/bán nước ngoài. Snapshot thêm `actions_checked`, `corporate_event` và `data_quality_issues` nếu có lỗi chất lượng. |
| `indices` | `indices` | Khóa `(symbol, day)`. Lưu giá đóng cửa các chỉ số VNINDEX, HNXINDEX và UPCOMINDEX. Snapshot thêm lợi suất `return` khi tính được. |
| `events` | `events` | Khóa `(symbol, day, title)`, với `day` lấy từ ngày giao dịch không hưởng quyền `exright_date`. Lưu sự kiện doanh nghiệp. |
| `action_checks`, `price_windows` | Không xuất thành danh sách riêng | Lưu ngày đã kiểm tra sự kiện và các khoảng ngày đã truy vấn giá theo mã. |
| — | `meta` | Ghi nguồn, thời điểm tạo `generated_at`, trạng thái thu thập trong `run` và cờ `flow_scope_verified`. |

Giá trị ngoại ròng bằng `total_foreign_buy_value − total_foreign_sell_value`, tính bằng VND. Khối lượng tính bằng cổ phiếu. Lợi suất trong kết quả nghiên cứu ở dạng thập phân, ví dụ `0.01` tương ứng 1%. Nếu thiếu một vế mua hoặc bán, giá trị ròng được để trống.

### Kết quả nghiên cứu

- `dist/research/manifest.json` ghi phiên bản cấu trúc và phương pháp, đơn vị, lịch phiên, độ phủ, danh mục kết quả theo mã và theo nhóm. `snapshot_sha256` nhận diện đúng tệp `dist/data.json` đã dùng để tính kết quả.
- Mỗi phiên bản kết quả nằm trong một thư mục bên dưới `dist/research/`, chứa các tệp trong `stocks/`, `groups/` và tệp `benchmarks.json`. Khi chia sẻ dữ liệu để xem nghiên cứu, gửi cả snapshot và thư mục `dist/research/` tương ứng.
- Kiểm tra SQLite và dữ liệu cổ phiếu trong snapshot mà không gọi SSI bằng `.\.venv\Scripts\python.exe -B .\collector\inspect_quality.py`.

## Giới hạn đã biết

| Phạm vi | Ảnh hưởng khi sử dụng |
| --- | --- |
| Độ phủ dữ liệu | Một số mã thiếu lịch sử hoặc có khoảng trống giữa các phiên. Lịch nghiên cứu dựa trên dữ liệu SSI quan sát được, nên có thể bỏ sót phiên thiếu trên toàn nguồn. Xem số liệu mới nhất trong [báo cáo độ phủ](DATA_QUALITY.md). |
| Dữ liệu nguồn | SDK SSI có thể đã chuyển trường thiếu trong bản ghi cũ thành `0`. Giá OHLC được lưu theo nguồn. Lợi suất liên quan đến sự kiện doanh nghiệp, phiên chưa được kiểm tra sự kiện, giá lỗi hoặc khoảng trống bị loại theo [quy tắc nghiên cứu](docs/METHODOLOGY.md#công-thức-và-giới-hạn). |
| Phạm vi giao dịch | Khi `flow_scope_verified=false`, phần nghiên cứu để trống chỉ báo chia ngoại ròng cho giá trị khớp lệnh vì phạm vi của hai đại lượng chưa được SSI xác nhận. |
| Diễn giải thống kê | Dùng danh mục mã và phân ngành hiện tại có thể gây thiên lệch sống sót. Hồi quy mô tả mối liên hệ trong mẫu. Kiểm định T+1 là đánh giá hồi cứu và diễn giải cần dựa trên số phiên đã chấm cùng khoảng bất định. |
| Live và lần tải đầu | Live phụ thuộc quyền streaming, kết nối SSI và giờ giao dịch. Ngoài phiên, giao diện có thể hiển thị bản tin cuối cùng nếu còn lưu. Lần mở các trang lịch sử phải tải toàn bộ snapshot, nên có thể chậm trên mạng hoặc thiết bị yếu. |

## Phát triển và kiểm thử

Để sửa frontend với tải lại tự động, giữ backend Python chạy ở cổng 3000. Mở PowerShell thứ hai ở gốc dự án và chạy `npm.cmd --prefix UX/foreign-flow-lab run dev`. Mở [http://127.0.0.1:5173/react/](http://127.0.0.1:5173/react/).

```powershell
node --test tests/*.test.mjs UX/foreign-flow-lab/tests/*.test.ts
.\.venv\Scripts\python.exe -B -m unittest discover -s tests
npm.cmd --prefix UX/foreign-flow-lab run lint
npm.cmd --prefix UX/foreign-flow-lab run build
```

- [Báo cáo độ phủ dữ liệu](DATA_QUALITY.md)
- [Phương pháp và giới hạn nghiên cứu](docs/METHODOLOGY.md)
- [Bảo trì, tải bù lịch sử và triển khai](docs/OPERATIONS.md)
