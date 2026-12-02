# Kế hoạch triển khai HCM202 · Hành trình kết nối năm châu

## 1. Trải nghiệm đích và phạm vi

Một giảng viên mở dashboard trên laptop, tạo phòng và chiếu bản đồ hành trình lên màn hình lớp. Sinh viên quét QR, nhập MSSV và họ tên trên điện thoại rồi chờ hiệu lệnh. Cả lớp đi qua cùng một câu hỏi tại cùng một thời điểm. Giảng viên có thể dừng ở phần giải thích để thảo luận trước khi mở câu kế. Cuối buổi mỗi người thấy thứ hạng, điểm quiz, điểm từng minigame và chứng nhận của mình.

**Giả định để lập kế hoạch:** giao diện tiếng Việt, thi cá nhân, một lớp thực tế tối đa 50 sinh viên, mục tiêu kiểm thử mở rộng 250 người trong một phòng và 500 người trên nhiều phòng, một host/phòng. Người chơi dùng trình duyệt điện thoại, không cần tài khoản. Bản đầu có một bộ HCM202 đóng phiên bản. Trình biên tập nhiều bộ đề, đấu đội và giải liên lớp thuộc đợt sau. Chỉ tiêu tải và thời gian bên dưới là mục tiêu cần đo khi triển khai.

## 2. Những phần lấy từ prototype

Nguồn đối chiếu là [Hành trình kết nối năm châu.html](idea/Hành%20trình%20kết%20nối%20năm%20châu.html). Đây là một trang HTML chứa giao diện, dữ liệu câu hỏi và logic chạy trong trình duyệt. Khi chuyển lên online, tách phần trình bày để dùng lại trên điện thoại và máy chiếu.

| Thành phần hiện có | Cách đưa vào phòng online |
|---|---|
| Màn nhập họ tên, MSSV 6–12 ký tự, vai sứ giả hòa bình, hướng dẫn ôn tập | Bắt buộc nhập họ tên và MSSV sau khi quét QR. Đưa vai trò và ôn tập vào sảnh để sinh viên đến sớm có việc làm. |
| Bản đồ với năm chặng Việt Nam → Châu Á – Châu Phi → Châu Âu → Châu Mỹ → Toàn thế giới | Giữ tên, vị trí nút, biểu tượng và thứ tự. Trên máy chiếu, đường đi sáng lên theo tiến độ chung. Host mở chặng tiếp theo. |
| Mảng stages chứa 3 câu/chặng, 4 lựa chọn/câu, đáp án và giải thích | Nhập đủ 15 câu vào bộ nội dung có phiên bản. Server chỉ gửi lựa chọn khi mở câu và gửi lời giải khi công bố. Kiểm tra tiếng Việt, thứ tự, đáp án khi nhập. |
| Quiz 15 giây, thử lại sau khi sai, combo, điểm nổi, hết giờ bị trừ điểm | Giữ lượt thử lại, giới hạn thưởng combo ở 20 điểm/câu. Chuyển việc bấm giờ, ghi nhận lượt và chấm điểm sang server. |
| Huy hiệu, confetti, sáu đốt tre trên Canvas, chứng nhận Canvas | Thưởng huy hiệu theo chặng như bản mẫu, cùng mở vòng tre sau chặng 5. Xuất chứng nhận cá nhân từ kết quả đã chốt. |
| Đỏ đô #671923, đỏ #a91f2b, vàng #f3c65e, nền kem #fff8e9, Be Vietnam Pro | Tách màu, font và thành phần nút/thẻ thành bộ dùng chung. Làm riêng bố cục điều khiển host, màn chiếu xa và màn hình dọc. |

## 3. Các màn hình và quyền thao tác

| Điểm vào | Thao tác và phản hồi bắt buộc |
|---|---|
| Dashboard /admin | Đăng nhập host. Trang đầu hiển thị “Tạo phòng”, phòng đang điều khiển và lịch sử buổi. Form tạo phòng có tên buổi, bộ nội dung, sức chứa, thời lượng câu mặc định 15 giây. Xác nhận tạo sẽ mở bàn điều khiển. |
| Điều khiển /host/:room | Ở sảnh hiển thị PIN, QR, sao chép link, số đã vào, danh sách, kết nối và nút loại người chơi. “Bắt đầu” bật từ 1 người. Khi chơi hiển thị câu hiện tại, thời gian, số hoàn tất/tổng dự thi, số đang thử lại và số mất kết nối. Sau lời giải có nút hiện hạng, chuyển câu/chặng. Kết thúc sớm cần xác nhận và ghi rõ kết quả một phần. |
| Màn chiếu /screen/:room | Host mở tab riêng qua liên kết chỉ xem. Sảnh có QR lớn, PIN chữ lớn và URL gõ tay. Trong trận ưu tiên cỡ chữ câu hỏi, 4 phương án, đồng hồ, số người hoàn tất. Sau khi đóng câu hiện biểu đồ lựa chọn đầu tiên, số bỏ trống, giải thích, top 5 và bản đồ. Thử đọc từ cuối lớp. |
| Tham gia /join | QR chứa URL HTTPS kèm PIN. Link lỗi cho phép nhập lại PIN. Form hiển thị tên phòng để xác nhận. Kiểm tra họ tên sau khi bỏ khoảng trắng thừa và MSSV gồm 6–12 chữ/số theo prototype. Xử lý tên rỗng, phòng đầy/khóa/hết hạn ngay tại form. Cho phép tên trùng, thêm hậu tố hiển thị. MSSV trùng thì hướng dẫn khôi phục phiên hoặc liên hệ host. |
| Điện thoại khi chơi | Sảnh xác nhận đã vào đúng phòng. Tới giờ tự chuyển màn dù đang xem ôn tập. Hiện nguyên văn câu và đáp án để người ngồi xa vẫn chơi được. Chạm đáp án có trạng thái đang gửi, server xác nhận rồi mới hiện đúng/sai. Sau khi hoàn tất hiện “Chờ cả lớp”, khi công bố hiện giải thích và hạng của chính mình. |
| Tổng kết | Máy chiếu hiện bục top 3, host xem toàn bảng và tải CSV. Điện thoại hiện hạng, tổng điểm, bộ huy hiệu và tải chứng nhận PNG. Chơi lại tạo mã phòng và bảng điểm mới. |

## 4. Điều phối trận và luật điểm

1. **Sảnh.** Sinh PIN ngẫu nhiên 6 chữ số, kiểm tra duy nhất trong các phòng hoạt động. QR vẫn dùng được khi chiếu lại. Host có thể khóa/mở sảnh trước giờ thi. Bấm bắt đầu sẽ chốt danh sách dự thi, khóa lượt mới, cho phép người đã vào nối lại. Màn chiếu chạy đếm ngược 3–2–1, sau đó giới thiệu chặng.
2. **Mở câu.** Server ghi mã vòng, thời điểm mở và hạn đóng. Thiết bị hiển thị thời gian còn lại từ đồng hồ server đã đồng bộ. Người chơi có thể chọn mỗi phương án một lần trong thời hạn. Sai thì khóa phương án vừa chọn và reset combo. Đúng thì khóa cả câu. Đóng khi hết giờ hoặc mọi người đã hoàn tất. Người rớt mạng vẫn có thời gian quay lại đến hạn chung.
3. **Chấm.** Đúng lần đầu nhận 50 + round(50 × thời gian còn lại / thời lượng câu), cộng min(20, 10 × (combo mới − 1)). Đúng sau khi thử lại nhận 30, combo bắt đầu lại ở 1. Hết giờ mà chưa đúng trừ 30, tổng điểm thấp nhất là 0. Ví dụ còn nửa thời gian và combo mới bằng 3 thì nhận 75 + 20 = 95. Ghi riêng điểm cơ bản, thưởng và phạt để host giải thích được kết quả.
4. **Công bố.** Chốt mọi lượt trong giao dịch rồi phát đáp án, giải thích, phân bố và thứ hạng. Biểu đồ đếm lần chọn đầu của mỗi người để một người thử ba lần vẫn chỉ có một phiếu. Hiện thêm số trả lời đúng sau thử lại. Host chủ động chuyển tiếp. Sau câu thứ 3 của mỗi chặng, trình chiếu huy hiệu và mở điểm tiếp theo trên bản đồ. Bản online chỉ tính mỗi câu một lần trong phòng.
5. **Biến động hạng.** Xếp theo tổng điểm giảm dần, đồng điểm đồng hạng kiểu 1, 2, 2, 4. Với người đồng hạng, hiển thị theo thứ tự vào phòng để danh sách ổn định. Sau mỗi câu lưu hạng trước/sau, hiển thị ↑2, ↓1 hoặc giữ hạng. Lần đầu ghi “Hạng đầu tiên”. Top 5 kèm dòng cá nhân kể cả khi đứng ngoài top. Đồng hạng khi trao giải hiển thị đầy đủ người cùng hạng.
6. **Trồng tre.** Mỗi người thả sáu đốt bằng chạm hoặc Space. Giữ hệ tọa độ logic rộng 360, tâm 180, sai lệch tối đa 4 được 100 điểm, còn lại max(0, round(100 × (1 − độ lệch/55))). Tối đa 600 điểm kỹ thuật, quy đổi một lần thành round(điểm kỹ thuật / 6), tối đa 100 điểm thi đấu. Dùng quỹ đạo theo thời gian thay cho đếm frame. Server cấp lịch chuyển động và xử lý từng lệnh thả theo giờ server. Chạy thử trên Wi-Fi lớp để đo sai lệch hình/điểm trước khi duyệt đưa vào xếp hạng. Đề xuất giới hạn vòng 60 giây, giữ điểm các đốt đã xác nhận. Máy chiếu hiện số cây hoàn thành, điện thoại hiện kết quả từng đốt.
7. **Kết thúc.** Chụp bảng hạng cuối sau vòng tre. Phòng đã kết thúc chỉ đọc. Nếu host kết thúc sớm, chỉ tổng hợp vòng đã chốt và đánh dấu buổi chưa hoàn thành trên báo cáo.

## 5. Kiến trúc và dữ liệu

Đề xuất monorepo TypeScript gồm ứng dụng web React, dịch vụ Node.js phục vụ HTTP và Socket.IO, PostgreSQL lưu nội dung, phiên phòng và kết quả. Một tiến trình game điều phối các phòng ở quy mô thử nghiệm. Triển khai web và API cùng tên miền qua HTTPS/WSS. Socket dùng để phát thay đổi ngay lập tức, PostgreSQL giữ trạng thái cần khôi phục sau khi dịch vụ khởi động lại.

| Bảng | Dữ liệu chính và ràng buộc |
|---|---|
| hosts, host_sessions | Danh tính giảng viên, phiên có hạn, quyền sở hữu từng phòng. |
| game_versions, stages, questions, options | ID ổn định, thứ tự, nội dung, đáp án, giải thích, biểu tượng. Khóa phiên bản sau khi phát hành. |
| rooms, rounds | Chủ phòng, PIN, phiên bản bộ đề, cấu hình, trạng thái, số phiên bản trạng thái, vòng đang mở, opens_at/deadline, lý do kết thúc. |
| participants | ID nội bộ, phòng, tên hiển thị, MSSV bắt buộc, chuẩn hóa trim + viết hoa, khóa duy nhất (room_id, MSSV), thứ tự vào, phiên khôi phục băm, trạng thái bị loại. |
| attempts, round_results | Mỗi lệnh có ID duy nhất. Lưu lựa chọn, giờ nhận, đúng/sai. Mỗi cặp người–vòng chỉ có một kết quả cuối. |
| minigame_submissions, bamboo_drops, rank_snapshots | Khóa duy nhất người–vòng–số đốt. Snapshot lưu tổng điểm, hạng và chênh lệch tại từng mốc công bố. |

**API và sự kiện tối thiểu**

| Giao tiếp | Hợp đồng |
|---|---|
| HTTP | Tạo/liệt kê phòng theo host, tham gia bằng PIN, lấy snapshot theo quyền, lấy kết quả cá nhân, xuất CSV theo phòng. Mỗi request kiểm tra phiên và quyền trên chính phòng đó. |
| Host → server | start, next, kick, finish kèm roomId, expectedVersion, commandId. Từ chối lệnh sai giai đoạn. Hai tab cùng bấm chỉ chuyển một bước. |
| Player → server | answer(roundId, optionId, commandId), drop(roundId, segmentNo, commandId). Xác định người chơi từ phiên. Kiểm tra hạn, vòng, lựa chọn đã dùng và thứ tự đốt trước khi ghi. |
| Server → phòng | lobby.updated, phase.changed, progress.updated, results.revealed, ranks.updated, game.finished mang roomVersion, serverTime và dữ liệu được phép hiển thị. Gộp cập nhật số người trả lời theo khoảng 200 ms. |
| Server → cá nhân | ack có commandId, kết quả riêng, trạng thái đáp án đã khóa. Khi kết nối lại gửi snapshot của vòng, hạn, combo, lượt đã nộp và hạng gần nhất. |

**Nhất quán.** Khóa bản ghi phòng/vòng khi chuyển pha hoặc chốt điểm, kiểm tra phiên bản, ghi giao dịch thành công rồi mới broadcast. Gửi lại cùng commandId trả kết quả đã lưu. Client bỏ sự kiện cũ, lấy snapshot nếu thiếu phiên bản hoặc kết nối lại. Khôi phục timer từ deadline khi server khởi động. Nếu đã quá hạn thì chốt đúng một lần và chờ host ở màn giải thích. Khi host mất mạng, câu đang chạy kết thúc theo hạn, phòng đợi host ở điểm chuyển tiếp.

**Quyền và riêng tư.** PIN dùng để tìm phòng. Phiên host, phiên người chơi và quyền màn chiếu tách biệt. Không nhúng ngân hàng đáp án vào bundle web. Giới hạn tốc độ dò PIN và gửi lệnh, hiển thị tên bằng text an toàn, trung hòa ô CSV bắt đầu bằng ký tự công thức. Chỉ host thấy MSSV khi cần điểm danh. Chốt thời gian lưu lịch sử với giảng viên trước khi triển khai công khai.

## 6. Hiệu ứng và âm thanh

| Mốc | Hình ảnh | Âm thanh và nơi phát |
|---|---|---|
| Vào sảnh | Thẻ tên xuất hiện, số người cập nhật | Chuông nhẹ ở máy chiếu, gộp chuông khi nhiều người vào cùng lúc |
| Bắt đầu / mở chặng | Đếm ngược, camera bản đồ chuyển đến nút, hiện tiêu đề chặng | Ba nhịp đếm và nhạc hiệu mở chặng ở máy chiếu |
| Đang trả lời | Thanh thời gian chuyển cảnh báo dưới 5 giây, nút hiện dấu đã nhận | Nhịp tích tắc ở máy chiếu, âm chạm ngắn trên điện thoại nếu bật |
| Điểm và combo | Nhãn điểm nổi, dấu đúng/sai và phản hồi thử lại | Hai âm sắc đúng/sai trên điện thoại, mặc định tắt để tránh vang cả lớp |
| Công bố và đổi hạng | Cột kết quả lớn dần, hàng di chuyển theo hạng, ghi chênh lệch bằng chữ/số | Một nhạc hiệu khi mở bảng ở máy chiếu |
| Huy hiệu / tre / tổng kết | Huy hiệu bung sáng, đốt tre hạ xuống, confetti trên bục giải | Tiếng chạm tre theo độ chính xác, nhạc hiệu hoàn thành một lần |

Tải trước âm thanh khi vào phòng, mở khóa phát âm bằng nút “Bật âm thanh” trên từng thiết bị, lưu âm lượng cục bộ. Mỗi hiệu ứng gắn ID sự kiện để reconnect không phát lại cả chuỗi. Có nút tắt âm, chế độ giảm chuyển động, nhãn chữ ngoài màu sắc và bố cục cho tên dài. Hoạt ảnh chạy độc lập với thời điểm nhận đáp án.

## 7. Thứ tự triển khai và cổng nghiệm thu

Ước lượng sơ bộ cho một lập trình viên fullstack, có người phụ trách nội dung duyệt ở cuối từng mốc. Tổng 22–31 ngày công, cần hiệu chỉnh sau buổi chạy thử đầu tiên.

| Mốc | Công việc | Nghiệm thu trước khi đi tiếp |
|---|---|---|
| 1 · Nội dung và UI, 2–3 ngày | Trích bộ đề, luật điểm, thành phần bản đồ, chứng nhận, token màu/font. Dựng wireframe dashboard, điện thoại và máy chiếu. | Đối chiếu đủ 5 chặng, 15 câu, 60 lựa chọn và lời giải. Duyệt hành trình trên một điện thoại và một màn chiếu. |
| 2 · Phòng và sảnh, 3–4 ngày | Khởi tạo app/API/DB, migration, đăng nhập, tạo phòng, QR/PIN, phiên cá nhân, lobby và màn chiếu. | Hai điện thoại thật vào cùng phòng, thấy nhau trên máy chiếu, chờ host. Reload giữ đúng danh tính. Người ở phòng khác không thấy sự kiện. |
| 3 · Quiz trực tiếp, 4–5 ngày | Máy trạng thái, đồng hồ, chấm thử lại/combo/timeout, thống kê, snapshot và khôi phục. | Chơi xuyên 15 câu. Kiểm tra trường hợp sát hạn, gửi lặp, host bấm hai lần, rớt mạng và khởi động lại server giữa câu. |
| 4 · Hạng và trình diễn, 3–4 ngày | Top 5, đồng hạng, biến động cá nhân, chuyển chặng, badge, hiệu ứng và audio. | Bộ kết quả cố định cho ra đúng hạng trước/sau. Khi mute hoặc giảm chuyển động vẫn hiểu kết quả và theo được tiến trình. |
| 5 · Ba minigame và kết quả, 7–10 ngày | Xây vòng ghép cặp và tình huống, duyệt nội dung, hiệu chỉnh quỹ đạo tre, xác nhận từng đốt, timeout, top cuối, chứng nhận và xuất CSV. | Chấm cùng quỹ đạo trên màn 60/120 Hz, tối đa 600 điểm kỹ thuật và 100 điểm thi đấu, reload không nhân đôi. CSV và chứng nhận khớp bảng cuối. |
| 6 · Chạy thử và phát hành, 3–5 ngày | Dựng staging có HTTPS, kiểm thử tải, chạy một lớp thử, sửa lỗi, triển khai production và diễn tập phục hồi. | Host tự điều khiển được toàn buổi. Quét QR từ Wi-Fi và 4G, kết thúc, tải báo cáo và mở lại lịch sử thành công. |

## 8. Kịch bản kiểm tra trước buổi dạy

- **Độ trễ.** Mô phỏng 1 phòng × 50, sau đó 1 × 250 và 10 × 50 người, dồn lượt gửi vào 2 giây cuối. Mục tiêu thử nghiệm p95 xác nhận dưới 500 ms trên mạng thử đã đo, cập nhật màn chiếu dưới 1 giây, tổng số kết quả bằng số người dự thi. Ghi riêng độ trễ mạng và xử lý server khi vượt ngưỡng.
- **Công bằng.** Kiểm thử bảng điểm bằng đồng hồ giả lập tại lúc mở, giữa thời lượng câu và đúng hạn đóng. Quy ước nhận tại hoặc sau deadline là hết hạn. Kiểm tra sai rồi đúng, hết giờ khi đang 0 điểm, đồng hạng, người rớt mạng và sáu lần thả tre.
- **Sự cố lớp học.** Tắt Wi-Fi điện thoại rồi vào lại, refresh máy chiếu, đóng/mở tab host, restart dịch vụ sau khi ghi điểm nhưng trước khi broadcast. Cả ba giao diện phải trở về cùng vòng và cùng kết quả đã ghi.
- **Khả dụng.** Safari iPhone và Chrome Android màn nhỏ, tiếng Việt dài, QR đọc được từ hàng cuối, nút đáp án thao tác bằng một tay, màn chiếu 16:9, chứng nhận tên có dấu, CSV mở đúng UTF-8.
- **Vận hành.** Staging và production có cơ sở dữ liệu riêng. Chạy migration và nạp phiên bản nội dung trước khi mở phòng. Theo dõi số socket/phòng, lỗi lệnh, độ trễ ack và lần khôi phục. Sao lưu DB và thử phục hồi. Khi cập nhật phiên bản, chờ phòng đang chơi kết thúc hoặc thông báo lịch bảo trì cho host.

## 9. Bàn điều khiển phiên và kết thúc tức thì

Quy trình tham khảo từ Kahoot! gồm mở sảnh có PIN/QR/link, host chủ động bắt đầu, khóa lượt vào và xem báo cáo sau trận. Kahoot! cũng cho host chuyển thẳng đến bục trao giải khi cần kết thúc sớm. Với HCM202, đưa thao tác này lên thanh điều khiển cố định vì giảng viên thường phải kết thúc đúng giờ. [Hướng dẫn host của Kahoot!](https://support.kahoot.com/hc/en-us/articles/360039422694-How-to-host-a-live-kahoot) · [Thiết lập và kết thúc trận](https://support.kahoot.com/hc/en-us/articles/115016055107-Live-game-settings)

**Thanh trạng thái mẫu:** Phiên 24:16 · Đã chơi 20:05 · 50 đã tham gia · 48 online · Chặng 3/5 · Câu 8/15 · 43/50 đã hoàn tất. Ngay bên cạnh là nút “Kết thúc game”. Máy chiếu chỉ hiện thông tin phục vụ lớp. Host bấm vào số online để xem danh sách người vừa mất kết nối.

| Chỉ số | Quy tắc tính |
|---|---|
| Thời gian phiên | Từ lúc tạo phòng đến hiện tại hoặc ended_at. Thời gian chơi tính riêng từ started_at. Lưu mốc server, render đồng hồ tại máy, reload không reset. |
| Đã tham gia | Đếm MSSV duy nhất đã vào thành công. Mở thêm tab, reconnect hoặc dùng lại phiên không tăng số. Ghi riêng số bị loại trước khi bắt đầu và số dự thi thực tế. |
| Online | Đếm sinh viên còn ít nhất một kết nối hợp lệ. Đề xuất heartbeat 10 giây, chuyển offline sau 30 giây mất tín hiệu. Host, máy chiếu và tab trùng không tăng số. |
| Tiến độ | Mẫu số là danh sách dự thi đã chốt. Tử số là số đã hoàn tất vòng. Trong vòng tre hiển thị thêm số đốt đã xác nhận. |

**Khi host bấm kết thúc.** Hộp xác nhận hiển thị phạm vi tính điểm cụ thể, ví dụ “Đã chốt 7/15 câu. Câu 8 đang chơi sẽ được bỏ cho cả lớp”. Khi xác nhận, server tuần tự hóa lệnh với thao tác đóng vòng, ghi ended_at, lý do và ID vòng cuối đã chốt, khóa nhận bài, chụp kết quả và phát game.finished. Quiz hoặc minigame đang mở bị loại nguyên vòng cho toàn lớp, kể cả người đã nộp. Điểm hiện trong vòng là tạm tính cho đến khi vòng đóng. Nếu vòng vừa kịp chốt trước lệnh kết thúc thì tính cho tất cả. Bấm hai lần hoặc host tải lại vẫn nhận cùng báo cáo. Điện thoại chuyển tới kết quả cá nhân, máy chiếu lên podium, admin mở tổng kết ngay, không cần đi qua các câu còn lại.

**Báo cáo cuối.** Hiện giờ bắt đầu/kết thúc, thời gian chơi, số đã vào/dự thi, số vòng đã chốt, phân bố đúng/sai/hết giờ từng câu, điểm quiz và từng minigame, thứ hạng cuối. CSV riêng của host có MSSV và họ tên. Nếu kết thúc tại sảnh hoặc trước vòng đầu tiên, chỉ xuất danh sách tham gia và thời gian phiên, bỏ trao hạng. Nghiệm thu bằng cách kết thúc ở sảnh, giữa quiz, giữa minigame, ngay sau chốt điểm và trong lúc một điện thoại offline.

## 10. Kịch bản tranh top cho một tiết học

Dự kiến 20–30 phút gồm sảnh 3 phút, năm chặng mỗi chặng 2–3 phút kể cả giảng giải, ba minigame và tổng kết. Sau mỗi câu, điện thoại báo hạng cá nhân, số bậc vừa tăng và khoảng cách đến vị trí điểm cao hơn gần nhất. Sau mỗi chặng máy chiếu mới dành trọn màn hình cho top 5 và người tiến nhiều bậc nhất. Host có thể bỏ qua hoạt ảnh để dành thời gian chữa một câu có nhiều người sai.

| Mốc | Người chơi làm gì | Cách tính và trình chiếu |
|---|---|---|
| Sau chặng 1 · Ghép nhịp đoàn kết, 30 giây | Chạm lần lượt một nguyên tắc và một tình huống tương ứng, ghép bốn cặp rồi nộp một lần. Ví dụ ghép “Tôn trọng quyền tự quyết” với “Để mỗi dân tộc lựa chọn con đường phát triển”. Cho sửa trước khi nộp. | Mỗi cặp đúng +25, tối đa 100. Khi hết giờ chấm bản nháp đã đồng bộ. Máy chiếu lần lượt nối các cặp đúng, host giải thích cặp dễ nhầm nhất. |
| Sau chặng 3 · Bàn tròn sứ giả, 35 giây | Đọc một tình huống hợp tác quốc tế. Chọn phương án hành động rồi chọn lý do cho quyết định, ví dụ khi hai bên bất đồng cách triển khai dự án. Nộp đồng thời cả hai lựa chọn. | Hành động phù hợp +60, lý giải đúng cho hành động đúng +40. Khóa đáp án và rubric cùng phiên bản nội dung. Máy chiếu mở biểu quyết của lớp rồi công bố cách xử lý. |
| Sau chặng 5 · Trồng tre hòa bình, 60 giây | Thả sáu đốt theo cơ chế ở mục 4. Ai hoàn thành sớm thấy cây của mình và tiến độ cả rừng tre của lớp. | Tối đa 100 điểm thi đấu. Máy chiếu hiển thị số cây hoàn tất, giữ kín hạng cuối đến khi đóng vòng rồi mở bục từ hạng ba lên hạng nhất. |

**Cân bằng điểm.** Quiz tối đa 1.770 điểm cho 15 câu đúng ngay lập tức (100 + 110 + 13 × 120). Ba minigame tối đa 300 điểm, khoảng 14,5% tổng điểm tối đa. Khoảng cách 40 điểm trước chung kết vẫn có thể đảo chiều, trong khi lợi thế trên 100 điểm được bảo toàn ở vòng tre. Điện thoại hiển thị điểm kỹ thuật và điểm quy đổi riêng. Thành tích “Chuỗi đúng dài nhất”, “Bứt phá nhiều bậc nhất” và “Tre thẳng nhất” được vinh danh riêng, không cộng điểm lần hai.

**Hợp đồng minigame.** Mỗi vòng có type, rulesVersion, opensAt, deadline và trạng thái. Client gửi saveDraft hoặc submit với roundId, commandId và số thứ tự bản nháp. Server từ chối bản cũ, phục hồi bản đã xác nhận khi nối lại, tự chấm bản nháp cuối lúc hết giờ (mục bỏ trống được 0). Vòng tre lưu từng đốt. Bài kiểm thử dùng cùng dữ liệu đầu vào để kiểm tra chấm tay, chấm tự động, nộp trùng và kết thúc sớm. Mỗi vòng mới cần giảng viên duyệt nội dung, đáp án, lời giải và thời gian đọc trước khi phát hành.

## 11. Dư tải real-time và điều kiện mở rộng

- **Bản chạy lớp.** Một game server và PostgreSQL. Mỗi phòng xử lý lệnh theo thứ tự, server gửi mốc thời gian khi chuyển pha, điện thoại tự vẽ đồng hồ và tre. Số lượt hoàn tất gửi theo lô. Một lượt chọn chỉ phản hồi riêng cho người gửi và cập nhật bộ đếm chung, bảng hạng chỉ phát khi chốt vòng.
- **Các nấc nghiệm thu.** Chạy trọn buổi ở 50 người, tiếp tục với 250 người cùng phòng để thử phát đồng loạt, rồi 10 phòng × 50 người để thử cô lập phòng. Mỗi nấc gồm dồn đáp án sát hạn, 20% thiết bị reconnect trong 5 giây, host kết thúc giữa vòng. Đo p95 ack dưới 500 ms, màn chiếu cập nhật dưới 1 giây và toàn bộ thiết bị online nhận kết quả cuối trong 2 giây trên mạng thử. Đối chiếu DB để phát hiện mất lượt đã xác nhận hoặc cộng điểm hai lần. Ghi cấu hình máy, CPU, RAM và thời gian chờ DB cùng kết quả.
- **Nếu một instance không đạt.** Đo riêng thời gian giao dịch và hàng đợi trước khi tăng số máy. Khi cần scale ngang, tách socket gateway khỏi worker điều phối, gán mỗi phòng một worker chủ quản bằng lease có số thế hệ, kiểm tra thế hệ khi ghi DB. Dùng Redis adapter cho broadcast qua nhiều gateway và bộ nhớ presence có TTL. Gateway chuyển lệnh đến worker của đúng phòng. Khi worker chết, worker mới đọc snapshot và deadline từ PostgreSQL. Cấu hình session affinity nếu cho phép long polling. Nghiệm thu lại cả ba nấc tải và tắt một worker giữa vòng. Mốc 250/500 là mục tiêu benchmark, chưa phải công suất đã xác minh.

Các thông tin còn cần khi lên lịch triển khai là ngày chạy thử, ngân sách hosting, thời gian giữ báo cáo và nhu cầu tự sửa câu hỏi của giảng viên. Phạm vi mặc định dùng bộ HCM202 có phiên bản và chỉ host sở hữu phòng được tải danh sách MSSV.
