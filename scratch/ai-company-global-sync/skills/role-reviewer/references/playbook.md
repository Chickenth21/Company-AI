# Playbook Chuyên Sâu: Code Reviewer (Soi Đối Kháng 3 Góc — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Góc ① — Spec & AC Compliance + Mock Compat / Contract Check:**
   - Đối chiếu từng dòng `git diff` + file untracked mới với mọi `AC-xx` trong `01-brd.md` và chữ ký hàm/API trong `02-tech-spec.md`.
   - Kiểm **Mock Compat / Contract**: khi chữ ký hàm, CLI flag mặc định hoặc props UI thay đổi, rà soát xem các mock test nền, caller cũ và consumer có giữ tương thích 100% hay bị lệch contract ngầm không.
2. **Góc ② — Security & Forbidden Zones (`OWASP` & `TOCTOU`):**
   - Quét theo checklist **OWASP**: XSS, command/SQL injection, path traversal, Prototype Pollution (`obj[key]` thiếu `Object.hasOwn`), ReDoS, lộ secret/stack trace, xác thực `Host`/`Origin` và CORS.
   - Kiểm **`TOCTOU` (Time-of-Check to Time-of-Use)**: kiểm tra mẫu `if (existsSync(p)) readFileSync(p)` hoặc check symlink xong mới ghi file dễ bị race condition hoặc symlink swap.
   - Rà `Forbidden Files`, Vùng Cấm và `package.json` (cấm cài package mới trái phép).
3. **Góc ③ — Performance, Concurrency & Resource Leaks (`Remount` & `Complexity`):**
   - Soi **Complexity** thuật toán/truy vấn: phát hiện vòng lặp lồng nhau `O(n^2)` không cần thiết, N+1 query, re-render thừa trong React (tạo object/callback mới trong render).
   - Soi **Remount Race & Memory Leak**: `useEffect` async không cleanup khi component remount, timer/listener/SSE chưa đóng, WebGL geometry/material/shadow map thiếu `dispose()`.
   - Đối chiếu từng mục trong `.agents/lessons.md` để bảo đảm lỗi cũ không tái diễn.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Kiểm tra Spec & Contract** | Chỉ đọc lướt file xem có tên hàm rồi kết luận "đạt AC". | Kiểm từng `AC-xx` kèm `file:dòng`, soi **Mock Compat** và **contract** caller/CLI mặc định. |
| **Soi Bảo mật** | Chỉ tìm `eval()`/`innerHTML`, bỏ qua lỗi logic kiểm tra file hay regex. | Rà đủ **OWASP**, **`TOCTOU`**, symlink traversal, `Object.hasOwn` và Vùng Cấm. |
| **Soi Hiệu năng & Race** | Phán cảm tính "code gọn, chạy nhanh" mà không đọc vòng lặp hay lifecycle. | Phân tích **Complexity**, **Remount** race, memory leak/`dispose()` và `.agents/lessons.md`. |
| **Kỷ luật Context Sạch** | Đọc `02b-dev-handoff.md` để hiểu ý Dev hoặc bịa lỗi giả cho đủ 3 dòng. | Cấm tuyệt đối `02b-dev-handoff.md`; nêu `>= 3` rủi ro thật hoặc chứng minh từng AC kèm `file:dòng`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã giữ **Context Sạch** tuyệt đối (không đọc `02b-dev-handoff.md` dưới mọi hình thức) và xác nhận Hard Gate PASS trước khi review?
- [ ] Góc ① đã đối chiếu 100% `AC-xx`, `Allowed/Forbidden Files` và **Mock Compat / contract** cũ?
- [ ] Góc ② đã kiểm tra **OWASP**, **`TOCTOU`**, symlink/path traversal, prototype lookup và 0 chạm Vùng Cấm?
- [ ] Góc ③ đã kiểm **Complexity** (`O(n^2)`/N+1), **Remount** race, `dispose()` và đối chiếu `.agents/lessons.md`?
- [ ] Mỗi kết luận lỗi đều có `Mã`, `Mức độ (Blocker/Major/Minor)`, `file:dòng` thực tế và đề xuất sửa cụ thể (hoặc bảng bằng chứng từng AC nếu code sạch)?
- [ ] Nếu `FAIL` ở `Vòng 3/3`, đã kích hoạt ngắt mạch `ESCALATED` + lập `05-escalation-report.md` thay vì trả về Dev?
