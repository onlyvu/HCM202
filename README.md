# HCM202 · Hành trình kết nối năm châu

Khung triển khai trò chơi trực tiếp cho lớp học. Bàn điều khiển hiện có bản diễn tập để xem UI và asset. Theo [tasks.md](tasks.md) để triển khai các chức năng live; [PLAN.md](PLAN.md) mô tả sản phẩm và luật điểm. Đọc [AGENTS.md](AGENTS.md) trước khi sửa.

## Chạy cục bộ

Dùng Node 24 và npm. Từ thư mục gốc chạy `npm ci`, sau đó `npm run dev` cho web và `npm run api` trong terminal thứ hai cho server. Vite in URL local, API cung cấp GET /health trên 127.0.0.1:3001. Server socket gửi clock.sync lúc kết nối. PostgreSQL dev tùy chọn qua `docker compose -f infra/compose.yaml up -d` sau khi đặt POSTGRES_PASSWORD trong môi trường. Schema nghiệp vụ thuộc mốc B.

## Xác minh

Chạy `npm run check`, `npm run build`, `npx playwright install chromium` và `npx playwright test`. Có thể đặt PW_CHANNEL=chrome để dùng Chrome cài sẵn. Test chụp prototype và dashboard vào test-results cho desktop/mobile. Prototype HTML trong idea mở trực tiếp được bằng trình duyệt. Asset có sẵn trong [danh mục](docs/assets.md); scripts/import-prototype.mjs tái tạo phần trích từ prototype, scripts/create-sounds.mjs tái tạo WAV.
