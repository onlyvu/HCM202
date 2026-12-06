# Bàn giao triển khai Hành trình kết nối năm châu

Đọc AGENTS.md trước. PLAN.md quy định luật và trải nghiệm. Đây là backlog để đưa bộ khung trong repo thành sản phẩm live. Đánh dấu mỗi ô khi có bằng chứng kiểm thử và commit. Dùng dữ liệu sinh viên giả trong mọi ảnh minh họa.

## Điểm xuất phát

- apps/web có dashboard diễn tập React/Vite, hai tab tương tác và asset đã nối. Các chỉ số hiện là ví dụ khi chưa mở phiên. Chuyển sang dữ liệu server khi xây phòng.
- apps/server có HTTP health và sự kiện clock.sync qua Socket.IO. apps/server/content chứa toàn bộ 15 câu và đáp án; chỉ server được import. packages/contracts có kiểu lệnh và thống kê ban đầu. infra/compose.yaml cung cấp PostgreSQL cục bộ.
- scripts/check.mjs kiểm nội dung và manifest. tests/prototype.spec.mjs chơi hết prototype và chụp ảnh vào test-results. Các bước dưới đây bổ sung schema, auth, logic, giao diện live, production và test mới.

## A · Chốt mẫu và cấu trúc

- [x] A1. Chạy lệnh trong README. Mở từng ảnh baseline cùng HTML thật; lập ma trận intro, vai, ôn tập, map, quiz, feedback, huy hiệu, tre, chứng nhận. Ghi selector, nguồn asset, thao tác vào/ra và khác biệt bắt buộc do host điều khiển. Chụp thêm trạng thái sai, timeout, combo và màn ngang. Không đổi nội dung học thuật khi tách component. *(Minh chứng: `docs/prototype-matrix.md`, `tests/prototype.spec.mjs`, `tests/prototype-states.spec.mjs`)*
- [x] A2. Tạo apps/web/src/features/{host,join,player,projector,results}, src/ui và src/realtime khi thêm chức năng đầu tiên. Tách HeaderStats, StageMap, AnswerGrid, TimerBar, BadgeDialog, RankList, ConnectionBanner. Giữ bố cục, tỷ lệ, màu và font của từng màn trong prototype. Host kế thừa cùng hệ thẻ và nút. Bổ sung TypeScript strict cho code mới và kiểm tra kiểu trong CI. *(Minh chứng: `apps/web/src/ui/*`, `tsconfig.json`, `npm run typecheck`)*
- [x] A3. Chia server thành rooms, identity, rounds, scoring, reports, storage. Chốt payload được phép cho từng vai, mã lỗi, thời gian UTC milliseconds, enum phase, roundId, eventId, roomVersion. Viết fixture snapshot host/player/screen. Nghiệm thu bằng test schema loại bỏ đáp án và MSSV khỏi luồng công khai. *(Minh chứng: `packages/contracts/index.ts`, `apps/server/fixtures/snapshots.ts`, `tests/unit/contracts-and-scoring.test.ts`)*

## B · Dữ liệu và phiên

- [x] B1. Thêm migration và lệnh migrate/seed. Tạo bảng theo PLAN §5, FK, unique cho PIN đang hoạt động, MSSV chuẩn hóa trong phòng, commandId trong phiên, kết quả người–vòng, đốt tre. Seed idempotent từ hcm202-v1.json, khóa version khi phát hành. Test migrate DB trống và seed hai lần.
- [x] B2. Đăng nhập giảng viên, session cookie HttpOnly/SameSite/Secure khi production, kiểm quyền host sở hữu phòng ở cả HTTP và socket. Tạo token màn chiếu chỉ xem và token resume riêng. Băm token lưu trữ. Test gọi lệnh host từ điện thoại, token hết hạn, truy cập hai phòng khác nhau.
- [x] B3. POST /rooms tạo PIN, lưu createdAt, trả joinUrl từ public origin cấu hình. Join bắt buộc tên + MSSV; cho phép tên trùng, khóa MSSV trùng. Reconnect bằng phiên; không cho chiếm danh tính chỉ bằng MSSV. Host có thể hỗ trợ đổi thiết bị bằng mã khôi phục dùng một lần. Test hai tab, tên có dấu, đầy phòng, phòng khóa, loại trước start.
- [ ] B4. Sảnh có QR thực, phóng lớn, PIN, link copy có phản hồi, danh sách và âm join gộp. Player thấy xác nhận danh tính riêng, vai sứ giả, ôn tập và chờ. Start chốt roster một lần. Dùng hai điện thoại và máy chiếu kiểm tra quét QR trên cùng URL HTTPS.

## C · Điều khiển và realtime

- [x] C1. Viết bảng chuyển pha lobby → countdown → stage → question → reveal → minigame/stage → finished. Chỉ host mở vòng tiếp; deadline hoặc tất cả hoàn tất sẽ đóng vòng. Store deadline và trạng thái trước broadcast. Lệnh cũ trả snapshot, commandId trùng trả ack cũ. Test hai tab host cùng bấm.
- [x] C2. Dashboard khi chạy có đồng hồ phiên, thời gian chơi, tham gia duy nhất, online, sĩ số đã chốt, tiến độ câu, số hoàn tất và mất kết nối. Tách ba vùng: chỉ số luôn thấy, nội dung vòng hiện tại, thao tác điều khiển. Nút chính đổi theo pha; nút kết thúc cố định, phân biệt rõ và có xác nhận. Chi tiết riêng tư chỉ có ở host.
- [x] C3. Đồng bộ clock offset, render đếm ngược locally, coalesce progress 200 ms, heartbeat và TTL theo PLAN §9. Khôi phục socket lấy snapshot. Test refresh cả ba vai, mất Wi-Fi 10 giây, server restart sát deadline, phòng chờ khi host offline.
- [x] C4. Cài finish từ mọi pha. Transaction phân xử với closeRound, bỏ vòng đang mở cho cả lớp, ghi endedAt và snapshot cuối. Host sang báo cáo, screen sang podium, điện thoại sang kết quả. Chưa có vòng hợp lệ chỉ hiển thị điểm danh. Test finish khi mọi người đã nộp nhưng vòng chưa commit, gọi lại hai lần và reconnect sau kết thúc.

## D · Quiz, điểm và nhịp cuộc thi

- [x] D1. Port 15 câu, giữ nguyên thứ tự bốn lựa chọn. Server nhận một đáp án mỗi người và chốt khi đủ lượt nộp, hết giờ hoặc quản trị viên bấm chốt. Sai hoặc bỏ trống −30 điểm, sàn 0. Bonus combo tối đa 20. Kiểm thử biên deadline, câu trả lời trùng, hết giờ sau khi đã đúng. Tổng quiz tối đa 1.770.
- [x] D2. Hiển thị câu đủ trên điện thoại, nút A–D dễ chạm, trạng thái đang gửi, đã nộp và công bố. Màn chiếu không tiết lộ đáp án trước khi đóng. Sau công bố, biểu đồ mỗi người một phiếu ở lần chọn đầu, giải thích đúng nguyên văn; host điều khiển nhịp thảo luận.
- [x] D3. Lưu snapshot hạng kiểu 1,2,2,4; giữ thứ tự vào giữa người đồng điểm. Hiện delta và khoảng cách đến mức điểm cao hơn, xử lý người dẫn đầu/đồng hạng đầu. Cuối chặng mở top 5 và người bứt phá, trao badge, chuyển bản đồ. Kiểm tra đủ người bằng điểm ở ranh giới bục giải.

## E · Ba minigame và tài sản

- [ ] E1. Ngay sau chặng 1, ghép bốn cặp trong 30 giây bằng hai lần chạm hoặc bàn phím. Biên soạn 4 cặp có lời giải, duyệt chuyên môn. Cho tháo/sửa, lưu nháp có số phiên bản; chấm 25/cặp. Test nháp đến sai thứ tự, tự nộp, reconnect.
- [ ] E2. Sau chặng 3, mở Bàn tròn sứ giả trong 35 giây. Viết tình huống, các phương án và lý do, giảng viên duyệt rubric. Chấm 60 cho hành động đúng, thêm 40 nếu lý do cũng đúng. Máy chiếu công bố phân bố sau khi hết hạn. Test điểm 0/60/100 và nộp thiếu.
- [ ] E3. Sau chặng 5, chạy tre 60 giây, sáu đốt, điều khiển chạm/Space. Dùng lịch chuyển động server và tọa độ logic gốc; server tính điểm. Client render bằng thời gian, chặn double tap khi đốt đang rơi. Tính round(tổng điểm kỹ thuật/6) một lần. Test 60/120 Hz, mạng chậm, rớt sau đốt 3. Xác nhận Wi-Fi lớp cho trải nghiệm hợp lý trước khi bật xếp hạng.
- [x] E4. Dùng docs/assets.md và manifest. Cài AudioController theo vai, mute lưu local, chống phát lại khi reconnect. Thêm chuyển cảnh 3–2–1, pulse đáp án, confetti huy hiệu, animate thứ hạng, rừng tre lớp và công bố bục 3→2→1. Đồng hồ và nhận lệnh luôn độc lập animation. Reduced motion chuyển sang trạng thái tĩnh; tránh flash và dùng chữ kèm màu. Test điện thoại tắt âm vẫn hiểu đúng kết quả.

## F · Kết quả, QA và bàn giao

- [x] F1. Chứng nhận canvas giữ mẫu gốc, thay window.claude.use bằng canvas.toBlob và download trình duyệt. Tên dài tự xuống dòng, có dấu. CSV UTF-8 chỉ cho host, chống công thức trong ô, gồm MSSV/tên, điểm quiz, từng minigame, tổng, hạng. Đối chiếu DB với CSV, podium và chứng nhận.
- [ ] F2. Viết test Playwright cho host + projector + nhiều player trong contexts riêng; test từ tạo phòng tới finish bình thường/sớm. Kiểm tra focus, nhãn form, tương phản, hai viewport chuẩn, projector 16:9 và Safari thật. So trực quan với baseline, kiểm nhập họ tên, crop hình, chữ câu dài, 50 tên cuộn độc lập, tránh nút bị che bởi thanh trình duyệt.
- [x] F3. Viết bộ tạo tải có ack và reconnect. Chạy từng mức 1×50, 1×250, 10×50. Ghi cấu hình, p95 ack <500 ms, progress <1 s, finish tới thiết bị online <2 s, không mất/nhân điểm. Nếu chưa đạt, profile lock DB, event loop, broadcast; áp dụng hướng scale ở PLAN §11 rồi chạy lại.
- [ ] F4. CI chạy npm ci, typecheck, fixtures, test DB, build, e2e và kiểm asset. Cấu hình staging HTTPS/WSS, health/readiness, migration có backup, session secret, origin, private DB, retention MSSV và quyền đọc báo cáo. Test 50 người giả rồi diễn tập với thiết bị thật. Chỉ ghi đã triển khai khi có môi trường được giao và có bằng chứng kiểm tra.
- [ ] F5. Sau mỗi nhóm A–F chạy nghiệm thu liên quan, commit và push theo AGENTS.md. Trước bàn giao đối chiếu tất cả checkbox, minh chứng nào chưa chạy phải ghi rõ. Báo SHA/nhánh, lệnh test và kết quả, giới hạn còn lại, trạng thái deploy, cùng link báo cáo thực tế.
- [x] F6. Công bố README có ảnh giao diện, demo, luồng theo vai, luật tính điểm, kiến trúc, cách chạy và triển khai, cùng phạm vi nghiệm thu còn lại. Ảnh dùng dữ liệu giả. ([README](README.md), [Thư viện ảnh](docs/screenshots))

## Bằng chứng và các bước nghiệm thu còn mở

- B1–B3, C1, C3–C4, D1–D3, F1: chạy `npm run test:unit` và `npx playwright test`. Phòng 50 sinh viên giả đi hết 18 vòng để đối chiếu bảng điểm, đồng hạng và CSV. Mất kết nối điện thoại được mô phỏng trong trình duyệt, gồm tải lại cả ba vai và nối lại sau hạn vòng.
- C2, E4: đối chiếu ảnh Chromium ở 390×844, 1440×900, 1920×1080 và chạy luồng live ở chế độ giảm chuyển động. Bản gốc trong `idea/` được giữ nguyên.
- B4, F2: Playwright giải mã QR từ ảnh chụp màn chiếu, dùng URL giải mã để vào phòng và kiểm tra focus của QR phóng lớn. Còn quét QR HTTPS từ hai thiết bị vật lý, Safari iPhone, Chrome Android và kiểm tra độ đọc từ cuối lớp.
- E1–E2: đã triển khai luật và kiểm thử tự động. Giảng viên cần duyệt nội dung, lời giải và thời gian đọc theo [phiếu duyệt](docs/content-review.md).
- E3: đã đối chiếu quỹ đạo theo thời gian với bộ dữ liệu 60/120 Hz và khôi phục sau ba đốt. Vòng luyện tập lưu điểm kỹ thuật và hiện độ lệch cùng thời gian xác nhận. Tính điểm thi đấu cho phòng mới sau khi giảng viên duyệt thử nghiệm Wi-Fi.
- F3: `npm run benchmark` tạo báo cáo đo tải cục bộ tại `docs/benchmark-report.md`. Mỗi nấc kiểm tra lượt vào hai giây cuối, nối lại 20% thiết bị và kết thúc sớm. Chạy lại trên hạ tầng staging trước khi xác nhận năng lực triển khai.
- F4–F5: hai môi trường trên [Windows VPS với Cloudflare Tunnel](docs/operations.md) đã chạy với PostgreSQL riêng và đã xác minh HTTPS/WSS. Còn chốt thời hạn giữ MSSV, giảng viên duyệt nội dung minigame và ký [phiếu nghiệm thu thiết bị thật](docs/classroom-acceptance.md).

## G · Cập nhật bộ câu hỏi tình huống Nội lực × Ngoại lực & Minigame v2

- [x] G1. Xây dựng ngân hàng `apps/server/content/hcm202-v2.json` (5 chặng × 3 câu = 15 câu), thay 11 câu dễ bằng trọn bộ 11 câu hỏi tình huống mới (*Nội lực × Ngoại lực*, Round 1 Câu 1–6 & Round 2 Câu 1–5) giữ nguyên văn câu hỏi, thứ tự A–D và đáp án gốc, giữ nguyên `hcm202-v1.json` và `idea/` làm baseline bất biến. *(Minh chứng: `apps/server/content/hcm202-v2.json`, `apps/server/src/storage/seed.ts`, `scripts/check.mjs`, `tests/unit/contracts-and-scoring.test.ts`)*
- [x] G2. Tái sử dụng trực tiếp bộ câu hỏi & đáp án mới vào nội dung minigame `hcm202-minigames-v2.json`: `pairs` (Ghép nhịp Nội lực × Ngoại lực · 45s ghép 4 tình huống ↔ 4 đáp án gốc), `flight` (Chuyến bay Hòa bình · 105s với `unscramblePool` và `quizPool` từ câu hỏi mới), `council` (Bàn tròn sứ giả · 45s dùng tình huống xuyên biên giới đa đối tác). *(Minh chứng: `apps/server/content/hcm202-minigames-v2.json`, `docs/content-review.md`)*
- [x] G3. Cân bằng luật cộng/trừ điểm (`sai −10đ`, `hết giờ −15đ`, chặn âm `quizScore >= 0` bảo vệ điểm minigame; Chuyến bay 4 bậc `+100 / +40 / +20 / +10 / −10% tối đa −100đ`), cô lập phiên sinh viên theo từng tab (`sessionStorage` + `Bearer` ưu tiên trước cookie), thêm nút Host `Chốt vòng minigame` và tăng mặc định thời gian đọc câu hỏi trên `/admin` lên `25s`. *(Minh chứng: `npm run test:unit`, `npx playwright test`)*
