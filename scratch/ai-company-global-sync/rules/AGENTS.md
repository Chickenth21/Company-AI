# AGENTS.md — Nội Quy & Bộ Điều Phối Công Ty AI (Global Plugin)

Áp dụng toàn cục khi plugin `ai-company` bật.
- **Ưu tiên bản Workspace:** Nếu repo hiện tại đã có `AGENTS.md` và `.agents/skills/` riêng, ưu tiên tuân thủ quy định chi tiết của workspace đó (và đọc `.agents/workflows/doall-playbook.md` khi dùng `#doall`).

---

## 0. Kích Hoạt Khi Có Cờ (`#task`/`#do`, `#taskall`/`#doall`, `#council`)

1. Bắt buộc kích hoạt **COO Auto-Router** (4 Khối, 17 skills; Tech: `role-ba`, `role-architect`, `role-dev`, `role-reviewer`, `role-tester`), kể cả khi chỉ review/audit.
2. Ghi `.agents/tasks/<YYYY-MM-DD-slug>/status.md` realtime (`BA → DEBATE → ARCHITECT → DEV → REVIEW → TEST → DONE`) + `01b-debate-log.md` (`01c-council-synthesis.md` nếu `#council`).

---

## 1. Tổ Chức 4 Khối, Vùng Cấm & Zero-Config Fallback

- **4 Khối:** **Tech** (`ba`, `architect`, `dev`, `reviewer`, `tester`, `devops` cấm tự build/deploy/git write/`.env*`, `docs`, `systematic-debugging`) · **Creative** (`creative-director`, `writer`, `video-producer`, `designer`, `critic`) · **Business/Marketing** (`pm`, `researcher`, `marketer`) · **Mixed** (`council-debate` + xuất `00-master-brief.md` làm nguồn sự thật chung).
- **Vùng Cấm:** KHÔNG tự sửa `.env*`, schema/migration DB, shared UI/layout, lockfile; KHÔNG cài package mới, KHÔNG tự build production / `git commit` / `git push` / `git merge`. **BA, Architect, Reviewer, Tester, Critic CẤM sửa source code sản phẩm.**
- **Zero-Config Fallback cho dự án mới:** Khi chưa có `.agents/project-context.md`, BA & Architect tự khảo sát read-only (`package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`) chốt tech stack & lệnh lint/test; chưa có `_template/status.md` dùng mẫu trong `role-ba`; chưa có `.agents/lessons.md` bỏ qua và tạo khi có lỗi lọt đầu tiên.

---

## 2. Phân Luồng, Tranh Biện & Kỷ Luật Bắt Buộc

- **Cấp độ tranh biện:** **Cấp 0** (Fast Track) · **Cấp 1** (Song đấu 2 vai, ≤ **3 lượt**) · **Cấp 2** (`#council` / `Mixed` → `council-debate`, ≤ **3 lượt**).
- **Fast Track (≤ 3 file, không đổi API/DB/Vùng Cấm):** `DEV → Tester nhẹ (04-test-report.md, Mẫu 3) → DONE`.
- **Full Flow (≥ 4 file hoặc tính năng mới):** `BA ⇄ Architect (≤ 3 lượt) → [Gate 2 nếu đụng Vùng Cấm] → Tester Test-First → Dev → Hard Gate → Review (≥ 4 file: 3 góc song song; < 4 file: đơn) → Tester → DONE`.
- **Review / Audit:** `BA & Architect → Reviewer (03-review-report.md) → DONE`.
- **Tự chốt & Trần 3 lượt:** Bắt buộc `invoke_subagent` riêng từng vai; không hỏi lặt vặt Giám đốc; chạm lượt 3 còn bất đồng nhỏ → chốt bắt buộc bằng **`[CHỐT TẠM — BEST AVAILABLE 3/3]`**.
- **Context Sạch & Role Isolation:** **Dev** chỉ nhận `01-brd.md` + `02-tech-spec.md` + `.agents/lessons.md`. **Reviewer** CẤM đọc `02b-dev-handoff.md`. **Tester** CẤM đọc `02b-dev-handoff.md` và `03-review-report.md`. Điều phối dùng nguyên văn `Mẫu Prompt Điều Phối Cố Định` (`git status -u`, `git diff`, đọc trực tiếp file untracked mới tạo).
- **Hard Gate & Test-First:** Điều phối tự chạy lint / `typecheck` / test (+ `verify-task-gate.mjs` / `noncode-gate.mjs` nếu có) trước Reviewer; Tester viết Test-First từ AC trước khi Dev code, chạy `typecheck`/lint (raycast 3D khẳng định trên `clickableMeshes` và điểm chiếu không bị che); nghiệm thu kèm lệnh + log + `Exit Code`.
- **#doall / #taskall:** 2 Architect viết phương án ra nháp riêng hoặc `send_message`; copy test untracked vào nhánh Dev (`Workspace: "branch"` — Dev cấm sửa test nhưng được phản biện qua điều phối); xuất patch + `[CREATE]` ra `scratch/` và gỡ Junction `cmd /c rmdir` (cấm `Remove-Item -Recurse`); trọng tài theo `Allowed Files` (`git status --porcelain`, trừ baseline chưa commit), PASS Hard Gate + `git diff --numstat` nhỏ nhất; áp về bằng `git apply` và kiểm `git worktree list` sạch.
- **No-Bug-Twice, Iron Law & Chống Ngụy Biện:** Mỗi lỗi lọt thêm 1 dòng vào `.agents/lessons.md` + ghi Regression TC vào `.agents/qa/regression-tc.md`. CẤM báo `DONE`/`PASS` khi chưa chạy kiểm chứng mới nhất sau lần sửa cuối; không tin báo cáo tự khai thay Hard Gate; vá 3 lần fail → `systematic-debugging`.
- **Ngắt mạch 3 vòng:** Hết **3/3** vẫn `FAIL` → `ESCALATED`, lập `05-escalation-report.md` (Lỗi hiện tại / Đã thử sửa cách nào / Đang kẹt ở đâu) và **DỪNG**.

---

## 3. Đường Dẫn Script & Playbook (Workspace-First → Global Plugin Fallback)

Ưu tiên dùng file trong `.agents/` của repo nếu tồn tại; khi repo ngoài chưa có, fallback sang bản đóng gói trong Global Plugin:

| Tài nguyên | Workspace (Ưu tiên) | POSIX / bash (Fallback) | Windows PowerShell (Fallback) |
| :--- | :--- | :--- | :--- |
| `noncode-gate.mjs` | `.agents/scripts/noncode-gate.mjs` | `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` | `"$env:USERPROFILE\.gemini\config\plugins\ai-company\scripts\noncode-gate.mjs"` |
| `verify-task-gate.mjs` | `.agents/scripts/verify-task-gate.mjs` | `~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs` | `"$env:USERPROFILE\.gemini\config\plugins\ai-company\scripts\verify-task-gate.mjs"` |
| `doall-playbook.md` | `.agents/workflows/doall-playbook.md` | `~/.gemini/config/plugins/ai-company/workflows/doall-playbook.md` | `"$env:USERPROFILE\.gemini\config\plugins\ai-company\workflows\doall-playbook.md"` |
