# Playbook Chuyên Sâu: Critic (Kiểm Duyệt Đối Kháng Khối Creative & Non-Code — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-critic/SKILL.md`. Mọi phiên kiểm duyệt phải giữ tuyệt đối **Context Sạch** (không đọc giải thích ngoài bản thảo của tác giả), áp dụng đúng **Sub-Rubric** theo nghề và dò **AI-Slop** trước khi kết luận `PASS`/`FAIL`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Sub-Rubric Chuyên Biệt Theo Loại Deliverable:**
   Ngoài 5 tiêu chí Rubric gốc, áp dụng **Sub-Rubric** bắt buộc tương ứng loại file đang chấm:
   - **Research (`role-researcher`):** Phải có `>= 2` `[Fact]` kèm URL/nguồn thực (ưu tiên Tier 1), `>= 1` `[Suy luận]`, bằng chứng phản chứng và Confidence Score.
   - **Marketing (`role-marketer`):** Phải có ICP rõ, KPI định lượng, toán `CAC/LTV/CVR`, Experiment Card (`MDE` + kill/scale) và bảng phễu `>= 2` hàng thực.
   - **PM (`role-pm`):** Phải có `JTBD`, ưu tiên `RICE`/Cost-of-Delay, `Out of Scope` tường minh và `Guardrail` có Baseline/Mục tiêu số học.
   - **Copy / Script (`role-writer`):** Phải có framework (`PAS`/`AIDA`/`StoryBrand`/`3-Act`), `>= 2–3` biến thể Hook, ngân sách `WPM`, Show Don't Tell và giữ đúng CTA.
   - **Video (`role-video-producer`):** Phải có Shot List `>= 2` hàng thực kèm timestamp `MM:SS`, cỡ cảnh, nhịp Pattern Interrupt, `-14 LUFS` và `Safe-Zone`.
   - **Design (`role-designer`):** Phải có `8pt Grid`, `WCAG AA` (`4.5:1`), `Focus-Visible`, `reduced-motion` và đủ trạng thái `Empty`/`Error`.
2. **Bộ Dò Văn Mẫu (`AI-Slop` Detector):**
   - Đánh `Major` ngay nếu bản thảo dùng lặp `>= 2` cụm sáo rỗng (*"trong bối cảnh hiện đại"*, *"không thể phủ nhận"*, *"giải pháp toàn diện"*, *"đột phá vượt bậc"*) hoặc nhồi tính từ khen suông thay cho bằng chứng/hành động cụ thể.
3. **Severity Calibration (Hiệu Chuẩn Mức Độ Lỗi):**
   - **`Blocker`:** Bịa số liệu/nguồn giả, sai CTA/KPI đã chốt trong `00-master-brief.md`, vi phạm `brand-bible`/`story-bible`, còn chữ giữ chỗ hoặc chạm Vùng Cấm kỹ thuật.
   - **`Major`:** Thiếu tiêu chí trong Sub-Rubric nghề, dính `AI-Slop`, mâu thuẫn logic/continuity, WPM quá tải hoặc thiếu trạng thái lỗi/an toàn.
   - **`Minor`:** Diễn đạt dài dòng, gợi ý trau chuốt từ ngữ (không chặn `PASS`).

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Nhận xét Rubric** | Chấm cả 5 tiêu chí `PASS` với 1 câu chung chung *"Bài viết ổn, đúng yêu cầu"*. | Áp dụng **Sub-Rubric** đúng nghề và xuất tối thiểu `>= 3` dẫn chứng gắn chính xác `Cảnh / Mục` trong bản thảo. |
| **Phân loại lỗi** | Gom mọi lỗi thành góp ý nhẹ hoặc đánh `FAIL` vì sở thích cá nhân ngoài brief. | Chuẩn hóa **Severity Calibration** (`Blocker` / `Major` / `Minor`) neo vào `00-master-brief.md` và `brand-bible.md`. |
| **Phát hiện đối phó** | Bỏ qua bản thảo dài nhưng rỗng kiến thức, toàn tính từ sáo rỗng hoặc bảng trống. | Kích hoạt **AI-Slop** detector kết hợp chạy `noncode-gate.mjs --strict` để chặn bản thảo đối phó. |
| **Ngắt mạch 3 vòng** | Cho tác giả sửa lặp vô tận sang vòng 4 hoặc tự viết lại thay tác giả. | Giữ kỷ luật tối đa 3 vòng; chạm `3/3` vẫn `FAIL` thì lập `05-escalation-report.md` và chuyển `ESCALATED`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã kiểm tra giữ nguyên **Context Sạch** (chưa từng đọc giải thích biện hộ ngoài bản thảo).
- [ ] Đã áp dụng đúng **Sub-Rubric** chuyên ngành cho loại sản phẩm đang duyệt.
- [ ] Đã rà soát toàn bộ văn bản qua bộ lọc **AI-Slop** và phát hiện chữ giữ chỗ / số liệu chưa kiểm chứng.
- [ ] Bảng `03-critic-report.md` có đủ 5 tiêu chí Rubric và `>= 3` dẫn chứng theo Cảnh/Mục đã hiệu chuẩn **Severity Calibration** (`Blocker`/`Major`/`Minor`).
- [ ] Không viết đè sản phẩm thay tác giả; chỉ `PASS` khi `0 Blocker`, `0 Major` và 5/5 tiêu chí đạt.
- [ ] Đã chạy `node .agents/scripts/noncode-gate.mjs --strict --file <deliverable> --critic <path>/03-critic-report.md` đạt `Exit Code 0` (nếu `PASS`).
