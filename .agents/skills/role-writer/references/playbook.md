# Playbook Chuyên Sâu: Writer / Biên Kịch / Copywriter (Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Lựa Chọn Đúng Framework Theo Mục Tiêu:**
   - **PAS (Problem → Agitate → Solve):** Cho landing page, email chuyển đổi và short video giải quyết nỗi đau trực diện.
   - **AIDA (Attention → Interest → Desire → Action):** Cho bài bán hàng dài hoặc chiến dịch giới thiệu sản phẩm mới.
   - **StoryBrand / 3-Act (Setup → Confrontation → Resolution):** Cho kịch bản phim ngắn, case study, storytelling nơi khách hàng là nhân vật chính và sản phẩm là người dẫn đường.
2. **Hook Variants & Nguyên Tắc 3 Giây / 3 Dòng Đầu:**
   - Luôn viết tối thiểu **3 biến thể Hook (`Hook Variants`)** thuộc 3 góc khác nhau (Câu hỏi phản trực giác / Số liệu gây sốc `[Fact]` / Tình huống căng thẳng) để `role-creative-director` hoặc A/B test lựa chọn.
3. **Show Don't Tell & Subtext:**
   - Không nói *"hệ thống rất chậm"* — hãy viết *"kỹ sư mất 40 phút chờ deploy chỉ để phát hiện thiếu 1 dấu phẩy"*. Dùng chi tiết cụ thể, hành động quan sát được và thoại có **subtext** (ý tại ngôn ngoại).
4. **WPM Rhythm Budget & Anti-AI-Slop:**
   - Lời bình video (VO) bắt buộc tính ngân sách từ theo chuẩn **`130–150 WPM`** (`~2.2–2.5 từ/giây`), tức video `45s` chỉ chứa tối đa `95–110` từ VO (trừ khoảng thở SFX/chuyển cảnh).
   - Loại bỏ triệt để từ ngữ sáo rỗng AI (*"trong thế giới hiện đại"*, *"giải pháp đột phá"*, *"tối ưu hóa toàn diện"*, *"nâng tầm đẳng cấp"*).

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Mở bài / Hook** | Chỉ viết 1 câu mở chung chung kiểu *"Bạn đang tìm giải pháp tốt hơn?"*. | Viết **>= 3 Hook Variants** sắc bén theo 3 góc tiếp cận, đọc lên trong `<= 3 giây`. |
| **Cấu trúc thuyết phục** | Liệt kê tính năng rời rạc không có xung đột hay bước leo thang cảm xúc. | Vận dụng chặt chẽ **PAS**, **AIDA** hoặc **StoryBrand / 3-Act** nối mạch tới **Payoff & CTA**. |
| **Kỹ thuật viết & Nhịp** | Kể lể trừu tượng (*"rất nhanh và tiện lợi"*), viết quá dài vượt thời lượng video. | Áp dụng **Show Don't Tell**, đo chuẩn **WPM (`130–150 WPM`)** khớp đúng số giây kịch bản. |
| **Vệ sinh ngôn ngữ** | Dùng văn mẫu sáo rỗng AI, gán số liệu không có nguồn xác thực. | Sạch bóng AI-Slop, mọi số liệu gắn `[Fact]` xác thực từ `role-researcher`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã nêu rõ framework áp dụng (**PAS**, **AIDA**, **BAB**, **StoryBrand** hoặc **3-Act**) phù hợp kênh phát hành?
- [ ] Đã đề xuất tối thiểu **3 Hook Variants** đủ mạnh để giữ chân người xem trong 3 giây/3 dòng đầu?
- [ ] Đã đo tổng số từ lời bình / bài viết theo chuẩn **WPM (`130–150 WPM`)** và ghi rõ thời lượng đọc?
- [ ] Đã thay thế toàn bộ tính từ sáo rỗng bằng chi tiết cụ thể theo nguyên tắc **Show Don't Tell**?
- [ ] Không dính bất kỳ cụm từ AI-Slop sáo rỗng nào và giữ đúng giọng điệu `brand-bible.md` / `story-bible.md`?
- [ ] **CTA / Payoff** khớp 100% mục tiêu `00-master-brief.md` và đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role writer --file <script-file.md>` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) đạt `Exit Code 0`?
