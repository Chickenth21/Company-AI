# Playbook Chuyên Sâu: Code Reviewer (Đối Kháng 3 Góc — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-reviewer/SKILL.md`. Giữ tuyệt đối **Context Sạch** (cấm đọc `02b-dev-handoff.md`), kiểm trực tiếp trên `git status -u` / `git diff` và file untracked theo 3 góc chuyên sâu dưới đây.

## A. Framework Chuyên Môn Chuẩn Senior (3-Lens Deep Audit)

1. **Góc ① — Spec, `AC-xx` & `Mock Compat` (`contract`):**
   - Đối chiếu 1-1 từng `AC-xx` và `EC-xx` trong `01-brd.md` với code thực tế (không bỏ qua nhánh else/error).
   - Kiểm tra **`Mock Compat` / `contract`**: nếu hàm/module thay đổi tham số hoặc định dạng trả về, kiểm xem các mock trong test cũ và caller khác có còn tương thích ngược không.
   - Kiểm `Allowed Files` / `Forbidden Files`: phát hiện ngay file ngoài phạm vi hoặc thay đổi lan man.
2. **Góc ② — Bảo Mật (`OWASP`), Vùng Cấm & Race Condition (`TOCTOU`):**
   - Soi theo checklist **`OWASP`** & biên hệ thống: XSS, command/shell injection, path traversal, **`TOCTOU`** (Time-of-Check to Time-of-Use giữa `existsSync`/`lstatSync` và `readFile`/`writeFile`), dangling symlink, prototype pollution (`obj[k]` thay vì `Object.hasOwn`), ReDoS từ regex tham lam, rò rỉ bí mật `.env*`, thiếu kiểm `Host`/`Origin`, và `silent catch` nuốt lỗi.
   - Kiểm `Forbidden Files`, `package.json`/lockfile (cấm cài package trái phép).
3. **Góc ③ — Hiệu Năng (`Complexity`), `Remount` & Vòng Đời Tài Nguyên:**
   - Soi **`Complexity`**: phát hiện vòng lặp lồng nhau $O(N^2)$, `spawnSync` lặp trong test gây timeout song song, N+1 query hoặc render lại toàn bộ DOM/Canvas không cần thiết.
   - Soi **`Remount` & Leak**: React component unmount/remount giữa lúc fetch/SSE đang chạy có hủy request không; WebGL `geometry`/`material`/`texture`/`shadow.map` có gọi `dispose()` không; event listener (`pointercancel`/`pointerleave`) có dọn không.
   - Đối chiếu toàn bộ bài học trong `.agents/lessons.md`.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Cách đọc bằng chứng** | Đọc qua lời giải thích trong `02b-dev-handoff.md` hoặc trả lời *"trông ổn, không có lỗi"*. | Giữ **Context Sạch**, soi `git diff` từng dòng, chỉ ra `>= 3` rủi ro thật kèm `file:dòng` (hoặc chứng minh từng `AC-xx` kèm `file:dòng`). |
| **Soi Spec & Contract** | Chỉ kiểm xem tên hàm có tồn tại hay không. | Kiểm `AC-xx`, điều kiện biên và **`Mock Compat` / `contract`** với các caller và test hiện hữu. |
| **Soi Bảo mật** | Chỉ lướt tìm từ khóa `password`/`eval`. | Quét đủ **OWASP**, **`TOCTOU`**, symlink traversal, ReDoS, prototype pollution và Vùng Cấm. |
| **Soi Hiệu năng & Leak** | Bỏ qua tác động chạy song song hoặc vòng đời unmount. | Kiểm **Complexity**, **`Remount`** race, timeout song song và cleanup/`dispose()`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã giữ tuyệt đối **Context Sạch** (0 đọc `02b-dev-handoff.md`) và tự chạy `git status -u` / `git diff` + đọc file untracked.
- [ ] Đã xác nhận Hard Gate công cụ (`lint`/`typecheck`/`test`/`verify-task-gate.mjs`) đã PASS trước khi review.
- [ ] Góc ① đã đối chiếu 100% `AC-xx`, `Allowed/Forbidden Files` và kiểm **`Mock Compat` / `contract`**.
- [ ] Góc ② đã kiểm tra **OWASP**, **`TOCTOU`**, symlink, ReDoS, prototype lookup, `.env*` và Vùng Cấm.
- [ ] Góc ③ đã rà **Complexity**, **`Remount`** race, tài nguyên GPU/SSE `dispose()` và bài học `.agents/lessons.md`.
- [ ] Đã nêu đủ `>= 3` rủi ro kèm `file:dòng` (hoặc bảng chứng minh từng `AC-xx` kèm `file:dòng` nếu sạch lỗi thật), phân loại đúng `Blocker`/`Major`/`Minor` và tuân thủ ngắt mạch `3/3`.
