# Playbook Chuyên Sâu: Growth Marketer (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-marketer/SKILL.md`. Mọi kế hoạch GTM/chiến dịch phải đạt chuẩn định lượng dưới đây và vượt qua `node .agents/scripts/noncode-gate.mjs --strict --role marketing --file <path>`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **ICP → Pain → Proof Messaging Matrix:**
   - Định vị **ICP (Ideal Customer Profile)** cụ thể (quy mô, vai trò ra quyết định, ngữ cảnh kích hoạt mua hàng — không viết "mọi doanh nghiệp").
   - Mỗi ICP phải gắn: **Pain định lượng** (tốn bao nhiêu giờ/tiền) → **Value Proposition** → **Bằng chứng `[Fact]`** từ `role-researcher` → **1 CTA duy nhất**.
2. **Toán Phễu AARRR & Unit Economics (`CAC / LTV / Payback`):**
   - Ánh xạ đủ 5 tầng **AARRR** (Acquisition → Activation → Retention → Revenue → Referral) với nút thắt cổ chai lớn nhất cần giải quyết trước.
   - Bắt buộc tính toán giả định **Unit Economics**:
     - `CAC` (Chi phí có 1 khách trả phí) ≤ `1/3 LTV` (Giá trị vòng đời khách hàng).
     - `Payback Period` (Thời gian hoàn vốn CAC), `CVR` từng chặng, `CTR`, `ROAS` kỳ vọng.
     - Mọi **KPI** phải có con số định lượng và khung thời gian (ví dụ: `CVR >= 12%`, `CAC <= $45` trong `60 ngày`).
3. **Experiment Card Có Cấu Trúc (`ICE` & `MDE`):**
   - Thay vì ghi chung chung "chạy A/B test landing page", mỗi thử nghiệm phải là một **Experiment Card**:
     - **Giả thuyết:** Nếu thay đổi `<X>` cho `<ICP>`, chỉ số `<Y>` sẽ tăng thêm tối thiểu **`MDE`** (Minimum Detectable Effect, ví dụ `+15%`).
     - **Điểm ưu tiên `ICE`** (`Impact x Confidence x Ease`).
     - **Ngưỡng dừng (`Kill / Scale Criteria`):** Cắt lỗ khi chỉ số dưới ngưỡng `<A>` sau `<N>` lượt hiển thị; nhân rộng khi vượt ngưỡng `<B>`.
4. **Objection-to-Proof Matrix (Xử Lý Từ Chối):**
   - Liệt kê `>= 3` rào cản lớn nhất khiến ICP không bấm **CTA** (giá, độ phức tạp tích hợp, lo ngại bảo mật) kèm bằng chứng phản hồi cụ thể cho `role-writer`.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Chân dung & Thông điệp** | Viết mục tiêu chung cho "tất cả khách hàng" với 3 tính từ khen sản phẩm. | Khóa **ICP** hẹp theo ngữ cảnh ra quyết định, gắn Pain cụ thể và ma trận **Objection** xử lý từng rào cản. |
| **Chỉ số & Kinh tế đơn vị** | Chỉ ghi chữ `KPI` và `CTA` không có con số hoặc bỏ qua chi phí thu hút khách. | Định lượng đủ phễu **AARRR**, `CVR`/`CTR` và toán đơn vị **CAC**, **LTV** (`LTV/CAC >= 3x`), Payback. |
| **Thử nghiệm tăng trưởng** | Ghi "sẽ chạy A/B test" mà không có biến số, cỡ mẫu hay ngưỡng thắng/thua. | Có **Experiment Card** rõ giả thuyết, điểm ICE, **MDE** và ngưỡng Kill/Scale định lượng. |
| **Phân bổ kênh** | Liệt kê 6–8 kênh mạng xã hội dàn trải với ngân sách mơ hồ. | Chọn 1–2 kênh trọng tâm trong bảng `>= 2` hàng dữ liệu thực kèm lưu lượng và ngân sách/CAC mục tiêu. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã định nghĩa rõ **ICP** và ma trận xử lý phản đối (**Objection** → Proof) trước khi giao brief cho `role-writer`.
- [ ] Có **KPI** gắn con số/tỷ lệ `%` định lượng và **1 CTA** chủ đạo nhất quán toàn phễu.
- [ ] Đã tính toán tối thiểu 2 chỉ số kinh tế/phễu (**AARRR**, **CAC**, **LTV**, `CVR`, `CTR`, `ROAS` hoặc `Payback`).
- [ ] Bảng phễu/kênh có `>= 2` hàng dữ liệu thực (không chứa ô rỗng hay chữ giữ chỗ).
- [ ] Có tối thiểu 1 **Experiment Card** gồm giả thuyết A/B, **MDE** (hoặc điểm `ICE`) và ngưỡng `Kill/Scale`.
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role marketing --file <path>` đạt `Exit Code 0` và sẵn sàng chuyển `role-critic`.
