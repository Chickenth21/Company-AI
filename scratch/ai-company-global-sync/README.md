# AI Company (`ai-company` v2.1.0 — Công Ty AI v3) — Global Plugin

Gói nhân sự AI tự chủ gồm **17 skills thuộc 4 Khối phòng ban** (`Tech`, `Creative`, `Business & Marketing`, `Mixed`), kỹ năng `council-debate` + `systematic-debugging`, `Iron Law` + `Bảng Chống Ngụy Biện`, và `PreInvocation` hook (`hooks/check-task-flag.cjs`, giới hạn `MAX_STDIN_BYTES = 65536`) tự động nhắc quy trình khi dùng `#task` / `#do`, `#taskall` / `#doall`, `#council`.

## Cơ chế v3
- **2-Tier Token Diet & Zero-Config Fallback:** `rules/AGENTS.md` gọn `<= 8,000B`; ưu tiên `AGENTS.md` và `.agents/workflows/doall-playbook.md` của workspace nếu có, tự động fallback read-only cho repo mới.
- **4 Khối & 17 Skills:** Tech (`ba`, `architect`, `dev`, `reviewer`, `tester`, `devops`, `docs`, `systematic-debugging`), Creative (`creative-director`, `writer`, `video-producer`, `designer`, `critic`), Business (`pm`, `researcher`, `marketer`), Mixed (`council-debate`).
- **Context Sạch & Test-First Pre-Flight:** Reviewer/Tester cấm đọc `02b-dev-handoff.md`; Tester chạy `typecheck` + `lint` + `npm run test` x2 trước khi fan-out `#doall`.
- **CLI Gates & Playbook Đóng Gói Sẵn (0-dep):** Đóng gói sẵn `scripts/verify-task-gate.mjs`, `scripts/noncode-gate.mjs`, `workflows/doall-playbook.md` (hỗ trợ chạy từ mọi thư mục dự án, không cần `node_modules`), cùng `.agents/qa/metrics.tsv` và nguyên tắc `No-Bug-Twice` (`.agents/lessons.md` + `regression-tc.md`).
- **Ngắt mạch 3 vòng:** Chạm `3/3` còn lỗi → `ESCALATED` (`05-escalation-report.md`).

## Quy ước đường dẫn Workspace-First → Global Plugin Fallback

Nếu dự án đã có `.agents/scripts/...` hoặc `.agents/workflows/doall-playbook.md` thì ưu tiên bản workspace; nếu chưa có thì gọi bản đóng gói trong Global Plugin:

| Thành phần | POSIX / bash | Windows PowerShell |
| :--- | :--- | :--- |
| `noncode-gate.mjs` | `~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs` | `"$env:USERPROFILE\.gemini\config\plugins\ai-company\scripts\noncode-gate.mjs"` |
| `verify-task-gate.mjs` | `~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs` | `"$env:USERPROFILE\.gemini\config\plugins\ai-company\scripts\verify-task-gate.mjs"` |
| `doall-playbook.md` | `~/.gemini/config/plugins/ai-company/workflows/doall-playbook.md` | `"$env:USERPROFILE\.gemini\config\plugins\ai-company\workflows\doall-playbook.md"` |

## Cách sử dụng ở bất kỳ dự án nào
1. Mở bất kỳ thư mục dự án nào trong Antigravity.
2. Giao việc bằng 1 cờ:
   - `#do <yêu cầu>` / `#task <yêu cầu>` — Fast Track hoặc Full Flow / Audit.
   - `#doall <yêu cầu>` / `#taskall <yêu cầu>` — Đa Phương Án (2 Architect, 2–3 Dev `Workspace: "branch"`, trọng tài `git diff --numstat`).
   - `#council <yêu cầu>` — Hội đồng Đa góc (`01c-council-synthesis.md`, trần 3 lượt).
3. Theo dõi trực quan trên `3D Office Visualizer` (`office-visualizer/`, hỗ trợ 17 nhân sự, tab `00-brief`, Idle Frame-Throttling và gợi ý `onboard-project.mjs`).
