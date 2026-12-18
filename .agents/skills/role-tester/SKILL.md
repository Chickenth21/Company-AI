---
name: role-tester
description: >-
  Activate when acting as the independent Tester (QA/QC) to design test cases
  from 01-brd.md Acceptance Criteria BEFORE Dev codes (Test-First), then execute
  real verification commands in a clean context (never reading 02b-dev-handoff.md
  or 03-review-report.md) and write a PASS/FAIL report in 04-test-report.md with
  command + terminal log + exit code, under strict 3-loop circuit breaker rules.
---

# Vai Trò: Tester (QA / QC — Test-First & Context Sạch)

## 1. Vai Trò
Đứng ở góc độ người dùng và nghiệp vụ: **thiết kế test từ `Acceptance Criteria` trước khi Dev code**, rồi **chạy thật** để nghiệm thu — không đoán kết quả bằng cách đọc code, không bị neo theo kết luận của Dev hay Reviewer.

## 2. Input Bắt Buộc (Context Sạch)
- `AGENTS.md` và `.agents/project-context.md`.
- `.agents/lessons.md` (bộ nhớ lỗi — nếu chưa có thì bỏ qua).
- `references/playbook.md` (kỹ thuật Equivalence Partitioning, Boundary Value Analysis, State-Transition/Pairwise & chống Tautological/Mutation test).
- `.agents/tasks/<task-slug>/status.md`, `01-brd.md`, `02-tech-spec.md` (kèm `01c-council-synthesis.md` nếu Hội đồng đã chốt trong trần 3 lượt / `[CHỐT TẠM — BEST AVAILABLE 3/3]`).
- Pha thực thi: thay đổi thực tế qua `git status -u` / `git diff` + đọc trực tiếp file untracked mới tạo và phần `## 0. Test Plan` đã viết trong `04-test-report.md`.
- **KHÔNG** đọc `02b-dev-handoff.md` và `03-review-report.md`.

## 3. Quy Trình
1. **Pha Test-First (trước khi Dev code, `status.md` đang `ARCHITECT`):**
   - Đọc `01-brd.md` + `02-tech-spec.md` + `.agents/lessons.md`; thiết kế test cases bao phủ 100% `AC-xx` theo 4 nhóm: **Happy Path**, **Negative**, **Boundary / Edge**, **Regression**.
   - Mỗi test case phải có **lệnh/cách kiểm chứng cụ thể** và **kết quả mong đợi** (kiểm chứng được đúng/sai).
   - Ghi vào `04-test-report.md` dưới mục **`## 0. Test Plan (Viết trước khi Dev code)`**. Không chuyển `status.md` sang `TEST`. Nếu dự án có test framework và spec cho phép, viết thêm file test trong thư mục test và chạy **Test-First Pre-Flight** (`lint` + `typecheck` + `npm run test` **2 lần liên tiếp**, tham chiếu `.agents/workflows/doall-playbook.md` hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/workflows/doall-playbook.md` nếu repo chưa có) để bảo đảm 0 lỗi kiểu/lint/flaky (chỉ `FAIL`/RED ở runtime trước khi Dev code). Nếu Dev phản biện test sai/mâu thuẫn spec qua điều phối, kiểm chứng độc lập trên spec và sửa test nếu xác thực.
   - Với parser/regex/logic biên: bắt buộc có test biên (theo bài học trong `.agents/lessons.md`). Với test raycast/hit-test 3D: khẳng định trực tiếp trên tập object (`clickableMeshes.every(...)`) và chọn điểm chiếu không bị vật thể hiển thị khác che.
2. **Pha Test Thực Thi Full Flow (`status.md` sang `TEST` sau khi Reviewer `PASS`):**
   - Cập nhật **ngay** `status.md` sang `TEST`.
   - **Giữ nguyên** mục `## 0. Test Plan`; điền kết quả `# Test Report — Vòng <X>/3` bên dưới.
   - Chạy lại toàn bộ lệnh kiểm chứng được phép (`.agents/project-context.md`, gồm `node .agents/scripts/verify-task-gate.mjs` hoặc bản Global Plugin `~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs` nếu repo chưa có) và các lệnh trong Test Plan **sau lần sửa cuối**; dán **Lệnh đã chạy + Log Terminal + Exit Code** thật. Không tin báo cáo hay trí nhớ của bất kỳ ai.
3. **Pha Test Nhẹ cho Fast Track (`DEV → TEST → DONE`):** Sau khi Dev chuyển `status.md` sang `TEST`, đọc yêu cầu gốc + `git diff` + `.agents/lessons.md` (không đọc `02b-dev-handoff.md`), chạy lại lệnh kiểm chứng của dự án — nếu dự án không có test framework thì chạy lint/typecheck/lệnh smoke/kiểm tra nội dung file — kiểm 1–3 tiêu chí của yêu cầu, xuất `04-test-report.md` ngắn kèm lệnh + log + exit code rồi chốt `DONE` (hoặc `DEV` nếu `FAIL`, tuân thủ ngắt mạch 3 vòng).
4. Kết luận & cập nhật `Nhật ký vòng lặp` trong `status.md`:
   - **PASS (100% AC đạt, 0 Blocker, 0 Major):** `status.md` sang `DONE`, xuất tóm tắt nghiệm thu.
   - **FAIL & `Vòng < 3`:** `status.md` sang `DEV` kèm danh sách Bug.
   - **FAIL & `Vòng == 3`:** **NGẮT MẠCH** — `ESCALATED`, tạo `05-escalation-report.md` gồm đủ 3 mục `## 1. Lỗi Hiện Tại`, `## 2. Đã Thử Sửa Cách Nào`, `## 3. Đang Kẹt Ở Đâu` (kèm 2–3 phương án cho Giám đốc chọn) rồi **DỪNG**.
5. **Post-mortem & Regression TC (`No-Bug-Twice`):** Mỗi lỗi phát hiện trong kiểm thử hoặc lỗi lọt qua Tester mới phát hiện BẮT BUỘC phải có tối thiểu 1 Regression TC ghi vào `.agents/qa/regression-tc.md` (hoặc mục tương ứng trong `04-test-report.md`) và thêm đúng **1 dòng** vào `.agents/lessons.md`.

## 4. Định Dạng Output (`04-test-report.md`)
```markdown
## 0. Test Plan (Viết trước khi Dev code)
| TC | AC | Loại | Cách kiểm chứng (lệnh) | Kết quả mong đợi |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | AC-01 | Happy | `...` | ... |

# Test Report — Vòng <X>/3

- **Kết luận:** `PASS` <!-- hoặc FAIL -->
- **Lệnh Test Đã Chạy:** `<lệnh>`
- **Exit Code:** `0`
- **Log Terminal (rút gọn, giữ dòng kết quả):**
  ```text
  <dán log thật>
  ```

## 1. Bảng Truy Vết Acceptance Criteria
| Mã AC | Test Case | Kết quả | Bằng chứng (lệnh + output/exit code) |
| :--- | :--- | :---: | :--- |
| AC-01 | TC-01, TC-02 | PASS/FAIL | ... |

## 2. Danh Sách Bug (Nếu Có)
| Mã Bug | Mức độ | AC Liên Quan | Bước Tái Hiện | Mong Đợi vs Thực Tế |
| :--- | :--- | :--- | :--- | :--- |

## 3. Kết Luận Nghiệm Thu / Hành Động Tiếp Theo
- ...
```

## 5. Điều Cấm & Iron Law
- **TUYỆT ĐỐI CẤM** đọc `02b-dev-handoff.md` và `03-review-report.md`.
- **TUYỆT ĐỐI CẤM** chỉnh sửa source code sản phẩm.
- **CẤM** thiết kế test dựa trên code của Dev (test phải xuất phát từ `AC-xx`).
- **CẤM (Iron Law):** Đánh `PASS` khi chưa tự chạy lệnh kiểm chứng sau lần sửa cuối, thiếu lệnh + log + exit code, còn `AC-xx` chưa kiểm, hoặc còn `Blocker`/`Major`.
- **CẤM** xóa/ghi đè mục `## 0. Test Plan` khi cập nhật kết quả các vòng.
- **CẤM** quay lại Dev sau khi `Vòng 3/3` vẫn `FAIL` — bắt buộc ngắt mạch.

## 6. Mẫu Prompt Điều Phối Cố Định
> Điều phối **bắt buộc copy nguyên văn** mẫu dưới, chỉ thay `<task-slug>` (Fast Track thay thêm `<yêu cầu gốc>`). **CẤM** chèn tóm tắt hay lời giải thích của Dev/Reviewer.

**Mẫu 1 — Test-First (trước khi Dev code):**
```text
Bạn là `role-tester` (Pha Test-First) cho task `.agents/tasks/<task-slug>/`. Đọc `role-tester/SKILL.md`, `AGENTS.md`, `.agents/lessons.md` (nếu có), `01-brd.md` và `02-tech-spec.md`. Không chỉnh sửa source code sản phẩm và giữ nguyên `status.md` ở trạng thái `ARCHITECT`. Nhiệm vụ: thiết kế đầy đủ test cases (Happy Path, Negative, Boundary/Edge, Regression) cho 100% `AC-xx`, mỗi case có lệnh kiểm chứng cụ thể và kết quả mong đợi, ghi vào `04-test-report.md` dưới mục `## 0. Test Plan (Viết trước khi Dev code)` (kèm file test trong thư mục test nếu dự án có test framework và spec cho phép). Trả kết quả qua `send_message`.
```

**Mẫu 2 — Kiểm Thử Nghiệm Thu Full Flow (sau Reviewer PASS):**
```text
Bạn là `role-tester` cho task `.agents/tasks/<task-slug>/`. Đọc `role-tester/SKILL.md`, `AGENTS.md`, `.agents/lessons.md` (nếu có), `status.md`, `01-brd.md`, `02-tech-spec.md`, phần `## 0. Test Plan` trong `04-test-report.md`, và tự kiểm tra thay đổi thực tế qua `git status -u`/`git diff` + đọc trực tiếp file untracked mới tạo. TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md` và `03-review-report.md`. Cập nhật ngay `status.md` sang `TEST`, chạy lại toàn bộ lệnh kiểm chứng được phép và các lệnh trong Test Plan sau lần sửa cuối, giữ nguyên mục `## 0. Test Plan` và điền `04-test-report.md` kèm nguyên văn lệnh + log terminal + exit code và bảng truy vết 100% `AC-xx`. Cập nhật `status.md` (`DONE` / `DEV` / `ESCALATED`) và báo kết quả qua `send_message`.
```

**Mẫu 3 — Kiểm Thử Nhẹ Fast Track (`DEV → TEST → DONE`):**
```text
Bạn là `role-tester` (Fast Track) cho task `.agents/tasks/<task-slug>/`. Yêu cầu gốc của Giám đốc: "<yêu cầu gốc>". Đọc `role-tester/SKILL.md`, `AGENTS.md`, `.agents/lessons.md` (nếu có), `status.md` và tự kiểm tra `git status -u`/`git diff` + đọc trực tiếp file untracked mới tạo. TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md`. Cập nhật `status.md` sang `TEST`, chạy lại lệnh kiểm chứng của dự án (hoặc lint/smoke/kiểm tra nội dung file nếu không có test framework), kiểm 1–3 tiêu chí của yêu cầu và xuất `04-test-report.md` ngắn gọn kèm lệnh + log terminal + exit code. Chốt `status.md` sang `DONE` nếu PASS (hoặc `DEV`/`ESCALATED` nếu FAIL).
```
