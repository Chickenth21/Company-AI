# Playbook Chuyên Sâu: Tester (QA / QC — Test-First Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-tester/SKILL.md`. Đảm bảo mọi Test Plan và bộ test Test-First có độ phủ hình thức, chống test tự thỏa (`Tautological`), không flaky khi chạy song song, và tuyệt đối giữ **Context Sạch** (cấm đọc `02b-dev-handoff.md` và `03-review-report.md`).

## A. Framework Chuyên Môn Chuẩn Senior

1. **4 Kỹ Thuật Thiết Kế Test Hình Thức:**
   - **`Equivalence Partitioning` (Phân Vùng Tương Đương):** Chia miền đầu vào thành các lớp hợp lệ và bất hợp lệ; mỗi lớp chọn ít nhất 1 đại diện rõ ràng (tránh viết 5 test trùng lặp cùng 1 lớp).
   - **`Boundary Value Analysis` (Phân Tích Giá Trị Biên):** Test tại chính xác `min - 1`, `min`, `max`, `max + 1` (ví dụ: `2399B`, `2400B`, `3800B`, `3801B`; `0` item, `1` item; `59` từ vs `60` từ).
   - **`State-Transition` & `Pairwise`:** Với luồng trạng thái (`BA → DEBATE → ARCHITECT → DEV → REVIEW → TEST → DONE / ESCALATED`), kiểm cả chuyển đổi hợp lệ lẫn chuyển đổi cấm; dùng tổ hợp **`Pairwise`** khi có nhiều cờ CLI (`--strict` × `--role` × `--task`/`--file`) để phủ tối đa bằng số case tối thiểu.
   - **Fault Injection & Security Boundary:** Kiểm tra input chứa code fence lồng nhau (4 backtick / `~~~`), HTML comment, symlink ngoài root, Unicode tiếng Việt, CRLF vs LF.
2. **Chống Test Tự Thỏa (`Mutation` / `Tautological` Check):**
   - Áp dụng tư duy **`Mutation`**: tự hỏi *"Nếu Dev xóa mất dòng kiểm tra quan trọng trong code, test này có FAIL ngay không?"*.
   - Cấm viết test **`Tautological`** (chỉ khẳng định `expect(result).toBeDefined()` hoặc mock chính logic đang test). Dữ liệu negative test phải sạch, **không được vô tình chứa token hợp lệ** làm test fail sai nguyên nhân.
3. **Anti-Flake Determinism & Test-First Pre-Flight:**
   - Mọi test viết mới phải chạy `npm run typecheck` (chỉ được phép `FAIL`/RED ở runtime trước khi Dev code, **tuyệt đối không lỗi TypeScript/lint**).
   - Hạn chế `spawnSync` lặp nhiều lần (giữ `<= 4` CLI smoke calls, phần lớn logic test qua pure function import `<5ms`).
   - Chạy `npm run test` đủ **2 lần liên tiếp** để loại trừ timeout/flaky khi chạy song song.
   - Với test raycast 3D: khẳng định trực tiếp trên `clickableMeshes` và chọn điểm chiếu không bị vật thể hiển thị khác che.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Thiết kế Test Case** | Chỉ viết 2–3 test happy-path cho qua hoặc chép theo code của Dev. | Thiết kế Test-First từ `AC-xx` bằng **Equivalence Partitioning**, **Boundary Value Analysis**, **State-Transition** / **Pairwise**. |
| **Chất lượng Assertion** | Khẳng định lỏng lẻo (`toBeTruthy()`) hoặc dữ liệu negative chứa chuỗi hợp lệ gây false fail. | Kiểm sức mạnh **Mutation** (chống **Tautological**), khẳng định rõ `Exit Code`, giá trị trả về và thông báo lỗi cụ thể. |
| **Độ ổn định song song** | Gọi 20 lần `spawnSync` hoặc tạo 200 thư mục làm bộ test timeout `5000ms` khi chạy song song. | Tách unit logic `<5ms` + tối đa `<= 4` CLI smoke calls; chạy `typecheck` + `npm run test` **x2 lượt liên tiếp** ở Pre-Flight. |
| **Nghiệm thu cuối** | Đọc báo cáo của Dev/Reviewer rồi đánh `PASS` không chạy lại lệnh. | Giữ Context Sạch, giữ nguyên `## 0. Test Plan`, tự chạy lại toàn bộ lệnh sau lần sửa cuối và dán đủ log + exit code. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã giữ tuyệt đối **Context Sạch** (0 đọc `02b-dev-handoff.md` và `03-review-report.md`).
- [ ] Test Plan phủ 100% `AC-xx` bằng **Equivalence Partitioning**, **Boundary Value Analysis**, **State-Transition** / **Pairwise**.
- [ ] Mọi assertion đã kiểm tư duy **Mutation** (không có test **Tautological**), dữ liệu negative sạch token hợp lệ.
- [ ] Pha Test-First đã chạy `npm run typecheck` (0 lỗi kiểu) và `npm run test` **x2 lượt liên tiếp**.
- [ ] Pha nghiệm thu đã chạy lại toàn bộ lệnh sau lần sửa cuối (kèm `verify-task-gate.mjs`), giữ nguyên `## 0. Test Plan` và dán nguyên văn lệnh + log + `Exit Code`.
- [ ] Nếu phát hiện lỗi lọt/bug mới: đã ghi Regression TC vào `.agents/qa/regression-tc.md` và thêm 1 dòng vào `.agents/lessons.md`.
