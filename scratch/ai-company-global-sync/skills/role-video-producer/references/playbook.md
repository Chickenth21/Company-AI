# Playbook Chuyên Sâu: Video Producer (Sản Xuất & Dựng Phim — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Retention Curve Engineering (Kỹ thuật Giữ chân Người xem):**
   - **00:00–00:03 (Hook Zone):** Bắt buộc mở bằng xung đột thị giác (`ECU`/`CU` chuyển động mạnh + text hook) để chặn hành vi lướt bỏ.
   - **Pattern Interrupt mỗi 3–5 giây:** Thay đổi góc máy, chèn B-roll, zoom/punch-in, đồ họa lower-third hoặc hiệu ứng âm thanh (SFX) để làm mới chú ý, tránh một shot tĩnh kéo dài quá 5 giây.
2. **Visual Grammar & Nhịp Cắt Dựng:**
   - Chỉ rõ từng cỡ cảnh: **`ECU`** (đặc tả), **`CU`** (cận), **`MS`** (trung), **`WS`** (toàn), **`POV`**, tuân thủ quy tắc trục **`180-deg`**.
   - Dùng **`J-cut`** (âm thanh cảnh sau vào trước hình 0.5–1s) và **`L-cut`** (âm thanh cảnh trước gối sang hình cảnh sau) để chuyển cảnh mượt, giữ nhịp trung bình `2–3 giây/shot` cho short video.
3. **Audio Engineering & Ducking Chuẩn Phát Hành:**
   - Tổng thể âm lượng xuất file: **`-14 LUFS`** (True Peak `<= -1.0 dBTP`).
   - Phân tầng âm lượng rõ ràng: Giọng đọc **`VO -6dB`** (nổi rõ nhất), hiệu ứng **`SFX -12dB`**, nhạc nền **`BGM -18dB`** (ducking tự động mỗi khi có VO).
4. **Safe-Zone & Format Kênh Đích:**
   - **`9:16` dọc (`1080×1920`, TikTok/Reels/Shorts):** Chừa vùng an toàn **Safe-Zone** trên `14%` (tránh thanh tìm kiếm/tab), dưới `20%` (tránh mô tả/tên kênh), phải `15%` (tránh nút like/comment/share).
   - **`16:9` ngang (`1920×1080`, YouTube/Web):** Chừa viền Safe-Zone tối thiểu `10%` xung quanh cho phụ đề và lower-third.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Nhịp dựng & Giữ chân** | Chia `15s/shot` tĩnh, không có điểm kích thích chú ý giữa video. | Thiết kế **Retention Curve**, nhịp `2–3s/shot`, chèn **Pattern Interrupt** mỗi `3–5s`. |
| **Ngôn ngữ hình ảnh** | Chỉ ghi "quay cảnh nhân vật làm việc" không có cỡ cảnh hay chuyển tiếp. | Ghi rõ `ECU/CU/MS/WS`, hướng chuyển động và kỹ thuật nối cảnh **J-cut / L-cut**. |
| **Thông số âm thanh** | Ghi "thêm nhạc nền vui" thiếu mức âm lượng hay tách lớp VO/SFX. | Khóa chuẩn **`-14 LUFS`**, **`VO -6dB`**, **`BGM -18dB`** (ducking) và khớp `130–150 WPM`. |
| **Safe-Zone nền tảng** | Đặt text/CTA sát mép dưới khiến UI TikTok/Reels che mất chữ. | Quy định **Safe-Zone** tường minh (`9:16` hoặc `16:9`) cho mọi overlay và phụ đề. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] `00:00-00:03` có Hook thị giác + âm thanh đủ mạnh trong biểu đồ **Retention Curve**?
- [ ] Đã chèn **Pattern Interrupt** mỗi `3–5 giây` và tránh shot tĩnh kéo dài vượt ngưỡng?
- [ ] Bảng Shot List có `>= 2` mốc Timecode `mm:ss`, chỉ rõ cỡ cảnh (`ECU/CU/MS/WS`) và chuyển cảnh **J-cut / L-cut**?
- [ ] Đã kiểm khớp tốc độ đọc VO (`130–150 WPM`) với thời lượng từng shot?
- [ ] Đã khóa thông số âm thanh chuẩn **`-14 LUFS`**, `VO -6dB`, `BGM -18dB` (ducking) + SFX?
- [ ] Mọi text overlay, phụ đề và CTA đều nằm trong vùng **Safe-Zone** (`9:16` hoặc `16:9`) và đã đồng bộ asset với `role-designer`?
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role video --file <video-file.md>` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) đạt `Exit Code 0`?
