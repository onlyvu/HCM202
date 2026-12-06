# HCM202 · Hành trình kết nối năm châu

Trò chơi trực tuyến dành cho lớp học môn Tư tưởng Hồ Chí Minh, do nhóm sinh viên vận hành. Quản trị viên tạo và điều khiển phòng, sinh viên tham gia bằng điện thoại hoặc máy tính, còn máy chiếu hiển thị tiến độ, câu hỏi và kết quả chung của lớp. Giao diện giữ nguyên bản sắc của prototype gốc và tối ưu responsive từ điện thoại nhỏ (`320px`), màn ngang, tablet, laptop `720p` đến máy chiếu Full HD/2K.

[Mở production](https://hcm202.fpt.ovh) · [Mở staging](https://hcm202-staging.fpt.ovh) · [Kế hoạch dự án](PLAN.md) · [Checklist nghiệm thu](tasks.md)

![Màn hình diễn tập của Hành trình kết nối năm châu](docs/screenshots/studio.webp)

## Một buổi học diễn ra thế nào

1. Quản trị viên đăng nhập, tạo phòng, đặt thời lượng câu hỏi và mở màn chiếu.
2. Sinh viên quét QR hoặc nhập PIN, điền tên và MSSV, rồi chờ quản trị viên bắt đầu.
3. Cả lớp đi qua năm chặng với 15 câu hỏi và ba minigame. Mỗi người nộp một đáp án mỗi câu. Kết quả tự hiện khi cả lớp đã nộp hoặc hết giờ. Quản trị viên cũng có thể bấm **Chốt đáp án** để công bố ngay.
4. Máy chiếu công bố kết quả chung. Quản trị viên xuất CSV, còn sinh viên tải chứng nhận PNG của mình.

| Màn hình | Điểm vào | Chức năng |
|---|---|---|
| Diễn tập | [/](https://hcm202.fpt.ovh/) | Sân khấu xem trước trực quan 2D (Live Preview), bản đồ hành trình và 3 minigame |
| Dashboard quản trị viên | [/admin](https://hcm202.fpt.ovh/admin) | Đăng nhập, tạo phòng và mở lịch sử |
| Sảnh tham gia | [/join](https://hcm202.fpt.ovh/join) | Nhập PIN hoặc mở từ QR |
| Điều khiển trực tiếp | `/host/:roomId` | Theo dõi lượt nộp, chốt câu, chuyển vòng hoặc kết thúc sớm |
| Máy chiếu | `/screen/:roomId` | Mở từ phòng quản trị viên bằng liên kết chỉ xem |
| Giao diện sinh viên | `/play/:roomId` | Tự mở sau khi tham gia phòng (tối ưu cho cả điện thoại và máy tính) |

## Giao diện thực tế

Ảnh chụp từ bản chạy thực tế và buổi kiểm thử lớp học với dữ liệu giả.

### Quản trị viên và máy chiếu

| Dashboard quản trị viên | Sảnh QR trên máy chiếu |
|---|---|
| ![Dashboard quản trị viên với phần tạo phòng và lịch sử](docs/screenshots/admin.webp) | ![Máy chiếu hiển thị QR, PIN và hướng dẫn tham gia 3 bước](docs/screenshots/projector-lobby.webp) |

| Bàn điều khiển phòng | Công bố đáp án và phân bố lựa chọn |
|---|---|
| ![Sảnh quản trị viên và các nút điều khiển](docs/screenshots/host-lobby.webp) | ![Máy chiếu hiển thị phân bố lựa chọn của lớp, lời giải và Top 5](docs/screenshots/projector-reveal.webp) |

![Bàn điều khiển câu hỏi đang mở, đếm số người đã nộp và có nút Chốt đáp án](docs/screenshots/host-close-question.webp)

### Sinh viên và minigame

| Tham gia phòng | Câu hỏi trực tiếp | Đã nộp đáp án |
|---|---|---|
| <img src="docs/screenshots/student-join.webp" alt="Màn hình nhập PIN, tên và MSSV" width="240"> | <img src="docs/screenshots/student-quiz.webp" alt="Câu hỏi và bốn phương án gọn trong một màn hình điện thoại" width="240"> | <img src="docs/screenshots/student-submitted.webp" alt="Đáp án đã nộp được làm nổi bật, bốn phương án đã khóa" width="240"> |

| Ghép nhịp đoàn kết | Bàn tròn sứ giả | Trồng tre hòa bình |
|---|---|---|
| <img src="docs/screenshots/minigame-pairs.webp" alt="Ghép 4 cặp nguyên tắc với tình huống phân màu trực quan" width="240"> | <img src="docs/screenshots/minigame-council.webp" alt="Chọn hành động và lý giải với thẻ trạng thái từng bước" width="240"> | <img src="docs/screenshots/minigame-bamboo.webp" alt="Điện thoại hiển thị canvas trồng tre, nút thả đốt tre và lưới chỉ số 2x2" width="240"> |

### Tổng kết

| Bục vinh danh | Báo cáo quản trị viên |
|---|---|
| ![Bục vinh danh và danh hiệu đặc biệt trên máy chiếu](docs/screenshots/podium.webp) | ![Báo cáo kết thúc với bảng điểm, tỉ lệ đạt từng vòng và nút tải CSV](docs/screenshots/host-report.webp) |

<img src="docs/screenshots/student-certificate.webp" alt="Trang kết quả cá nhân và chứng nhận PNG" width="320">

## Kiến trúc

```mermaid
flowchart LR
    H[Quản trị viên] --> T[Cloudflare Tunnel]
    P[Sinh viên] --> T
    S[Màn chiếu] --> T
    T --> N[Node.js trên Windows VPS]
    N --> B[(PostgreSQL 17)]
    N --> W[Ứng dụng React do Vite build]
```

- **Giao diện** dùng React, Vite và TypeScript. QR dẫn trực tiếp vào sảnh đúng phòng.
- **Máy chủ** dùng Node.js và Socket.IO để phân quyền, chốt thời gian, chấm điểm và đồng bộ trạng thái.
- **Dữ liệu** lưu trong PostgreSQL. Mỗi môi trường dùng cơ sở dữ liệu riêng. Quyền xuất CSV chứa MSSV thuộc quản trị viên sở hữu phòng.
- **Triển khai** chạy native trên Windows bằng Task Scheduler, sau Cloudflare Tunnel. Node.js và PostgreSQL nghe trên loopback.

## Chạy trên máy phát triển

Yêu cầu Node.js 24+ và npm. Chạy từ thư mục gốc của repository.

```bash
npm ci
npm run db:migrate
npm run db:seed
```

Chạy `npm run api` và `npm run dev` ở hai terminal rồi mở `http://127.0.0.1:5173`. Môi trường cục bộ dùng PGlite theo mặc định. Đặt `DATABASE_URL` khi cần kết nối PostgreSQL. Tài khoản quản trị viên cục bộ lấy từ cấu hình phát triển. [.env.example](.env.example)

## Luật tính điểm

| Nội dung | Cách tính |
|---|---|
| Câu hỏi | Đúng được 50–100 điểm theo thời gian còn lại. Trả lời sai hoặc bỏ trống bị trừ 30 điểm và mất chuỗi combo. Tổng điểm thấp nhất là 0. |
| Combo | Đúng liên tiếp được cộng tối đa 20 điểm mỗi câu. |
| Minigame | Ghép nhịp đoàn kết và Bàn tròn sứ giả tối đa 100 điểm mỗi vòng. Trồng tre chấm kỹ thuật tối đa 600 điểm, quy đổi tối đa 100 điểm khi bật xếp hạng. |
| Huy hiệu và chứng nhận | Huy hiệu theo chặng, chứng nhận cá nhân dựa trên kết quả đã chốt. |
| Kết thúc sớm | Báo cáo tổng hợp các vòng đã chốt. |

## Triển khai trên Windows VPS

Build từ commit cần phát hành bằng lệnh npm. Mỗi môi trường dùng tệp cấu hình riêng, cơ sở dữ liệu PostgreSQL riêng và một tác vụ Windows Task Scheduler. Cloudflare Tunnel đưa hai hostname HTTPS về hai cổng loopback của VPS. Kiểm tra số lớp đang chơi, tạo bản sao lưu rồi mới chuyển phiên bản. Sau khi kích hoạt, chạy smoke test để kiểm tra readiness, HTTPS, WebSocket và quyền truy cập. [Hướng dẫn triển khai và sao lưu](docs/operations.md)

## Kiểm thử và nghiệm thu

```bash
npm run typecheck
npm run build
npm run check
npm run test:unit
npx playwright test
npm run benchmark
```

Kiểm thử tự động bao phủ ba cách chốt câu, tải lại trang sau khi nộp, hành trình 18 vòng từ QR đến chứng nhận, kết thúc sớm với 50 người tham gia thử nghiệm và đối chiếu hiển thị không tràn ngang trên nhiều độ phân giải màn hình (`320px`–`2560px`). Trước buổi học thật vẫn cần giảng viên duyệt nội dung minigame, thử thiết bị vật lý, đo Wi-Fi lớp và chốt thời hạn lưu MSSV.

[GitHub Actions](https://github.com/onlyvu/HCM202/actions) · [Phiếu nghiệm thu lớp học](docs/classroom-acceptance.md) · [Nguồn tài sản](docs/assets.md)

## Nhóm vận hành

Nhóm sinh viên HCM202. Mã nguồn và lịch sử thay đổi được công bố trên [GitHub](https://github.com/onlyvu/HCM202).
