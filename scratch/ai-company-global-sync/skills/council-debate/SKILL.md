---
name: council-debate
description: >-
  Activate for Level 2 multi-perspective Council Debate (#council or
  cross-department / high-risk strategic tasks) to run a structured 4-step
  debate (Diverge -> Red-Team/Pre-Mortem -> Mitigate -> Clean Synthesis) with a
  hard 3-round cap and output 01c-council-synthesis.md.
---

# Quy Trình Hội Đồng Đa Góc (Council Debate — Cấp 2)

## 1. Khi Nào Kích Hoạt
- Giám đốc gắn cờ **`#council`** trong yêu cầu (có thể kết hợp `#do` hoặc `#doall`).
- Hoặc **COO Auto-Router** phân loại tác vụ thuộc Khối **Liên phòng ban (`Mixed`)** / quyết định kiến trúc, chiến lược rủi ro cao cần đa góc nhìn.
- Với tác vụ `Mixed`, ưu tiên đồng bộ mục tiêu & KPI vào `00-master-brief.md` trước khi tách nhánh thực thi từng Khối.

## 2. Thành Phần Tham Gia (Ánh Xạ 3D Office Visualizer)
- **`Moderator` / `COO` (`Chủ trì`):** Điều phối phiên họp, giữ trần cứng **3 lượt**, tổng hợp `01c-council-synthesis.md`.
- **`Góc A` & `Góc B`:** Hai phương án / góc nhìn đối lập độc lập (kỹ thuật, sáng tạo, hoặc kinh doanh).
- **`Risk Auditor` (`Red-Team`):** Phản biện đối kháng, tìm điểm mù, chi phí ẩn và kịch bản thất bại trước khi làm (**Pre-Mortem**).
- **Đại diện Khối (khi `Mixed`):** `PM`, `Creative Director`, `BA`, `Marketer`, `DevOps` (tham gia với nhãn rõ ràng để Visualizer hiển thị chính xác `speakerLabel`).

## 3. Quy Trình 4 Pha (Trần Cứng Tối Đa 3 Lượt)
Trước khi mở phiên, tham chiếu **`references/playbook.md`** để áp dụng **Steelman-First**, **Weighted Decision Matrix**, **Pre-Mortem** và **Reversal Trigger**. Ghi nhật ký tranh luận từng lượt vào `01b-debate-log.md` (theo chuẩn `- **[<Vai trò>]** \`<Loại>\`: ...`, tránh dùng ngoặc chú thích dài hoặc dấu `:` trong tiêu đề nhãn):

1. **Lượt 1 — Diverge (Mở rộng phương án):**
   - `Góc A` và `Góc B` trình bày phương án độc lập không đọc bài của nhau (phạm vi, chi phí, lợi ích, rủi ro).
2. **Lượt 2 — Red-Team / Pre-Mortem (Tấn công giả định):**
   - `Risk Auditor` (`Red-Team`) giả định giải pháp đã thất bại sau 6 tháng: chỉ ra ít nhất 3 điểm gãy, vi phạm Vùng Cấm hoặc rủi ro hồi quy.
3. **Lượt 2–3 — Mitigate (Giảm thiểu & Điều chỉnh):**
   - `Góc A` / `Góc B` bổ sung phương án giảm thiểu hoặc hợp nhất phương án trội hơn.
   - Nếu đồng thuận sớm ở lượt 2 → kết thúc bằng `[ĐÃ CHỐT]`.
   - **Trần cứng 3 lượt:** Hết lượt 3 mà vẫn còn bất đồng nhỏ → `Moderator` bắt buộc chốt phương án khả dụng tốt nhất bằng token **`[CHỐT TẠM — BEST AVAILABLE 3/3]`** ở cuối dòng và chuyển ngay sang pha tổng hợp (không kéo dài sang lượt 4).
4. **Clean Synthesis (`01c-council-synthesis.md` & `00-master-brief.md`):**
   - `Moderator` xuất `01c-council-synthesis.md` sạch sẽ, tách biệt quyết định cuối khỏi nhiễu tranh luận để các Khối thực thi bám theo và vượt qua kiểm tra `node .agents/scripts/verify-task-gate.mjs` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs` và `noncode-gate.mjs` nếu repo chưa có).

## 4. Mẫu Output (`01c-council-synthesis.md`)
```markdown
# Council Synthesis: <Tên Tác Vụ / Quyết Định>

- **Mức đồng thuận:** `[ĐÃ CHỐT]` <!-- hoặc `[CHỐT TẠM — BEST AVAILABLE 3/3]` -->
- **Số lượt tranh luận:** `<1..3>/3`
- **Thành phần Hội đồng:** `Moderator`, `Góc A`, `Góc B`, `Risk Auditor`

## 1. Quyết Định Cuối Cùng
- ...

## 2. Phương Án Bị Loại & Lý Do
- ...

## 3. Rủi Ro Còn Lại & Biện Pháp Giảm Thiểu (Mitigation)
| Rủi ro (Red-Team) | Mức độ | Biện pháp kiểm soát | Người chịu trách nhiệm |
| :--- | :---: | :--- | :--- |
| ... | Cao/Trung bình | ... | ... |

## 4. Điều Kiện Chuyển Pha Thực Thi & QA Gate
- Tech: `01-brd.md` + `02-tech-spec.md` + `verify-task-gate.mjs`
- Non-Code (`Creative`/`Business`): `03-critic-report.md` + `noncode-gate.mjs`
```

## 5. Điều Cấm
- **CẤM** kéo dài tranh luận quá **3 lượt** — chạm lượt 3 bắt buộc đóng bằng `[CHỐT TẠM — BEST AVAILABLE 3/3]`.
- **CẤM** để Hội đồng tự ý sửa source code sản phẩm hoặc bỏ qua `Allowed Files` / Vùng Cấm khi chuyển sang thực thi.
- **CẤM** viết `01c-council-synthesis.md` mơ hồ không chỉ rõ phương án chọn, rủi ro và biện pháp giảm thiểu.
