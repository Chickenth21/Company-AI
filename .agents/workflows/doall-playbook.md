# Playbook Đa Phương Án (`#doall` / `#taskall`) — Công Ty AI v3

Tài liệu chi tiết quy trình `#doall` / `#taskall` (tách khỏi `AGENTS.md` để tiết kiệm token nền). Chỉ đọc file này khi task sử dụng cờ `#doall` hoặc `#taskall`.

---

## 1. Smart Triage Trước Khi Fan-Out
- Trước khi chia 2–3 nhánh Dev, **BA + Architect** đánh giá quy mô:
  - Nếu task chạm **`< 5` file** độc lập và **rủi ro kiến trúc thấp** (không đổi schema/API cốt lõi, không có 2 hướng thiết kế đối lập) → ghi nhận hạ cấp về luồng đơn **`#do` Full Flow** để tránh lãng phí token fan-out.
  - Giữ chế độ `#doall` khi chạm **`≥ 5` file**, bài toán kiến trúc có đánh đổi rõ rệt, hoặc Giám đốc chỉ định rõ đa phương án.

## 2. Giai Đoạn Kiến Trúc (2 `role-architect` Độc Lập)
1. Điều phối gọi **2 `role-architect` subagent độc lập** (không đọc bản của nhau).
2. Mỗi bên viết Phương án A / B ra file nháp riêng hoặc trả qua `send_message` (gồm danh sách file, Vùng Cấm, đánh giá hiệu năng), rồi điều phối ghi tuần tự vào `01b-debate-log.md`.
3. Chọn duy nhất **1** `02-tech-spec.md` theo 4 tiêu chí cố định trong `role-architect/SKILL.md`:
   1. Chạm Vùng Cấm / cài package mới (không chạm thắng).
   2. Số file sửa/tạo (ít hơn thắng).
   3. Rủi ro hiệu năng CPU/RAM/GPU/DB/Network/`dispose()` (thấp hơn thắng).
   4. Độ phức tạp & tái sử dụng helper sẵn có (đơn giản hơn thắng; hòa → Phương án A).

## 3. Test-First Pre-Flight Gate (Chống Trượt FPY 0%)
1. `role-tester` viết Test-First (`## 0. Test Plan` trong `04-test-report.md` + file test mới trong `tests/`) từ `01-brd.md` và `02-tech-spec.md` (giữ `status.md` ở `ARCHITECT`).
2. **Pre-Flight bắt buộc trước khi fan-out sang nhánh Dev:**
   - Chạy `npm run lint` (`exit 0`) và `npm run typecheck` (`exit 0`) trên toàn bộ suite kể cả file test mới (test mới chỉ được phép `FAIL` ở runtime/RED, cấm lỗi kiểu/lint).
   - Chạy `npm run test` **2 lần liên tiếp** để loại trừ lỗi timeout/flaky và dữ liệu negative khớp nhầm.
   - Test raycast 3D bắt buộc khẳng định trực tiếp trên tập object (`clickableMeshes.every(...)`) và kiểm chứng điểm chiếu không bị che.
3. Sau khi Pre-Flight đạt, điều phối lưu baseline chưa commit của workspace chính (`scratch/v2-baseline/` hoặc tương đương) và copy file test untracked vào từng nhánh Dev.

## 4. Thực Thi Song Song Trong Worktree (`Workspace: "branch"`)
1. Gọi **2–3 `role-dev` độc lập song song** với `Workspace: "branch"` cùng đọc `01-brd.md` + `02-tech-spec.md` + `.agents/lessons.md`.
2. **Cấm sửa file test Test-First:** Dev tuyệt đối không sửa file test do Tester tạo hay test baseline. Nếu phát hiện test sai/mâu thuẫn spec → ghi bằng chứng và phản biện qua điều phối để Tester kiểm chứng.
3. Nếu tạo symlink hoặc NTFS Junction tạm (như `office-visualizer\node_modules`) trong nhánh để chạy test:
   - Trước khi thoát nhánh, **xuất toàn bộ file sửa/tạo (`[CREATE]` + `[MODIFY]`)**, `changed-files.txt`, `numstat` và log Hard Gate ra vị trí bền vững `scratch/<nhánh>/`.
   - Xóa file test tạm copy vào nếu không thuộc phần Dev sở hữu.
   - **Gỡ Junction bằng `cmd /c rmdir "<đường_dẫn_junction>"`** trên Windows (hoặc `unlink` trên POSIX). **TUYỆT ĐỐI CẤM `Remove-Item -Recurse`** để tránh xóa nhầm thư mục gốc.

## 5. Trọng Tài Công Cụ & Hợp Nhất Về Workspace Chính
1. **Trọng tài thuần công cụ (không dùng LLM cảm tính):**
   - Loại nhánh sửa ngoài `Allowed Files` khi đối chiếu `git status --porcelain` (trừ baseline chưa commit của workspace chính).
   - Chạy Hard Gate (`lint`, `typecheck`, `test` + test Test-First) trên từng nhánh; chỉ giữ nhánh **PASS 100%**.
   - Nếu nhiều nhánh PASS → chọn nhánh có tổng dòng thay đổi thuần (`git diff --numstat`, trừ baseline và `.agents/tasks/**`) nhỏ nhất; hòa → ít file hơn → nhánh số nhỏ hơn.
   - Nếu tất cả nhánh FAIL → tính 1 vòng `FAIL`, chọn nhánh ít lỗi nhất sửa tiếp; chạm `3/3` → `ESCALATED`.
2. **Đưa code thắng về workspace chính:**
   - Trích patch UTF-8 phần của Dev (trừ baseline) + copy `[CREATE]` từ `scratch/` → chạy `git apply --check` rồi `git apply` (loại `.agents/tasks/**`, **không** `commit`/`merge`/`push`).
   - Chạy lại Hard Gate trên workspace chính → Review 3 góc song song (`role-reviewer`) → Tester nghiệm thu (`role-tester`) → chạy `node .agents/scripts/verify-task-gate.mjs`.
3. **Dọn worktree & `scratch/<nhánh>/` sau khi áp code:**
   - Kiểm tra `git worktree list`: nếu còn worktree/branch tạm (`workflow-self-*` hoặc `_wt-*`), gỡ mọi Junction còn sót bằng `cmd /c rmdir` trước, rồi chạy `git worktree remove --force` và `git branch -D`.
   - **Dọn `scratch/<nhánh>/` sau `DONE`:** ngay sau khi task đạt `DONE`, bắt buộc xóa sạch mọi thư mục staging tạm của nhánh (`scratch/<nhánh>/`, `scratch/v2-baseline/`, v.v.) để tránh tích tụ rác dữ liệu; **TUYỆT ĐỐI giữ nguyên `scratch/ai-company-global-sync/`**.
   - Xác minh sạch sẽ bằng `node .agents/scripts/verify-task-gate.mjs --task <slug> --check-worktrees`.
   - *(Fallback Global Plugin: nếu repo hiện tại chưa có `.agents/scripts/verify-task-gate.mjs`, dùng `~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs` trên bash hoặc `"$env:USERPROFILE\.gemini\config\plugins\ai-company\scripts\verify-task-gate.mjs"` trên Windows PowerShell.)*
