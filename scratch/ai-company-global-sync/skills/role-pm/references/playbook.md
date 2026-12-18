# Playbook Chuyên Sâu: Product Manager / PM (Chiến Lược Sản Phẩm — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Jobs-To-Be-Done (JTBD) & Problem Framing:**
   - Phát biểu vấn đề theo cấu trúc chuẩn: *"Khi `[bối cảnh/tác nhân]`, người dùng muốn `[tiến trình/nhiệm vụ]` để đạt được `[kết quả mong muốn]`, nhưng đang bị cản trở bởi `[nỗi đau đo được]`."*
   - Tách bạch tuyệt đối **Problem Space** (nỗi đau người dùng) khỏi **Solution Space** (tính năng đề xuất) trước khi ưu tiên.
2. **Định Lượng Ưu Tiên: RICE & Cost-of-Delay:**
   - Chấm điểm công khai từng hạng mục theo công thức **RICE = `(Reach × Impact × Confidence%) / Effort (person-weeks)`** và đánh giá **Cost-of-Delay** (thiệt hại doanh thu/trải nghiệm nếu trì hoãn 1 chu kỳ).
   - Mọi sáng kiến `P0` bắt buộc đi kèm mục **`Out of Scope`** rõ ràng để chống phình phạm vi.
3. **Opportunity-Solution Tree & Riskiest Assumption Test (RAT):**
   - Ánh xạ cây **Opportunity-Solution Tree**: `Outcome → User Opportunities → Candidate Solutions → Experiments`.
   - Trước khi cam kết code full tính năng lớn, xác định giả định rủi ro nhất (**RAT**) và thiết kế bước kiểm chứng chi phí thấp nhất.
4. **Triad Metrics (Bộ Ba Chỉ Số Cân Bằng):**
   - **North Star Metric:** Giá trị cốt lõi mang lại cho người dùng (có Baseline → Target).
   - **Input Metrics:** Đòn bẩy hành vi dẫn tới North Star (ví dụ: tỷ lệ kích hoạt 7 ngày).
   - **Guardrail Metrics:** Chỉ số bảo vệ chống tối ưu lệch (latency, error rate, tỷ lệ báo lỗi giả, churn).

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Bài toán người dùng** | Mô tả tính năng muốn làm ("làm trang dashboard mới") mà không nêu vấn đề. | Phát biểu chuẩn **JTBD** gắn nỗi đau định lượng và phân tách rõ khỏi giải pháp kỹ thuật. |
| **Ưu tiên phạm vi** | Gán nhãn `P0/P1` cảm tính, không nêu tiêu chí chấm hay phần cắt bỏ. | Có bảng điểm **RICE** hoặc **Cost-of-Delay** minh bạch và khóa chặt mục **Out of Scope**. |
| **Đo lường thành công** | Đặt KPI chung kiểu "tăng trải nghiệm người dùng" không số Baseline. | Đủ bộ **North Star** + **Input** + **Guardrail** có số Baseline, Mục tiêu và cách đo thực tế. |
| **Kiểm soát rủi ro** | Đẩy thẳng ý tưởng chưa kiểm chứng sang Khối Tech xây dựng trọn gói. | Dùng **Opportunity-Solution Tree** và chốt **RAT** (giả định rủi ro nhất) trước khi mở rộng. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Problem Statement đã viết đúng khung **JTBD** và gắn tác động người dùng/kinh doanh thực tế?
- [ ] Mọi hạng mục `P0/P1/P2` đã được chấm điểm minh bạch bằng **RICE** hoặc **Cost-of-Delay**?
- [ ] Đã liệt kê tường minh mục **Out of Scope** (những gì KHÔNG làm trong đợt này)?
- [ ] Đã xác định rõ **North Star Metric** kèm số **Baseline** hiện tại và **Mục tiêu** định lượng?
- [ ] Đã đặt tối thiểu 1 **Guardrail Metric** có ngưỡng cảnh báo để tránh tác dụng phụ?
- [ ] Đã chỉ rõ giả định rủi ro nhất (**RAT**) hoặc nhánh **Opportunity-Solution Tree** cần kiểm chứng?
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role pm --file <pm-file.md>` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) đạt `Exit Code 0`?
