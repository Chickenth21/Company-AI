# Playbook Chuyên Sâu: Critic (Kiểm Duyệt Đối Kháng Khối Creative & Non-Code — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Sub-Rubric Chuyên Biệt Theo Từng Nghề (Domain-Specific Sub-Rubrics):**
   - Ngoài Rubric 5 tiêu chí tổng quát, áp dụng **Sub-Rubric** tương ứng loại sản phẩm đang duyệt:
     - **Research (`role-researcher`):** `>= 2` `[Fact]` từ Tier 1 kèm citation thực, có `[Suy luận]`, có bằng chứng phản chứng, Confidence và So What hành động.
     - **Marketing (`role-marketer`):** Đủ phễu AARRR, toán đơn vị (`CAC/LTV/CVR/Payback`), Experiment Card (`MDE/ICE`, Kill/Scale) và bảng xử lý Objection.
     - **PM (`role-pm`):** Đủ JTBD, điểm ưu tiên RICE/Cost-of-Delay, `Out of Scope` và triad metrics có Baseline/Target/Guardrail.
     - **Copy / Script (`role-writer`):** Đủ `>= 3` Hook Variants, cấu trúc PAS/AIDA/StoryBrand, đúng ngân sách WPM (`130–150`), Show Don't Tell và CTA khớp Brief.
     - **Video (`role-video-producer`):** Nhịp cắt `2–3s/shot`, Pattern Interrupt `3–5s`, cỡ cảnh `ECU/CU/MS/WS`, Audio `-14 LUFS` (`VO -6dB`, `BGM -18dB`) và Safe-Zone.
     - **Design (`role-designer`):** Hệ lưới 8pt Grid, WCAG AA `4.5:1`, đủ trạng thái (`Focus-Visible`, `Empty`, `Error`, `reduced-motion`) và kiểm Hick/Fitts.
2. **AI-Slop Detector (Bộ Dò Lỗi Rập Khuôn AI):**
   - Đánh dấu **`Major`** ngay nếu bản thảo mắc `>= 2` dấu hiệu **AI-Slop**: mở bài sáo rỗng (*"Trong kỷ nguyên số..."*, *"Giải pháp đột phá..."*), liệt kê tính từ trống không có bằng chứng cụ thể, bảng Markdown toàn ô trống / `N/A`, hoặc nhồi mẫu vào code block để lách kiểm tra.
3. **Severity Calibration (Chuẩn Hóa Mức Độ Lỗi):**
   - **`Blocker`:** Bịa số liệu/nguồn `[Fact]`, sai CTA/định vị `00-master-brief.md`, vi phạm Vùng Cấm/bản quyền, hoặc còn placeholder chưa điền (`<...>`).
   - **`Major`:** Thiếu tiêu chí cốt lõi trong Sub-Rubric (thiếu phản chứng, thiếu unit economics, thiếu `Focus-Visible`/WCAG AA, shot tĩnh `> 10s`, dính AI-Slop).
   - **`Minor`:** Diễn đạt dài dòng, lỗi chính tả nhỏ, gợi ý đánh bóng câu chữ không làm sai mục tiêu.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Cách chấm Rubric** | Chấm cả 5 mục `PASS` bằng 1 câu chung kiểu "đạt yêu cầu, mạch lạc". | Áp dụng **Sub-Rubric** đúng nghề, nêu `>= 3` dẫn chứng cụ thể theo Cảnh/Mục (không bịa lỗi). |
| **Phát hiện bài đối phó** | Thấy đủ từ khóa `[Fact]` hoặc `KPI` là cho qua dù nội dung rỗng hoặc văn mẫu. | Kích hoạt **AI-Slop Detector**, soi chiều sâu thực chất và kiểm tra bảng/citation thật. |
| **Phân cấp lỗi** | Gắn `Minor` cho lỗi bịa số liệu hoặc gắn `Blocker` cho lỗi dấu câu nhỏ. | Chuẩn hóa **Severity Calibration** (`Blocker` / `Major` / `Minor`) khớp tác động thực tế. |
| **Context Sạch & Gate** | Đọc lời giải thích của tác giả rồi nương tay, quên chạy CLI gate. | Giữ Context Sạch 100%, chạy `noncode-gate.mjs --strict` và ngắt mạch đúng vòng `3/3`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã giữ tuyệt đối **Context Sạch** (không đọc giải thích ngoài bản thảo của tác giả)?
- [ ] Đã chấm đủ 5 tiêu chí Rubric kết hợp **Sub-Rubric** chuyên biệt đúng loại deliverable?
- [ ] Đã quét toàn bộ bản thảo qua bộ lọc **AI-Slop** và kiểm tra tính xác thực của mọi `[Fact]`/số liệu?
- [ ] Mọi lỗi phát hiện đã được phân cấp đúng chuẩn **Severity Calibration** (`Blocker`, `Major`, `Minor`) kèm cách sửa cụ thể?
- [ ] Có tối thiểu `>= 3` dẫn chứng định vị rõ theo Cảnh/Mục (kể cả khi `PASS`, không bịa lỗi giả)?
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --file <artifact> --critic <path>/03-critic-report.md` đạt kết quả chính xác và tuân thủ ngắt mạch `3/3`?
