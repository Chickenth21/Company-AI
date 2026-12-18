# Playbook Chuyên Sâu: Council Debate (Hội Đồng Đa Góc Cấp 2 — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Steelman-First Protocol (Diễn Giải Mạnh Nhất Trước Khi Phản Biện):**
   - Trước khi `Góc A` hoặc `Risk Auditor` bác bỏ phương án đối lập, bắt buộc tóm tắt lập luận của đối phương ở **phiên bản mạnh nhất và công bằng nhất (`Steelman`)**. Cấm tấn công người rơm (strawman) hoặc xuyên tạc giả định của bên kia.
2. **Weighted Decision Matrix (Ma Trận Quyết Định Có Trọng Số):**
   - Khi so sánh từ 2 phương án trở lên, chấm điểm định lượng trên bảng tiêu chí có trọng số (tổng `100%`):
     - Ví dụ Khối Tech/Mixed: *An toàn Vùng Cấm & Bảo mật (`30%`)* · *Độ phức tạp & Bảo trì (`25%`)* · *Hiệu năng & Chi phí tài nguyên (`25%`)* · *Tốc độ triển khai & Tác động KPI (`20%`)*.
3. **Pre-Mortem Failure Taxonomy (Phân Loại Điểm Gãy Trước Khi Làm):**
   - `Risk Auditor` (`Red-Team`) thực hiện bài tập **Pre-Mortem**: giả định 6 tháng sau quyết định này thất bại thảm hại, rồi liệt kê tối thiểu 3 điểm gãy theo 4 nhóm: *Kỹ thuật / Vùng Cấm*, *Nghiệp vụ / Người dùng*, *Vận hành / Chi phí ẩn*, và *Phối hợp liên khối*.
4. **Reversal Triggers & Trần Cứng 3 Lượt:**
   - Mọi quyết định chốt bằng `[ĐÃ CHỐT]` hay **`[CHỐT TẠM — BEST AVAILABLE 3/3]`** bắt buộc kèm **Reversal Trigger** (điều kiện định lượng để kích hoạt lật lại quyết định, ví dụ: *"Nếu p95 latency vượt 400ms hoặc tỷ lệ rollback > 5% sau 48h → quay về Phương án B"*).

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Chất lượng phản biện** | Bác bỏ vội vàng dựa trên cảm tính ("phương án A phức tạp lắm"). | Áp dụng **Steelman** lập luận đối phương trước khi phản biện bằng dữ kiện cụ thể. |
| **So sánh & Chốt phương án** | Chọn theo số đông hoặc cảm giác, không có thang điểm minh bạch. | Dùng **Weighted Decision Matrix** có trọng số và lý giải rõ vì sao phương án kia bị loại. |
| **Đánh giá rủi ro** | Chỉ nêu 1 câu cảnh báo chung chung kiểu "cần chú ý hiệu năng". | Chạy **Pre-Mortem** chỉ ra `>= 3` kịch bản gãy cụ thể kèm người chịu trách nhiệm giảm thiểu. |
| **Kiểm soát chốt tạm `3/3`** | Kéo dài sang lượt 4 hoặc chốt tạm xong không có ngưỡng theo dõi. | Khóa trần 3 lượt bằng `[CHỐT TẠM — BEST AVAILABLE 3/3]` kèm **Reversal Trigger** định lượng. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Mỗi bên phản biện đã thực hiện **Steelman** phương án đối lập trước khi đưa ra lập luận bác bỏ?
- [ ] `01c-council-synthesis.md` có bảng **Weighted Decision Matrix** với trọng số rõ ràng và lý do loại phương án thua?
- [ ] `Risk Auditor` đã thực hiện **Pre-Mortem** chỉ ra tối thiểu 3 điểm gãy kèm biện pháp giảm thiểu và chủ sở hữu?
- [ ] Mọi quyết định (đặc biệt khi dùng `[CHỐT TẠM — BEST AVAILABLE 3/3]`) đều gắn **Reversal Trigger** đo lường được?
- [ ] Nhật ký `01b-debate-log.md` không vượt quá **3 lượt** và tuân thủ đúng định dạng `speakerLabel` cho Visualizer?
- [ ] Đã đồng bộ quyết định sang `00-master-brief.md` (nếu `Mixed`) và kiểm tra qua `node .agents/scripts/verify-task-gate.mjs` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs` nếu repo chưa có)?
