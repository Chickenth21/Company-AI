# Hồ Sơ Kiểm Toán Năng Lực & Nâng Cấp Chuẩn Chuyên Gia 17 Agent

- **Mã tác vụ:** `2026-12-18-agent-competency-audit-and-upgrade`
- **Phạm vi kiểm toán:** Toàn bộ 17 skill trong `.agents/skills/` và cổng kiểm định `.agents/scripts/noncode-gate.mjs`
- **Phương pháp chấm điểm:** Thang điểm `0.0–2.0` cho mỗi trục, tổng `10.0` điểm (`/10`):
  - **PML (`/2`):** Phương pháp luận & framework chuyên ngành thực chiến.
  - **ĐSĐR (`/2`):** Độ sâu & cấu trúc đầu ra (số liệu, điều kiện biên, quyết định rõ ràng).
  - **CLHH (`/2`):** Chống làm hời hợt (anti-shallow) & bám trọng tâm bài toán.
  - **TKQA (`/2`):** Tự kiểm QA Pass/Fail trước khi bàn giao.
  - **PHLK (`/2`):** Phối hợp liên khối, Context Sạch, Vùng Cấm & handoff.

---

## 1. Bảng Chấm Điểm Thực Tế 17/17 Agent Trước Nâng Cấp

| # | Agent (`SKILL.md`) | Khối | Bytes / Dòng (Baseline) | PML | ĐSĐR | CLHH | TKQA | PHLK | Tổng `/10` | Lỗi hời hợt cốt lõi trước nâng cấp | Giải pháp nâng cấp (Tầng 1 + Tầng 2 + CLI Gate) |
| :-: | :--- | :--- | :---: | :-: | :-: | :-: | :-: | :-: | :---: | :--- | :--- |
| 1 | `role-researcher` | Business | 2,927B / 49 | 0.6 | 0.7 | 0.5 | 0.8 | 1.6 | **4.2/10** | Chỉ cần 1 dòng `[Fact]` + 1 dòng `[Suy luận]` là qua gate; thiếu phân rã câu hỏi, phân cấp nguồn Tier 1/2/3, triangulation đa nguồn và bằng chứng phản chứng. | Bổ sung `references/playbook.md` (Decision-Backwards, Tier 1–3, Triangulation, Disconfirming, Confidence, So What); giữ `SKILL.md` trong `[2,550B, 3,600B]`; bật `noncode-gate.mjs --strict --role research`. |
| 2 | `role-marketer` | Business | 2,987B / 45 | 0.7 | 0.7 | 0.6 | 0.9 | 1.6 | **4.5/10** | Chỉ ghi 2 dòng funnel + từ khóa `KPI`/`CTA` là đạt; thiếu ICP Messaging Matrix, toán đơn vị `CAC/LTV/Payback`, Experiment Card (`MDE`/`ICE`) và Objection Matrix. | Bổ sung `references/playbook.md` (ICP, AARRR, CAC/LTV, Experiment Card/MDE, Objection); nén Tầng 1 gắn `--strict --role marketing`. |
| 3 | `role-docs` | Tech On-Demand | 2,707B / 48 | 0.7 | 0.7 | 0.8 | 0.9 | 1.5 | **4.6/10** | Mỏng nhất toàn hệ thống; thiếu phân loại mục đích tài liệu, thiếu kiểm chứng chéo mã nguồn thực tế, thiếu ma trận Troubleshooting & Quickstart 2 phút. | Trang bị `references/playbook.md` theo Diátaxis (Tutorial, How-to, Reference, Explanation, Troubleshooting) + Code-to-Doc Parity Audit; nâng chuẩn Tầng 1. |
| 4 | `role-creative-director` | Creative | 3,355B / 48 | 0.7 | 0.8 | 0.6 | 0.9 | 1.7 | **4.7/10** | Big Idea dễ rơi vào 1–2 câu cảm tính; thiếu phân kỳ 3 vùng đối lập, thiếu bộ lọc Anti-AI-Slop và hệ ngôn ngữ thị giác/âm thanh đo được. | Bổ sung `references/playbook.md` (3-Territory, Emotional Arc, Visual Language, Anti-AI-Slop); nén Tầng 1 giữ chặt dưới trần 3,600B. |
| 5 | `role-writer` | Creative | 3,208B / 50 | 0.8 | 0.8 | 0.6 | 0.9 | 1.7 | **4.8/10** | Mẫu 3 dòng chung chung; thiếu framework PAS/AIDA/StoryBrand/3-Act, WPM budget, đa biến thể Hook và dễ dính văn mẫu AI sáo rỗng. | Trang bị `references/playbook.md` (PAS, AIDA, StoryBrand/3-Act, WPM 130–150, Show Don't Tell, Hook Variants); bật `--strict --role writer`. |
| 6 | `role-devops` | Tech On-Demand | 3,288B / 47 | 0.7 | 0.8 | 0.7 | 0.9 | 1.7 | **4.8/10** | Quá mỏng so với rủi ro SRE: thiếu SLI/SLO/Error Budget, Four Golden Signals, container non-root/limits và kịch bản Rollback RTO/RPO. | Bổ sung `references/playbook.md` (SLI, SLO, Error Budget, Four Golden Signals, non-root, RTO/RPO); bảo toàn 100% 4 điều cấm an toàn. |
| 7 | `role-pm` | Business | 3,064B / 53 | 0.8 | 0.8 | 0.7 | 0.9 | 1.7 | **4.9/10** | Nhắc `RICE/MoSCoW` nhưng thiếu công thức chấm điểm, thiếu JTBD, thiếu Guardrail Metrics và Riskiest Assumption Test (RAT). | Bổ sung `references/playbook.md` (JTBD, RICE, Cost-of-Delay, Guardrail, Opportunity-Solution Tree/RAT); bật `--strict --role pm`. |
| 8 | `role-designer` | Creative | 3,255B / 52 | 0.8 | 0.9 | 0.7 | 1.0 | 1.6 | **5.0/10** | Thiếu trạng thái Hover/Focus-Visible/Disabled/reduced-motion, thiếu hệ lưới 8pt Grid và kiểm tra tải nhận thức UX (Hick/Fitts). | Bổ sung `references/playbook.md` (8pt Grid, Focus-Visible, reduced-motion, WCAG AA 4.5:1, Hick/Fitts); bật `--strict --role design`. |
| 9 | `role-video-producer` | Creative | 3,099B / 45 | 0.9 | 0.9 | 0.7 | 0.9 | 1.6 | **5.0/10** | Shot List mẫu 15s/shot trái nhịp 2–3s; thiếu góc máy (`ECU/CU/MS/WS`), Pattern Interrupt, J-cut/L-cut và Audio Ducking `-14 LUFS`. | Bổ sung `references/playbook.md` (Retention Curve, Pattern Interrupt, J-cut/L-cut, -14 LUFS, Safe-Zone); bật `--strict --role video`. |
| 10 | `systematic-debugging` | Tech | 2,967B / 36 | 1.3 | 1.1 | 1.2 | 1.1 | 1.5 | **6.2/10** | Dễ mắc tunnel-vision vào giả thuyết đầu tiên; thiếu bảng giả thuyết cạnh tranh, `git bisect`/binary search, MRE và đánh giá Blast Radius. | Bổ sung `references/playbook.md` (Competing Hypotheses >= 3, git bisect/Binary, MRE, Blast Radius) + tham chiếu ở Tầng 1. |
| 11 | `role-critic` | Creative | 5,085B / 63 | 1.2 | 1.2 | 1.1 | 1.2 | 1.7 | **6.4/10** | Rubric 5 tiêu chí dùng chung cho mọi loại bài; thiếu Sub-Rubric chuyên biệt theo nghề, AI-Slop Detector và Severity Calibration. | Bổ sung `references/playbook.md` (Sub-Rubric, AI-Slop, Severity Calibration Blocker/Major/Minor); giữ nguyên văn `## 6`. |
| 12 | `council-debate` | Mixed | 4,465B / 64 | 1.2 | 1.3 | 1.1 | 1.2 | 1.7 | **6.5/10** | Thiếu bước Steelmanning trước phản biện, thiếu Weighted Decision Matrix và thiếu Reversal Trigger sau khi chốt tạm 3/3. | Bổ sung `references/playbook.md` (Steelman, Weighted Decision Matrix, Pre-Mortem, Reversal Trigger); giữ đủ từ khóa v2/v3. |
| 13 | `role-ba` | Tech | 5,432B / 70 | 1.3 | 1.3 | 1.2 | 1.3 | 1.7 | **6.8/10** | Edge case `EC-01` còn cảm tính; thiếu State Transition Matrix, checklist NFR định lượng và quét 7 trục biên MECE. | Bổ sung `references/playbook.md` (State Transition, NFR, 7-Axis Edge Sweep, MECE); giữ chuẩn `01-brd.md` ở Tầng 1. |
| 14 | `role-dev` | Tech | 7,298B / 65 | 1.3 | 1.3 | 1.3 | 1.3 | 1.8 | **7.0/10** | Còn lỗi vòng 1 ở phòng thủ prototype (`Object.hasOwn`), dọn tài nguyên `dispose()`, silent catch, trust boundary và diff lan man. | Bổ sung `references/playbook.md` (Trust Boundary, Object.hasOwn, dispose, Minimal Diff, silent catch); giữ kỷ luật Scope Lock. |
| 15 | `role-architect` | Tech | 7,380B / 96 | 1.4 | 1.4 | 1.3 | 1.3 | 1.8 | **7.2/10** | Hay đánh giá hiệu năng định tính; thiếu mẫu ADR chuẩn, FMEA, STRIDE, chiến lược Backward-Compat và Complexity Budget. | Bổ sung `references/playbook.md` (ADR, FMEA, STRIDE, Backward-Compat, Complexity Budget); giữ tiêu chí `#doall`. |
| 16 | `role-tester` | Tech | 9,357B / 94 | 1.4 | 1.4 | 1.4 | 1.4 | 1.8 | **7.4/10** | Thiếu kỹ thuật thiết kế test chuẩn (EP, BVA, State-Transition, Pairwise) và kiểm sức mạnh assertion chống Mutation / Tautological test. | Bổ sung `references/playbook.md` (Equivalence Partitioning, BVA, State-Transition/Pairwise, Mutation/Tautological); giữ nguyên văn `## 6`. |
| 17 | `role-reviewer` | Tech | 10,315B / 96 | 1.5 | 1.4 | 1.4 | 1.4 | 1.8 | **7.5/10** | Bộ 3 góc song song tốt nhưng thiếu checklist lỗ hổng sâu theo góc (OWASP, TOCTOU, Mock Compat/contract, Remount race, Complexity). | Bổ sung `references/playbook.md` (OWASP, TOCTOU, Mock Compat/contract, Remount, Complexity); giữ nguyên văn `## 6`. |

---

## 2. Tổng Hợp Khoảng Trống Hệ Thống & Thiết Kế Kiến Trúc Nâng Cấp

### 2.1. Ba nguyên nhân gốc dẫn đến đầu ra hời hợt
1. **Tầng 1 thiếu chiều sâu nghề nghiệp nhưng bị khóa trần byte (`<= 3,800B`):** `9` skill mở rộng (`EXPANDED_9_SKILLS`) trước đây chỉ chứa tóm tắt quy trình + template khung 3 dòng, khiến agent không có tiêu chuẩn định lượng để tự kiểm.
2. **Cổng `noncode-gate.mjs` quá dễ bị qua mặt:** Chỉ kiểm sự tồn tại chuỗi thô (`[Fact]`, `KPI`, `CTA`, `Shot`) bằng regex trên toàn văn bản, dẫn đến lỗ hổng chèn template trong code block hoặc bảng Markdown rỗng để lách gate.
3. **Thiếu tiêu chuẩn phản biện chuyên sâu cho cả Tech & Non-Code:** `role-critic` chưa phân loại AI-Slop theo từng nghề, còn `TECH_5_SKILLS` + `systematic-debugging` thiếu checklist kỹ thuật định lượng cho những lỗi lặp lại trong `.agents/lessons.md`.

### 2.2. Kiến trúc 3 tầng sau nâng cấp
1. **Tầng 1 (`17` file `.agents/skills/{skill}/SKILL.md`):**
   - Bổ sung chỉ dẫn bắt buộc đọc `references/playbook.md` và gắn cờ kiểm tra `--strict --role` cho 6 role non-code.
   - Giữ chặt `EXPANDED_9_SKILLS` trong vùng an toàn `2,550B–3,600B` UTF-8, bảo toàn nguyên văn `## 6. Mẫu Prompt Điều Phối Cố Định` của `role-reviewer`/`role-tester`/`role-critic`, 4 điều cấm của `role-devops` và toàn bộ từ khóa `TECH_5_SKILLS` / `council-debate`.
2. **Tầng 2 (`17` file `.agents/skills/{skill}/references/playbook.md`):**
   - Thiết kế chuyên biệt cho đúng từng nghề (phi-boilerplate), mỗi file `>= 2,000B` UTF-8, gồm 3 mục chuẩn: `## A. Framework Chuyên Môn Chuẩn Senior`, `## B. Bảng Chống Làm Hời Hợt` (`>= 3` hàng `FAIL` vs `PASS`), và `## C. Checklist Tự Kiểm Trước Bàn Giao` (`>= 6` checkbox).
3. **Tầng 3 (`.agents/scripts/noncode-gate.mjs` + `verify-task-gate.mjs`):**
   - `noncode-gate.mjs` giữ 100% tương thích ngược chế độ mặc định, bổ sung `--strict` và `--role` (hỗ trợ 6 vai trò: `research`, `marketing`, `pm`, `design`, `video`, `writer`) với state-machine `stripNonProse`, lọc bảng rỗng/placeholder `extractMeaningfulTables`, kiểm citation thực `extractRealCitations` và chặn văn mẫu AI-Slop.
   - Tech & Docs/DevOps tiếp tục kiểm qua `npm run lint`, `npm run typecheck`, `npm run test`, và `verify-task-gate.mjs --check-scope --check-worktrees`.
