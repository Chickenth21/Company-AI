# Playbook Chuyên Sâu: Critic (Kiểm Duyệt Đối Kháng Khối Creative & Non-Code — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Sub-Rubric Theo Nghề (Domain-Specific Sub-Rubrics):**
   - Ngoài Rubric 5 tiêu chí, áp dụng **Sub-Rubric** đúng loại sản phẩm:
     - **Research (`role-researcher`):** `>= 2` `[Fact]` Tier 1 kèm citation thực, `[Suy luận]`, phản chứng, Confidence, So What.
     - **Marketing (`role-marketer`):** Phễu AARRR, toán đơn vị (`CAC/LTV/CVR/Payback`), Experiment Card (`MDE/ICE`, Kill/Scale), bảng Objection.
     - **PM (`role-pm`):** JTBD, RICE/Cost-of-Delay, `Out of Scope`, triad metrics có Baseline/Target/Guardrail.
     - **Copy (`role-writer`):** `>= 3` Hook Variants, PAS/AIDA/StoryBrand, WPM `130–150`, Show Don't Tell, CTA khớp Brief.
     - **Video (`role-video-producer`):** Cắt `2–3s/shot`, Pattern Interrupt `3–5s`, `ECU/CU/MS/WS`, `-14 LUFS` (`VO -6dB`, `BGM -18dB`), Safe-Zone.
     - **Design (`role-designer`):** 8pt Grid, WCAG AA `4.5:1`, đủ trạng thái (`Focus-Visible`, `Empty`, `Error`, `reduced-motion`), Hick/Fitts.
2. **AI-Slop Detector:**
   - Gắn **`Major`** nếu có `>= 2` dấu hiệu **AI-Slop**: sáo rỗng (*"Trong kỷ nguyên số..."*, *"Giải pháp đột phá..."*), tính từ trống, bảng rỗng/`N/A`, hoặc nhồi mẫu vào code block.
3. **Severity Calibration:**
   - **`Blocker`:** Bịa `[Fact]`/nguồn, sai CTA/Brief, vi phạm Vùng Cấm/bản quyền, hoặc còn placeholder `<...>`.
   - **`Major`:** Thiếu tiêu chí Sub-Rubric (thiếu phản chứng, unit economics, `Focus-Visible`/WCAG AA, shot `> 10s`, dính AI-Slop).
   - **`Minor`:** Diễn đạt dài, lỗi chính tả nhỏ, gợi ý đánh bóng câu chữ.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Chấm Rubric** | Chấm cả 5 mục `PASS` bằng câu chung kiểu "đạt yêu cầu". | Áp dụng **Sub-Rubric** đúng nghề, nêu `>= 3` dẫn chứng Cảnh/Mục (không bịa lỗi). |
| **Bắt bài đối phó** | Thấy `[Fact]` hoặc `KPI` là cho qua dù nội dung rỗng/văn mẫu. | Bật **AI-Slop Detector**, soi chiều sâu thực chất và kiểm bảng/citation thật. |
| **Phân cấp lỗi** | Gắn `Minor` cho bịa số liệu hoặc `Blocker` cho lỗi dấu câu nhỏ. | Chuẩn **Severity Calibration** (`Blocker` / `Major` / `Minor`) đúng tác động. |
| **Context Sạch & Gate** | Đọc giải thích của tác giả rồi nương tay, bỏ CLI gate. | Giữ Context Sạch 100%, chạy `noncode-gate.mjs --strict` và ngắt mạch `3/3`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Giữ tuyệt đối **Context Sạch** (không đọc lời biện hộ ngoài bản thảo)?
- [ ] Chấm đủ 5 tiêu chí Rubric + **Sub-Rubric** chuyên biệt đúng loại deliverable?
- [ ] Quét toàn bộ bản thảo qua **AI-Slop** và kiểm xác thực `[Fact]`/số liệu?
- [ ] Phân cấp mọi lỗi đúng **Severity Calibration** (`Blocker`, `Major`, `Minor`) kèm hướng sửa?
- [ ] Có tối thiểu `>= 3` dẫn chứng Cảnh/Mục hoặc `CR-xx` (kể cả khi `PASS`, không bịa lỗi)?
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --file <artifact> --critic <path>/03-critic-report.md` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) và tuân thủ ngắt mạch `3/3`?
