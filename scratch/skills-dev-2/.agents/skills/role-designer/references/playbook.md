# Playbook Chuyên Sâu: Designer (UI/UX & Visual Design — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-designer/SKILL.md`. Mọi Design Spec bàn giao cho `role-architect`/`role-dev` hoặc `role-critic` phải đạt chuẩn công thái học và accessibility dưới đây, vượt qua `node .agents/scripts/noncode-gate.mjs --strict --role design --file <path>`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **IA & User Flow (Happy Path + Error Recovery):**
   - Trước khi vẽ giao diện, khóa luồng thao tác chính và đường thoát lỗi (Recovery Path): người dùng bấm nhầm, mạng chập chờn, hoặc dữ liệu quá dài (`120` ký tự) xử lý ra sao.
2. **Hệ Lưới `8pt Grid`, Typography Scale & Responsive Breakpoints:**
   - Mọi khoảng cách (`padding`, `gap`, `margin`) là bội số của **`8pt Grid`** (`4px` micro-spacing, `8px`, `16px`, `24px`, `32px`).
   - Khóa ít nhất 3 điểm gãy: **Desktop (`>= 1280px`, 12 cột)**, **Tablet (`768px`, 8 cột)**, **Mobile (`375px`, 4 cột)**.
   - Xác định **1 Focal Point** duy nhất cho mỗi màn hình hoặc ấn phẩm (`Z-pattern` / `F-pattern`).
3. **Accessibility (`WCAG AA` & `reduced-motion`) & 8 Trạng Thái Tương Tác:**
   - **Tương phản `WCAG AA`:** Chữ thường đạt tối thiểu **`4.5:1`**, chữ lớn (`>= 18pt` / `14pt bold`) và icon UI đạt **`3.0:1`**.
   - **Đủ 8 Trạng Thái UI bắt buộc:** `Default`, `Hover`, `Active/Pressed`, **`Focus-Visible`** (viền focus `>= 2px` rõ nét cho bàn phím), `Disabled`, `Loading` (skeleton/spinner giữ nguyên chiều cao tránh CLS), `Empty` (kèm CTA hướng dẫn), `Error` (kèm cách khắc phục).
   - Tôn trọng **`prefers-reduced-motion` (`reduced-motion`)**: tắt animation phóng/lắc mạnh khi người dùng bật giảm chuyển động.
4. **Kiểm Toán Tải Nhận Thức (`Hick` & `Fitts` Law):**
   - **Định luật Hick (`Hick`'s Law):** Gom lựa chọn thứ cấp vào menu/popover, giữ mỗi nhóm hành động chính `<= 4` lựa chọn cạnh tranh.
   - **Định luật Fitts (`Fitts`'s Law):** Vùng chạm (touch target) tối thiểu `44x44px` trên mobile; nút CTA chính đặt gần vùng tay/con trỏ tự nhiên, tách xa nút hủy/xóa phá hủy.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Khoảng cách & Bố cục** | Mô tả *"căn lề đẹp, thoáng mắt"* không rõ pixel, không có breakpoint mobile. | Khóa hệ lưới **8pt Grid** (`8/16/24px`), **Focal Point** rõ ràng và 3 breakpoint (`1280/768/375px`). |
| **Trạng thái tương tác** | Chỉ mô tả trạng thái `Default` khi có dữ liệu đẹp. | Đặc tả đủ `Default`, `Hover`, **`Focus-Visible`**, `Disabled`, `Loading`, `Empty`, `Error` và `reduced-motion`. |
| **Khả năng đọc & Truy cập** | Phối chữ xám nhạt trên nền trắng không đo tỷ lệ tương phản. | Chứng minh tỷ lệ **WCAG AA** (`>= 4.5:1`), kèm thông số màu hex/token cụ thể không sửa `tokens.css`. |
| **Trải nghiệm thao tác** | Nhồi 10 nút cạnh nhau gây quá tải chọn lựa và bấm nhầm nút xóa. | Rà soát theo định luật **Hick** (giới hạn lựa chọn) và **Fitts** (`>= 44x44px`, tách biệt nút nguy hiểm). |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã áp dụng **8pt Grid**, xác định **Focal Point** và thông số responsive (`Desktop` / `Tablet` / `Mobile`).
- [ ] Đã kiểm chứng tỷ lệ tương phản chữ/nền đạt chuẩn **WCAG AA** (`4.5:1` trở lên).
- [ ] Đã đặc tả tối thiểu 7–8 trạng thái UI (`Default`, `Hover`, **`Focus-Visible`**, `Disabled`, `Loading`, `Empty`, `Error`) và hỗ trợ **`reduced-motion`**.
- [ ] Đã đánh giá mật độ lựa chọn & kích thước vùng chạm theo định luật **Hick** và **Fitts**.
- [ ] Với Visual Asset / Banner: đã khóa tỷ lệ khung hình, kích thước px và Safe-Zone text.
- [ ] Không đụng `tokens.css` / shared layout (nếu không có Gate 2); đã chạy `node .agents/scripts/noncode-gate.mjs --strict --role design --file <path>` đạt `Exit Code 0`.
