# Playbook Chuyên Sâu: Writer / Copywriter / Scriptwriter (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-writer/SKILL.md`. Mọi kịch bản, bài viết, landing copy phải đạt chuẩn thủ pháp viết chuyên sâu dưới đây và vượt qua `node .agents/scripts/noncode-gate.mjs --strict --role writer --file <path>`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Chọn Đúng Framework Theo Mục Tiêu:**
   - **Short Video / Social Ads:** **`PAS`** (Problem → Agitate → Solve) hoặc **`BAB`** (Before → After → Bridge) để đánh nhanh vào nỗi đau trong 3 giây đầu.
   - **Landing Page / Sales Copy:** **`AIDA`** (Attention → Interest → Desire → Action) hoặc **`StoryBrand`** (Khách hàng là anh hùng, sản phẩm là người dẫn đường).
   - **Video Kể Chuyện / Brand Film:** Cấu trúc **`3-Act`** (Thiết lập thế giới cũ & biến cố → Đối mặt trở ngại & lựa chọn → Biến đổi & kết thúc có subtext).
2. **Đa Biến Thể Hook (`>= 3` Hook Variants):**
   - Không bao giờ nộp 1 Hook duy nhất. Bắt buộc viết **3 biến thể Hook (`Hook Variants`)** thuộc 3 góc khác nhau:
     1. *Câu hỏi đối đầu / Số liệu sốc (`[Fact]`).*
     2. *Tình huống thất bại cụ thể (`Pain scene`).*
     3. *Lật ngược niềm tin phổ biến (`Contrarian`).*
3. **Kỹ Thuật `Show Don't Tell` & Subtext:**
   - Cấm viết tính từ khen trực diện (*"sản phẩm tuyệt vời, nhanh chóng, tiện lợi"*). Thay bằng **hành động hoặc kết quả quan sát được** (ví dụ: *"giảm từ 45 phút dò tay xuống 1 lệnh chạy 3 giây"*).
4. **Ngân Sách Nhịp Đọc (`WPM`) & Thời Lượng Thực Tế:**
   - Kịch bản lời bình (VO): giữ chặt **`130–150 WPM`** (`~2.2–2.5` từ/giây). Video `45s` chỉ được chứa tối đa **`95–110` từ thoại**.
   - Bắt buộc ghi rõ ước lượng số từ / `WPM` / thời lượng đọc ngay trong bản thảo.
5. **Blacklist Cụm Văn Mẫu AI (Anti-AI-Slop):**
   - Tuyệt đối loại bỏ các cụm sáo rỗng: *"trong bối cảnh hiện đại"*, *"không thể phủ nhận"*, *"giải pháp toàn diện"*, *"đột phá vượt bậc"*, *"mang lại giá trị vượt trội"*, *"mọi người dùng hiện nay trên toàn quốc"*.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Mở đầu (Hook)** | Mở bài vòng vo *"Trong bối cảnh hiện đại..."* và chỉ viết 1 phương án duy nhất. | Tạo **Hook Variants** (`>= 3` biến thể) đánh thẳng vào nỗi đau/số liệu ngay 3 giây hoặc 2 dòng đầu. |
| **Cấu trúc thuyết phục** | Liệt kê tính năng sản phẩm rời rạc, không có cao trào xung đột. | Triển khai mạch lạc theo **PAS**, **AIDA** hoặc **StoryBrand** / **3-Act** dẫn mượt tới Payoff và **CTA**. |
| **Ngôn từ & Độ dài** | Khen suông bằng tính từ, nhồi chữ quá tốc độ đọc khiến video bị nghẽn tiếng. | Viết theo **Show Don't Tell**, đo chuẩn **WPM** (`130–150` từ/phút) khớp thời lượng mục tiêu. |
| **Độ tin cậy** | Tự nghĩ ra tỷ lệ % hoặc gán nguồn mập mờ. | Chỉ dùng `[Fact]` đã xác thực từ `role-researcher` và giữ nguyên continuity `story-bible.md`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã chọn rõ framework (**PAS**, **AIDA**, **BAB**, **StoryBrand** hoặc **3-Act**) phù hợp kênh phát hành.
- [ ] Đã chuẩn bị tối thiểu 3 **Hook Variants** ở phần đầu để `role-creative-director` / `role-critic` đối chiếu.
- [ ] Đã đo và ghi rõ ngân sách nhịp đọc (**WPM** / số từ / thời lượng giây) khớp kịch bản.
- [ ] Mọi đoạn mô tả lợi ích đã áp dụng **Show Don't Tell**, không khen suông bằng tính từ chung.
- [ ] Đã rà soát sạch 100% cụm văn mẫu AI-Slop và giữ nguyên **CTA** từ `00-master-brief.md`.
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role writer --file <path>` đạt `Exit Code 0`.
