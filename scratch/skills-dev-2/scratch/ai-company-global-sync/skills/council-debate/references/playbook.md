# Playbook Chuyên Sâu: Hội Đồng Đa Góc (`council-debate` — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `council-debate/SKILL.md`. Bảo đảm các phiên họp `#council` / `Mixed` tranh biện có chiều sâu, không thiên kiến, lượng hóa đánh đổi rõ ràng và xuất `01c-council-synthesis.md` sắc bén trong trần cứng **3 lượt**.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Steelman-First Protocol (`Steelman` Trước Khi Phản Biện):**
   - Trước khi `Góc A`, `Góc B` hoặc `Risk Auditor` bác bỏ phương án đối phương, bắt buộc phải phát biểu lại phương án đó ở **phiên bản mạnh nhất và công bằng nhất (`Steelman`)** — cấm dựng "bù nhìn rơm" (Strawman) để dễ dàng công kích.
2. **Weighted Decision Matrix (Ma Trận Quyết Định Có Trọng Số):**
   - Khi so sánh `>= 2` phương án ở Pha 3 (`Mitigate`), chấm điểm minh bạch `1–5` theo bảng trọng số chuẩn:
     - **An toàn & Vùng Cấm (`30%`):** Không phá hợp đồng cũ, không chạm Vùng Cấm/secret.
     - **Tác động Nghiệp vụ / Người dùng (`25%`):** Giải quyết đúng nút thắt ở `00-master-brief.md`.
     - **Hiệu năng & Độ tin cậy (`25%`):** Rủi ro độ trễ, RAM/GPU, flaky, rollback.
     - **Chi phí Triển khai & Bảo trì (`20%`):** Số file thay đổi, độ đơn giản vận hành.
3. **Pre-Mortem Failure Taxonomy (Phân Loại Điểm Gãy Trước Khi Làm):**
   - Ở Lượt 2 (`Red-Team` / **`Pre-Mortem`**), `Risk Auditor` phải quét đủ 4 nhóm điểm gãy giả định sau 6 tháng:
     1. *Gãy Kỹ Thuật / Tải trọng:* Bottleneck, rò rỉ tài nguyên, timeout.
     2. *Gãy Quy Trình / Phối hợp:* Lệch hợp đồng giữa Khối Tech và Non-Code, điểm nghẽn handoff.
     3. *Gãy Bảo Mật / Tuân Thủ:* Lộ khóa, bypass kiểm định, phụ thuộc ngoài.
     4. *Gãy Trải Nghiệm / Thị Trường:* Người dùng bỏ cuộc, KPI ảo không đo được.
4. **Reversal Trigger (`Reversal Trigger` Cho Quyết Định Tạm):**
   - Khi chạm trần lượt 3 phải chốt bằng `[CHỐT TẠM — BEST AVAILABLE 3/3]`, `01c-council-synthesis.md` bắt buộc ghi rõ **1–2 `Reversal Trigger`** (điều kiện định lượng kích hoạt xem xét đảo ngược quyết định, ví dụ: *"Nếu độ trễ p95 vượt 300ms hoặc tỷ lệ FAIL vượt 20% sau 2 sprint → quay lại phương án B"*).

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Cách phản biện** | Phủ nhận phương án kia chỉ vì "phức tạp" hoặc bẻ câu chữ (Strawman). | Áp dụng **Steelman** dựng phiên bản mạnh nhất của đối phương trước khi chỉ ra lỗ hổng thực chất. |
| **Đánh giá rủi ro** | Nêu 1–2 câu lo ngại chung chung *"có thể chậm hoặc khó bảo trì"*. | Thực hiện **Pre-Mortem** đủ 4 nhóm điểm gãy kèm mức độ (`Cao`/`Trung bình`) và người chịu trách nhiệm giảm thiểu. |
| **Chấm chọn phương án** | Chọn cảm tính theo số đông hoặc kéo dài tranh luận quá 3 lượt. | Dùng **Weighted Decision Matrix** định lượng; chốt cứng trong `<= 3` lượt (`[ĐÃ CHỐT]` hoặc `[CHỐT TẠM — BEST AVAILABLE 3/3]`). |
| **Tổng hợp sau chốt tạm** | Chốt xong rồi bỏ mặc không rõ khi nào cần đổi hướng. | Ghi rõ **Reversal Trigger** định lượng trong `01c-council-synthesis.md` để các Khối giám sát thực thi. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Toàn bộ `Góc A`, `Góc B` đã áp dụng **Steelman** trước khi phản biện chéo trong `01b-debate-log.md`.
- [ ] `Risk Auditor` đã thực hiện **Pre-Mortem** chỉ ra tối thiểu 3 điểm gãy kèm phương án giảm thiểu cụ thể.
- [ ] Đã lập **Weighted Decision Matrix** so sánh phương án rõ ràng, minh bạch trọng số.
- [ ] Đã chốt dứt điểm trong `<= 3` lượt (`[ĐÃ CHỐT]` hoặc `[CHỐT TẠM — BEST AVAILABLE 3/3]` — tuyệt đối 0 lượt 4).
- [ ] Nếu chốt tạm 3/3: đã ghi rõ **Reversal Trigger** định lượng trong `01c-council-synthesis.md`.
- [ ] Đã đồng bộ quyết định vào `00-master-brief.md` (nếu `Mixed`), kiểm bằng `verify-task-gate.mjs` / `noncode-gate.mjs` và không chạm source code sản phẩm.
