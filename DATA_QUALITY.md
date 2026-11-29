# Báo cáo độ phủ dữ liệu SSI

Cập nhật: 2026-11-29T21:36:17.669355+07:00. Khoảng dữ liệu: 2025-11-03 – 2026-11-27.

- 244,277 bản ghi; 1,465/1,520 mã có dữ liệu.
- 266 ngày có dữ liệu được quan sát; 389 mã có bản ghi ở tất cả các ngày này.
- 55 mã chưa có bản ghi; 160,043 ô mã–phiên trống.
- 0 bản ghi chưa có kiểm tra sự kiện doanh nghiệp.

- 1 bản ghi có cờ chất lượng; giữ nguyên dữ liệu nguồn, loại lợi suất liên quan khỏi phân tích.
- 118,436 ô trống nằm giữa ngày đầu và ngày cuối của từng mã; chưa xác định là lỗi nguồn hay không phát sinh giao dịch.

| Sàn | Danh mục | Có dữ liệu | Rỗng | Bản ghi |
|---|---:|---:|---:|---:|
| HNX | 299 | 298 | 1 | 54,084 |
| HOSE | 412 | 412 | 0 | 100,105 |
| UPCOM | 809 | 755 | 54 | 90,088 |

## Kiểm tra tính hợp lệ

Kiểm tra ngày, mã, kiểu số, giá trị âm/không hữu hạn và quan hệ Open/High/Low/Close. Giá nguồn không được tự sửa bằng nội suy.

| Mã | Ngày | Cờ chất lượng |
|---|---|---|
| BNW | 2026-04-14 | inconsistent_ohlc |

Chỉ số: {'HNXINDEX': 266, 'UPCOMINDEX': 266, 'VNINDEX': 266}. Số phiên thiếu: {'VNINDEX': 0, 'HNXINDEX': 0, 'UPCOMINDEX': 0}.

SDK SSI mặc định một số trường bị thiếu thành 0 khi phân tích phản hồi. Với bản ghi cũ chỉ lưu mô hình SDK, không thể phân biệt chắc chắn số 0 thật và trường nguồn bị thiếu. Không tự đổi toàn bộ số 0 thành dữ liệu trống.

## Đối chiếu lại với SSI

Phạm vi 2025-11-13 – 2026-11-17; trạng thái source_rechecked. Đã truy vấn 1518/1518 mã.
Bổ sung 1069 bản ghi; cập nhật 1389 bản ghi thay đổi theo SSI; 0 lỗi.
Bản sao trước khi sửa: `collector\backups\quality-20261117-223253.sqlite`.

Nguồn trả rỗng không chứng minh mã bị đình chỉ/hủy niêm yết hoặc dữ liệu đã đầy đủ.


## Mã chưa có bản ghi

ART, BCV, BHG, BT6, CDG, CMK, CMP, CNA, CPH, DAC, DAG, DKC, EGL, FBC, GTT, HHN, HLA, HNR, HSA, ITA, KPF, KTT, LCD, MBN, MES, MHL, MTB, NAC, NHV, NSG, NSS, PID, PPI, PQN, SD8, SJF, SPI, SVH, TBW, TGG, TKA, TNA, TOP, TQW, TTB, TTZ, UTT, VCE, VCT, VDB, VMA, VPW, VTM, VXP, X77

## Cách sử dụng

Chỉ phân tích mã có đủ quan sát hợp lệ trong khoảng chọn. Không thay ô trống bằng 0, không suy ra lợi suất qua phiên bị thiếu.

Ngày quan sát chưa phải lịch giao dịch độc lập. Ít bản ghi có thể liên quan đến thời gian niêm yết, giao dịch không liên tục hoặc thiếu dữ liệu nguồn; báo cáo này chưa xác định nguyên nhân. Truy vấn không báo lỗi không đồng nghĩa lịch sử đầy đủ.

Danh sách chi tiết từng mã, ngày đầu/cuối và khoảng trống nội bộ: `collector/coverage-report.json`.

Chỉ bật `--verify-flow-scope` sau khi được SSI xác nhận các trường dòng tiền và tổng giá trị giao dịch cùng phạm vi.

## Kết quả truy vấn lại danh sách rỗng

Lúc 2026-11-15T01:31:05.998671+07:00, đã truy vấn lại 58 mã trong khoảng 2025-11-13 – 2026-11-13. Kết quả: 58 mã vẫn trả rỗng, 0 lỗi truy xuất, 0 bản ghi bổ sung.

Không tự động truy vấn lặp lại danh sách này. Cần đối chiếu với SSI để xác nhận nguyên nhân và phạm vi lịch sử được cung cấp.
