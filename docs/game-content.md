# Danh mục toàn bộ nội dung trò chơi & 4 Minigame · HCM202 (`hcm202-v2`)

Tài liệu này liệt kê **đầy đủ, nguyên văn 100%** toàn bộ nội dung học thuật đang chạy trong trò chơi **Hành trình kết nối năm châu (`hcm202-v2 · Nội lực × Ngoại lực`)**, gồm:
- Toàn bộ **15 câu hỏi Quiz** qua 5 chặng bản đồ năm châu (đề bài, 4 phương án A–D, đáp án đúng và lời giải thích).
- Toàn bộ nội dung **4 Minigame tương tác 2D**: **Ghép nhịp Nội lực × Ngoại lực**, **Chuyến bay Hòa bình · Truy tìm gián điệp**, **Bàn tròn sứ giả** và **Trồng tre hòa bình** (kèm hướng dẫn 3 bước trước giờ bấm giờ).
- Nội dung **Ôn tập nhanh tại Sảnh chờ**, **Luật cộng/trừ điểm cân bằng** và **Hệ thống âm thanh kịch tính trên máy chiếu**.

> **Nguồn dữ liệu gốc phía máy chủ:** [`apps/server/content/hcm202-v2.json`](../apps/server/content/hcm202-v2.json) và [`apps/server/content/hcm202-minigames-v2.json`](../apps/server/content/hcm202-minigames-v2.json).  
> **Bản baseline lịch sử:** [`apps/server/content/hcm202-v1.json`](../apps/server/content/hcm202-v1.json) và [`idea/Hành trình kết nối năm châu.html`](../idea/H%C3%A0nh%20tr%C3%ACnh%20k%E1%BA%BFt%20n%E1%BB%91i%20n%C4%83m%20ch%C3%A2u.html) được giữ nguyên vẹn không thay đổi.

---

## Phần I · Cấu trúc 19 vòng thi đấu & Luật tính điểm

| Thứ tự | Vòng / Giai đoạn | Thời lượng mặc định | Điểm tối đa | Ghi chú |
|---|---|---|---|---|
| Sảnh chờ | Đăng nhập PIN/QR · Quảng trường Sứ giả 2D | Không giới hạn | — | Thả tín hiệu Bồ câu / Đèn lồng, đọc Ôn tập nhanh |
| Vòng 1–3 | **Chặng 1 · Việt Nam** (Câu 1–3) | `25s` / câu *(chỉnh 5–120s)* | `330đ` | Hoàn tất chặng nhận Huy hiệu #1 |
| Hướng dẫn → Vòng 4 | **Minigame 1 · Ghép nhịp Nội lực × Ngoại lực** | `45s` | `+100đ` | Có trang Hướng dẫn 3 bước trước khi chạy đồng hồ |
| Vòng 5–7 | **Chặng 2 · Châu Á – Châu Phi** (Câu 4–6) | `25s` / câu | `360đ` | Hoàn tất chặng nhận Huy hiệu #2 |
| Hướng dẫn → Vòng 8 | **Minigame 2 · Chuyến bay Hòa bình** | `105s` | `+100đ` | 3 bước: Ghép câu → Hỏi đáp → Soi khoang 2–2 |
| Vòng 9–11 | **Chặng 3 · Châu Âu** (Câu 7–9) | `25s` / câu | `360đ` | Hoàn tất chặng nhận Huy hiệu #3 |
| Hướng dẫn → Vòng 12 | **Minigame 3 · Bàn tròn sứ giả** | `45s` | `+100đ` | Chọn Hành động (+60đ) + Lý giải (+40đ) |
| Vòng 13–15 | **Chặng 4 · Châu Mỹ** (Câu 10–12) | `25s` / câu | `360đ` | Hoàn tất chặng nhận Huy hiệu #4 |
| Vòng 16–18 | **Chặng 5 · Toàn thế giới** (Câu 13–15) | `25s` / câu | `360đ` | Hoàn tất chặng nhận Huy hiệu #5 |
| Hướng dẫn → Vòng 19 | **Minigame 4 · Trồng tre hòa bình** | `60s` | `+100đ` | 6 đốt tre (tối đa 600đ KT → quy đổi 100đ) |
| Chung cuộc | **Bục vinh danh · Chứng nhận PNG · CSV** | — | **`2.170đ`** | 3 danh hiệu đặc biệt + phương trình tổng điểm |

### Luật cộng/trừ điểm & Xếp hạng
- **Quiz (15 câu, tối đa `1.770đ`):**
  - Đúng: `50 + round(50 × thời_gian_còn_lại / thời_lượng_câu)` + thưởng chuỗi Combo `min(20, 10 × (combo_mới − 1))`.
  - Trả lời sai: **`−10 điểm`** (`combo = 0`).
  - Hết giờ không nộp: **`−15 điểm`** (`combo = 0`).
  - **Bảo vệ điểm Minigame & không âm Quiz:** điểm trừ Quiz chỉ áp dụng trong phạm vi `quizScore` hiện có (`quizScore >= 0` luôn đảm bảo), không bao giờ trừ lẹm sang điểm các vòng Minigame.
- **Minigame (4 vòng, tối đa `400đ`):**
  - Ghép nhịp: `+25đ/cặp đúng` (tối đa `+100đ`), tự lưu bản nháp khi nối.
  - Chuyến bay Hòa bình: đúng `2/2` gián điệp **`+100đ`**; đúng `1/2` gián điệp **`+40đ`**; giải mã mật báo nhưng hết giờ trước khi chốt 2 ghế **`+20đ` (2 mật báo) / `+10đ` (1 mật báo)**; tố sai cả 2 người vô tội hoặc không giải mã mật báo nào bị nhiễu động cố định **`−10%` tổng điểm hiện có (tối đa `−100đ`)**.
  - Bàn tròn sứ giả: đúng Hành động **`+60đ`**, đúng thêm Lý giải **`+40đ`** (tổng `+100đ`); sai Hành động `0đ`.
  - Trồng tre hòa bình: 6 đốt tre (tối đa `600` điểm kỹ thuật), quy đổi 1 lần `round(tổng_kỹ_thuật / 6)` (tối đa `+100đ` khi `BAMBOO_RANKED=1`, hoặc luyện tập kiểm tra độ trễ khi `BAMBOO_RANKED=0`).
- **Xếp hạng & Danh hiệu:** hạng kiểu thi đấu `1, 2, 2, 4`; đồng điểm ưu tiên người vào sớm hơn khi hiển thị; 3 danh hiệu đặc biệt cuối buổi (*Chuỗi đúng dài nhất*, *Bứt phá nhiều bậc nhất*, *Tre thẳng nhất lớp*) vinh danh riêng, không cộng trùng điểm.

---

## Phần II · Toàn bộ 15 câu hỏi Quiz theo 5 chặng (`hcm202-v2.json`)

### Chặng 1 · Việt Nam — Khởi nguồn đoàn kết
*Mô tả chặng: Khám phá nền tảng Nội lực × Ngoại lực và tư tưởng độc lập, tự chủ trong đoàn kết quốc tế của Hồ Chí Minh.*

#### Câu 1 *(Nền tảng)*
**Đề bài:** Theo tư tưởng Hồ Chí Minh, đoàn kết quốc tế có vai trò chủ yếu nào đối với cách mạng Việt Nam?
- **A.** Thay thế hoàn toàn sức mạnh dân tộc
- **B. ✅ Tranh thủ sự đồng tình, ủng hộ và kết hợp sức mạnh dân tộc với sức mạnh thời đại**
- **C.** Chỉ phục vụ hoạt động ngoại giao
- **D.** Làm giảm tính độc lập, tự chủ
- **Giải thích:** Đoàn kết quốc tế nhằm kết hợp sức mạnh dân tộc với sức mạnh thời đại, tạo thêm nguồn lực tổng hợp cho sự nghiệp cách mạng và phát triển Việt Nam.

#### Câu 2 *(Câu tình huống mới · Round 1 — Câu 1)*
**Đề bài:** Việt Nam nhận được hỗ trợ quốc tế để triển khai một dự án, nhưng kết quả thấp vì thiếu nhân lực và năng lực quản lý trong nước. Nếu áp dụng đúng tư tưởng độc lập, tự chủ, ưu tiên nào hợp lý nhất?
- **A.** Tìm thêm nguồn viện trợ quốc tế
- **B.** Giảm hợp tác quốc tế để tránh phụ thuộc
- **C. ✅ Tăng năng lực trong nước để tiếp nhận và phát huy nguồn lực bên ngoài**
- **D.** Chuyển quyền triển khai cho đối tác quốc tế
- **Giải thích:** Nội lực là nhân tố quyết định: phải nâng cao nhân lực và năng lực quản lý trong nước thì mới tiếp nhận, làm chủ và phát huy hiệu quả nguồn lực quốc tế.

#### Câu 3 *(Câu tình huống mới · Round 1 — Câu 3)*
**Đề bài:** Một quốc gia cho rằng “muốn độc lập thì không nên nhận bất kỳ nguồn lực nào từ bên ngoài”. Theo nội dung bài học, điểm sai nằm ở đâu?
- **A. ✅ Đồng nhất độc lập, tự chủ với biệt lập**
- **B.** Đồng nhất ngoại lực với sức mạnh thời đại
- **C.** Cho rằng lợi ích quốc tế quan trọng hơn lợi ích dân tộc
- **D.** Cho rằng nội lực không có vai trò
- **Giải thích:** Độc lập, tự chủ trong tư tưởng Hồ Chí Minh là tự mình làm chủ đường lối và quyết sách phát triển, hoàn toàn không phải đóng cửa hay biệt lập khỏi hợp tác quốc tế.

---

### Chặng 2 · Châu Á – Châu Phi — Tự chủ trong hợp tác
*Mô tả chặng: Gắn kết các dân tộc bị áp bức và rèn bản lĩnh giữ vững độc lập, tự chủ khi tiếp nhận nguồn lực bên ngoài.*

#### Câu 4 *(Nền tảng)*
**Đề bài:** Lực lượng nào là đối tượng quan trọng trong tư tưởng đoàn kết quốc tế của Hồ Chí Minh?
- **A.** Chỉ các chính phủ lớn
- **B. ✅ Các dân tộc bị áp bức và nhân dân lao động trên thế giới**
- **C.** Chỉ giới doanh nhân
- **D.** Chỉ các nước có cùng thể chế
- **Giải thích:** Hồ Chí Minh coi trọng đoàn kết với các dân tộc bị áp bức, giai cấp công nhân và nhân dân lao động trên toàn thế giới vì mục tiêu độc lập, tự do.

#### Câu 5 *(Câu tình huống mới · Round 1 — Câu 6)*
**Đề bài:** Một quốc gia nhận viện trợ quốc tế và để đối tác quyết định toàn bộ phương hướng phát triển của mình. So với nguyên tắc trong bài, vấn đề quan trọng nhất là:
- **A.** Chưa thực hiện “có tình”
- **B.** Chưa thống nhất mục tiêu và lợi ích
- **C. ✅ Không bảo đảm tính độc lập, tự chủ**
- **D.** Chưa phát huy sức mạnh thời đại
- **Giải thích:** Tranh thủ ngoại lực nhưng để bên ngoài quyết định phương hướng phát triển sẽ đánh mất quyền tự quyết và vi phạm nguyên tắc cốt lõi là giữ vững độc lập, tự chủ.

#### Câu 6 *(Câu tình huống mới · Round 2 — Câu 4)*
**Đề bài:** Một quốc gia có thể nhận nguồn lực quốc tế nhưng không muốn để nguồn lực đó thay thế năng lực bên trong. Đây là cách hiểu đúng nhất về:
- **A.** Hội nhập quốc tế
- **B. ✅ Tự chủ trong hợp tác quốc tế**
- **C.** Có tình trong quan hệ quốc tế
- **D.** Thống nhất mục tiêu và lợi ích
- **Giải thích:** Tự chủ trong hợp tác quốc tế nghĩa là chủ động đón nhận nguồn lực bên ngoài để bồi đắp, nâng cao nội lực chứ không để ngoại lực thay thế năng lực tự thân.

---

### Chặng 3 · Châu Âu — Đàm phán & Lợi ích chung
*Mô tả chặng: Kết hợp bảo vệ lợi ích quốc gia với hợp tác có nguyên tắc, tôn trọng bình đẳng và xây dựng lợi ích chung.*

#### Câu 7 *(Nền tảng)*
**Đề bài:** Ngoài phong trào giải phóng dân tộc, Hồ Chí Minh chủ trương đoàn kết với lực lượng nào?
- **A.** Chỉ các lực lượng quân sự
- **B. ✅ Các lực lượng hòa bình, dân chủ và tiến bộ trên thế giới**
- **C.** Chỉ các tổ chức kinh tế
- **D.** Chỉ những người cùng quốc tịch
- **Giải thích:** Hồ Chí Minh mở rộng mặt trận đoàn kết tới mọi lực lượng yêu chuộng hòa bình, dân chủ, công lý và tiến bộ xã hội trên thế giới.

#### Câu 8 *(Câu tình huống mới · Round 1 — Câu 2)*
**Đề bài:** Trong một cuộc đàm phán, Việt Nam kiên trì bảo vệ lợi ích của mình nhưng vẫn tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác. Cách tiếp cận này thể hiện rõ nhất:
- **A.** Chỉ ưu tiên lợi ích dân tộc
- **B. ✅ Kết hợp độc lập, tự chủ với hợp tác có nguyên tắc**
- **C.** Đặt nghĩa vụ quốc tế lên trên lợi ích quốc gia
- **D.** Phụ thuộc vào sự đồng thuận của đối tác
- **Giải thích:** Kiên định bảo vệ lợi ích dân tộc song hành với tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác chính là kết hợp độc lập, tự chủ với hợp tác có nguyên tắc.

#### Câu 9 *(Câu tình huống mới · Round 1 — Câu 4)*
**Đề bài:** Trong hợp tác khu vực, Việt Nam vừa theo đuổi lợi ích phát triển của mình vừa tham gia xây dựng môi trường hòa bình, ổn định và hợp tác chung. Đây là ví dụ rõ nhất cho:
- **A.** Tách lợi ích quốc gia khỏi lợi ích khu vực
- **B. ✅ Kết hợp lợi ích quốc gia với lợi ích chung**
- **C.** Hy sinh lợi ích quốc gia vì lợi ích quốc tế
- **D.** Chỉ dựa vào sức mạnh thời đại
- **Giải thích:** Đoàn kết bền vững đòi hỏi gắn kết hài hòa lợi ích phát triển của quốc gia với lợi ích hòa bình, ổn định và thịnh vượng chung của khu vực và quốc tế.

---

### Chặng 4 · Châu Mỹ — Phát huy sức mạnh thời đại
*Mô tả chặng: Vận dụng tư duy hợp tác đa phương trước các thách thức xuyên biên giới mà vẫn giữ vai trò chủ động của nội lực.*

#### Câu 10 *(Câu tình huống mới · Round 1 — Câu 5)*
**Đề bài:** Một quốc gia có nội lực mạnh nhưng không tham gia hợp tác quốc tế trong các vấn đề mà một nước không thể tự giải quyết. Theo logic của bài học, hạn chế lớn nhất là:
- **A.** Chưa phát huy sức mạnh dân tộc
- **B. ✅ Chưa phát huy sức mạnh thời đại**
- **C.** Chưa bảo đảm độc lập, tự chủ
- **D.** Chưa xác định được lợi ích quốc gia
- **Giải thích:** Trước các thách thức vượt quá khả năng đơn lẻ của một nước, việc đứng ngoài hợp tác quốc tế khiến quốc gia bỏ lỡ việc kết hợp và phát huy sức mạnh thời đại.

#### Câu 11 *(Câu tình huống mới · Round 2 — Câu 2)*
**Đề bài:** Một quốc gia đang đối mặt với một vấn đề xuyên biên giới. Quốc gia này có nguồn lực trong nước nhưng chưa đủ, đồng thời có thể nhận hỗ trợ từ nhiều nước. Tuy nhiên, các đối tác có lợi ích khác nhau. Chọn phương án nào phù hợp nhất?
- **A.** Chỉ dựa vào nội lực để tránh phụ thuộc, dù vấn đề vượt quá khả năng của một quốc gia
- **B.** Nhận mọi nguồn lực quốc tế và ưu tiên yêu cầu của các đối tác để duy trì đoàn kết
- **C. ✅ Xác định lợi ích chung để hợp tác, tranh thủ ngoại lực, đồng thời phát huy nội lực và giữ độc lập, tự chủ**
- **D.** Chọn đối tác có lợi ích giống mình nhất và hạn chế hợp tác với các bên còn lại
- **Giải thích:** Khi hợp tác đa phương với các đối tác có lợi ích khác nhau, cần tìm mẫu số lợi ích chung để tranh thủ ngoại lực, đồng thời giữ vững độc lập, tự chủ và vai trò quyết định của nội lực.

#### Câu 12 *(Câu tình huống mới · Round 2 — Câu 3)*
**Đề bài:** Giả sử một vấn đề có thể được giải quyết bằng nội lực trong nước, nhưng hợp tác quốc tế có thể giúp nâng cao hiệu quả và mở rộng nguồn lực. Theo tư tưởng trong bài, lựa chọn nào phù hợp hơn?
- **A.** Không hợp tác vì đã có đủ nội lực
- **B.** Phụ thuộc hoàn toàn vào đối tác để đạt hiệu quả cao nhất
- **C. ✅ Chủ động hợp tác nhưng vẫn giữ vai trò chủ động của nội lực**
- **D.** Chuyển toàn bộ trách nhiệm cho cộng đồng quốc tế
- **Giải thích:** Dù có nội lực, chủ động mở rộng hợp tác quốc tế trên nền tảng giữ vững vai trò chủ đạo của nội lực sẽ giúp nhân lên hiệu quả và nguồn lực phát triển.

---

### Chặng 5 · Toàn thế giới — Nội lực × Ngoại lực
*Mô tả chặng: Tổng hợp chuỗi logic phát triển đất nước: đoàn kết quốc tế, tranh thủ ngoại lực và tăng cường nội lực tự chủ.*

#### Câu 13 *(Nền tảng)*
**Đề bài:** Nguyên tắc quan trọng trong đoàn kết quốc tế theo tư tưởng Hồ Chí Minh là gì?
- **A. ✅ Có lý, có tình; tôn trọng độc lập, chủ quyền và lợi ích chính đáng**
- **B.** Chỉ quan tâm lợi ích một phía
- **C.** Không cần giữ vững lập trường
- **D.** Đoàn kết bằng mọi giá
- **Giải thích:** Đoàn kết quốc tế theo Hồ Chí Minh luôn dựa trên nguyên tắc có lý, có tình, tôn trọng độc lập, chủ quyền và lợi ích chính đáng của nhau.

#### Câu 14 *(Câu tình huống mới · Round 2 — Câu 5)*
**Đề bài:** Một quốc gia muốn hợp tác với nhiều nước nhưng chỉ lựa chọn những vấn đề phù hợp với lợi ích và mục tiêu của mình, đồng thời tôn trọng lợi ích chính đáng của đối tác. Điều này gần nhất với:
- **A. ✅ Hợp tác quốc tế trên cơ sở độc lập, tự chủ**
- **B.** Biệt lập để bảo vệ lợi ích quốc gia
- **C.** Phụ thuộc vào lợi ích chung
- **D.** Đặt ngoại lực lên trên nội lực
- **Giải thích:** Chủ động lựa chọn lĩnh vực hợp tác phù hợp mục tiêu quốc gia đồng thời tôn trọng lợi ích chính đáng của các đối tác là biểu hiện chuẩn xác của hợp tác quốc tế trên cơ sở độc lập, tự chủ.

#### Câu 15 *(Câu tình huống mới · Round 2 — Câu 1)*
**Đề bài:** Một chính sách vừa huy động nguồn lực quốc tế, vừa đầu tư phát triển con người, công nghệ và năng lực quản lý trong nước. Nếu phải mô tả bằng chuỗi logic của bài học, chuỗi nào phù hợp nhất?
- **A.** Ngoại lực → thay thế nội lực → phát triển
- **B.** Nội lực → từ chối ngoại lực → tự chủ
- **C. ✅ Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước**
- **D.** Ngoại lực → phụ thuộc quốc tế → tăng trưởng
- **Giải thích:** Chuỗi logic cốt lõi của bài học: mở rộng đoàn kết quốc tế để tranh thủ ngoại lực, qua đó bồi đắp và tăng cường nội lực nhằm thực hiện thắng lợi mục tiêu phát triển đất nước.

---

## Phần III · Toàn bộ nội dung chi tiết 4 Minigame (`hcm202-minigames-v2.json`)

### Minigame 1 (Sau Chặng 1 · 45 giây) · Ghép nhịp Nội lực × Ngoại lực (`pairs`)

- **Hướng dẫn chơi:** Ghép 4 tình huống thực tiễn (cột trái) với 4 đáp án nhận định tương ứng (cột phải) theo tư tưởng độc lập, tự chủ và đoàn kết quốc tế, sau đó bấm Nộp bài.
- **Cách chấm điểm:** `+25 điểm` cho mỗi cặp đúng (tối đa **`+100 điểm`**). Bản nháp được lưu tự động theo từng lần nối; khi hết giờ hoặc Host bấm **Chốt vòng minigame**, hệ thống vẫn chấm đủ các cặp đã ghép.

#### Danh sách Cột trái (Tình huống thực tiễn)
- **`P1`:** Dự án nhận hỗ trợ quốc tế nhưng hiệu quả thấp vì thiếu nhân lực và năng lực quản lý trong nước
- **`P2`:** Quan điểm sai lầm: “Muốn độc lập thì không nên nhận bất kỳ nguồn lực nào từ bên ngoài”
- **`P3`:** Nhận nguồn lực quốc tế nhưng không để nguồn lực đó thay thế năng lực bên trong
- **`P4`:** Chính sách vừa huy động nguồn lực quốc tế, vừa đầu tư con người, công nghệ và quản lý trong nước

#### Danh sách Cột phải (Đáp án nhận định)
- **`S1`:** Tự chủ trong hợp tác quốc tế.
- **`S2`:** Tăng năng lực trong nước để tiếp nhận và phát huy nguồn lực bên ngoài.
- **`S3`:** Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước.
- **`S4`:** Đồng nhất độc lập, tự chủ với biệt lập.

#### Bảng đáp án ghép đúng & Giải thích
| Cặp đúng | Tình huống (Trái) | Đáp án gốc (Phải) | Lời giải thích |
|---|---|---|---|
| **`P1` ↔ `S2`** | Dự án nhận hỗ trợ quốc tế nhưng hiệu quả thấp vì thiếu nhân lực và năng lực quản lý trong nước | Tăng năng lực trong nước để tiếp nhận và phát huy nguồn lực bên ngoài. | Khi nội lực yếu, ưu tiên hàng đầu theo tư tưởng độc lập, tự chủ là tăng năng lực nhân sự và quản lý trong nước để tiếp nhận, làm chủ và phát huy hiệu quả nguồn lực bên ngoài. |
| **`P2` ↔ `S4`** | Quan điểm sai lầm: “Muốn độc lập thì không nên nhận bất kỳ nguồn lực nào từ bên ngoài” | Đồng nhất độc lập, tự chủ với biệt lập. | Từ chối mọi nguồn lực từ bên ngoài là sai lầm vì đồng nhất độc lập, tự chủ với thái độ đóng cửa, biệt lập. |
| **`P3` ↔ `S1`** | Nhận nguồn lực quốc tế nhưng không để nguồn lực đó thay thế năng lực bên trong | Tự chủ trong hợp tác quốc tế. | Tiếp nhận nguồn lực quốc tế để bồi đắp chứ không để thay thế năng lực bên trong chính là biểu hiện chuẩn xác của tự chủ trong hợp tác quốc tế. |
| **`P4` ↔ `S3`** | Chính sách vừa huy động nguồn lực quốc tế, vừa đầu tư con người, công nghệ và quản lý trong nước | Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước. | Chính sách kết hợp nguồn lực quốc tế với đầu tư con người, công nghệ và quản lý thể hiện trọn vẹn chuỗi logic: Đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước. |

- **Lưu ý cốt lõi (`highlightNote`):** *Lưu ý cốt lõi Nội lực × Ngoại lực: Độc lập, tự chủ không phải là biệt lập; ngoại lực chỉ phát huy tối đa hiệu quả khi giúp bồi đắp và tăng cường năng lực tự thân trong nước.*

---

### Minigame 2 (Sau Chặng 2 · 105 giây) · Chuyến bay Hòa bình · Truy tìm gián điệp (`flight`)

- **Bối cảnh & Hướng dẫn:** Trên chuyến bay thực hiện sứ mệnh hòa bình quốc tế có tối thiểu 5 hành khách (lấy trực tiếp từ sinh viên trong lớp; nếu lớp ít hơn 5 người, hệ thống tự động bù hành khách NPC trung tính; hỗ trợ tới 50 hành khách với 50 bộ thuộc tính duy nhất không trùng lặp). Trong số đó có **2 gián điệp**. Sinh viên giải mã lần lượt 2 mật báo để thu thập manh mối và chỉ điểm đúng 2 gián điệp trên sơ đồ khoang máy bay cắt dọc 2–2 trước khi hạ cánh.
- **Tập thuộc tính hành khách trên khoang tàu bay:**
  - **4 Khoang ngồi (`cabinZones`):** `Khoang Đầu`, `Khoang Cánh Trước`, `Khoang Cánh Sau`, `Khoang Đuôi`.
  - **12 Hành lý mang theo (`luggageItems`):** `Cặp da nâu`, `Ống quyển bản đồ`, `Vali bạc`, `Túi vải chàm`, `Hộp đàn gỗ`, `Sổ tay bìa đỏ`, `Ống nhòm đồng`, `Túi bưu phẩm xanh`, `Hộp trà sen`, `Máy ảnh phim`, `Cặp tài liệu kem`, `Ba lô lữ hành`.
  - **12 Tuyến bay quốc tế (`routes`):** `Hà Nội – New Delhi`, `Hà Nội – Cairo`, `Hà Nội – Algiers`, `Hà Nội – Paris`, `Hà Nội – Geneva`, `Hà Nội – Havana`, `Hà Nội – Colombo`, `Hà Nội – Jakarta`, `Hà Nội – Stockholm`, `Hà Nội – Mexico City`, `Hà Nội – Vienna`, `Hà Nội – Tokyo`.
  - **5 Hành khách NPC bổ sung (`npcPassengers`):** `Sứ giả Minh Châu`, `Đại biểu Hải Đăng`, `Quan sát viên Thanh Tùng`, `Điều phối viên Mai Khôi`, `Phiên dịch viên Quốc Trung`.

#### Bước 1 · Thử thách Ghép câu mở Mật báo #1 (`unscramblePool`)
Mỗi vòng máy chủ chọn ngẫu nhiên 1 câu thông điệp dưới đây, xáo trộn các thẻ từ để người chơi xếp lại đúng thứ tự:
1. **`U1`:** `[Đoàn kết quốc tế]` · `[tranh thủ ngoại lực,]` · `[tăng cường nội lực,]` · `[thực hiện mục tiêu]` · `[phát triển đất nước]`  
   → *"Đoàn kết quốc tế tranh thủ ngoại lực, tăng cường nội lực, thực hiện mục tiêu phát triển đất nước"*
2. **`U2`:** `[Kết hợp chặt chẽ]` · `[độc lập, tự chủ]` · `[với hợp tác]` · `[quốc tế bình đẳng]` · `[và có nguyên tắc]`  
   → *"Kết hợp chặt chẽ độc lập, tự chủ với hợp tác quốc tế bình đẳng và có nguyên tắc"*
3. **`U3`:** `[Tăng năng lực]` · `[trong nước để]` · `[tiếp nhận hiệu quả]` · `[và phát huy]` · `[nguồn lực bên ngoài]`  
   → *"Tăng năng lực trong nước để tiếp nhận hiệu quả và phát huy nguồn lực bên ngoài"*
4. **`U4`:** `[Chủ động hợp tác]` · `[trên cơ sở]` · `[lợi ích chung]` · `[nhưng giữ vững]` · `[vai trò nội lực]`  
   → *"Chủ động hợp tác trên cơ sở lợi ích chung nhưng giữ vững vai trò nội lực"*

#### Bước 2 · Thử thách Hỏi đáp mở Mật báo #2 (`quizPool`)
Mỗi vòng máy chủ chọn ngẫu nhiên 1 trong 4 câu hỏi tình huống sau (nguyên văn từ bộ câu hỏi mới):

1. **`FQ1`:** Trong một cuộc đàm phán, Việt Nam kiên trì bảo vệ lợi ích của mình nhưng vẫn tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác. Cách tiếp cận này thể hiện rõ nhất:
   - A. Chỉ ưu tiên lợi ích dân tộc
   - **B. ✅ Kết hợp độc lập, tự chủ với hợp tác có nguyên tắc**
   - C. Đặt nghĩa vụ quốc tế lên trên lợi ích quốc gia
   - D. Phụ thuộc vào sự đồng thuận của đối tác
   - *Giải thích:* Bảo vệ vững chắc lợi ích quốc gia đồng thời tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác là sự kết hợp chuẩn mực giữa độc lập, tự chủ và hợp tác có nguyên tắc.
2. **`FQ2`:** Một quốc gia có nội lực mạnh nhưng không tham gia hợp tác quốc tế trong các vấn đề mà một nước không thể tự giải quyết. Theo logic của bài học, hạn chế lớn nhất là:
   - A. Chưa phát huy sức mạnh dân tộc
   - **B. ✅ Chưa phát huy sức mạnh thời đại**
   - C. Chưa bảo đảm độc lập, tự chủ
   - D. Chưa xác định được lợi ích quốc gia
   - *Giải thích:* Các vấn đề toàn cầu vượt quá năng lực đơn lẻ của một quốc gia đòi hỏi hợp tác quốc tế để tranh thủ và phát huy sức mạnh thời đại.
3. **`FQ3`:** Giả sử một vấn đề có thể được giải quyết bằng nội lực trong nước, nhưng hợp tác quốc tế có thể giúp nâng cao hiệu quả và mở rộng nguồn lực. Theo tư tưởng trong bài, lựa chọn nào phù hợp hơn?
   - A. Không hợp tác vì đã có đủ nội lực
   - B. Phụ thuộc hoàn toàn vào đối tác để đạt hiệu quả cao nhất
   - **C. ✅ Chủ động hợp tác nhưng vẫn giữ vai trò chủ động của nội lực**
   - D. Chuyển toàn bộ trách nhiệm cho cộng đồng quốc tế
   - *Giải thích:* Chủ động mở rộng hợp tác quốc tế trong khi vẫn giữ vững vai trò làm chủ của nội lực sẽ giúp nhân lên nguồn lực và hiệu quả giải quyết vấn đề.
4. **`FQ4`:** Một quốc gia muốn hợp tác với nhiều nước nhưng chỉ lựa chọn những vấn đề phù hợp với lợi ích và mục tiêu của mình, đồng thời tôn trọng lợi ích chính đáng của đối tác. Điều này gần nhất với:
   - **A. ✅ Hợp tác quốc tế trên cơ sở độc lập, tự chủ**
   - B. Biệt lập để bảo vệ lợi ích quốc gia
   - C. Phụ thuộc vào lợi ích chung
   - D. Đặt ngoại lực lên trên nội lực
   - *Giải thích:* Chủ động chọn lọc lĩnh vực hợp tác theo mục tiêu quốc gia đi đôi với tôn trọng lợi ích chính đáng của bạn bè là nền tảng của hợp tác quốc tế trên cơ sở độc lập, tự chủ.

#### Bước 3 · Soi khoang tàu bay 2–2 & Chấm điểm 4 bậc
- **Mẫu manh mối sinh tự động duy nhất cho từng gián điệp:**
  - *Manh mối #1:* `Gián điệp thứ nhất ngồi tại <Khoang>, mang theo "<Hành lý>" và bay tuyến <Tuyến bay>.`
  - *Manh mối #2:* `Gián điệp thứ hai ngồi tại <Khoang>, mang theo "<Hành lý>" và bay tuyến <Tuyến bay>.`
  - Nút **Soi khoang** trên từng thẻ mật báo kích hoạt radar làm sáng đúng ghế hành khách khớp manh mối trên sơ đồ 2–2.
- **Bảng điểm 4 bậc:**
  - Bắt đúng **2/2 gián điệp** (đã mở đủ 2 mật báo): **`+100 điểm`** (`Hoàn thành sứ mệnh!`).
  - Bắt đúng **1/2 gián điệp** (đã mở đủ 2 mật báo): **`+40 điểm`** (`Điều tra tích cực!`).
  - Đã giải mã mật báo nhưng hết giờ trước khi chốt 2 ghế: **`+20 điểm`** (đã mở 2 mật báo) hoặc **`+10 điểm`** (đã mở 1 mật báo).
  - Tố sai cả **2/2 người vô tội** hoặc không giải mã mật báo nào: máy bay gặp nhiễu động, trừ cố định **`−10%` tổng điểm hiện có (tối đa `−100 điểm`)**.

---

### Minigame 3 (Sau Chặng 3 · 45 giây) · Bàn tròn sứ giả (`council`)

- **Tình huống Hội nghị (`scenario`):**
  > Một quốc gia đang đối mặt với một vấn đề xuyên biên giới. Quốc gia này có nguồn lực trong nước nhưng chưa đủ, đồng thời có thể nhận hỗ trợ từ nhiều nước. Tuy nhiên, các đối tác có lợi ích khác nhau. Trong vai Sứ giả Hòa bình, bạn chọn phương án hành động nào và lý giải dựa trên nguyên tắc nào?
- **Bước 1 · Chọn Hành động của Sứ giả (`+60 điểm`):**
  - **`A1`:** Chỉ dựa vào nội lực để tránh phụ thuộc, dù vấn đề vượt quá khả năng của một quốc gia.
  - **`A2` ✅ *(Đúng · +60đ)*:** Xác định lợi ích chung để hợp tác, tranh thủ ngoại lực, đồng thời phát huy nội lực và giữ độc lập, tự chủ.
  - **`A3`:** Nhận mọi nguồn lực quốc tế và ưu tiên yêu cầu của các đối tác để duy trì đoàn kết.
  - **`A4`:** Chọn đối tác có lợi ích giống mình nhất và hạn chế hợp tác với các bên còn lại.
- **Bước 2 · Chọn Lý giải nguyên tắc (`+40 điểm` khi đi kèm Hành động `A2` = `+100 điểm`):**
  - **`R1`:** Vì trong quan hệ quốc tế, cứ nhận hỗ trợ bên ngoài là đồng nghĩa với đánh mất quyền tự quyết.
  - **`R2`:** Vì để giữ hòa khí đa phương cần nhượng bộ mọi yêu cầu của đối tác, đặt ngoại lực lên trên nội lực.
  - **`R3` ✅ *(Đúng · +40đ)*:** Vì tư tưởng Hồ Chí Minh kết hợp sức mạnh dân tộc với sức mạnh thời đại: lấy lợi ích chung làm cơ sở hợp tác, bồi đắp nội lực và kiên định độc lập, tự chủ.
  - **`R4`:** Vì hợp tác quốc tế chỉ nên giới hạn với những bên trùng khớp hoàn toàn mọi lợi ích.
- **Lời giải tổng kết (`explanation`):**
  > Trước vấn đề xuyên biên giới với nhiều đối tác khác lợi ích, không biệt lập đóng cửa (A1), không lệ thuộc vô nguyên tắc (A3) và không co hẹp đối tác (A4), mà cần xác định lợi ích chung để hợp tác, tranh thủ ngoại lực, đồng thời phát huy nội lực và giữ vững độc lập, tự chủ (A2 + R3).

---

### Minigame 4 (Sau Chặng 5 · 60 giây) · Trồng tre hòa bình (`bamboo`)

- **Hướng dẫn chơi:** Bấm vào khung tre, nút **Thả đốt tre** hoặc phím **Space** để xếp 6 đốt tre thẳng hàng với gốc (tâm `180px`). Tối đa `600` điểm kỹ thuật, quy đổi 1 lần thành tối đa `100` điểm thi đấu.
- **Thông số vật lý đồng bộ máy chủ (`BAMBOO_CONSTANTS`):**
  - Khung tọa độ logic: `360 × 480 px`, tâm chuẩn `cx = 180 px`, biên trượt ngang `[45, 315] px`, số đốt: `6` đốt, thời gian hồi chiêu giữa hai lần thả: `320 ms`.
  - Chấm điểm từng đốt dựa trên độ lệch `d = |x − 180|`:
    - Nếu `d ≤ 4 px`: **`100` điểm kỹ thuật** (*Hoàn hảo!*).
    - Nếu `4 < d < 55 px`: `max(0, round(100 × (1 − d / 55)))` điểm kỹ thuật.
    - Nếu `d ≥ 55 px`: `0` điểm kỹ thuật.
  - Quy đổi thi đấu 1 lần khi chốt vòng: `điểm_thi_đấu = round(tổng_kỹ_thuật / 6)` (tối đa **`+100 điểm`** khi `BAMBOO_RANKED=1`; chế độ luyện tập khi `BAMBOO_RANKED=0`).
  - Mỗi cây tre hoàn tất 6 đốt mọc trực tiếp trên cánh rừng tre 2D của màn chiếu; người đạt điểm kỹ thuật cao nhất nhận danh hiệu đặc biệt **Tre thẳng nhất lớp**.

---

## Phần IV · Nội dung Ôn tập nhanh tại Sảnh chờ & Âm thanh Sân khấu

### 6 luận điểm Ôn tập nhanh: Nội lực × Ngoại lực (trên điện thoại sinh viên)
1. **Vai trò:** kết hợp sức mạnh dân tộc với sức mạnh thời đại; mở rộng hợp tác quốc tế để bồi đắp và nâng cao nội lực trong nước.
2. **Độc lập, tự chủ ≠ biệt lập:** chủ động lựa chọn lĩnh vực hợp tác phù hợp mục tiêu quốc gia, không đóng cửa nhưng cũng không lệ thuộc đối tác.
3. **Tự chủ trong hợp tác:** nhận nguồn lực bên ngoài để tăng cường nhân lực, công nghệ và năng lực quản lý, không để ngoại lực thay thế nội lực.
4. **Hợp tác có nguyên tắc:** kiên trì bảo vệ lợi ích dân tộc đi đôi với tôn trọng chủ quyền, bình đẳng và lợi ích chính đáng của đối tác.
5. **Lợi ích chung & đa phương:** tìm mẫu số lợi ích chung để cùng giải quyết các vấn đề xuyên biên giới và xây dựng môi trường hòa bình.
6. **Chuỗi tư duy cốt lõi:** đoàn kết quốc tế → tranh thủ ngoại lực → tăng cường nội lực → thực hiện mục tiêu đất nước.

### Hệ thống Âm thanh Kịch tính trên Màn chiếu (`ProjectorScreen`)
- **Nhạc nền kịch tính theo ngữ cảnh:** tự động chuyển sắc thái theo pha thi đấu (sảnh chờ, câu hỏi, hướng dẫn minigame, chuyến bay radar, trồng tre, bục vinh danh), kèm nút bật/tắt **Nhạc kịch tính** trực tiếp trên thanh sân khấu.
- **3 nút kích hoạt trực tiếp cho MC / Giảng viên:** **Trống dồn** (hồi hộp trước khi mở đáp án / bục giải), **Còi hiệu lệnh** (bắt đầu vòng mới), **Kèn vinh danh** (chúc mừng Top 3 & danh hiệu).
- **Cảnh báo đếm ngược tự động:** nhịp tích-tắc 5 giây cuối và nhịp gấp 3 giây cuối trước tiếng còi hết giờ.
