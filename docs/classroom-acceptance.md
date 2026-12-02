# Phiếu nghiệm thu HCM202 tại lớp

Ghi SHA, ngày chạy, hostname staging, người duyệt, phiên bản trình duyệt và thiết bị. Dùng tên và MSSV giả trong mọi ảnh, báo cáo và bản sao thử.

## Nội dung và luật điểm

| Hạng mục | Thao tác | Minh chứng và chữ ký |
|---|---|---|
| E1 · Ghép nhịp đoàn kết | Giảng viên đối chiếu bốn cặp, lời giải, cách tháo/sửa và thời lượng 30 giây. Thử tải lại sau khi hệ thống đã lưu nháp. | Người duyệt, ngày, nội dung cần sửa |
| E2 · Bàn tròn sứ giả | Giảng viên kiểm tra đề, đủ thời gian đọc trong 35 giây và rubric 0/60/100. Đối chiếu phân bố của lớp sau khi công bố. | Người duyệt, ngày, nội dung cần sửa |
| E3 · Trồng tre | Tạo phòng với `BAMBOO_RANKED=0`. Mỗi người thả đủ sáu đốt. Đối chiếu tổng kỹ thuật, vị trí và chỉ số xác nhận trên điện thoại. Tải lại hoặc ngắt mạng sau đốt 3 rồi thả tiếp. | Biên bản số đo và quyết định có bật xếp hạng |

Dùng [phiếu nội dung](content-review.md) khi duyệt E1 và E2. Với E3, nhập số liệu ngay sau mỗi lần thả và ghi tốc độ làm mới nếu thiết bị công bố. Kiểm tra cả Wi-Fi lớp và mạng di động. Giảng viên quyết định có bật tính điểm sau khi xem độ lệch, độ trễ và trải nghiệm của hai thiết bị. Mốc trúng tâm trong luật là lệch tối đa 4 px.

| Thiết bị / trình duyệt | Mạng / Hz | Đốt | Lệch hình–server (px) | Xác nhận (ms) | Quan sát |
|---|---|---:|---:|---:|---|
|  |  |  |  |  |  |

## Hai điện thoại và màn chiếu

1. Mở màn chiếu qua hostname HTTPS từ Windows VPS. Quét QR bằng camera hệ thống trên Safari iPhone và Chrome Android ở hàng cuối. Dùng Wi-Fi lớp trên một thiết bị và dữ liệu di động trên thiết bị kia. Đối chiếu PIN, hostname, tên buổi, đường dẫn gõ tay và QR phóng lớn.
2. Tạo phòng với hai người chơi giả. Thử tên dài có dấu, thao tác một tay, focus bằng bàn phím ở màn hình lớn, và đóng QR bằng Escape. Đọc câu dài và đáp án từ cuối lớp. Kiểm tra phần công bố trên điện thoại không cắt chữ.
3. Chơi đủ 18 vòng. Kiểm tra phản hồi sai, thử lại, hết giờ, khi giảng viên mất mạng và khi điện thoại mất mạng. Bật và tắt âm thanh, thử giảm chuyển động. Đối chiếu bảng điểm của ba vai, tải CSV từ host và PNG chứng nhận từ người chơi.
4. Mở lại lịch sử, chạy một phòng kết thúc sớm và kiểm tra kết quả một phần. Ghi kết quả trên đúng SHA và hostname. Chốt chính sách giữ MSSV trước khi tạo phòng dùng danh tính thật.

## Phát hành

Chạy smoke và benchmark trên staging, xác minh khôi phục bản sao riêng của cơ sở dữ liệu và ghi các số đo thực. Sau khi chốt nghiệm thu, chạy smoke lại trên hostname production và ghi SHA, kết quả kiểm tra WSS, thời gian và người thực hiện.
