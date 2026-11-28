# Foreign Flow Lab

Website xem và phân tích giao dịch khối ngoại trên HOSE, HNX và UPCoM, sử dụng dữ liệu SSI. Bạn có thể lọc theo ngày/sàn/ngành, xếp hạng dòng tiền, so sánh cổ phiếu và xuất CSV. Giao diện hỗ trợ tiếng Việt/Anh và chế độ sáng/tối.

**Nếu máy đã được cài đặt, bạn chỉ cần dùng `start.bat` để xem và `update-data.bat` để cập nhật ngay.** Không cần cài lại môi trường hoặc nhập lại khóa mỗi ngày.

## Bạn muốn làm gì?

| Nhu cầu | Đọc phần |
|---|---|
| Mở website trên máy | [1. Mở website](#mo-website) |
| Cài trên máy mới, kết nối SSI | [2. Cài đặt lần đầu](#cai-dat) |
| Tải dữ liệu mới ngay | [3. Cập nhật dữ liệu](#cap-nhat) |
| Tự cập nhật mỗi ngày | [4. Bật lịch tự động](#tu-dong) |
| Xem dữ liệu trong phiên | [5. Xem live](#live) |
| Kiểm tra dữ liệu có đầy đủ không | [6. Kiểm tra chất lượng](#chat-luong) |
| Chương trình báo lỗi hoặc dữ liệu chưa đổi | [7. Xử lý lỗi](#xu-ly-loi) |
| Tải bù lịch sử, sửa dữ liệu, đưa website lên mạng | [Hướng dẫn bảo trì](docs/OPERATIONS.md) |
| Hiểu công thức và chạy kiểm thử | [Phương pháp và kiểm thử](docs/METHODOLOGY.md) |

<a id="mo-website"></a>

### Dashboard React

Mở [dashboard mới](http://127.0.0.1:3000/react/) khi máy chủ Python của `start.bat` đang chạy. Đường dẫn `/` mở giao diện cũ và `/live.html` mở bảng Live riêng.

Nếu cần build lại frontend, chạy trong `UX/foreign-flow-lab/`:

```powershell
bun install --frozen-lockfile
npm run lint
npm run build
```

Vite xuất tệp vào `UX/foreign-flow-lab/build/`. `collector/daily.py` xuất nghiên cứu trước khi đưa snapshot mới ra phục vụ. Máy chủ dùng `dist/data.json` và manifest nghiên cứu tương ứng với SHA-256 của snapshot. Với các lệnh collector chạy riêng ngoài tác vụ ngày, dùng `python -m research.publish` từ thư mục gốc để công bố nghiên cứu cho snapshot đã tạo.

## 1. Mở website trên máy

1. Mở thư mục dự án, nhấp đôi **`start.bat`**.
2. Giữ cửa sổ vừa mở hoạt động.
3. Mở trình duyệt tại **http://127.0.0.1:3000**.

**Kết quả:** website hiển thị dữ liệu đã lưu. Xem dòng **Ngày mới nhất** để biết dữ liệu đến phiên nào. Mở website không tự tải dữ liệu SSI mới; muốn tải ngay, làm theo phần 3.

Trong **Phân tích thống kê**, chọn **Từng cổ phiếu** để xem một mã hoặc **Toàn ngành** để xem tổng dòng tiền và lợi suất đồng trọng số theo ngành ICB. Mặc định chế độ ngành chỉ dùng phiên đủ toàn bộ mã. Bạn có thể chọn ngưỡng 80% hoặc 50% để phân tích mẫu quan sát và xuất CSV có độ phủ từng phiên. [Công thức và giới hạn](docs/METHODOLOGY.md)

Nếu đã cài đủ thư viện trong `.venv`, `start.bat` phục vụ cả lịch sử và trang live tại cổng 3000. Bấm **Trực tiếp** để mở live; kết nối SSI chỉ bắt đầu khi trang live yêu cầu dữ liệu. Nếu máy chưa cài môi trường SSI, bạn vẫn xem lịch sử được và trang live sẽ hướng dẫn cài đặt.

Để dừng website, nhấn `Ctrl+C` trong cửa sổ chạy `start.bat`. Không mở `dist/index.html` bằng cách nhấp đôi vì trình duyệt có thể chặn đọc dữ liệu.

Nếu muốn chạy cả lịch sử và live bằng terminal với `.venv` đã cài theo phần 2:

```powershell
.\.venv\Scripts\python.exe collector\live.py --port 3000 --lazy-stream
```

Nếu chỉ cần xem lịch sử, có thể dùng máy chủ tĩnh:

```powershell
py -m http.server 3000 --bind 127.0.0.1 --directory dist
```

<a id="cai-dat"></a>

## 2. Cài đặt lần đầu

Chỉ làm phần này khi dùng máy mới hoặc chưa có môi trường `.venv`. Máy đã cài và chạy được có thể chuyển thẳng đến phần 3.

### Bước 1 — Chuẩn bị và mở PowerShell

Cần **Python 3.11 trở lên** cho tác vụ ngày có xuất nghiên cứu và tài khoản SSI có quyền truy cập API dữ liệu thị trường. Node.js không bắt buộc để dùng website đã build và collector trên Windows.

Mở thư mục dự án bằng VS Code, chọn **Terminal → New Terminal**, dùng PowerShell. Các lệnh trong tài liệu đều chạy tại thư mục chứa `README.md`, `requirements.txt` và các file `.bat`.

Kiểm tra Python:

```powershell
py --version
```

**Kết quả:** hiện phiên bản từ `Python 3.10` trở lên. Nếu không nhận lệnh `py`, cài Python từ [python.org](https://www.python.org/downloads/), rồi mở lại terminal.

> Sao chép từng dòng lệnh rồi nhấn Enter. Không sao chép dấu nhắc `PS ...>` của terminal. Đợi lệnh trước kết thúc rồi mới chạy lệnh tiếp theo.

### Bước 2 — Tạo môi trường và cài thư viện

Lệnh đầu chỉ tạo môi trường nếu chưa có:

```powershell
if (!(Test-Path .venv\Scripts\python.exe)) { py -m venv .venv }
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-research.txt
```

**Kết quả:** cài xong thư viện, terminal trở lại dấu nhắc và không có thông báo lỗi. Các lệnh sau gọi trực tiếp Python trong `.venv`; không cần chạy `Activate.ps1`.

### Bước 3 — Điền thông tin SSI trên máy

Tạo file cấu hình nếu chưa có. Lệnh này giữ nguyên `.env` đã tồn tại:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Trong VS Code, mở `.env` và điền ba giá trị do SSI cung cấp:

```dotenv
SSI_CLIENT_ID=
SSI_API_KEY=
SSI_API_SECRET=
```

Lưu file bằng `Ctrl+S`. Không gửi khóa vào chat, không đăng `.env` lên Git và không chép nó vào `dist`. Chương trình chỉ đọc dữ liệu thị trường, không đặt lệnh.

**Tiếp theo:** làm phần 3 để tải dữ liệu. Nếu muốn thử một mã mà không thay dữ liệu website, xem [lệnh thử kết nối riêng](docs/OPERATIONS.md#1-thử-kết-nối-ssi-bằng-dữ-liệu-riêng).

<a id="cap-nhat"></a>

## 3. Tải hoặc cập nhật dữ liệu ngay

1. Hoàn tất phần 2 nếu đây là lần đầu dùng.
2. Nhấp đôi **`update-data.bat`**.
3. Giữ cửa sổ mở và đợi chương trình hoàn tất.
4. Quay lại website, kiểm tra **Ngày mới nhất** và trang **Chất lượng dữ liệu**.

Có thể dùng lệnh tương đương trong PowerShell:

```powershell
.\.venv\Scripts\python.exe collector\daily.py
```

Trong lúc cập nhật, cửa sổ có thể không hiện tiến độ vì chương trình ghi vào log. Để theo dõi, mở **một terminal PowerShell khác** tại thư mục dự án và chạy:

```powershell
Get-Content -Encoding UTF8 collector\daily.log -Tail 20 -Wait
```

Khi dùng `update-data.bat`, dòng `Press any key to continue...` cho biết lệnh cập nhật đã kết thúc; cần kiểm tra log để biết thành công hay thất bại.

**Kết quả thành công:** trong log có cả hai dòng:

```text
Daily refresh exit code: 0
Data quality report exit code: 0
```

Lần đầu chưa có dữ liệu, chương trình tải khoảng 365 ngày nên có thể mất nhiều thời gian. Những lần sau tải bù từ mốc dữ liệu mới nhất và kiểm tra lại 7 ngày gần nhất. Không xóa `collector/market.sqlite` để cập nhật: file này giữ lịch sử đã tải.

Dữ liệu SSI được lưu vào SQLite, sau đó xuất ra `dist/data.json` cho website đọc. Trang đang mở kiểm tra file mới mỗi 60 giây. Nếu đang thử dữ liệu mô phỏng hoặc tự nạp JSON, chuyển về dữ liệu SSI để xem snapshot được cập nhật.

Cuối tuần, ngày nghỉ hoặc khi SSI chưa công bố phiên mới, ngày dữ liệu có thể chưa đổi dù chương trình chạy thành công. Không tạo giá giả cho ngày không có bản ghi.

<a id="tu-dong"></a>

## 4. Bật cập nhật tự động mỗi ngày

### Đăng ký lịch — làm một lần

Sau khi cập nhật thủ công chạy được, mở PowerShell tại thư mục dự án và chạy:

```powershell
.\install-daily-update.ps1
```

**Kết quả:** hiện tác vụ `ForeignFlowLab-Daily-ForeignFlowLab`, thường ở trạng thái `Ready`. Nếu máy đã có lịch, chạy lại lệnh này để áp dụng cấu hình mới.

| Nội dung | Cách hoạt động |
|---|---|
| Giờ chạy | **18:30 và 20:30 mỗi ngày**, theo giờ Việt Nam |
| Lượt 20:30 | Kiểm tra thêm dữ liệu SSI có thể công bố muộn |
| Khi lỗi kết nối | Chương trình tự thử lại; Windows có thể chạy lại tối đa 3 lượt, cách nhau 15 phút |
| Khi bỏ lỡ lịch | Chạy bù khi có thể; tải cả khoảng dữ liệu bị lỡ |
| Khi máy đang ngủ | Có thể đánh thức nếu Windows và phần cứng cho phép |
| Điều kiện cần | Máy bật, Windows đã đăng nhập và có mạng; máy tắt hẳn không thể tự cập nhật |

Lịch chạy nền, không cần mở VS Code hay website. Website cục bộ sẽ nhận file dữ liệu mới khi được mở lại.

### Kiểm tra lịch và kết quả

```powershell
Get-ScheduledTask -TaskName 'ForeignFlowLab-Daily-ForeignFlowLab' | Select-Object TaskName, State
Get-ScheduledTaskInfo -TaskName 'ForeignFlowLab-Daily-ForeignFlowLab' | Select-Object LastRunTime, LastTaskResult, NextRunTime
```

- `Ready`: đang chờ lịch; `Running`: đang cập nhật.
- `LastTaskResult = 0`: lượt gần nhất kết thúc thành công.
- `LastTaskResult = 267009`: tác vụ còn đang chạy; đợi kết thúc rồi kiểm tra lại.
- Vừa đăng ký và chưa chạy lần nào: kiểm tra `NextRunTime`, sau đó chạy thử nếu cần.

Sau lần chạy đầu tiên, đọc trạng thái chi tiết:

```powershell
Get-Content -Encoding UTF8 collector\daily-status.json
```

| Trường | Ý nghĩa |
|---|---|
| `state` | `running`: đang chạy; `success`: tải và báo cáo thành công; `failed`: có lỗi |
| `last_success_at` | Lần tải dữ liệu thành công gần nhất; được giữ lại nếu lượt sau thất bại |
| `attempts` | Số lần thử trong lượt hiện tại |
| `sync_exit_code` / `audit_exit_code` | `0` là thành công; số khác `0` cần xem log |

Để chạy thử ngay qua đúng tác vụ Windows:

```powershell
Start-ScheduledTask -TaskName 'ForeignFlowLab-Daily-ForeignFlowLab'
```

Lệnh khởi động tác vụ rồi trả về ngay; không có nghĩa là cập nhật đã xong. Dùng các lệnh kiểm tra bên trên để theo dõi.

Để **tắt lịch tự động**, chạy lệnh sau và xác nhận khi được hỏi:

```powershell
Unregister-ScheduledTask -TaskName 'ForeignFlowLab-Daily-ForeignFlowLab'
```

**Nếu dùng website công khai trên Vercel:** bản công khai đọc snapshot và nghiên cứu từ origin HTTPS đã cấu hình. Xem [hướng dẫn Vercel](docs/OPERATIONS.md#7-đưa-website-lên-vercel).

<a id="live"></a>

## 5. Xem dữ liệu trực tiếp trong phiên

Sau khi đã cấu hình SSI và có dữ liệu danh mục:

Nếu website được mở bằng **start.bat bản mới**, bấm **Trực tiếp** ngay trên thanh công cụ, không cần mở thêm dịch vụ. Nếu cửa sổ start.bat đã mở từ bản cũ, đóng rồi mở lại một lần.

Để chạy live riêng, hoặc khi đang dùng máy chủ tĩnh/Node.js:

1. Nhấp đôi **`start-live.bat`**, giữ cửa sổ mở.
2. Mở **http://127.0.0.1:3001/live.html**.
3. Kiểm tra trạng thái kết nối và thời điểm nhận dữ liệu trên bảng.

Website lịch sử cũng mở được tại **http://127.0.0.1:3001** khi dịch vụ này đang chạy.

Live tự kết nối trong khung **08:45–15:15, thứ Hai đến thứ Sáu**, theo giờ Việt Nam; khung giờ chưa xét lịch nghỉ lễ. Ngoài giờ, live giữ dữ liệu đã nhận, tự nhường phiên SSI cho cập nhật tối và tự nối lại vào phiên sau.

- Bảng giá cập nhật tự động khoảng 2 giây một lần khi tab đang hiển thị. Biểu đồ xếp hạng 10 mã theo khối lượng khớp lệnh lũy kế trong phiên trên cả ba sàn.
- Chọn một mã từ biểu đồ hoặc bảng giá để xem tối đa 5 mức giá mua và bán tốt nhất từ SSI và 30 bản tin khớp lệnh gần nhất của mã đó kể từ khi dịch vụ bắt đầu nhận dữ liệu. Nút **Toàn thị trường** đưa danh sách khớp lệnh về tất cả các mã.

- Giao diện kiểm tra bản tin mỗi 2 giây; đây không phải cam kết độ trễ từ SSI.
- Bảng trống có thể do chưa nhận bản tin hoặc đang ngoài giờ. Các trường thiếu được để trống.
- Dữ liệu live nằm trong bộ nhớ, không tự ghi thành lịch sử cuối ngày. Phần lịch sử vẫn dùng cập nhật ở phần 3 hoặc phần 4.
- Trong giờ kết nối, live và collector dùng khóa phiên chung. Nếu một bên đang dùng SSI, bên còn lại sẽ chờ hoặc thử lại.
- Nếu live đã mở từ bản chương trình cũ, đóng rồi mở lại một lần để áp dụng cơ chế nhường phiên mới.

Dừng live bằng `Ctrl+C` trong cửa sổ đang chạy. Bản website tĩnh trên Vercel không có backend live này.

<a id="chat-luong"></a>

## 6. Kiểm tra chất lượng dữ liệu

Trên website, mở **Chất lượng dữ liệu** để xem độ phủ, lỗi thu thập, lợi suất bị loại và bản ghi cần đối chiếu với nguồn.

Đọc báo cáo gần nhất tại **[DATA_QUALITY.md](DATA_QUALITY.md)**. Để tạo lại báo cáo từ dữ liệu đã lưu, không gọi SSI:

```powershell
.\.venv\Scripts\python.exe collector\audit.py
```

Kết quả được lưu ở `DATA_QUALITY.md` và `collector/coverage-report.json`. Lượt cập nhật hằng ngày cũng tự tạo lại báo cáo.

Lưu ý khi đọc kết quả:

- Mã trả rỗng hoặc thiếu phiên chưa đủ để kết luận là lỗi API, đình chỉ hay hủy niêm yết.
- Giá nguồn bất thường được giữ nguyên và gắn cờ; lợi suất liên quan bị loại khỏi phân tích.
- Dữ liệu mô phỏng chỉ dùng thử chức năng, có nhãn riêng và không trộn với SSI.
- Dữ liệu đã thu thập không mặc nhiên đại diện đầy đủ cho toàn thị trường.

Muốn tải bù hoặc đối chiếu lại toàn bộ lịch sử, xem [hướng dẫn bảo trì](docs/OPERATIONS.md).

<a id="xu-ly-loi"></a>

## 7. Khi gặp lỗi

| Hiện tượng | Việc cần làm |
|---|---|
| Không nhận lệnh `py` | Cài Python, mở lại terminal và kiểm tra `py --version`. |
| Không tìm thấy `.venv\Scripts\python.exe` | Thực hiện lại bước tạo môi trường ở phần 2; kiểm tra đang đứng đúng thư mục dự án. |
| Báo thiếu `SSI_CLIENT_ID`, `SSI_API_KEY` hoặc `SSI_API_SECRET` | Điền và lưu `.env` trong thư mục dự án. Không gửi khóa vào chat. |
| `ConnectError` hoặc lỗi mạng | Chương trình tự thử lại. Nếu vẫn thất bại, kiểm tra Internet và xem log bên dưới. |
| HTTP 401/403 | Kiểm tra thông tin SSI, hiệu lực tài khoản và quyền dữ liệu. Không coi mọi lỗi 403 là hết hạn phiên. |
| Báo collector/live đang chạy | Đợi lượt đang chạy kết thúc; tránh mở thêm collector. Nếu live là bản cũ, đóng và mở lại. |
| `Address already in use` | Kiểm tra cửa sổ website/live đã mở trước đó; dùng cửa sổ đó hoặc dừng nó trước khi mở lại. |
| Trình duyệt không vào được website | Kiểm tra cửa sổ `.bat` còn chạy và mở đúng địa chỉ cổng 3000 hoặc 3001. |
| Lịch đã bật nhưng chưa có dữ liệu mới | Kiểm tra `daily-status.json`, lần chạy gần nhất, mạng và ngày giao dịch. Đăng ký lịch thành công không có nghĩa đã tải xong. |
| Bản Vercel vẫn hiển thị dữ liệu cũ | Triển khai lại `dist`; tải lại trình duyệt không tự chạy collector trên máy. |
| Một số kết quả thống kê để trống | Có thể thiếu quan sát hợp lệ, chưa kiểm tra sự kiện hoặc chưa xác minh phạm vi dòng tiền; xem Chất lượng dữ liệu. |

Đọc 30 dòng log cuối:

```powershell
Get-Content -Encoding UTF8 collector\daily.log -Tail 30
```

Theo dõi log liên tục:

```powershell
Get-Content -Encoding UTF8 collector\daily.log -Tail 20 -Wait
```

Nhấn `Ctrl+C` ở lệnh xem log chỉ dừng theo dõi log, không dừng tác vụ cập nhật đang chạy nền. Nếu cần hỗ trợ, gửi mã lỗi và trạng thái; không gửi `.env` hoặc khóa SSI.

## Các file thường dùng

| File / thư mục | Công dụng |
|---|---|
| `start.bat` | Mở website lịch sử trên máy |
| `start-live.bat` | Mở dịch vụ live |
| `update-data.bat` | Cập nhật dữ liệu ngay |
| `install-daily-update.ps1` | Cài hoặc cập nhật lịch hằng ngày |
| `.env` | Thông tin kết nối SSI, chỉ giữ trên máy |
| `collector/market.sqlite` | Lịch sử đã lưu; giữ lại để cập nhật tiếp |
| `dist/data.json` | Snapshot mà website đọc |
| `collector/daily-status.json` | Trạng thái cập nhật gần nhất |
| `collector/daily.log` | Log cập nhật hằng ngày |
| `DATA_QUALITY.md` | Báo cáo chất lượng dễ đọc |
| `docs/OPERATIONS.md` | Lệnh bảo trì và hướng dẫn Vercel |
| `docs/METHODOLOGY.md` | Công thức, giới hạn phân tích và kiểm thử |

Sản phẩm phục vụ nghiên cứu. Tương quan không chứng minh nhân quả; kết quả không phải khuyến nghị mua/bán.
