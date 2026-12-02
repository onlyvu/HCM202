# HCM202 · Hành trình kết nối năm châu

Trò chơi trực tuyến theo thời gian thực phục vụ lớp học môn Tư tưởng Hồ Chí Minh (tối đa 50 sinh viên/lớp thực tế, kiểm thử tải tới 250 người/phòng và 10×50 người đa phòng). Bàn điều khiển giữ nguyên chế độ diễn tập tại `/` và cung cấp trọn luồng lớp học thật qua `/admin`, `/host/:roomId`, `/screen/:roomId`, `/join` và `/play/:roomId`.

Đọc [AGENTS.md](AGENTS.md) trước khi chỉnh sửa; chi tiết luật thi đấu và kiến trúc tại [PLAN.md](PLAN.md), checklist tiến độ tại [tasks.md](tasks.md).

## Chạy sạch từ repo

Yêu cầu **Node.js 24+** và **npm**.

1. Cài đặt phụ thuộc:
   ```bash
   npm ci
   ```
2. Khởi tạo schema và nạp bộ đề `hcm202-v1`. Mặc định PGlite lưu vào `.data/pgdata` của workspace server. Nếu dùng PostgreSQL 17 qua `docker compose -f infra/compose.yaml up -d`, đặt `DATABASE_URL=postgresql://hcm202:<password>@127.0.0.1:5432/hcm202`:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
3. Mở hai terminal để chạy API + Socket.IO (`127.0.0.1:3001`) và giao diện Vite (`127.0.0.1:5173`):
   ```bash
   npm run api
   npm run dev
   ```
4. Điểm vào sử dụng:
   - **Diễn tập nhanh:** `http://127.0.0.1:5173/`
   - **Quản trị viên tạo & điều khiển phòng:** `http://127.0.0.1:5173/admin` (mặc định môi trường dev: tài khoản `giangvien`, mật khẩu `hcm202-host-dev` — đổi qua `HOST_USERNAME` / `HOST_PASSWORD` khi triển khai)
   - **Màn chiếu lớp học (chỉ xem):** mở từ nút **Mở Màn Chiếu** trong `/host/:roomId`
   - **Sinh viên tham gia:** quét QR trên màn chiếu hoặc vào `http://127.0.0.1:5173/join`

## Xác minh & Kiểm thử

```bash
npm run typecheck          # Kiểm tra kiểu TypeScript strict toàn monorepo
npm run build              # Build production bundle apps/web/dist
npm run check              # Kiểm tra nội dung, manifest asset & chống lộ đáp án trong bundle
npm run test:unit          # Unit test luật điểm, hợp đồng vai, migration/seed & tích hợp PostgreSQL
npx playwright test        # E2E đa vai (Host + Máy chiếu 1920x1080 + Điện thoại 390x844) & đối chiếu prototype
npm run benchmark          # Benchmark tải 1x50, 1x250, 10x50 kèm kiểm toán DB (xuất docs/benchmark-report.md)
```

## Tài liệu kèm theo

- [docs/prototype-matrix.md](docs/prototype-matrix.md) — Ma trận đối chiếu UI/selector gốc với luồng phòng học trực tuyến
- [docs/content-review.md](docs/content-review.md) — Phiếu duyệt 15 câu hỏi, 3 minigame và rubric chấm điểm
- [docs/assets.md](docs/assets.md) — Danh mục hình ảnh và âm thanh chính thức
- Chạy `npm run benchmark` để tạo báo cáo đo tải `docs/benchmark-report.md` trên máy kiểm thử.
- [docs/operations.md](docs/operations.md) — Hướng dẫn HTTPS/WSS, sao lưu/khôi phục PostgreSQL và quyền riêng tư MSSV
