# Playbook Chuyên Sâu: Designer (UI/UX & Visual Design — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **8pt Grid System & Modular Type Scale:**
   - Toàn bộ khoảng cách (`padding`, `gap`, `margin`) và kích thước khối tuân thủ bội số **`8pt Grid`** (`4px` cho vi chỉnh icon/badge; `8px, 16px, 24px, 32px, 48px, 64px` cho layout).
   - Thiết lập **Visual Hierarchy** qua độ tương phản kích thước/độ đậm chữ (Modular Scale `1.25x`), tối đa 1 **Focal Point** chính trên mỗi màn hình/ấn phẩm.
2. **8 Trạng Thái Tương Tác Bắt Buộc (Interactive State Matrix):**
   - Mọi đặc tả UI Product phải định nghĩa đủ 8 trạng thái: **`Default`**, **`Hover`**, **`Focus-Visible`** (vòng viền `>= 2px` độ tương phản rõ để điều hướng bàn phím), **`Active`**, **`Disabled`**, **`Loading`** (skeleton/spinner giữ layout không nhảy CLS), **`Empty`** (hướng dẫn hành động tiếp), và **`Error`** (nêu rõ nguyên nhân + nút khôi phục).
3. **Accessibility Chuẩn WCAG AA & Motion Safety:**
   - Độ tương phản chữ thường đạt tối thiểu **`WCAG AA 4.5:1`** (`3:1` cho chữ lớn `>= 18pt` hoặc UI icon/border).
   - Bắt buộc hỗ trợ `@media (prefers-reduced-motion: reduce)` (`reduced-motion`) tắt hoặc giảm hiệu ứng chuyển động mạnh cho người dùng nhạy cảm tiền đình.
4. **Kiểm Định Tải Nhận Thức UX (Hick's Law & Fitts's Law):**
   - **Định luật Hick (`Hick`):** Giảm số lựa chọn đồng cấp tại một điểm quyết định (tối đa `3–5` action chính; gộp action phụ vào menu).
   - **Định luật Fitts (`Fitts`):** Vùng chạm tối thiểu `44×44px` trên mobile, nút CTA chính đặt tại vùng tầm với tự nhiên với kích thước đủ lớn.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Hệ thống bố cục** | Đặt khoảng cách ngẫu hứng (`13px`, `22px`), không có Focal Point rõ ràng. | Tuân thủ **8pt Grid**, phân cấp thị giác rõ 1 Focal Point và khai báo Breakpoints cụ thể. |
| **Trạng thái giao diện** | Chỉ vẽ trạng thái bình thường, bỏ sót lúc rỗng, lỗi, text tràn hoặc bàn phím. | Đủ 8 trạng thái gồm **Focus-Visible**, **Empty**, **Error** kèm phương án xử lý tràn chữ. |
| **Khả năng tiếp cận** | Dùng chữ xám nhạt trên nền trắng không đo tương phản, lạm dụng animation. | Đạt **WCAG AA `4.5:1`**, có quy định **`reduced-motion`** và chạm tối thiểu `44px`. |
| **Tối ưu thao tác UX** | Nhồi 10 nút ngang hàng nhau khiến người dùng phân vân, nút CTA quá nhỏ. | Áp dụng **Hick** (gom lựa chọn) & **Fitts** (tăng kích thước & gần vùng thao tác CTA). |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Toàn bộ spacing/layout đã căn theo hệ **8pt Grid** và khóa 1 **Focal Point** chính?
- [ ] Đã kiểm tra tỷ lệ tương phản **WCAG AA (`>= 4.5:1`)** bằng cặp mã màu cụ thể?
- [ ] UI Product Spec đã mô tả đủ các trạng thái (`Default`, `Hover`, **`Focus-Visible`**, `Active`, `Disabled`, `Loading`, `Empty`, `Error`)?
- [ ] Đã bổ sung quy tắc **`reduced-motion`** và kiểm tra xử lý chuỗi dài (`long-text` / truncation)?
- [ ] Đã rà soát luồng thao tác theo định luật **Hick** (giảm nhiễu lựa chọn) và **Fitts** (vùng bấm `>= 44×44px`)?
- [ ] Giữ nguyên 100% Vùng Cấm (`tokens.css`, shared UI) nếu chưa có Gate 2 và chạy `node .agents/scripts/noncode-gate.mjs --strict --role design --file <design-file.md>` (hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` nếu repo chưa có) đạt `Exit Code 0`?
