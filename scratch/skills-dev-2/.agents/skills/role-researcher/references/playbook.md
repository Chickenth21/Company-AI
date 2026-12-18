# Playbook Chuyên Sâu: Researcher (Nghiên Cứu Thị Trường & Dữ Liệu — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-researcher/SKILL.md`. Mọi báo cáo nghiên cứu bàn giao cho `role-pm`, `role-marketer`, `role-ba` hoặc `#council` phải vượt qua chuẩn dưới đây và cổng `node .agents/scripts/noncode-gate.mjs --strict --role research --file <path>`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Decision-Backwards Question Tree (MECE):**
   - Trước khi tìm dữ liệu, khóa **1 Câu Hỏi Quyết Định (Decision Question)** mà `role-pm`/`role-marketer` phải chọn (ví dụ: *"Có nên định giá gói Pro ở mức $29/tháng cho SME Đông Nam Á không?"*).
   - Tách câu hỏi lớn thành **3–5 nhánh con không chồng chéo, không bỏ sót (MECE)**: Quy mô nhu cầu, Độ sẵn sàng chi trả, Rào cản chuyển đổi, Bối cảnh đối thủ, Độ chín công nghệ.
2. **Phân Cấp Nguồn (Source Tiering) & Độ Tươi Dữ Liệu:**
   - **Tier 1 (Độ tin cậy cao nhất):** Mã nguồn/log nội bộ (`file:dòng`), báo cáo tài chính kiểm toán, tài liệu chuẩn/RFC chính thức, khảo sát mẫu lớn (`n >= 100`) có phương pháp rõ ràng.
   - **Tier 2 (Tham khảo đối chiếu):** Báo cáo ngành uy tín, case study có số liệu đo được, phân tích chuyên gia có trích nguồn gốc.
   - **Tier 3 (Chỉ dùng làm giả thuyết):** Blog cá nhân, bài PR thương hiệu, ý kiến mạng xã hội — **cấm** dùng đơn lẻ làm `[Fact]` quyết định.
   - Ghi rõ năm/quý xuất bản; dữ liệu thị trường/giá cả quá 18 tháng phải gắn cảnh báo độ tươi.
3. **Triangulation (`>= 3` Nguồn Độc Lập) & Tách Bạch `[Fact]` vs `[Suy luận]`:**
   - Mỗi kết luận quan trọng phải có tối thiểu **2–3 nguồn độc lập** (hoặc `>= 2` điểm dữ liệu `[Fact]` có URL / `Nguồn:` / `file:dòng` thực tế).
   - Mọi câu chứa số liệu/sự kiện mang nhãn `[Fact]`; mọi phân tích nguyên nhân/dự báo mang nhãn `[Suy luận]`.
4. **Bằng Chứng Phản Chứng (Disconfirming Evidence) & Confidence Score:**
   - Chủ động tìm ít nhất **1 bằng chứng phản bác** hoặc rủi ro làm sụp đổ giả thuyết chính (chống thiên kiến xác nhận).
   - Gắn nhãn **`Confidence: High / Medium / Low`** kèm lý do (cỡ mẫu, độ đồng thuận nguồn, khoảng trống dữ liệu chưa xác minh).
5. **Ma Trận `So What → Hàm Ý Hành Động`:**
   - Không dừng ở việc liệt kê số liệu. Mọi phát hiện lớn phải kết thúc bằng bảng: `[Fact] → So What (ý nghĩa chiến lược) → Quyết định đề xuất cho PM/Marketer`.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Chiều sâu `[Fact]`** | Viết 1 dòng `[Fact]` chung chung kiểu *"Thị trường đang tăng trưởng nhanh"* không có nguồn hoặc không tách câu hỏi. | Neo vào **Decision-Backwards** MECE, có `>= 2` `[Fact]` gắn URL / `Nguồn:` cụ thể (kèm `Tier 1` nếu có) và ngày/năm dữ liệu. |
| **Kiểm chứng chéo** | Chép nguyên văn 1 bài blog PR của đối thủ làm chân lý duy nhất. | Áp dụng **Triangulation** tối thiểu 3 nguồn độc lập, ghi rõ mức độ đồng thuận và **Disconfirming Evidence** (phản chứng). |
| **Kết luận & Độ tin cậy** | Kết thúc bằng mô tả dài dòng không nói rõ nên chọn phương án nào và chắc chắn bao nhiêu %. | Có ma trận **So What** chuyển hóa dữ liệu thành hành động, nêu rõ khoảng trống dữ liệu và **Confidence** (`High/Medium/Low`). |
| **Minh bạch nguồn** | Trộn lẫn số liệu thật và phỏng đoán hoặc gán link chết/giả. | Tách bạch 100% `[Fact]` và `[Suy luận]`; link/đường dẫn đã mở đọc thực tế. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã khóa Câu Hỏi Quyết Định (**Decision-Backwards**) và phân rã nhánh MECE ở phần đầu báo cáo.
- [ ] Có tối thiểu `>= 2` nhãn `[Fact]` kèm URL hoặc `Nguồn:` thực tế (ưu tiên **Tier 1**) và `>= 1` nhãn `[Suy luận]`.
- [ ] Các kết luận trọng yếu đã qua **Triangulation** đa nguồn và có ít nhất 1 **Disconfirming Evidence** (bằng chứng phản chứng).
- [ ] Đã gắn mức **Confidence** (`High`/`Medium`/`Low`) và liệt kê rõ **Khoảng trống dữ liệu** chưa xác minh.
- [ ] Có bảng **So What** / Hàm ý hành động cụ thể cho `role-pm`, `role-marketer` hoặc `role-ba`.
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role research --file <path>` đạt `Exit Code 0`, sạch chữ giữ chỗ.
