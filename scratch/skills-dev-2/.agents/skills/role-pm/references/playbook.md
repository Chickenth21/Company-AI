# Playbook Chuyên Sâu: Product Manager / PM (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-pm/SKILL.md`. Mọi Product Brief / `00-master-brief.md` phải đạt chuẩn quyết định sản phẩm dưới đây và vượt qua `node .agents/scripts/noncode-gate.mjs --strict --role pm --file <path>`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Problem Framing & Jobs-To-Be-Done (JTBD):**
   - Phát biểu bài toán theo công thức **JTBD**: *"Khi `[ngữ cảnh kích hoạt]`, `[phân khúc người dùng]` muốn `[tiến trình/công việc cần hoàn thành]`, để đạt được `[kết quả đo được]` thay vì phải chịu `[ma sát hiện tại]`."*
   - Kèm bằng chứng `[Fact]` chứng minh nỗi đau tồn tại thật (không thiết kế giải pháp trước khi chứng minh vấn đề).
2. **Định Lượng Ưu Tiên: Bảng Điểm `RICE` & `Cost-of-Delay`:**
   - Mọi hạng mục `P0 / P1 / P2` phải chấm minh bạch bằng **`RICE = (Reach × Impact × Confidence) / Effort`** (đơn vị Effort theo person-week hoặc sprint).
   - Xét thêm **`Cost-of-Delay`** (chi phí cơ hội nếu trì hoãn 1 tháng) để cắt bỏ thẳng tay các tính năng "nghe hay nhưng không khẩn cấp" vào **`Out of Scope`**.
3. **Bộ Ba Chỉ Số (Triad Metrics): North Star + Input + `Guardrail`:**
   - **North Star Metric:** 1 chỉ số phản ánh giá trị thực mang lại cho người dùng (có `Baseline` và `Mục tiêu`).
   - **Input Metrics:** 2–3 chỉ số dẫn dắt hành vi mà đội ngũ tác động trực tiếp hàng tuần.
   - **Guardrail Metrics:** Ngưỡng bảo vệ chống tối ưu cục bộ gây hại (ví dụ: *độ trễ `< 200ms`*, *tỷ lệ lỗi giả `< 3%`*, *tỷ lệ rời bỏ không tăng*).
4. **Opportunity-Solution Tree & `RAT` (Riskiest Assumption Test):**
   - Trước khi viết spec nặng cho toàn bộ ý tưởng, xác định **1 giả định rủi ro nhất (`RAT`)** có thể khiến sản phẩm thất bại nếu sai, và thiết kế phép thử nhỏ nhất để kiểm chứng trước.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Mô tả vấn đề** | Viết *"Người dùng cần tính năng X nhanh và tiện hơn"* mang tính suy đoán chủ quan. | Viết rõ theo **JTBD** gắn ngữ cảnh, ma sát định lượng và bằng chứng thực tế từ người dùng/hệ thống. |
| **Ưu tiên phạm vi** | Gom mọi ý tưởng vào `P0`, thiếu `Out of Scope` hoặc chọn ưu tiên theo cảm tính. | Chấm điểm **RICE** + **Cost-of-Delay** tường minh; tách `P0` tối thiểu và liệt kê rõ **Out of Scope**. |
| **Đo lường thành công** | Đặt mục tiêu *"Tăng trải nghiệm người dùng"* không có Baseline hay ngưỡng bảo vệ. | Thiết lập đủ **North Star**, Input và **Guardrail** Metrics kèm `Baseline → Mục tiêu` có con số cụ thể. |
| **Quản trị rủi ro** | Lao thẳng vào build toàn bộ tính năng mà không kiểm tra giả định sống còn. | Lập **Opportunity-Solution Tree** rút ra **RAT** (Riskiest Assumption Test) cần xác minh đầu tiên. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã phát biểu **Problem Statement** theo chuẩn **JTBD** gắn với bằng chứng thực tế.
- [ ] Bảng ưu tiên `P0 / P1 / P2` được chấm bằng **RICE** hoặc **Cost-of-Delay** minh bạch.
- [ ] Mục **Out of Scope** liệt kê rõ ít nhất 2 hạng mục cố tình không làm trong đợt này.
- [ ] Bộ chỉ số có đủ `Baseline`, `Mục tiêu` và tối thiểu 1 **Guardrail** Metric mang con số cụ thể.
- [ ] Đã rà soát theo **Opportunity-Solution Tree** và chỉ ra giả định rủi ro nhất (**RAT**) cần kiểm chứng sớm.
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role pm --file <path>` đạt `Exit Code 0` trước khi chuyển `role-ba` / `role-marketer`.
