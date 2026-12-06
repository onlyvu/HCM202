# Phiếu duyệt nội dung học thuật và Rubric chấm điểm · HCM202 (v2 · Nội lực × Ngoại lực)

Tài liệu này tổng hợp toàn bộ nội dung học thuật, đáp án và rubric chấm điểm của phiên bản phát hành trực tiếp `hcm202-v2` (giữ nguyên `hcm202-v1` làm baseline lịch sử từ prototype gốc trong `idea/`).

## 1. Ngân hàng 15 câu hỏi Quiz (`apps/server/content/hcm202-v2.json`)

- **Cấu trúc:** 5 chặng × 3 câu = **15 câu** gồm **11 câu tình huống mới** (*Round 1: Câu 1–6* & *Round 2: Câu 1–5*, giữ nguyên văn câu hỏi, 4 phương án A–D và đáp án đúng gốc) kết hợp **4 câu nền tảng cốt lõi** về tư tưởng Hồ Chí Minh về đoàn kết quốc tế.
- **Thời lượng mặc định khi tạo phòng (`/admin`):** `25 giây/câu` (quản trị viên tùy chỉnh linh hoạt `5–120 giây`).
- **Luật tính điểm Quiz (đã cân bằng công bằng, chống kéo về 0đ):**
  - Đúng: `50 + round(50 × thời_gian_còn_lại / thời_lượng_câu)` + `min(20, 10 × (combo_mới − 1))`.
  - Sai: **`−10 điểm`**; hết giờ không nộp: **`−15 điểm`**; `combo` đặt về `0`.
  - **Bảo vệ điểm Minigame:** điểm trừ Quiz chỉ trừ trong phạm vi `quizScore` hiện có (`quizScore >= 0` luôn đúng), không ăn vào điểm các vòng Minigame.
  - Tổng tối đa phần Quiz: `100 + 110 + 13 × 120 = 1.770` điểm.

### Danh mục 15 câu theo 5 chặng

1. **Chặng 1 · Việt Nam — Khởi nguồn đoàn kết**
   - Câu 1 *(Nền tảng)*: Vai trò chủ yếu của đoàn kết quốc tế đối với cách mạng Việt Nam → **B** (*Tranh thủ sự đồng tình, ủng hộ và kết hợp sức mạnh dân tộc với sức mạnh thời đại*).
   - Câu 2 *(Mới — Round 1 Câu 1)*: Dự án nhận hỗ trợ quốc tế nhưng kết quả thấp vì thiếu nhân lực và năng lực quản lý trong nước → **C** (*Tăng năng lực trong nước để tiếp nhận và phát huy nguồn lực bên ngoài*).
   - Câu 3 *(Mới — Round 1 Câu 3)*: Quan điểm “muốn độc lập thì không nên nhận bất kỳ nguồn lực nào từ bên ngoài” sai ở đâu → **A** (*Đồng nhất độc lập, tự chủ với biệt lập*).
2. **Chặng 2 · Châu Á – Châu Phi — Tự chủ trong hợp tác**
   - Câu 4 *(Nền tảng)*: Lực lượng là đối tượng quan trọng trong tư tưởng đoàn kết quốc tế của Hồ Chí Minh → **B** (*Các dân tộc bị áp bức và nhân dân lao động trên thế giới*).
   - Câu 5 *(Mới — Round 1 Câu 6)*: Nhận viện trợ quốc tế và để đối tác quyết định toàn bộ phương hướng phát triển → **C** (*Không bảo đảm tính độc lập, tự chủ*).
   - Câu 6 *(Mới — Round 2 Câu 4)*: Nhận nguồn lực quốc tế nhưng không muốn để nguồn lực đó thay thế năng lực bên trong → **B** (*Tự chủ trong hợp tác quốc tế*).
3. **Chặng 3 · Châu Âu — Đàm phán & Lợi ích chung**
   - Câu 7 *(Nền tảng)*: Ngoài phong trào giải phóng dân tộc, Hồ Chí Minh chủ trương đoàn kết với lực lượng nào → **B** (*Các lực lượng hòa bình, dân chủ và tiến bộ trên thế giới*).
   - Câu 8 *(Mới — Round 1 Câu 2)*: Đàm phán kiên trì bảo vệ lợi ích của mình đồng thời tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác → **B** (*Kết hợp độc lập, tự chủ với hợp tác có nguyên tắc*).
   - Câu 9 *(Mới — Round 1 Câu 4)*: Hợp tác khu vực vừa theo đuổi lợi ích phát triển của mình vừa xây dựng môi trường hòa bình, ổn định, hợp tác chung → **B** (*Kết hợp lợi ích quốc gia với lợi ích chung*).
4. **Chặng 4 · Châu Mỹ — Phát huy sức mạnh thời đại**
   - Câu 10 *(Mới — Round 1 Câu 5)*: Nội lực mạnh nhưng không tham gia hợp tác quốc tế trong các vấn đề một nước không thể tự giải quyết → **B** (*Chưa phát huy sức mạnh thời đại*).
   - Câu 11 *(Mới — Round 2 Câu 2)*: Đối mặt vấn đề xuyên biên giới, nguồn lực trong nước chưa đủ, nhiều đối tác có lợi ích khác nhau → **C** (*Xác định lợi ích chung để hợp tác, tranh thủ ngoại lực, đồng thời phát huy nội lực và giữ độc lập, tự chủ*).
   - Câu 12 *(Mới — Round 2 Câu 3)*: Vấn đề có thể giải quyết bằng nội lực nhưng hợp tác quốc tế giúp nâng cao hiệu quả và mở rộng nguồn lực → **C** (*Chủ động hợp tác nhưng vẫn giữ vai trò chủ động của nội lực*).
5. **Chặng 5 · Toàn thế giới — Nội lực × Ngoại lực**
   - Câu 13 *(Nền tảng)*: Nguyên tắc quan trọng trong đoàn kết quốc tế theo tư tưởng Hồ Chí Minh → **A** (*Có lý, có tình; tôn trọng độc lập, chủ quyền và lợi ích chính đáng*).
   - Câu 14 *(Mới — Round 2 Câu 5)*: Hợp tác với nhiều nước nhưng chọn lọc vấn đề phù hợp lợi ích, mục tiêu của mình và tôn trọng lợi ích chính đáng của đối tác → **A** (*Hợp tác quốc tế trên cơ sở độc lập, tự chủ*).
   - Câu 15 *(Mới — Round 2 Câu 1)*: Chuỗi logic của chính sách vừa huy động nguồn lực quốc tế vừa đầu tư con người, công nghệ và quản lý trong nước → **C** (*Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước*).

## 2. Minigame 1 (Sau Chặng 1 · 45 giây) — Ghép nhịp Nội lực × Ngoại lực (`pairs`)

- **Cơ chế:** Ghép 4 tình huống thực tiễn (trích từ bộ câu hỏi mới) ở cột trái với 4 đáp án nhận định gốc tương ứng ở cột phải; tự lưu bản nháp khi nối và hỗ trợ Host chốt sớm.
- **Rubric (`+25 điểm/cặp đúng`, tối đa `100 điểm`):**
  1. `P1` (*Dự án nhận hỗ trợ quốc tế nhưng hiệu quả thấp vì thiếu nhân lực và năng lực quản lý trong nước*) ↔ `S2` (*Tăng năng lực trong nước để tiếp nhận và phát huy nguồn lực bên ngoài.*)
  2. `P2` (*Quan điểm sai lầm: “Muốn độc lập thì không nên nhận bất kỳ nguồn lực nào từ bên ngoài”*) ↔ `S4` (*Đồng nhất độc lập, tự chủ với biệt lập.*)
  3. `P3` (*Nhận nguồn lực quốc tế nhưng không để nguồn lực đó thay thế năng lực bên trong*) ↔ `S1` (*Tự chủ trong hợp tác quốc tế.*)
  4. `P4` (*Chính sách vừa huy động nguồn lực quốc tế, vừa đầu tư con người, công nghệ và quản lý trong nước*) ↔ `S3` (*Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước.*)

## 3. Minigame 2 (Sau Chặng 2 · 105 giây) — Chuyến bay Hòa bình · Truy tìm gián điệp (`flight`)

- **Cơ chế 3 bước:** (1) Ghép từ thành thông điệp Nội lực × Ngoại lực (`U1–U4`) mở Mật báo #1; (2) Trả lời câu hỏi tình huống (`FQ1–FQ4`, trích nguyên văn từ bộ câu hỏi mới) mở Mật báo #2; (3) Soi khoang tàu bay 2–2 và chốt đúng 2 gián điệp.
- **Rubric 4 bậc công bằng:**
  - Bắt đúng **2/2 gián điệp**: **`+100 điểm`** (`flight_clear`).
  - Bắt đúng **1/2 gián điệp** (đã mở đủ 2 mật báo): **`+40 điểm`** (`flight_partial`).
  - Đã giải mã mật báo nhưng hết giờ trước khi chốt 2 ghế: **`+20 điểm`** (2 mật báo) hoặc **`+10 điểm`** (1 mật báo).
  - Tố sai cả 2 người vô tội hoặc không tham gia: nhiễu động cố định **`−10%` tổng điểm hiện có (tối đa `−100 điểm`)**.

## 4. Minigame 3 (Sau Chặng 3 · 45 giây) — Bàn tròn sứ giả (`council`)

- **Tình huống:** Trích từ *Round 2 Câu 2* — vấn đề xuyên biên giới, nguồn lực trong nước chưa đủ, nhiều đối tác có lợi ích khác nhau.
- **Rubric (tối đa `100 điểm`):**
  - Chọn đúng Hành động `A2` (*Xác định lợi ích chung để hợp tác, tranh thủ ngoại lực, đồng thời phát huy nội lực và giữ độc lập, tự chủ*): **`+60 điểm`**.
  - Chọn đúng cả Hành động `A2` và Lý do `R3` (*Kết hợp sức mạnh dân tộc với sức mạnh thời đại: lấy lợi ích chung làm cơ sở hợp tác, bồi đắp nội lực và kiên định độc lập, tự chủ*): **`+100 điểm`**.
  - Chọn sai hoặc bỏ trống Hành động: **`0 điểm`**.

## 5. Minigame 4 (Sau Chặng 5 · 60 giây) — Trồng tre hòa bình (`bamboo`)

- **Cơ chế:** Thả 6 đốt tre theo lịch chuyển động thời gian thực của server trên khung `360×480`, tâm `cx = 180`.
- **Rubric:** Mỗi đốt tối đa `100` điểm kỹ thuật (6 đốt = `600` điểm kỹ thuật); quy đổi 1 lần khi chốt vòng thành `round(tổng_kỹ_thuật / 6)` (tối đa **`+100 điểm`** khi `BAMBOO_RANKED=1`, hoặc chế độ luyện tập kiểm tra độ trễ khi `BAMBOO_RANKED=0`).

## 6. Tổng hợp cân bằng điểm toàn trận (`hcm202-v2`)

- Tối đa Quiz (15 câu): **`1.770` điểm**
- Tối đa 4 Minigame: **`400` điểm** (`100 + 100 + 100 + 100`)
- **Tổng điểm tối đa toàn trận:** **`2.170` điểm** (mặc định `BAMBOO_RANKED=1`) hoặc **`2.070` điểm** (khi `BAMBOO_RANKED=0`).
