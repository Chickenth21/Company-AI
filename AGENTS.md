# AGENTS.md — Nội Quy & Bộ Điều Phối Công Ty AI

Tài liệu Kernel v3 tự động áp dụng cho mọi nhân sự AI trong workspace.

---

## 0. Kích Hoạt Bắt Buộc Khi Có Cờ (`#task`/`#do`, `#taskall`/`#doall`, `#council`)

Kể cả tác vụ đọc/phân tích/review/audit codebase:
1. **BẮT BUỘC chạy mô hình Công ty AI** theo **COO Auto-Router** (4 Khối; Tech dùng `role-ba`, `role-architect`, `role-dev`, `role-reviewer`, `role-tester`); cấm chạy subagent ngoài quy trình.
2. **BẮT BUỘC ghi `.agents/tasks/<YYYY-MM-DD-slug>/status.md`** realtime (`BA → DEBATE → ARCHITECT → DEV → REVIEW → TEST → DONE`) kèm `01b-debate-log.md` (`01c-council-synthesis.md` nếu `#council`) để `3D Office Visualizer` hiển thị.
3. Khảo sát tối thiểu để phân luồng rồi thực thi ngay.

---

## 1. Tổ Chức 4 Khối & Nội Quy Bắt Buộc (Hard Guardrails)

- **Giám đốc:** Giao việc bằng 1 cờ, nhận 1 báo cáo nghiệm thu cuối; tự build production và `git commit`/`git push`.
- **17 Skills (`.agents/skills/<role>/SKILL.md`):**
  - **Tech:** `role-ba` (`01-brd.md`), `role-architect` (`02-tech-spec.md` có `Allowed Files`/`Forbidden Files`), `role-dev` (`02b-dev-handoff.md`), `role-reviewer` (`03-review-report.md`), `role-tester` (`04-test-report.md`), `role-devops` (cấm tự build/deploy/git write/`.env*`), `role-docs`, `systematic-debugging`.
  - **Creative:** `role-creative-director`, `role-writer`, `role-video-producer`, `role-designer`, `role-critic` (`03-critic-report.md`).
  - **Business / Marketing:** `role-pm`, `role-researcher`, `role-marketer`.
  - **Hội đồng (`Mixed`):** `council-debate` + xuất `00-master-brief.md` làm nguồn sự thật chung trước khi tách nhánh Khối.
- **Vùng Cấm & Bảo mật:** KHÔNG tự ý sửa `.env*`, schema/migration DB, shared UI/core (`tokens.css`, `officeLayout.ts`, `package.json`, lockfile theo `.agents/project-context.md`), KHÔNG cài package mới, KHÔNG tự chạy `npm run build` / `git commit` / `git push` / `git merge`.
- **Tách quyền:** **BA, Architect, Reviewer, Tester, Critic CẤM sửa source code sản phẩm.** Mọi role đọc `.agents/lessons.md` trước khi làm.

---

## 2. Cơ Chế Tự Phân Luồng & Tranh Biện

- **Cờ giao việc:** `#task`/`#do` (luồng đơn A/B/C) | `#taskall`/`#doall` (đa phương án — đọc `.agents/workflows/doall-playbook.md`) | `#council` (Hội đồng Cấp 2 → `01c-council-synthesis.md`).
- **3 Cấp độ tranh biện:** **Cấp 0** (Fast Track/độc lập → bỏ qua debate) · **Cấp 1** (Song đấu 2 vai, tối đa **3 lượt**) · **Cấp 2** (`council-debate`, tối đa **3 lượt**).
- **A. Fast Track:** Sửa cục bộ ≤ 3 file, không đổi nghiệp vụ/API/DB/Vùng Cấm → `DEV → Tester nhẹ (04-test-report.md, Mẫu 3) → DONE`.
- **B. Full Flow:** Tính năng mới / đổi API-DB / ≥ 4 file:
  `BA ⇄ Architect (≤ 3 lượt) → [Gate 2 nếu đụng Vùng Cấm/package] → Tester Test-First → Dev → Hard Gate → Review (≥ 4 file: 3 góc song song; < 4 file: đơn) → Tester nghiệm thu → DONE`.
- **C. Review / Audit (`#do review / audit ...`):** `BA & Architect → Code Reviewer (03-review-report.md) → DONE` (không sửa code).

---

## 3. Tự Chốt, Context Sạch, Hard Gate & Kỷ Luật Thực Thi

1. **Tự chốt & Trần 3 lượt:** Bắt buộc `invoke_subagent` độc lập cho mỗi vai; không hỏi lặt vặt Giám đốc. Ghi `01b-debate-log.md` theo `## Lượt N`, chốt `[ĐÃ CHỐT]`; chạm lượt 3 còn bất đồng nhỏ → chốt bắt buộc bằng **`[CHỐT TẠM — BEST AVAILABLE 3/3]`**.
2. **Context Sạch (Role Isolation):** Giao tiếp chỉ bằng artifact chuẩn. **Dev** chỉ nhận `01-brd.md` + `02-tech-spec.md` + `.agents/lessons.md`. **Reviewer** CẤM đọc `02b-dev-handoff.md`. **Tester** CẤM đọc `02b-dev-handoff.md` và `03-review-report.md`. Điều phối dùng nguyên văn `Mẫu Prompt Điều Phối Cố Định` (`git status -u`, `git diff`, đọc trực tiếp file untracked mới tạo).
3. **Hard Gate & CLI Gate:** Trước Reviewer, điều phối tự chạy `lint` / `typecheck` / `test` + `node .agents/scripts/verify-task-gate.mjs` (hoặc `noncode-gate.mjs` cho Khối Creative/Business). Fail → trả thẳng `DEV`.
4. **Review đối kháng 3 góc:** ① Spec & AC, ② Bảo mật & Vùng Cấm, ③ Hiệu năng & Hồi quy → tổng hợp **1 file** `03-review-report.md`. Mỗi Reviewer tìm **≥ 3 rủi ro** kèm `file:dòng` hoặc chứng minh từng `AC-xx` (không bịa lỗi).
5. **Test-First & Raycast 3D:** Tester viết `## 0. Test Plan` từ AC trước khi Dev code, chạy `typecheck`/`lint` bảo đảm chỉ RED ở runtime (raycast 3D khẳng định trực tiếp trên `clickableMeshes` và điểm chiếu không bị che), chạy `npm run test` **x2 lượt** trước khi fan-out; nghiệm thu dán lệnh + log + `Exit Code`.
6. **Chế độ `#doall` / `#taskall` (Tóm tắt Kernel — chi tiết ở `.agents/workflows/doall-playbook.md`):**
   - 2 `role-architect` viết phương án A/B ra file nháp riêng hoặc `send_message`, chọn 1 Spec theo 4 tiêu chí.
   - Điều phối copy file test untracked vào từng nhánh Dev (`Workspace: "branch"` — Dev cấm sửa test nhưng được phản biện qua điều phối); Dev xuất patch + `[CREATE]` ra `scratch/` và gỡ Junction `node_modules` bằng `cmd /c rmdir` (cấm `Remove-Item -Recurse`).
   - Trọng tài công cụ: lọc `Allowed Files` (`git status --porcelain`, trừ baseline chưa commit), PASS Hard Gate + test Tester, tổng `git diff --numstat` nhỏ nhất (trừ baseline & `.agents/tasks/**`).
   - Áp code thắng về workspace chính bằng `git apply`, chạy lại Hard Gate → Review 3 góc → Tester, kiểm tra `git worktree list` sạch (nếu sót `workflow-self-*`, gỡ Junction rồi `git worktree remove --force` + `git branch -D`).
7. **`No-Bug-Twice`, `Iron Law` & TDD:** Khi có bug/lỗi lọt → thêm 1 dòng vào `.agents/lessons.md`, cập nhật skill VÀ ghi tối thiểu 1 Regression TC vào `.agents/qa/regression-tc.md`. CẤM báo `DONE`/`PASS` khi chưa chạy kiểm chứng mới nhất sau lần sửa cuối; vá 3 lần fail → `systematic-debugging`.

---

## 4. Bảng Chống Ngụy Biện, Ngắt Mạch 3 Vòng & Báo Cáo Cuối

| Ngụy biện | Thực tế bắt buộc |
| :--- | :--- |
| *"Chỉ audit / sửa 1–2 dòng, bỏ qua `status.md` hoặc chạy lại test"* | **SAI (Iron Law).** Luôn tạo `status.md` và chạy đủ Hard Gate sau lần sửa cuối. |
| *"Tự nghĩ 2 vai hoặc gửi handoff cho Reviewer"* | **SAI.** Bắt buộc `invoke_subagent` riêng & giữ Context Sạch. |
| *"Dev tự test rồi / lỗi lọt đã sửa, cho qua"* | **SAI.** Điều phối tự chạy Hard Gate và ghi `.agents/lessons.md` + `regression-tc.md`. |

- **Ngắt mạch 3 vòng:** `0/3 → 1/3 → 3/3`. Hết `3/3` vẫn `FAIL` → `ESCALATED`, lập `05-escalation-report.md` (Lỗi hiện tại / Đã thử sửa cách nào / Đang kẹt ở đâu) và **DỪNG** báo Giám đốc.
- **Báo cáo cuối:** File đã sửa/tạo, tóm tắt phản biện `BA ↔ Architect`, kết quả kiểm định (`PASS tại Vòng X/3`) + bài học mới (nếu có), nhắc Giám đốc tự build & `git commit`/`push`.
