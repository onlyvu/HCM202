# Hướng dẫn Vận hành, Staging/Production, Sao lưu & Quyền riêng tư · HCM202 (Mốc F4)

## 1. Kiến trúc triển khai chuẩn (HTTPS / WSS cùng tên miền)

Ứng dụng web (`apps/web/dist`) và dịch vụ Node.js + Socket.IO (`apps/server`) được thiết kế để chạy trên **cùng một tên miền HTTPS/WSS** (ví dụ `https://hcm202.<ten-mien-truong>`), đứng sau Reverse Proxy (Caddy / Nginx / Cloudflare Tunnel) kết thúc TLS:
- Cookie phiên giảng viên (`hcm_host_session`) và phiên sinh viên (`hcm_player_<roomId>`) tự động bật cờ `HttpOnly; SameSite=Lax; Secure` khi `NODE_ENV=production` hoặc `PUBLIC_ORIGIN` bắt đầu bằng `https://`.
- Đặt `SERVE_WEB_DIST=1` để tiến trình `@hcm/server` phục vụ luôn SPA tĩnh từ `apps/web/dist` cùng `/api/*`, `/socket.io`, `/health` và `/ready`.
- Chạy `npm ci` và `npm run build` từ thư mục repo trước khi mở dịch vụ. Cấu hình reverse proxy chuyển cả HTTP và WebSocket tới cổng nội bộ của Node. Giữ `HOST=127.0.0.1` khi proxy chạy cùng máy. Chỉ đặt `TRUSTED_PROXY_IP` bằng IP của proxy trực tiếp, với proxy ghi đè hoặc nối IP thiết bị ở cuối `X-Forwarded-For`.
- Đặt `PUBLIC_ORIGIN` đúng origin HTTPS, bỏ dấu gạch chéo cuối. Cookie phiên chứa token ngẫu nhiên riêng cho từng phiên. PostgreSQL giữ bản băm để xác thực và thu hồi. Dùng mật khẩu giảng viên riêng cho mỗi môi trường và đặt qua biến môi trường của dịch vụ.

## 2. Quy trình khởi tạo cơ sở dữ liệu, Migration & Seed

1. Chuẩn bị PostgreSQL 17 riêng tư (chỉ lắng nghe `127.0.0.1:5432` hoặc VPC nội bộ, không mở cổng 5432 ra Internet công cộng). Với Docker cục bộ:
   ```bash
   export POSTGRES_PASSWORD="<mat-khau-manh>"
   docker compose -f infra/compose.yaml up -d
   ```
2. Cấu hình biến môi trường từ `.env.example` (`DATABASE_URL`, `PUBLIC_ORIGIN`, `HOST_USERNAME`, `HOST_PASSWORD`).
3. Chạy migration và nạp bộ đề `hcm202-v1` (bất biến, tự khóa `is_locked = TRUE` sau lần phát hành đầu):
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Kiểm tra điểm đo sức khỏe & sẵn sàng trước khi mở lớp:
   - `GET /health` → `200 {"status":"ok"}`
   - `GET /ready` → `200 {"status":"ready","dbEngine":"postgres"}`
5. Từ trình duyệt truy cập `/admin`, tạo phòng với dữ liệu giả và mở liên kết màn chiếu. Kiểm tra Network thấy kết nối WebSocket bảo mật, QR trỏ cùng tên miền HTTPS, báo cáo riêng tư và phiên sinh viên khôi phục được.

## 3. Sao lưu (Backup) và Diễn tập Khôi phục (Restore)

Trước mỗi đợt nâng cấp schema hoặc sau buổi dạy quan trọng:

- **Sao lưu PostgreSQL:**
  ```bash
  pg_dump --format=custom --no-owner --file="backup-hcm202-$(date +%Y%m%d-%H%M).dump" "$DATABASE_URL"
  ```
- **Khôi phục thử lên DB kiểm chứng:**
  ```bash
  pg_restore --clean --if-exists --no-owner --dbname="$STAGING_VERIFY_DATABASE_URL" backup-hcm202-*.dump
  ```
- Khi khởi động lại dịch vụ giữa buổi học, `engine.recoverActiveRooms()` tự động đọc `rooms` và `rounds` từ PostgreSQL, khôi phục timer còn hạn hoặc chốt đúng **một lần** các vòng đã quá hạn trong lúc tắt máy.

## 4. Quyền riêng tư MSSV & Chính sách Lưu trữ Báo cáo

- **Tách quyền nghiêm ngặt:**
  - Màn chiếu (`/screen/:roomId`) và sinh viên khác **tuyệt đối không nhận được MSSV** qua cả HTTP lẫn Socket.IO (được kiểm tra tự động bằng `assertRoleSnapshotSafety`).
  - Ngân hàng đáp án (`hcm202-v1.json`, `hcm202-minigames-v1.json`) chỉ nằm ở `apps/server/content`, được `scripts/check.mjs` xác minh không rò rỉ vào bundle `apps/web/dist`.
  - Chỉ giảng viên sở hữu phòng mới xem được cột MSSV và tải báo cáo CSV (`/api/rooms/:roomId/export.csv`).
- **Lưu trữ & Xóa dữ liệu lớp học (Retention):**
  - Mặc định đề xuất chỉ giữ dữ liệu điểm danh MSSV tối đa cho đến khi giảng viên xuất xong CSV tổng kết học phần (ví dụ 30 ngày), sau đó xóa phòng cũ:
    ```sql
    DELETE FROM rooms WHERE is_active = FALSE AND ended_at < (EXTRACT(EPOCH FROM NOW()) * 1000 - 30 * 86400 * 1000);
    ```
    *(Nhờ `ON DELETE CASCADE`, toàn bộ `participants`, `attempts`, `round_results`, `rank_snapshots` của phòng đó sẽ được dọn sạch đồng bộ).*
