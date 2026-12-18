# Playbook Chuyên Sâu: Full-stack Developer (Kỹ Thuật Phòng Thủ — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Trust Boundary & Defensive Coding (Phòng Thủ Ranh Giới Tin Cậy):**
   - Mọi input từ người dùng, CLI, HTTP request, file hệ thống hoặc Markdown thô đều vượt qua **Trust Boundary** và phải được xác thực trước khi xử lý:
     - Kiểm tra đường dẫn bằng `lstatSync` + `realpathSync` từng đoạn (chống dangling/out-of-root symlink).
     - Dùng **`Object.hasOwn(obj, key)`** (hoặc `Map`/`Set`) thay cho `obj[key]` hoặc `in` khi tra cứu key động từ input ngoài để chống Prototype Pollution.
2. **Resource Lifecycle & Async Safety (`dispose()` & Remount Guard):**
   - Mọi `setTimeout`, `setInterval`, `AbortController`, listener DOM, stream SSE hay tài nguyên GPU Three.js (`geometry`, `material`, `texture`, `shadow.map`) phải có cleanup tường minh qua **`dispose()`** / `useEffect` return cleanup.
   - Khi fetch/async trong component React có khả năng unmount/remount giữa chừng, dùng `cancelled` flag hoặc `AbortController` để chống race condition cập nhật state lỗi thời.
3. **Zero Silent `catch` & Error Visibility:**
   - **CẤM `silent catch`** (`catch {}` nuốt lỗi không log hoặc không xử lý có chủ đích). Nếu thực sự là fallback có kiểm soát, ghi rõ lý do bằng comment và đảm bảo trạng thái trả về nhất quán, không làm sai lệch kết quả kiểm định.
4. **Minimal Diff & Scope Lock (`Allowed Files`):**
   - Áp dụng triết lý **Minimal Diff**: chỉ sửa đúng dòng liên quan tới `01-brd.md` và `02-tech-spec.md`, không refactor lan man code không liên quan, không chạm `Forbidden Files` hay sửa test Test-First trong nhánh `#doall`.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Xử lý dữ liệu ngoài** | Dùng `obj[userKey]`, `existsSync(path)` hoặc regex đơn giản dễ bypass qua fence. | Kiểm soát **Trust Boundary**: `Object.hasOwn`, `lstatSync/realpathSync`, parser state-machine. |
| **Vòng đời tài nguyên** | Tạo timer/listener/Three.js object nhưng quên dọn khi unmount/teardown. | Cài đặt đầy đủ **`dispose()`**, hủy timer/AbortController và chống remount race. |
| **Xử lý ngoại lệ** | Bọc `try { ... } catch {}` (**silent catch**) khiến lỗi thật bị che giấu. | Xử lý lỗi tường minh, trả mã lỗi / exit code rõ ràng, không nuốt lỗi âm thầm. |
| **Kỷ luật Diff & `#doall`** | Sửa lan sang file ngoài `Allowed Files`, để sót Junction `node_modules` ở nhánh. | Giữ **Minimal Diff**, chạy đủ Hard Gate sau sửa cuối và gỡ Junction bằng `cmd /c rmdir`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Mọi input vượt qua **Trust Boundary** đã được sanitize/validate (path, symlink, regex, **`Object.hasOwn`**)?
- [ ] Không có bất kỳ **`silent catch`** nào che giấu lỗi logic hoặc lỗi I/O?
- [ ] Toàn bộ timer, event listener, SSE stream và WebGL/Three.js resource đều được dọn qua **`dispose()`**?
- [ ] Thay đổi giữ đúng nguyên tắc **Minimal Diff**, `100%` nằm trong `Allowed Files` và không chạm `Forbidden Files`?
- [ ] Đã chạy lại mới nhất toàn bộ `npm run lint`, `npm run typecheck`, `npm run test` (x2 lượt) và `verify-task-gate.mjs` sau lần sửa cuối?
- [ ] Nếu chạy trong nhánh `#doall`: đã xuất đủ file + `changed-files.txt` + `numstat.txt` sang `scratch/` và gỡ Junction tạm bằng `cmd /c rmdir`?
