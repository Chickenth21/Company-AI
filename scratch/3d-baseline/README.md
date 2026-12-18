# Sổ Tay Điều Hành Công Ty AI v3 (4 Khối Phòng Ban & 17 Skills)

Hệ thống vận hành theo mô hình **1 Giám đốc (Bạn) + COO Auto-Router + 17 Skills Nhân Sự AI (4 Khối)**, tuân thủ chuẩn tự động nạp của Antigravity (`AGENTS.md` + `.agents/skills/`). Giám đốc chỉ cần giao việc bằng **`#task` / `#do`**, **`#doall` / `#taskall`** (đa phương án), hoặc **`#council`** (Hội đồng đa góc); đội ngũ tự phân loại Khối & quy mô, tranh luận tối đa **3 lượt** (`[CHỐT TẠM — BEST AVAILABLE 3/3]` nếu chạm trần), chạy **Test-First Pre-Flight** + **CLI Gates** (`verify-task-gate.mjs`, `noncode-gate.mjs`) và kiểm định tối đa **3 vòng** kèm luật **Mandatory Regression TC (`No-Bug-Twice`)**.

---

## 1. Sơ Đồ Luồng Làm Việc Tự Chủ v3

```mermaid
flowchart TD
    CEO["Giám đốc: #task / #doall / #council"] --> TRIAGE{"COO Auto-Router (4 Khối)"}
    TRIAGE -- "Việc nhỏ (<= 3 file, không đổi API/DB)" --> FAST["Fast Track: Dev -> Tester nhẹ -> DONE"]
    TRIAGE -- "Việc lớn / Tính năng mới" --> HUD["Họp nội bộ (<= 3 lượt): BA <-> Architect / Hội đồng"]
    HUD --> SPEC["01-brd.md + 02-tech-spec.md (Allowed/Forbidden Files)"]
    SPEC --> SAFE{"Đụng Vùng Cấm / Package mới?"}
    SAFE -- "Có (hoặc dặn duyệt trước)" --> G2["WAIT_GATE_2: Chờ Giám đốc duyệt"]
    SAFE -- "Không (Auto-Run)" --> TF["Tester Test-First + Pre-Flight (lint + typecheck + test x2)"]
    G2 -- "ok / duyệt" --> TF
    TF --> DEV["Dev triển khai (hoặc #doall 2-3 Dev + trọng tài numstat)"]
    DEV --> HG["Hard Gate + CLI verify-task-gate.mjs / noncode-gate.mjs"]
    HG -- "FAIL" --> DEV
    HG -- "PASS" --> REV["Review (3 góc song song nếu >= 4 file) / Critic Rubric"]
    REV -- "FAIL (< 3 vòng)" --> DEV
    REV -- "PASS" --> TEST["Tester nghiệm thu (lệnh + log + exit code)"]
    TEST -- "FAIL (< 3 vòng)" --> DEV
    TEST -- "PASS" --> DONE["DONE + ghi .agents/qa/metrics.tsv"]
    REV -- "FAIL (3/3)" --> ESC["ESCALATED: 05-escalation-report.md"]
    TEST -- "FAIL (3/3)" --> ESC
```

---

## 2. Cơ Cấu 17 Skills Theo 4 Khối & Đầu Ra

| Khối | Skills kích hoạt | Nhiệm vụ trọng tâm | Đầu ra & QA Gate |
| :--- | :--- | :--- | :--- |
| **Tech (Cốt lõi & On-Demand)** | `role-ba`, `role-architect`, `role-dev`, `role-reviewer`, `role-tester`, `role-devops`, `role-docs`, `systematic-debugging` | Phân tích BRD, thiết kế Tech Spec, lập trình, review 3 góc, Test-First, CI/CD runbook (cấm tự build/deploy/git write/`.env*`), đồng bộ docs, debug gốc rễ | `01-brd.md`, `02-tech-spec.md`, `02b-dev-handoff.md`, `03-review-report.md`, `04-test-report.md` · `verify-task-gate.mjs` |
| **Creative** | `role-creative-director`, `role-writer`, `role-video-producer`, `role-designer`, `role-critic` | Định hướng sáng tạo, kịch bản/copy, storyboard video (timecode/VO/SFX), UI/visual spec, kiểm duyệt Rubric 5 tiêu chí | `brand-bible.md`, `story-bible.md`, `03-critic-report.md` · `noncode-gate.mjs` |
| **Business & Marketing** | `role-pm`, `role-researcher`, `role-marketer` | Chiến lược sản phẩm & KPI, nghiên cứu đối thủ kèm `[Fact]`/`[Suy luận]`, kế hoạch GTM/funnel/CTA | Strategy Brief, Research Report, Marketing Plan · `noncode-gate.mjs` |
| **Liên phòng ban (Mixed)** | `council-debate` + COO Auto-Router | Xuất `00-master-brief.md` làm nguồn sự thật chung, họp Hội đồng Cấp 2 (trần 3 lượt) trước khi tách nhánh Khối | `00-master-brief.md`, `01b-debate-log.md`, `01c-council-synthesis.md` |

---

## 3. Bộ Công Cụ CLI 0-Dependency (`.agents/scripts/`)

| Lệnh CLI | Mục đích | Ghi chú an toàn |
| :--- | :--- | :--- |
| `node .agents/scripts/verify-task-gate.mjs --task <slug>` | Kiểm tra `status.md`, `01b-debate-log.md <= 3` lượt + token chốt, `--check-scope` (`Allowed/Forbidden Files`), `04-test-report.md` (`Exit Code`), `AGENTS.md < 16384B`, `--check-worktrees` | Thuần Node built-in, chỉ đọc (`exit 0/1`) |
| `node .agents/scripts/noncode-gate.mjs --file <md> --critic <report>` | Kiểm heading, không còn `TBD`/`TODO`/`<...>`, `[Fact]`/`[Suy luận]`, `KPI`/`CTA`, `Timecode`/`Shot`, Rubric 5 tiêu chí trong `03-critic-report.md` | Thuần Node built-in (`exit 0/1`) |
| `node .agents/scripts/onboard-project.mjs --target <dir>` | Quét `package.json`/`pyproject.toml`/`go.mod` và khởi tạo khung `.agents/` cho dự án ngoài | Mặc định `--dry-run` (0 ghi đĩa); truyền `--apply` mới tạo file (không ghi đè) |

---

## 4. Khởi Động Nhanh & Cách Giám Đốc Giao Việc

1. **Kiểm tra hồ sơ dự án:** Đảm bảo [.agents/project-context.md](./.agents/project-context.md) khai báo Tech stack, Vùng Cấm và lệnh kiểm tra.
2. **Giao việc bằng 1 cờ duy nhất:**
   - `#task <yêu cầu>` / `#do <yêu cầu>` — Luồng đơn (tự phân loại **Fast Track**, **Full Flow**, hoặc **Review / Audit**).
   - `#doall <yêu cầu>` / `#taskall <yêu cầu>` — Đa phương án (xem chi tiết tại `.agents/workflows/doall-playbook.md`).
   - `#council <yêu cầu>` — Hội đồng đa góc (`council-debate`, xuất `01c-council-synthesis.md`).
3. **Theo dõi trên 3D Office Visualizer:** Chạy `npm run dev` trong `office-visualizer/` và mở `http://localhost:5173` (hỗ trợ **Đội ngũ 17 nhân sự / 4 Khối**, tab `00-brief`, bộ lọc speaker, Idle Frame-Throttling và gợi ý lệnh `onboard-project.mjs`).

---

## 5. Vận Hành Với Global Plugin `ai-company` (`v2.1.0`)
- Global Plugin tại `C:\Users\admin\.gemini\config\plugins\ai-company\` kích hoạt ở mọi thư mục dự án (hỗ trợ **Zero-Config Fallback** và `MAX_STDIN_BYTES = 65536` trên `hooks/check-task-flag.cjs`).
- Khi giao việc tại workspace khác, hãy mở **New Conversation** trong workspace đó để nạp đúng ngữ cảnh và rules mới nhất.
