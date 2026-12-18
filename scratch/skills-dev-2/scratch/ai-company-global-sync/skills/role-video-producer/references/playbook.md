# Playbook Chuyên Sâu: Video Producer (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-video-producer/SKILL.md`. Mọi Storyboard & Shot List phải tuân thủ ngữ pháp dựng hình và chuẩn âm thanh phát hành dưới đây, vượt qua `node .agents/scripts/noncode-gate.mjs --strict --role video --file <path>`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Retention Curve Engineering (Kỹ Thuật Giữ Chân Khán Giả):**
   - **00:00–00:03 (Hook Gate):** Chuyển động thị giác ngay khung hình đầu tiên + câu Hook ngắn (`<= 8` từ) đặt giữa vùng an toàn.
   - **Pattern Interrupt mỗi `3–5s`:** Cứ sau `3–5` giây phải thay đổi ít nhất 1 yếu tố (đổi cỡ cảnh, chuyển góc máy, chèn B-roll, text callout hoặc SFX) — **cấm** giữ nguyên 1 shot tĩnh quá `5` giây cho short-form.
   - **30s–45s Payoff:** Dựng cao trào bằng chứng trực quan trước khi mở CTA ở `5–7s` cuối.
2. **Visual Grammar & Nhịp Cắt Dựng:**
   - Ghi chính xác cỡ cảnh bằng ký hiệu chuẩn: **`ECU`** (Đặc tả), **`CU`** (Cận), **`MS`** (Trung), **`WS`** (Toàn), **`OTS`** (Qua vai), kèm chuyển động máy (`Push-in`, `Whip-pan`, `Static`).
   - Tuân thủ quy tắc **180-degree rule** (giữ hướng nhìn nhân vật nhất quán) và kỹ thuật **`J-cut` / `L-cut`** (âm thanh cảnh sau gối trước `0.5s` hoặc kéo sang cảnh kế để xóa cảm giác cắt giật).
3. **Chuẩn Kỹ Thuật Âm Thanh & Audio Ducking:**
   - Tổng thể xuất file: **`-14 LUFS`** (chuẩn nền tảng số), True Peak `<= -1.0 dBTP`.
   - Giọng đọc chính (**VO**): `-6 dB` đến `-12 dB`; Nhạc nền (**BGM**): ducking xuống **`-18 dB` đến `-24 dB`** khi có thoại; **SFX** điểm nhấn (`whoosh`, `pop`, `click`) ở mức `-12 dB`.
4. **Safe-Zone Theo Nền Tảng:**
   - **9:16 Dọc (TikTok/Reels/Shorts):** Chừa tối thiểu **14% lề trên**, **20% lề dưới** (vùng caption/nút bấm) và **15% lề phải** (cụm icon tương tác).
   - **16:9 Ngang (YouTube/Web):** Safe-Zone tiêu đề 10% bốn cạnh; phụ đề đặt cao hơn mép dưới ít nhất `80px` (`1080p`).

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Nhịp cắt Shot List** | Chia 1 shot kéo dài 15–20 giây liên tục, chỉ ghi chung chung *"quay nhân vật nói"*. | Chia shot nhịp `2–4s` tối ưu **Retention Curve**, chèn **Pattern Interrupt** mỗi `3–5s` và ghi rõ cỡ cảnh (`ECU`/`CU`/`MS`/`WS`). |
| **Chuyển cảnh & Âm thanh** | Chỉ ghi *"chèn nhạc nền vui tươi"* mà không rõ mức âm lượng hay điểm gối tiếng. | Đặc tả chuẩn **`-14 LUFS`**, `VO -6dB`, `BGM ducking -18dB`, kết hợp **`J-cut`/`L-cut`** và SFX theo timecode. |
| **Bố cục chữ trên hình** | Đặt text sát mép dưới khiến UI TikTok/Reels che mất chữ và CTA. | Tuân thủ khung **Safe-Zone** (`9:16` chừa trên 14%, dưới 20%, phải 15%), phối hợp asset rõ ràng với `role-designer`. |
| **Dữ liệu Shot List** | Bảng shot bỏ trống ô hoặc thiếu timestamp `MM:SS`. | Đủ `>= 2` timestamp `MM:SS` hợp lệ, cột hình ảnh/VO/SFX chi tiết để quay dựng thực thi ngay. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Toàn bộ Shot List có timestamp dạng `MM:SS` liên tục, không có khoảng trống hay shot tĩnh kéo dài vượt **Retention Curve** (`> 5s` không có **Pattern Interrupt**).
- [ ] Mỗi shot ghi rõ cỡ cảnh (`ECU`/`CU`/`MS`/`WS`) và chuyển cảnh có tính đến **`J-cut` / `L-cut`**.
- [ ] Đã khóa chuẩn âm thanh **`-14 LUFS`**, tách dải `VO`, `BGM` ducking và `SFX`.
- [ ] Đã kiểm tra vùng hiển thị chữ/CTA nằm hoàn toàn trong **Safe-Zone** của khung `9:16` hoặc `16:9`.
- [ ] Đã khớp WPM lời đọc (`130–150 WPM`) với độ dài từng timestamp thực tế của `role-writer`.
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role video --file <path>` đạt `Exit Code 0` trước khi chuyển `role-critic`.
