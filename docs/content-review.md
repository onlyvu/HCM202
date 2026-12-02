# Phiếu duyệt nội dung học thuật và Rubric chấm điểm · HCM202 (v1)

Tài liệu này tổng hợp toàn bộ nội dung học thuật, đáp án và rubric chấm điểm của phiên bản `hcm202-v1` để giảng viên / người phụ trách nội dung rà soát trước giờ lên lớp theo mục 5 và mục 10 của [PLAN.md](../PLAN.md).

## 1. Ngân hàng 15 câu hỏi Quiz (5 chặng × 3 câu)

- Nguồn: trích nguyên văn 100% từ prototype gốc [Hành trình kết nối năm châu.html](../idea/H%C3%A0nh%20tr%C3%ACnh%20k%E1%BA%BFt%20n%E1%BB%91i%20n%C4%83m%20ch%C3%A2u.html) vào `apps/server/content/hcm202-v1.json`.
- Thời lượng mặc định: `15 giây/câu` (giảng viên có thể chỉnh khi tạo phòng).
- Luật điểm:
  - Trả lời đúng ngay lần đầu: `50 + round(50 × thời_gian_còn_lại / thời_lượng_câu)` + `min(20, 10 × (combo_mới − 1))`.
  - Chọn sai: khóa phương án vừa chọn, `combo = 0`, cho phép thử lại trong thời hạn còn lại.
  - Trả lời đúng sau khi thử lại: `+30` điểm (không cộng thưởng combo, `combo` đặt lại bằng `1` cho câu kế tiếp).
  - Hết giờ chưa chọn được đáp án đúng: `−30` điểm, tổng điểm tích lũy không âm (sàn `0`), `combo = 0`.
  - Điểm tối đa toàn phần Quiz: `100 + 110 + 13 × 120 = 1.770` điểm.

## 2. Minigame 1 (Sau Chặng 1 · 30 giây) — Ghép nhịp đoàn kết (`pairs`)

- **Cơ chế:** Ghép 4 nguyên tắc (cột trái) với 4 tình huống vận dụng (cột phải), cho phép tháo/sửa trước khi bấm Nộp bài; tự chấm bản nháp đồng bộ mới nhất khi hết giờ.
- **Rubric (`+25 điểm/cặp đúng`, tối đa `100 điểm`):**
  1. `P1` (*Tôn trọng quyền tự quyết của các dân tộc*) ↔ `S2` (*Để mỗi dân tộc tự lựa chọn con đường phát triển phù hợp, không can thiệp hay áp đặt mô hình từ bên ngoài.*)
  2. `P2` (*Kết hợp sức mạnh dân tộc với sức mạnh thời đại*) ↔ `S4` (*Phát huy cao độ nội lực tự lực, tự cường đồng thời tranh thủ sự đồng tình, ủng hộ và nguồn lực hợp tác quốc tế.*)
  3. `P3` (*Đoàn kết trên cơ sở có lý, có tình*) ↔ `S1` (*Giữ vững nguyên tắc độc lập, chủ quyền nhưng ứng xử chân thành, thủy chung và tôn trọng lợi ích chính đáng của bạn bè.*)
  4. `P4` (*Mở rộng mặt trận nhân dân tiến bộ thế giới*) ↔ `S3` (*Gắn kết các dân tộc bị áp bức với giai cấp công nhân và các lực lượng yêu chuộng hòa bình, dân chủ trên toàn cầu.*)

## 3. Minigame 2 (Sau Chặng 3 · 35 giây) — Bàn tròn sứ giả (`council`)

- **Tình huống:** Hai đoàn đại biểu trong dự án hợp tác thanh niên đa quốc gia về khí hậu và y tế cộng đồng bất đồng cách triển khai do khác biệt điều kiện kinh tế – văn hóa.
- **Rubric (tối đa `100 điểm`):**
  - Chọn đúng Hành động `A2` (*Chủ động đối thoại bình đẳng, tôn trọng khác biệt điều kiện mỗi nước và cùng điều chỉnh phương án hài hòa lợi ích chung*): **`+60 điểm`**.
  - Chọn đúng cả Hành động `A2` và Lý do `R3` (*Vì tinh thần đoàn kết quốc tế Hồ Chí Minh đề cao đối thoại, tôn trọng độc lập tự chủ, có lý có tình và tìm điểm tương đồng vì mục tiêu chung*): **`+60 + 40 = 100 điểm`**.
  - Chọn sai hoặc bỏ trống Hành động (`A1`, `A3`, `A4`, `null`): **`0 điểm`** (không cộng điểm lý do nếu hành động sai nguyên tắc).

## 4. Minigame 3 (Sau Chặng 5 · 60 giây) — Trồng tre hòa bình (`bamboo`)

- **Cơ chế:** Thả 6 đốt tre theo lịch chuyển động thời gian thực của server trên hệ tọa độ gốc `360×480`, tâm `cx = 180`.
- **Rubric:**
  - Mỗi đốt `d = |x − 180|`: nếu `d ≤ 4` nhận `100` điểm kỹ thuật; ngược lại `max(0, round(100 × (1 − d / 55)))`.
  - Tổng tối đa `600` điểm kỹ thuật cho 6 đốt.
  - Quy đổi **một lần duy nhất** khi chốt vòng: `điểm_thi_đấu = round(tổng_điểm_kỹ_thuật / 6)` (tối đa `100 điểm`).

## 5. Tổng hợp cân bằng điểm toàn trận

- Tối đa Quiz: `1.770` điểm (~85,5%)
- Tối đa 3 Minigame: `300` điểm (`100 + 100 + 100`, ~14,5%)
- **Tổng điểm tối đa toàn trận:** **`2.070` điểm**
- Các danh hiệu vinh danh cuối buổi (*Chuỗi đúng dài nhất*, *Bứt phá nhiều bậc nhất*, *Tre thẳng nhất*) chỉ hiển thị vinh danh, không cộng trùng điểm.
