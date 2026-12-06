# Danh mục hình, âm thanh và font

Đường dẫn trình duyệt bắt đầu bằng /assets/. Danh sách file cho máy đọc ở manifest.json cùng thư mục. Để giữ UI gốc, sử dụng lớp và cấu trúc DOM tương ứng từ prototype.css cho các màn đã có.

| File | Nguồn và cách dùng |
|---|---|
| ambassador.svg, journey.svg, prototype.css | Trích từ HTML người dùng cung cấp bằng scripts/import-prototype.mjs. Nhân vật có chuyển động trong SVG. Sơ đồ thế giới cách điệu dùng làm nền, phủ nút HTML theo tọa độ stage.pos. |
| badge-1.svg … badge-5.svg | Vector mới đồng bộ khung men kem/vàng, dùng cho bộ sưu tập mở rộng và bàn điều khiển. Giữ emoji/token của prototype ở màn gốc. Có thể làm trạng thái khóa bằng grayscale và nhãn, không nhân bản file. |
| pairs.svg, flight.svg, council.svg, bamboo.svg | Minh họa vector mới cho thẻ bốn minigame (bao gồm Chuyến bay Hòa bình trung tính). Bên trong game dùng nút HTML hoặc canvas tương tác, không nhúng chữ vào ảnh. |
| podium.svg | Icon bục giải cho dashboard, tên và điểm vẽ bằng HTML để xử lý đồng hạng. |
| bamboo-medal.png | Huy chương tre men xanh nền trong, tạo bằng ImageGen cho thành tích Tre thẳng nhất. Dùng ở kết quả cá nhân, đặt kích thước rõ ràng và tải khi gần đến chung kết. |
| audio/join, countdown, start, correct, wrong, rank, bamboo, finish (.wav) | Âm tổng hợp gốc từ scripts/create-sounds.mjs. Phát sau thao tác bật âm. Countdown phát từng nhịp; finish phát một lần theo ID sự kiện. |
| fonts/BeVietnamPro-*.woff2 | Cùng họ font với prototype, các độ đậm 400–900. Chuyển TTF sang WOFF2 để phục vụ cùng tên miền. Giấy phép SIL OFL 1.1 kèm trong `fonts/OFL.txt`. [Nguồn Be Vietnam Pro tại Google Fonts](https://github.com/google/fonts/tree/beb9d301cb48781efa4443109be639bd0615ab8c/ofl/bevietnampro) |

Các hình mới chỉ dùng biểu tượng trung tính. Header, timer, thẻ đáp án, hiệu ứng confetti, chứng nhận và trò tre trong prototype là CSS/DOM/Canvas, có thể tái hiện trực tiếp từ mã nguồn. QR sinh từ URL phòng thật lúc chạy. Giao diện dùng Be Vietnam Pro tự phục vụ và có Arial dự phòng.

Ảnh trong [thư viện README](screenshots) là bản chụp giao diện HCM202 do nhóm thực hiện từ bản chạy kiểm thử. Ảnh dùng dữ liệu giả để minh họa luồng sử dụng và được công bố cùng tài liệu dự án.
