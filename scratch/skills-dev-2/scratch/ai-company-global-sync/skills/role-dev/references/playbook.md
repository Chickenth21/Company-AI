# Playbook Chuyên Sâu: Full-stack Developer (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-dev/SKILL.md`. Mục tiêu là đạt `PASS` ngay ở Vòng `1/3`, triệt tiêu hoàn toàn các lỗi lặp lại đã ghi trong `.agents/lessons.md`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Trust Boundary & Defensive Engineering:**
   - Mọi đầu vào từ CLI, HTTP request, query string, markdown file hoặc filesystem đều thuộc **Trust Boundary** không tin cậy — phải validate rõ ràng, fail closed.
   - **An toàn Object & Prototype:** Dùng **`Object.hasOwn(obj, key)`** hoặc `Map`/`Set` khi tra cứu key động (cấm `obj[key]` trực tiếp trên object thường để tránh prototype pollution).
   - **An toàn Symlink & Path:** Mọi thao tác đọc/ghi file theo đường dẫn động phải kiểm `lstatSync` + `realpathSync` từng đoạn thay cho `existsSync` để chặn dangling/out-of-root symlink.
   - **Zero `silent catch`:** Tuyệt đối không viết `catch {}` nuốt lỗi im lặng ở đường dẫn ghi file, mạng, parse dữ liệu — tối thiểu phải log cảnh báo hoặc hoàn nguyên trạng thái an toàn.
2. **Quản Trị Vòng Đời Tài Nguyên & Concurrency (`dispose()` / Remount Guard):**
   - Mọi `setTimeout` / `setInterval`, `EventSource`, event listener (`pointerleave`, `pointercancel`), WebGL resource (`geometry`, `material`, `texture`, `shadow.map`, `scene.clear()`) đều phải có cleanup / **`dispose()`** đối xứng trong `finally` hoặc `useEffect` cleanup.
   - Mọi tác vụ async trong React/Engine phải gắn cờ `cancelled` hoặc `AbortController` để chống race condition khi component remount.
3. **`Minimal Diff` & Kỷ Luật Phạm Vi (`Scope Lock`):**
   - Thực hiện **`Minimal Diff`**: chỉ sửa đúng các dòng cần thiết trong `Allowed Files`, tách helper thuần túy khi logic lặp `>= 2` chỗ, không refactor lan man sang file ngoài phạm vi.
4. **Pre-Handoff Diff Audit (Tự Soi Trước Khi Chạy Iron Law):**
   - Trước khi bàn giao, tự chạy `git status -u` và `git diff` kiểm tra từng dòng: còn `console.log` thừa, còn `silent catch`, có đụng `Forbidden Files` hay để sót Junction/symlink trong `#doall` không.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Xử lý đầu vào & Lỗi** | Dùng `obj[userInput]` trực tiếp, `existsSync` cho symlink, hoặc `catch {}` bỏ qua lỗi. | Siết chặt **Trust Boundary**, dùng **`Object.hasOwn`**, `lstatSync`/`realpathSync`, và zero **`silent catch`**. |
| **Tài nguyên & Async** | Mở timer, SSE hoặc WebGL mesh không giải phóng, gây memory leak hoặc race khi remount. | Bắt buộc có **`dispose()`** đối xứng, cleanup timer/listener và guard chống race condition. |
| **Phạm vi thay đổi** | Sửa tiện tay sang file khác hoặc bê nguyên code copy-paste dài dòng. | Giữ **`Minimal Diff`** trong `Allowed Files`, tái sử dụng helper và kiểm `git diff` trước khi bàn giao. |
| **Kiểm chứng trước nộp** | Chạy mỗi 1 file test mới rồi khai xong việc. | Tuân thủ Iron Law: chạy `lint` + `typecheck` + `test` + `verify-task-gate.mjs` sau lần sửa cuối. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Toàn bộ thay đổi nằm gọn trong `Allowed Files` của `02-tech-spec.md` (**Minimal Diff**), 0 chạm `Forbidden Files`.
- [ ] Mọi dữ liệu qua **Trust Boundary** đã được validate; tra cứu key động dùng **`Object.hasOwn`** hoặc `Map`.
- [ ] Không có **`silent catch`** nuốt lỗi bất hợp lý; mọi path/file check động an toàn trước symlink.
- [ ] Mọi timer, listener, SSE và WebGL resource đều có cơ chế cleanup / **`dispose()`** đầy đủ.
- [ ] Với nhánh `#doall`: đã bàn giao đủ file + patch ra `scratch/` và gỡ sạch NTFS Junction bằng `cmd /c rmdir` (không dùng `Remove-Item -Recurse`).
- [ ] Đã chạy lại `lint`, `typecheck`, `test` và `verify-task-gate.mjs --check-scope` **sau lần sửa cuối**, đọc đủ `Exit Code 0` mới viết `02b-dev-handoff.md`.
