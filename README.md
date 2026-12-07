# HCM202 · Hành trình kết nối năm châu

Trò chơi lớp học tương tác 2D môn **Tư tưởng Hồ Chí Minh** (chủ đề **Nội lực × Ngoại lực & Đoàn kết quốc tế**), do nhóm sinh viên HCM202 thiết kế và vận hành. Quản trị viên tạo và điều khiển phòng thi, sinh viên tham gia trực tiếp bằng điện thoại hoặc máy tính, còn máy chiếu hiển thị sân khấu 2D, hướng dẫn luật chơi minigame, thanh âm thanh kịch tính và bảng xếp hạng trực tiếp của cả lớp.

[Mở production](https://hcm202.fpt.ovh) · [Mở staging](https://hcm202-staging.fpt.ovh) · [Toàn bộ câu hỏi, đáp án & nội dung Minigame](docs/game-content.md) · [Phiếu duyệt nội dung & Rubric](docs/content-review.md) · [Checklist nghiệm thu](tasks.md)

![Sân khấu diễn tập 2D và Live Stage Preview của Hành trình kết nối năm châu](docs/screenshots/studio.webp)

---

## Một buổi học diễn ra thế nào (`hcm202-v2`)

1. Quản trị viên đăng nhập tại `/admin`, tạo phòng (`hcm202-v2`, mặc định `25s`/câu, sức chứa tới `50` sinh viên) và mở liên kết **Màn chiếu** (`1920×1080`, chỉ đọc, không lộ MSSV).
2. Sinh viên quét QR hoặc nhập mã PIN 6 số tại `/join`, điền họ tên + MSSV, thả tín hiệu Bồ câu / Đèn lồng lên **Quảng trường Sứ giả 2D** và đọc nhanh mục **Ôn tập Nội lực × Ngoại lực** trong lúc chờ bắt đầu.
3. Cả lớp vượt qua **5 chặng bản đồ năm châu (15 câu hỏi tình huống)** và **4 minigame tương tác 2D**:
   - Trước mỗi minigame, cả máy chiếu và điện thoại đồng bộ mở trang **Hướng dẫn cách chơi (3 bước)** khi đồng hồ chưa chạy để cả lớp nắm rõ luật.
   - Trong mỗi vòng câu hỏi hoặc minigame, kết quả tự chốt khi cả lớp nộp đủ, hết giờ, hoặc khi quản trị viên bấm **Chốt đáp án** / **Chốt vòng minigame** (vẫn chấm điểm đầy đủ các bản nháp đã lưu).
4. Cuối buổi, máy chiếu công bố **Bục vinh danh 3–1–2** và 3 danh hiệu đặc biệt kèm nhạc kèn chiến thắng; sinh viên xem phương trình tổng điểm + tải **Chứng nhận PNG cá nhân**, còn quản trị viên xuất báo cáo **CSV UTF-8** toàn lớp.

| Màn hình | Điểm vào | Chức năng |
|---|---|---|
| Diễn tập & Xem trước 2D | [/](https://hcm202.fpt.ovh/) | Sân khấu Live Stage Preview 7 khung cảnh (Sảnh QR, Bản đồ 5 chặng, Quiz, Hướng dẫn luật chơi, Chuyến bay 2D, Rừng tre 2D, Bục vinh danh) |
| Dashboard quản trị viên | [/admin](https://hcm202.fpt.ovh/admin) | Đăng nhập, tạo phòng `hcm202-v2` (15 câu · 5 chặng · 4 minigame), mở lịch sử phòng |
| Sảnh tham gia | [/join](https://hcm202.fpt.ovh/join) | Giao diện Đỏ son – Vàng kim tối giản, nhập PIN hoặc mở từ QR (cô lập phiên theo từng tab trình duyệt) |
| Điều khiển trực tiếp | `/host/:roomId` | Theo dõi lượt nộp, bật mã khôi phục đổi máy, **Chốt đáp án**, **Chốt vòng minigame**, hoặc kết thúc sớm an toàn |
| Máy chiếu sân khấu | `/screen/:roomId` | Chế độ chỉ đọc không lộ MSSV, kèm **Thanh âm thanh kịch tính** (*Nhạc kịch tính*, *Trống dồn*, *Còi hiệu lệnh*, *Kèn vinh danh*) |
| Giao diện sinh viên | `/play/:roomId` | Tự mở sau khi vào phòng, tối ưu cho điện thoại `390×844` và desktop `1440×900` |

---

## Nội dung học thuật & 4 Minigame (`hcm202-v2`)

Xem danh sách **nguyên văn 100%** toàn bộ 15 câu hỏi, 4 phương án A–D, đáp án đúng, lời giải và chi tiết cả 4 minigame tại:
👉 **[`docs/game-content.md` — Danh mục toàn bộ câu hỏi, đáp án & nội dung Minigame](docs/game-content.md)**

- **5 chặng Quiz (15 câu hỏi = 11 câu tình huống mới *Nội lực × Ngoại lực* + 4 câu nền tảng HCM):**
  1. **Chặng 1 · Việt Nam** (*Khởi nguồn đoàn kết*) — Vai trò đoàn kết quốc tế, ưu tiên tăng năng lực trong nước, phân biệt độc lập tự chủ với biệt lập.
  2. **Chặng 2 · Châu Á – Châu Phi** (*Tự chủ trong hợp tác*) — Lực lượng đoàn kết, giữ quyền tự quyết khi nhận viện trợ, tự chủ trong hợp tác quốc tế.
  3. **Chặng 3 · Châu Âu** (*Đàm phán & Lợi ích chung*) — Lực lượng hòa bình tiến bộ, kết hợp độc lập tự chủ với hợp tác có nguyên tắc, kết hợp lợi ích quốc gia với lợi ích chung.
  4. **Chặng 4 · Châu Mỹ** (*Phát huy sức mạnh thời đại*) — Không bỏ lỡ sức mạnh thời đại, xử lý vấn đề xuyên biên giới đa đối tác, chủ động hợp tác trên nền nội lực.
  5. **Chặng 5 · Toàn thế giới** (*Nội lực × Ngoại lực*) — Nguyên tắc có lý có tình, hợp tác chọn lọc theo mục tiêu quốc gia, chuỗi logic *Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước*.
- **4 Minigame tương tác 2D (tái sử dụng trực tiếp nội dung bộ câu hỏi mới):**
  1. **Ghép nhịp Nội lực × Ngoại lực** *(Sau Chặng 1 · `45s`)*: Ghép 4 tình huống thực tiễn (cột trái) với 4 đáp án gốc tương ứng (cột phải) bằng dây nối SVG phân màu.
  2. **Chuyến bay Hòa bình · Truy tìm gián điệp** *(Sau Chặng 2 · `105s`)*: Giải mã Bước 1 (Ghép câu thông điệp `U1–U4`), Bước 2 (Trả lời câu hỏi `FQ1–FQ4`) để mở 2 mật báo và soi khoang máy bay 2–2 tìm đúng 2 gián điệp.
  3. **Bàn tròn sứ giả** *(Sau Chặng 3 · `45s`)*: Giải quyết tình huống xuyên biên giới đa đối tác bằng cặp quyết định **Hành động (`A2`, +60đ)** + **Lý giải nguyên tắc (`R3`, +40đ)**.
  4. **Trồng tre hòa bình** *(Sau Chặng 5 · `60s`)*: Thả 6 đốt tre canh thẳng tâm `180px` dựng rừng tre 2D của cả lớp trên màn chiếu và tranh danh hiệu **Tre thẳng nhất lớp**.

---

## Giao diện thực tế (Cập nhật mới nhất)

Toàn bộ ảnh được chụp trực tiếp từ bản build mới nhất với dữ liệu sinh viên giả lập (`SV900101`–`SV900103`), tuyệt đối không sử dụng MSSV thật.

### Sân khấu quản trị viên, Sảnh tham gia & Màn chiếu

| Dashboard quản trị viên (`/admin`) | Sảnh tham gia máy tính (`/join`) |
|---|---|
| ![Dashboard quản trị viên tạo phòng hcm202-v2](docs/screenshots/admin.webp) | ![Trang tham gia Clean Crimson-Gold trên máy tính](docs/screenshots/join-desktop.webp) |

| Quảng trường Sứ giả 2D & QR trên máy chiếu (`1920×1080`) | Bàn điều khiển sảnh quản trị viên (`/host`) |
|---|---|
| ![Máy chiếu hiển thị QR, PIN, Quảng trường Sứ giả 2D và thanh âm thanh kịch tính](docs/screenshots/projector-lobby.webp) | ![Sảnh quản trị viên theo dõi online và nút bắt đầu](docs/screenshots/host-lobby.webp) |

### Thi đấu câu hỏi, Hướng dẫn Minigame & Chuyến bay 2D trên máy chiếu

| Điều khiển câu hỏi & nút Chốt đáp án | Công bố đáp án, biểu đồ & Top 5 |
|---|---|
| ![Bàn điều khiển câu hỏi đang mở với tiến độ nộp và nút Chốt đáp án](docs/screenshots/host-close-question.webp) | ![Máy chiếu công bố đáp án đúng, giải thích và bảng xếp hạng Top 5](docs/screenshots/projector-reveal.webp) |

| Trang Hướng dẫn luật chơi Minigame (trước giờ đếm ngược) | Chuyến bay Hòa bình 2D · Khoang tàu bay 2–2 trên máy chiếu |
|---|---|
| ![Trang hướng dẫn 3 bước Minigame Chuyến bay Hòa bình đồng bộ trước giờ bấm giờ](docs/screenshots/projector-briefing.webp) | ![Sân khấu 2D Chuyến bay Hòa bình với bầu trời radar và sơ đồ khoang ghế 2–2](docs/screenshots/projector-flight.webp) |

### Trải nghiệm trên điện thoại sinh viên (`390×844`) & 4 Minigame 2D

| Tham gia phòng | Câu hỏi tình huống | Đã nộp đáp án |
|---|---|---|
| <img src="docs/screenshots/student-join.webp" alt="Trang tham gia phòng trên điện thoại" width="240"> | <img src="docs/screenshots/student-quiz.webp" alt="Câu hỏi tình huống mới và 4 phương án A-D trên điện thoại" width="240"> | <img src="docs/screenshots/student-submitted.webp" alt="Trạng thái đã nộp và khóa lựa chọn trên điện thoại" width="240"> |

| Ghép nhịp Nội lực × Ngoại lực | Chuyến bay Hòa bình (Bước 3) | Bàn tròn sứ giả | Trồng tre hòa bình |
|---|---|---|---|
| <img src="docs/screenshots/minigame-pairs.webp" alt="Ghép 4 tình huống với 4 đáp án gốc bằng dây nối phân màu" width="210"> | <img src="docs/screenshots/minigame-flight.webp" alt="Hai mật báo đã mở, nút soi khoang radar và sơ đồ ghế máy bay" width="210"> | <img src="docs/screenshots/minigame-council.webp" alt="Chọn hành động A2 và lý giải R3 cho tình huống xuyên biên giới" width="210"> | <img src="docs/screenshots/minigame-bamboo.webp" alt="Canvas trồng tre 2D xếp 6 đốt thẳng tâm và chỉ số kỹ thuật" width="210"> |

### Tổng kết, Bục vinh danh & Chứng nhận cá nhân

| Bục vinh danh 3–1–2 & Danh hiệu đặc biệt | Báo cáo 19 vòng & Xuất CSV quản trị viên |
|---|---|
| ![Bục vinh danh 3-1-2 và danh hiệu đặc biệt trên máy chiếu 1920x1080](docs/screenshots/podium.webp) | ![Báo cáo kết thúc 19 vòng với bảng điểm chi tiết và nút tải CSV UTF-8](docs/screenshots/host-report.webp) |

<p align="center">
  <img src="docs/screenshots/student-certificate.webp" alt="Trang tổng kết cá nhân với phương trình cộng điểm và chứng nhận PNG" width="320">
</p>

---

## Luật tính điểm (`hcm202-v2`)

| Nội dung | Cách tính |
|---|---|
| **Quiz (15 câu · tối đa `1.770đ`)** | Đúng nhận `50–100đ` theo tốc độ + thưởng **Combo** tối đa `+20đ/câu`. Trả lời sai trừ nhẹ **`−10đ`**, hết giờ không nộp trừ **`−15đ`**. Điểm trừ chỉ nằm trong quỹ điểm Quiz (`quizScore >= 0`), **không trừ vào điểm Minigame**. |
| **Minigame 1 · Ghép nhịp (`+100đ`)** | `+25đ/cặp đúng` (4 cặp tình huống ↔ đáp án gốc). Tự lưu nháp khi ghép, Host có thể chốt sớm mà vẫn tính điểm bản nháp. |
| **Minigame 2 · Chuyến bay (`+100đ`)** | Đúng `2/2` gián điệp **`+100đ`**; đúng `1/2` gián điệp **`+40đ`**; giải mã mật báo nhưng hết giờ trước khi chốt 2 ghế **`+20đ` / `+10đ`**; tố sai cả 2 người vô tội hoặc không giải mã mật báo bị nhiễu động cố định **`−10%` tổng điểm (tối đa `−100đ`)**. |
| **Minigame 3 · Bàn tròn (`+100đ`)** | Chọn đúng Hành động (`A2`) nhận **`+60đ`**, chọn đúng thêm Lý giải nguyên tắc (`R3`) nhận thêm **`+40đ`** (`+100đ`). |
| **Minigame 4 · Trồng tre (`+100đ`)** | 6 đốt tre chấm tối đa `600` điểm kỹ thuật, quy đổi 1 lần `round(tổng_KT / 6)` tối đa **`+100đ`** (mặc định `BAMBOO_RANKED=1`; đặt `BAMBOO_RANKED=0` để chạy chế độ luyện tập kiểm tra độ trễ). |
| **Tổng điểm tối đa & Chứng nhận** | Tối đa **`2.170 điểm`** (`1.770` Quiz + `400` Minigame). Hiển thị rõ phương trình tổng hợp điểm, 5 huy hiệu chặng, 3 danh hiệu vinh danh và **Chứng nhận PNG** tải trực tiếp. |

---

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

- **Giao diện** dùng React, Vite và TypeScript với font `Oswald` + `Be Vietnam Pro` tự host (`apps/web/public/assets/fonts/`). Phiên sinh viên được cô lập theo từng tab (`sessionStorage` + `Bearer` token ưu tiên trước cookie) giúp kiểm thử nhiều tab cùng trình duyệt không bị ghi đè phiên.
- **Máy chủ** dùng Node.js và Socket.IO giữ toàn bộ đáp án, quyền điều khiển, bộ đếm thời gian và logic tính điểm; kiểm toán `total_score === SUM(round_results.awarded_points)`.
- **Dữ liệu** lưu trong PostgreSQL (hoặc PGlite nhúng khi phát triển cục bộ). `seedDatabase` giữ khóa bất biến `hcm202-v1` và tự động đồng bộ `UPSERT` idempotent cho `hcm202-v2`.

---

## Chạy trên máy phát triển

Yêu cầu Node.js 24+ và npm. Chạy từ thư mục gốc của repository:

```bash
npm ci
npm run db:migrate
npm run db:seed
```

Chạy `npm run api` và `npm run dev` ở hai terminal rồi mở `http://127.0.0.1:5173`. Môi trường cục bộ dùng PGlite theo mặc định; đặt `DATABASE_URL` khi kết nối PostgreSQL thật. Xem cấu hình mẫu tại [.env.example](.env.example).

---

## Triển khai trên Windows VPS

Build từ commit cần phát hành bằng lệnh `npm run build`. Mỗi môi trường dùng tệp cấu hình riêng, cơ sở dữ liệu PostgreSQL riêng và một tác vụ Windows Task Scheduler sau Cloudflare Tunnel. Xem chi tiết tại [Hướng dẫn triển khai và sao lưu](docs/operations.md).

---

## Kiểm thử và nghiệm thu

```bash
npm run typecheck
npm run build
npm run check
npm run test:unit
npx playwright test
npm run benchmark
```

Kiểm thử tự động hiện bao phủ `25` unit test (kiểm tra bảo mật snapshot không lộ đáp án/MSSV, nguyên văn 11 câu hỏi mới, chấm điểm Quiz/4 Minigame, chốt sớm minigame, kiểm toán tổng điểm DB/CSV, khôi phục khi restart) và `11` Playwright E2E test (hành trình 19 vòng Host + Máy chiếu `1920×1080` + Điện thoại `390×844`, đổi thiết bị bằng mã khôi phục, kết thúc sớm 50 sinh viên, kiểm thử đa tab trên cùng trình duyệt và kiểm tra prototype gốc).

[GitHub Actions](https://github.com/onlyvu/HCM202/actions) · [Phiếu nghiệm thu lớp học](docs/classroom-acceptance.md) · [Nguồn tài sản](docs/assets.md)

## Nhóm vận hành

Nhóm sinh viên HCM202. Mã nguồn và lịch sử thay đổi được công bố trên [GitHub](https://github.com/onlyvu/HCM202).
