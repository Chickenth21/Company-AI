# Playbook Chuyên Sâu: Marketer (Tăng Trưởng & GTM — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **ICP Messaging Matrix (Định vị theo Chân dung Khách hàng Lý tưởng):**
   - Không viết thông điệp chung cho "mọi người". Khóa rõ **ICP** (ngành, quy mô, vai trò ra quyết định, trigger mua hàng) → **Pain định lượng** → **Cơ chế giải quyết** → **Bằng chứng (`[Fact]`)**.
2. **Phễu AARRR & Toán Đơn Vị (Unit Economics):**
   - Mọi kế hoạch GTM phải gài số đo xuyên suốt 5 tầng **AARRR** (Acquisition, Activation, Retention, Referral, Revenue) và chứng minh tính bền vững bằng công thức:
     - **`LTV / CAC >= 3.0x`** (cảnh báo đỏ nếu `< 2.0x`), **CAC Payback `<= 6 tháng`** (hoặc phù hợp chu kỳ dòng tiền).
     - Tracking chi tiết từng chặng: **CTR**, **CVR**, **CAC**, **LTV**, **ROAS**, **Payback**.
3. **Structured Experiment Card (Thẻ Thử Nghiệm Tăng Trưởng):**
   - Mọi giả thuyết tăng trưởng phải viết thành **Experiment Card** chuẩn gồm: Biến độc lập (A vs B), điểm ưu tiên **ICE** (`Impact × Confidence × Ease`), **MDE** (Minimum Detectable Effect, ví dụ `+15% CVR`), cỡ mẫu tối thiểu và ngưỡng dừng cứng **Kill / Scale** (ví dụ: Kill nếu CTR `< 1.5%` sau `2,000` impressions).
4. **Objection-to-Proof Matrix (Ma trận Hóa giải Phản đối):**
   - Dự đoán trước 3–4 rào cản lớn nhất khiến ICP từ chối chuyển đổi (giá, thời gian tích hợp, độ tin cậy, rủi ro chuyển đổi) và ghép cặp từng **Objection** với bằng chứng thực tế hoặc cơ chế giảm rủi ro (dùng thử, cam kết hoàn tiền, case study).

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Định vị đối tượng** | Ghi "nhắm tới khách hàng doanh nghiệp" không rõ vai trò mua hàng hay pain cụ thể. | Chốt **ICP** cụ thể kèm trigger bối cảnh và thông điệp hóa giải **Objection** có dẫn chứng. |
| **Kinh tế & Phễu** | Chỉ liệt kê tên kênh (Facebook, SEO) và 1 dòng `KPI: 500 leads`. | Thiết lập bảng **AARRR** đầy đủ toán đơn vị: **CAC**, **LTV**, **CVR**, **ROAS** và **Payback**. |
| **Kế hoạch thử nghiệm** | Ghi "sẽ chạy A/B test để tối ưu" không có tiêu chí thắng/thua. | Dùng **Experiment Card** có giả thuyết, điểm **ICE**, **MDE** định lượng và ngưỡng **Kill/Scale**. |
| **Bàn giao Creative & QA** | Viết CTA rời rạc không khớp thông điệp phễu hay `brand-bible.md`. | Khóa 1 CTA nhất quán theo chặng phễu, chuyển `role-critic` và qua `--strict --role marketing`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã xác định rõ **ICP** (ai mua, nỗi đau định lượng, trigger chuyển đổi) thay vì nhắm đại trà?
- [ ] Bảng phễu **AARRR** có đủ tối thiểu `>= 2` hàng dữ liệu thực kèm **KPI** gắn con số định lượng?
- [ ] Đã tính toán ít nhất 3 chỉ số kinh tế đơn vị (**CAC**, **LTV**, **CVR**, **CTR**, **ROAS**, **Payback**)?
- [ ] Có **Experiment Card** rõ giả thuyết A/B, **MDE** (hoặc **ICE**) và ngưỡng cứng **Kill/Scale**?
- [ ] Đã lập bảng xử lý **Objection** hàng đầu của khách hàng kèm bằng chứng xác thực từ `role-researcher`?
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role marketing --file <marketing-file.md>` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) đạt `Exit Code 0` và sẵn sàng qua `role-critic`?
