# Playbook Chuyên Sâu: Researcher (Nghiên Cứu Thị Trường & Thực Chứng — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Decision-Backwards Decomposition (Phân rã ngược từ quyết định):**
   - Trước khi tìm dữ liệu, chốt 1 câu hỏi quyết định cốt lõi (*"Kết quả nghiên cứu này sẽ thay đổi lựa chọn nào của PM / Marketer / BA?"*) và tách thành 3–4 nhánh con theo nguyên tắc MECE (không trùng, không sót).
2. **Source Tiering (Phân cấp độ tin cậy nguồn):**
   - **Tier 1 (Ưu tiên cao nhất):** Dữ liệu sơ cấp tự đo, file/log thực tế trong workspace (`file:dòng`), báo cáo tài chính/cơ quan thống kê, tài liệu chuẩn chính thức kèm ngày phát hành.
   - **Tier 2 (Tham khảo đối chiếu):** Nghiên cứu ngành của tổ chức uy tín, case study có phương pháp đo rõ ràng.
   - **Tier 3 (Cấm dùng đơn lẻ):** Blog cá nhân, phỏng đoán diễn đàn, nguồn không rõ ngày hoặc không công bố mẫu khảo sát.
3. **Triangulation (`>= 3` nguồn) & Disconfirming Evidence (Bằng chứng phản chứng):**
   - Mọi luận điểm ảnh hưởng quyết định lớn phải được kiểm chứng chéo từ ít nhất **3 nguồn độc lập** (hoặc 2 nguồn Tier 1 khác góc nhìn).
   - Bắt buộc chủ động tìm **bằng chứng phản chứng (Disconfirming Evidence)**: dữ liệu cho thấy giả thuyết hiện tại có thể sai, rào cản áp dụng hoặc chi phí ẩn.
4. **Confidence Scoring & Ma trận `[Fact] → So What → Action`:**
   - Gắn mức độ tin cậy **`Confidence: High / Medium / Low`** kèm lý do (cỡ mẫu, độ tươi dữ liệu `<= 12 tháng`).
   - Mọi cụm `[Fact]` phải dẫn tới **`So What`** (ý nghĩa thực tiễn) và hàm ý hành động cụ thể cho người nhận (`role-pm`, `role-marketer`, `role-ba`).

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Câu hỏi & Phạm vi** | Thu thập lan man nhiều đoạn tóm tắt không gắn quyết định sản phẩm nào. | Áp dụng **Decision-Backwards**: khóa rõ quyết định cần ra và phân nhánh MECE 3–4 câu hỏi con. |
| **Chất lượng nguồn `[Fact]`** | Chỉ có 1 `[Fact]` không link, trích nguồn chung kiểu "theo thị trường" hoặc bài viết Tier 3. | Tối thiểu `>= 2` `[Fact]` từ **Tier 1** có URL/file:dòng thực, đối chiếu chéo **Triangulation**. |
| **Tính khách quan** | Chỉ tìm số liệu ủng hộ ý định ban đầu (confirmation bias). | Có mục **Disconfirming Evidence** (phản chứng), nêu rõ khoảng trống dữ liệu chưa xác minh. |
| **Giá trị chuyển giao** | Dừng ở `[Suy luận]` chung chung kiểu "người dùng thích nhanh hơn". | Đánh dấu rõ **Confidence (`High/Med/Low`)** và bảng **So What** chuyển hóa thành lựa chọn cụ thể. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã xác định rõ 1 câu hỏi quyết định theo **Decision-Backwards** trước khi tổng hợp dữ liệu?
- [ ] Mọi `[Fact]` đều ghi nguồn thực (URL đầy đủ hoặc `file:dòng`) và được phân loại rõ **Tier 1/2/3**?
- [ ] Các kết luận trọng yếu đã qua đối chiếu **Triangulation** tối thiểu từ 2–3 nguồn độc lập?
- [ ] Đã có mục **Disconfirming Evidence** (bằng chứng phản chứng) và liệt kê trung thực khoảng trống dữ liệu?
- [ ] Mỗi nhận định `[Suy luận]` đều gắn nhãn **Confidence (`High/Medium/Low`)** và dẫn ra **So What** hành động?
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role research --file <research-file.md>` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) đạt `Exit Code 0`?
