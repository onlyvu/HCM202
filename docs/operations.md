# Vận hành HCM202 trên Windows VPS

Node.js chạy trực tiếp bằng Task Scheduler. PostgreSQL 17 lưu dữ liệu trên VPS. Cloudflared làm đầu vào HTTPS/WSS cho trình duyệt. Mỗi môi trường có cổng loopback, tài khoản quản trị viên và cơ sở dữ liệu riêng.

| Môi trường | Tên tác vụ | Service URL trong Cloudflare Tunnel | Cơ sở dữ liệu |
|---|---|---|---|
| Staging | `HCM202-staging` | `http://127.0.0.1:3102` | `hcm202_staging` |
| Production | `HCM202-production` | `http://127.0.0.1:3001` | `hcm202_prod` |

Các hostname của bản triển khai Vibegame là [staging](https://hcm202-staging.fpt.ovh) và [production](https://hcm202.fpt.ovh). Staging dùng `3102` để giữ nguyên dịch vụ đang dùng cổng `3002` trên VPS.

## 1. Chuẩn bị lần đầu

1. Cài Node.js 24 x64 và PostgreSQL 17 cho Windows. Giữ PostgreSQL ở loopback. Tạo hai cơ sở dữ liệu và hai role đăng nhập riêng bằng `psql` với quyền quản trị. Dùng `\password` để nhập mật khẩu tương ứng, rồi cấp quyền sở hữu DB cho role của môi trường đó. [PostgreSQL cho Windows](https://www.postgresql.org/download/windows/)
2. Từ checkout của SHA cần phát hành, chạy `npm ci`, `npm run typecheck`, `npm run build` và `npm run check`. Giữ mỗi bản phát hành trong một thư mục riêng, ví dụ `C:\HCM202\releases\<sha>`, để đổi lại đường dẫn tác vụ nếu cần hoàn tác.
3. Tạo `C:\HCM202\private\staging.env` và `production.env` từ `.env.example`. Điền `PORT`, `PUBLIC_ORIGIN`, `DATABASE_URL`, `HOST_USERNAME` và `HOST_PASSWORD` cho từng môi trường. `PUBLIC_ORIGIN` là origin HTTPS từ Cloudflare, không có dấu `/` ở cuối. Mật khẩu trong `DATABASE_URL` cần được mã hóa URL nếu chứa ký tự đặc biệt. Node nạp tệp qua `--env-file`. [Tài liệu Node.js](https://nodejs.org/download/release/v24.17.0/docs/api/cli.html)
4. Trong PowerShell có quyền quản trị, cho Local Service quyền đọc checkout và tệp môi trường. Ví dụ dưới đây dùng staging. Đặt thư mục sao lưu ngoài checkout và giới hạn quyền đọc cho nhóm vận hành.

```powershell
$release = 'C:\HCM202\releases\<sha>'
$config = 'C:\HCM202\private\staging.env'
icacls $release /grant '*S-1-5-19:(OI)(CI)(RX)'
icacls $config /inheritance:r /grant:r '*S-1-5-32-544:(F)' '*S-1-5-18:(F)' '*S-1-5-19:(R)'
Set-Location $release
.\infra\windows\Register-Hcm202Task.ps1 -Environment staging -EnvFile $config -Start
Invoke-RestMethod 'http://127.0.0.1:3102/ready'
```

Task Scheduler chạy bằng Local Service, tự mở sau khi Windows khởi động và thử lại khi tiến trình lỗi. Node chạy migration và seed khi khởi động. Kiểm tra `/ready` trả `status=ready` và `dbEngine=postgres` trước khi cấu hình route công khai. Tài khoản quản trị viên được tạo khi seed lần đầu. Đổi biến mật khẩu về sau không đổi mật khẩu của tài khoản đã tồn tại. [Task Scheduler](https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/new-scheduledtaskprincipal)

## 2. Nối tunnel hiện có

Trong tunnel đang chạy trên VPS, thêm hai Published application routes theo bảng trên, dùng Service type HTTP và tên miền HTTPS tương ứng. Với tunnel cấu hình bằng `config.yml`, thêm hai ingress rule trước rule cuối `http_status:404`. Dùng `127.0.0.1` đúng như `HOST` thay vì `localhost` để khớp địa chỉ IPv4. Không cần mở cổng đến Node.js hoặc PostgreSQL từ Internet. [Định tuyến Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/concepts/routing/)

Giữ `TRUSTED_PROXY_IP=127.0.0.1` và `TRUST_CLOUDFLARE_CONNECTING_IP=1` khi cloudflared trực tiếp gọi app trên cùng VPS. Ứng dụng dùng `CF-Connecting-IP` hợp lệ để giới hạn lượt theo IP qua tunnel. Tắt biến thứ hai khi thay thế bằng reverse proxy khác. [Cloudflare HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/)

Chạy smoke kiểm tra qua chính hostname đã công bố. Lệnh tạo phòng với dữ liệu giả, kiểm tra quyền, QR URL, cookie Secure và kết nối WSS của máy chiếu, rồi kết thúc phòng kiểm thử.

```powershell
node "--env-file=$config" scripts/smoke-deployment.ts
```

Để chẩn đoán trước khi có DNS, truyền thêm `http://127.0.0.1:3102`. Khi đó smoke kiểm tra Node và PostgreSQL trực tiếp, đồng thời đối chiếu origin HTTPS trong link và cookie.

Để chạy luồng trình duyệt trên staging, nạp mật khẩu host vào biến tiến trình `HCM202_E2E_HOST_PASSWORD` qua kênh bí mật và dùng lệnh dưới đây. Playwright tạo phòng thử với danh tính giả trên hostname đã chọn.

```powershell
$env:HCM202_E2E_ORIGIN = 'https://hcm202-staging.fpt.ovh'
$env:BAMBOO_RANKED = '0'
npx playwright test tests/live-classroom.spec.mjs --project=desktop --workers=1
```

## 3. Phát hành, sao lưu và hoàn tác

1. Dựng bản mới ở thư mục SHA riêng và xác nhận staging qua tunnel. Chạy `npm run benchmark` trên môi trường đo được phép, rồi thực hiện [phiếu nghiệm thu lớp học](classroom-acceptance.md).
2. Chốt thời điểm cập nhật với giảng viên. Trong PowerShell có quyền quản trị, dùng config production để kiểm tra lớp đang chạy và tạo bản sao lưu. Đặt `$env:PGBIN` trỏ đến thư mục `bin` của PostgreSQL nếu `pg_dump` chưa có trong `PATH`.

```powershell
node "--env-file=$config" scripts/release-db.ts status
if ($LASTEXITCODE -ne 0) { throw 'Hoãn cập nhật cho đến khi buổi học kết thúc hoặc đã kiểm tra lại DB.' }
node "--env-file=$config" scripts/release-db.ts backup 'C:\HCM202\backups\production'
if ($LASTEXITCODE -ne 0) { throw 'Sao lưu chưa hoàn tất.' }
```

3. Dừng tác vụ của môi trường cần cập nhật sau khi kiểm tra lịch lớp. Đăng ký lại tác vụ trỏ sang checkout SHA mới, chạy `/ready` cục bộ và smoke qua hostname như trên. Nếu cần dùng lại bản cũ, dừng tác vụ và đăng ký lại với checkout SHA trước đó, sau khi kiểm tra schema có tương thích với bản cũ. Source checkout đổi được độc lập với dữ liệu.
4. Kiểm tra bản sao lưu bằng `pg_restore --list`. Diễn tập phục hồi vào database trống dành cho kiểm chứng bằng `pg_restore --exit-on-error --no-owner --dbname=hcm202_restore <đường-dẫn-bản-sao>`, dùng tài khoản đã được cấp quyền và tệp mật khẩu PostgreSQL. Đối chiếu số phòng, vòng đã chốt và báo cáo của phòng thử trước khi ghi nhận phục hồi thành công. [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

## 4. Dữ liệu và nghiệm thu

- Chỉ host sở hữu phòng được xuất CSV chứa MSSV. Hãy dùng dữ liệu giả khi chạy smoke, benchmark, diễn tập và chụp ảnh bàn giao.
- Chốt số ngày giữ MSSV và ai có quyền truy cập bản sao với giảng viên. Kiểm kê phòng đã kết thúc theo `rooms.ended_at` trước khi áp dụng lịch xóa đã duyệt. Tính cả bản sao lưu và CSV xuất ra ngoài DB vào thời hạn này.
- Giữ `BAMBOO_RANKED=0` cho đến khi giảng viên xác nhận số đo Wi-Fi lớp. Vòng luyện tập giữ điểm kỹ thuật, hiển thị độ lệch giữa canvas và server, và giữ nguyên bảng xếp hạng. Biến `BAMBOO_RANKED=1` áp dụng khi tạo phòng mới sau khi cập nhật cấu hình.
