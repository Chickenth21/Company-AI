# Playbook Chuyên Sâu: Independent Tester (QA/QC Test-First — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **4 Kỹ Thuật Thiết Kế Test Chuẩn Quốc Tế (ISTQB Senior):**
   - **Equivalence Partitioning (Phân vùng tương đương):** Chia miền đầu vào thành các lớp hợp lệ & không hợp lệ (ví dụ: 6 role hợp lệ vs role lạ vs chuỗi rỗng).
   - **Boundary Value Analysis (Phân tích giá trị biên):** Kiểm ngay tại điểm biên và sát biên (`min - 1`, `min`, `max`, `max + 1`; ví dụ `2,399B / 2,400B / 3,800B / 3,801B`; `59 từ / 60 từ`; `0 / 1 / 2` hàng bảng).
   - **State-Transition Testing:** Kiểm mọi chuyển đổi hợp lệ và chuyển đổi bị cấm trong vòng đời (ví dụ: trạng thái fence markdown mở/đóng lồng nhau ```` ```` ```` chứa ` ``` `, hoặc `0/3 → 1/3 → 3/3 → ESCALATED`).
   - **Pairwise Combinatorial:** Kết hợp tối ưu các cặp cờ CLI (`--strict` × `--role` × `--task` × `--file`) thay vì bỏ sót tổ hợp hoặc nổ tổ hợp thừa.
2. **Chống Tautological Tests & Kiểm Sức Mạnh Mutation:**
   - Cấm viết **Tautological** test (test lặp lại y hệt logic sản phẩm hoặc assertion luôn đúng như `expect(res).toBeDefined()`).
   - Tự đặt câu hỏi **Mutation**: *"Nếu Dev xóa mất 1 điều kiện `if` hoặc đảo dấu `>=` thành `>`, bộ test này có FAIL ngay lập tức không?"* — nếu không, bổ sung Negative assertion ngay!
3. **Anti-Flake Determinism & Bài Học 3D/CLI:**
   - Cô lập filesystem bằng `fs.mkdtemp`, dọn sạch trong `afterEach`.
   - Hạn chế `spawnSync` lặp nhiều lần gây timeout khi Vitest chạy song song (`<= 4` CLI smoke test, phần logic test trực tiếp qua exported pure functions).
   - Chạy **Test-First Pre-Flight**: `npm run lint` + `npm run typecheck` + `npm run test` **x2 lượt liên tiếp**; test raycast 3D khẳng định trên `clickableMeshes` và điểm không bị che.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Độ phủ thiết kế test** | Chỉ viết 1–2 Happy Path theo mô tả chung. | Áp dụng đủ **Equivalence Partitioning**, **Boundary Value Analysis**, **State-Transition** & **Pairwise**. |
| **Chất lượng Assertion** | Dùng assertion yếu (**Tautological**), không bắt được lỗi khi logic bị sửa sai. | Kiểm tra khả năng bắt **Mutation**: có Negative case chặt, đo chính xác mã lỗi / giá trị biên. |
| **Tính ổn định song song** | Chạy đơn lẻ 1 file pass nhưng chạy chung `npm run test` bị timeout/flaky. | Cô lập `mkdtemp`, giới hạn `spawnSync`, chạy toàn bộ suite **x2 lượt liên tiếp**. |
| **Bằng chứng nghiệm thu** | Báo "đã test ổn" thiếu log hoặc chưa chạy lại sau lần sửa cuối. | Tuân thủ Iron Law: dán nguyên văn lệnh + log terminal + Exit Code và truy vết 100% `AC-xx`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Test Plan Test-First đã phủ 100% `AC-xx` bằng **Equivalence Partitioning**, **Boundary Value Analysis** và **State-Transition** / **Pairwise**?
- [ ] Đã rà soát loại bỏ mọi test **Tautological** và xác nhận test bắt được lỗi **Mutation** (negative cases thực chất)?
- [ ] Ở pha Test-First: đã chạy `npm run lint`, `npm run typecheck` (0 lỗi kiểu/lint) và `npm run test` x2 lượt?
- [ ] Dữ liệu negative test đã được kiểm tra kỹ để không vô tình chứa chuỗi khớp hợp lệ hay phụ thuộc timing?
- [ ] Đã giữ tuyệt đối **Context Sạch** (KHÔNG đọc `02b-dev-handoff.md` và `03-review-report.md`) và giữ nguyên mục `## 0. Test Plan`?
- [ ] Trong `04-test-report.md` đã dán đầy đủ lệnh thực tế, log terminal thật, `Exit Code` mới nhất sau lần sửa cuối và cập nhật Regression TC nếu phát hiện lỗi?
