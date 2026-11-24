# Phương pháp tính và kiểm thử

[Quay lại hướng dẫn sử dụng](../README.md)

## Công thức và giới hạn

- Lợi suất dùng Close(t)/Close(t−1)−1; bỏ phiên sự kiện, thiếu kiểm tra sự kiện, giá không hợp lệ, không giao dịch hoặc thiếu phiên trung gian trong lịch đã quan sát.
- Nếu giá nguồn ở phiên hiện tại hoặc phiên trước có cờ lỗi chất lượng, lợi suất liên quan bị loại; số liệu gốc vẫn được giữ để đối chiếu.
- Volatility20 là độ lệch chuẩn mẫu của 20 lợi suất hợp lệ liên tiếp; không thường niên hóa.
- Pearson và Spearman xử lý theo cặp hợp lệ; Spearman trung bình thứ hạng khi hòa, p-value xấp xỉ t. Tối thiểu 3 cặp, không có biến hằng.
- Tương quan độ trễ sử dụng lịch phiên được suy ra từ ngày có dữ liệu; một ngày thiếu trên toàn nguồn chưa được phát hiện. Các p-value tương quan là danh nghĩa, chưa điều chỉnh nhiều kiểm định hoặc tự tương quan.
- OLS đơn biến dùng biến dòng tiền và độ trễ đang chọn. Mô hình kiểm soát dùng FI(t), FI(t−1), FI(t−3), Return(t−1) và ReturnIndex(t). Mỗi mô hình dùng một chuỗi theo ngày của một cổ phiếu hoặc một ngành. Cần tối thiểu 30 hàng đầy đủ. Hệ số tính trên lợi suất dạng thập phân.
- Chế độ toàn ngành dùng danh mục ICB hiện tại trên HOSE, HNX và UPCoM. Mỗi phiên cộng giá trị mua ròng và lấy trung bình đồng trọng số lợi suất của cùng tập mã có đủ cả hai biến. Độ phủ là tỷ lệ tập mã này trên toàn bộ mã thuộc ngành. Mặc định yêu cầu phủ 100%. Chế độ mẫu quan sát cho phép ngưỡng 80% hoặc 50% và thành phần rổ có thể thay đổi theo phiên. Các phiên không đạt ngưỡng được ghi rõ và để trống giá trị tổng hợp trong CSV.
- Tỷ lệ ròng ngành bằng tổng giá trị mua ròng chia tổng giá trị khớp lệnh của các mã trong cùng rổ, khi phạm vi dữ liệu đã được xác minh. Mô hình ngành có kiểm soát dùng lợi suất VNINDEX làm biến tham chiếu.
- Sai số chuẩn Newey–West HAC, Bartlett bandwidth 3 trên chuỗi quan sát hợp lệ, hiệu chỉnh n/(n−k); p-value và CI 95% dùng t(n−k). Khi loại nhiều phiên, khoảng cách lịch giữa các quan sát có thể khác nhau.
- So sánh sàn tách trung vị tương quan từng mã và tương quan tổng dòng tiền/chỉ số; chỉ tổng hợp phiên đủ mã của tập đang lọc. Không phải mô hình panel; không khẳng định nhân quả hay khả năng dự báo.
- Danh mục hiện tại gây thiên lệch sống sót; không coi toàn bộ lịch sử thị trường đã được bao phủ. Phân ngành hiển thị nguyên nhãn ICB từ SSI; tên công ty và giao diện song ngữ, nhãn ngành nguồn có thể chỉ bằng tiếng Việt.
- Trên thiết bị yếu, lọc phạm vi hẹp khi phân tích toàn thị trường 12 tháng; website bản đầu tải snapshot JSON đầy đủ vào bộ nhớ.

## Chạy kiểm thử

Mở PowerShell tại thư mục dự án, nơi có `README.md` và `package.json`.

Kiểm thử JavaScript cần Node.js 20+ và npm. Không cần `npm install` cho bộ kiểm thử hiện tại:

```powershell
npm test
```

Chạy kiểm thử collector (Python đã cài requirements):

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py"
```

`tests/reference.json` chứa số tham chiếu độc lập tạo bằng SciPy và Statsmodels. Các kiểm thử xác minh r, p, hệ số OLS, HAC SE, CI, R², dữ liệu thiếu, giá trị hằng, ma trận suy biến và số ròng của mẫu người dùng. Các kiểm thử không gọi SSI thật. Phần chạy tài khoản thực tế cần xác minh trên máy của bạn.

Kết quả đạt: Node báo `fail 0`; Python báo `OK`. Không dùng số lượng kiểm thử cố định để kiểm tra vì bộ kiểm thử có thể được bổ sung.


[Quay lại README](../README.md)

