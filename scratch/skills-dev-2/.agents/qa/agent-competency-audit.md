# Hồ Sơ Kiểm Toán Năng Lực Toàn Diện 17 Agent Công Ty AI (Senior-Grade Audit)

- **Ngày kiểm toán:** `2026-12-18`
- **Phạm vi:** Toàn bộ `17` skill trong `.agents/skills/` (4 Khối: `Tech`, `Creative`, `Business/Marketing`, `Mixed`) và cổng kiểm định `.agents/scripts/noncode-gate.mjs`.
- **Mục tiêu:** Đánh giá thẳng thắn điểm mù chuyên môn thực tế, chấm điểm theo 5 trục (`/10`), và thiết kế lộ trình nâng cấp **Kiến trúc 2 Tầng (`SKILL.md` + `references/playbook.md`) + Cổng CLI `--strict`**.

---

## 1. Khung Chấm Điểm 5 Trục (Tổng `10.0` Điểm)

Mỗi agent được chấm độc lập dựa trên cấu trúc `SKILL.md` trước nâng cấp và nguy cơ sinh sản phẩm hời hợt trong vận hành thực tế (mỗi trục `0.0–2.0`, tổng `/10`):

1. **PML (`/2` — Phương pháp luận chuyên ngành):** Có framework, công thức, ngưỡng định lượng thực chiến đặc thù nghề hay chỉ mô tả quy trình chung.
2. **ĐSĐR (`/2` — Độ sâu & cấu trúc đầu ra):** Output template có ép buộc số liệu, điều kiện biên, đối chiếu nguồn, phương án dự phòng và quyết định rõ ràng hay không.
3. **CLHH (`/2` — Chống làm hời hợt & bám trọng tâm):** Khả năng chặn agent đối phó bằng 1–2 dòng gạch đầu dòng, viết chung chung hoặc dính văn mẫu AI-Slop.
4. **TKQA (`/2` — Tự kiểm QA Pass/Fail trước bàn giao):** Có checklist kiểm chứng nhị phân (`PASS`/`FAIL`) trước khi chuyển sang `role-reviewer` / `role-critic` / `role-tester` hay không.
5. **PHLK (`/2` — Phối hợp liên khối, Context Sạch & Vùng Cấm):** Mức độ tuân thủ Context Sạch, Vùng Cấm, `Allowed Files`, trần tranh biện 3 lượt và hợp đồng handoff.

---

## 2. Bảng Điểm Kiểm Toán Trung Thực 17/17 Agent (Trước Nâng Cấp)

| # | Agent (`SKILL.md`) | Khối | Bytes / Dòng (Trước) | PML | ĐSĐR | CLHH | TKQA | PHLK | Tổng `/10` | Lỗi hời hợt cốt lõi | Nâng cấp Tầng 1, Tầng 2 & Cổng CLI |
| :-: | :--- | :--- | :---: | :-: | :-: | :-: | :-: | :-: | :---: | :--- | :--- |
| 1 | `role-researcher` | Business | 2,927B / 49 | 0.6 | 0.7 | 0.5 | 0.8 | 1.6 | **4.2/10** | Chỉ cần 1 `[Fact]` + 1 `[Suy luận]` là qua gate; thiếu phân rã câu hỏi, phân cấp nguồn Tier 1/2/3, triangulation đa nguồn, bằng chứng phản chứng và Confidence Score. | Tầng 1 trỏ `references/playbook.md` + `--strict --role research`; Tầng 2 bổ sung Decision-Backwards MECE, Tier 1/2/3, Triangulation (`>= 3` nguồn), Disconfirming Evidence, Confidence, So What. |
| 2 | `role-marketer` | Business | 2,987B / 45 | 0.7 | 0.7 | 0.6 | 0.9 | 1.6 | **4.5/10** | Chỉ cần 2 dòng funnel + từ `KPI`/`CTA` là pass; thiếu ICP → Pain → Proof, Unit Economics (`CAC/LTV/Payback`), và Experiment Card có `MDE` + ngưỡng kill/scale. | Tầng 1 gắn `--strict --role marketing`; Tầng 2 trang bị ICP, phễu AARRR, toán `CAC/LTV/ROAS/Payback`, Experiment Card (`ICE`, `MDE`, Kill/Scale) và Objection Matrix. |
| 3 | `role-docs` | Tech On-Demand | 2,707B / 48 | 0.7 | 0.7 | 0.8 | 0.9 | 1.5 | **4.6/10** | Ngắn nhất trong 17 skill; thiếu phân loại mục đích tài liệu, chưa bắt buộc kiểm chứng lệnh chạy thực tế trong workspace, thiếu Troubleshooting & Changelog. | Tầng 1 nạp chuẩn Diátaxis + verify file thực; Tầng 2 chuẩn hóa **Diátaxis** (Tutorial, How-to, Reference, Explanation), 2-Minute Quickstart, Parity Audit và Troubleshooting. |
| 4 | `role-creative-director` | Creative | 3,355B / 48 | 0.7 | 0.8 | 0.6 | 0.9 | 1.7 | **4.7/10** | Big Idea dễ rơi vào 1–2 câu cảm tính; thiếu phân kỳ 3 vùng đối lập, thiếu kiểm soát nhịp cảm xúc, thiếu bộ lọc Anti-AI-Slop. | Tầng 1 nén gọn và trỏ playbook; Tầng 2 áp dụng **3-Territory** Divergent Exploration, Emotional Arc, Visual Language System và bộ lọc Anti-AI-Slop. |
| 5 | `role-writer` | Creative | 3,208B / 50 | 0.8 | 0.8 | 0.6 | 0.9 | 1.7 | **4.8/10** | Mẫu 3 dòng quá mỏng; thiếu framework (`PAS`, `AIDA`, `BAB`, `StoryBrand`, `3-Act`), thiếu ngân sách `WPM`, thiếu biến thể Hook và dễ dính văn mẫu AI. | Tầng 1 gắn `--strict --role writer`; Tầng 2 bổ sung `PAS`/`AIDA`/`StoryBrand`/`3-Act`, `WPM` (`130–150`), `Show Don't Tell`, `>= 3` Hook Variants và blacklist cụm sáo rỗng. |
| 6 | `role-devops` | Tech On-Demand | 3,288B / 47 | 0.7 | 0.8 | 0.7 | 0.9 | 1.7 | **4.8/10** | Quá mỏng so với rủi ro vận hành SRE: thiếu SLI/SLO/Error Budget, Four Golden Signals, container non-root, probes và rollback RTO/RPO. | Giữ nguyên 100% 4 điều cấm an toàn ở Tầng 1; Tầng 2 bổ sung `SLI`, `SLO`, `Error Budget`, `Four Golden Signals`, container `non-root` hardening và rollback `RTO/RPO`. |
| 7 | `role-pm` | Business | 3,064B / 53 | 0.8 | 0.8 | 0.7 | 0.9 | 1.7 | **4.9/10** | Nhắc `RICE/MoSCoW` nhưng thiếu công thức chấm điểm, thiếu `JTBD`, thiếu Guardrail Metrics và kiểm tra giả định rủi ro nhất (`RAT`). | Tầng 1 gắn `--strict --role pm`; Tầng 2 trang bị `JTBD`, bảng chấm `RICE` & `Cost-of-Delay`, Triad Metrics (North Star / Input / Guardrail) và Opportunity-Solution Tree / `RAT`. |
| 8 | `role-designer` | Creative | 3,255B / 52 | 0.8 | 0.9 | 0.7 | 1.0 | 1.6 | **5.0/10** | Thiếu trạng thái `Hover`/`Focus-Visible`/`Disabled`/long-text, thiếu hệ lưới `8pt Grid`, `reduced-motion` và đánh giá tải nhận thức UX. | Tầng 1 gắn `--strict --role design`; Tầng 2 chuẩn hóa `8pt Grid`, `WCAG AA` (`4.5:1`), 8 trạng thái gồm `Focus-Visible` & `reduced-motion`, và audit định luật `Hick`/`Fitts`. |
| 9 | `role-video-producer` | Creative | 3,099B / 45 | 0.9 | 0.9 | 0.7 | 0.9 | 1.6 | **5.0/10** | Shot List mẫu 15s/shot đi ngược nhịp video ngắn `2–3s`; thiếu góc máy (`ECU/CU/MS/WS`), Pattern Interrupt, `J-cut`/`L-cut`, ducking `-14 LUFS`. | Tầng 1 gắn `--strict --role video`; Tầng 2 trang bị Retention Curve, Pattern Interrupt (`3–5s`), `J-cut`/`L-cut`, chuẩn `-14 LUFS` (`VO -6dB`, `BGM -18dB`) và `Safe-Zone`. |
| 10 | `systematic-debugging` | Tech | 2,967B / 36 | 1.3 | 1.1 | 1.2 | 1.1 | 1.5 | **6.2/10** | Dễ tunnel-vision vào giả thuyết đầu tiên; thiếu ma trận đa giả thuyết đối kháng và kỹ thuật chia đôi / tối giản tái hiện lỗi. | Tầng 1 trỏ playbook; Tầng 2 bổ sung `Competing Hypotheses` (`>= 3`), `git bisect` / Binary Search, `MRE` (Minimal Reproducible Example) và `Blast Radius` audit. |
| 11 | `role-critic` | Creative | 5,085B / 63 | 1.2 | 1.2 | 1.1 | 1.2 | 1.7 | **6.4/10** | Rubric 5 tiêu chí còn chung; thiếu Sub-Rubric riêng cho từng loại deliverable (Research/Marketing/PM/Design/Video/Writer) và bộ dò AI-Slop. | Giữ nguyên văn `## 6`; Tầng 2 bổ sung `Sub-Rubric` 6 nghề, bộ lọc `AI-Slop` và `Severity Calibration` (`Blocker`/`Major`/`Minor`) chuẩn hóa. |
| 12 | `council-debate` | Mixed | 4,465B / 64 | 1.2 | 1.3 | 1.1 | 1.2 | 1.7 | **6.5/10** | Thiếu bước Steelman trước khi phản biện, thiếu ma trận chấm điểm có trọng số và thiếu điều kiện đảo ngược quyết định sau chốt tạm 3/3. | Giữ từ khóa 4 pha + trần 3 lượt ở Tầng 1; Tầng 2 bổ sung `Steelman`, `Weighted Decision Matrix`, `Pre-Mortem` taxonomy và `Reversal Trigger`. |
| 13 | `role-ba` | Tech | 5,432B / 70 | 1.3 | 1.3 | 1.2 | 1.3 | 1.7 | **6.8/10** | Hay liệt kê `EC-01` cảm tính thiếu hệ thống; thiếu ma trận chuyển trạng thái, checklist NFR và quét tác động biên liên module. | Giữ contract Tầng 1; Tầng 2 trang bị `State Transition` Matrix, `NFR` Checklist (Latency/Concurrency/Security), `7-Axis` Edge Sweep và phân rã `MECE`. |
| 14 | `role-dev` | Tech | 7,298B / 65 | 1.3 | 1.3 | 1.3 | 1.3 | 1.8 | **7.0/10** | Còn phát sinh lỗi vòng 1 như timer/WebGL `dispose()`, prototype pollution (`Object.hasOwn`), `silent catch`, remount race và symlink bypass. | Giữ kỷ luật `#doall` & Iron Law; Tầng 2 bổ sung `Trust Boundary`, `Object.hasOwn`, vòng đời `dispose()`, `Minimal Diff` và cấm `silent catch`. |
| 15 | `role-architect` | Tech | 7,380B / 96 | 1.4 | 1.4 | 1.3 | 1.3 | 1.8 | **7.2/10** | Hay đánh giá hiệu năng định tính; thiếu mẫu ADR chuẩn, thiếu phân tích FMEA/STRIDE và chiến lược tiến hóa contract/mock. | Giữ chế độ `#doall` & Scope Lock; Tầng 2 trang bị `ADR`, `FMEA`, `STRIDE`, chiến lược `Backward-Compat` contract/mock và `Complexity Budget`. |
| 16 | `role-tester` | Tech | 9,357B / 94 | 1.4 | 1.4 | 1.4 | 1.4 | 1.8 | **7.4/10** | Chưa chuẩn hóa kỹ thuật thiết kế test hình thức (EP/BVA/State/Pairwise) và kiểm sức mạnh assertion chống test tự thỏa (`tautological`). | Giữ nguyên văn `## 6`; Tầng 2 trang bị `Equivalence Partitioning`, `Boundary Value Analysis`, `State-Transition` / `Pairwise` và kiểm `Mutation` / `Tautological` anti-flake. |
| 17 | `role-reviewer` | Tech | 10,315B / 96 | 1.5 | 1.4 | 1.4 | 1.4 | 1.8 | **7.5/10** | 3 góc đối kháng đã tốt nhưng thiếu checklist sâu theo từng góc (`Mock Compat`, `OWASP/TOCTOU`, `Remount` & `Complexity`). | Giữ nguyên văn `## 6`; Tầng 2 bổ sung checklist 3 góc: `OWASP`, `TOCTOU`, `Mock Compat` / `contract`, `Remount` race và `Complexity`. |

---

## 3. Phân Tích Lỗ Hổng Hệ Thống & Thiết Kế Nâng Cấp 3 Tầng

### 3.1. Ba nguyên nhân gốc khiến agent làm hời hợt trước nâng cấp
1. **Thiếu độ sâu kỹ thuật trong `EXPANDED_9_SKILLS`:** `9` skill mở rộng phải chịu trần `<= 3,800B` trong `SKILL.md`, dẫn đến việc chỉ đủ chỗ cho mô tả quy trình và template khung, không đủ chỗ cho phương pháp luận nghề nghiệp (ví dụ `role-researcher` không có Source Tiering/Triangulation, `role-devops` không có SLI/SLO/Error Budget).
2. **Thiếu cơ chế tự kiểm định định lượng trước bàn giao:** Agent chỉ kiểm tra "có heading, không còn chữ giữ chỗ placeholder" mà không có bảng đối chiếu `Làm hời hợt (FAIL)` vs `Làm chuẩn Senior (PASS)` và checklist nhị phân cho nghề của mình.
3. **Cổng `noncode-gate.mjs` quá dễ dãi:** Chế độ cũ chỉ kiểm `stripNonProse` bằng regex đơn giản (dễ bị lừa bởi code block 4 dấu backtick ` ```` ` hoặc tilde `~~~`) và chỉ tìm sự xuất hiện rời rạc của từ khóa (`[Fact]`, `KPI`, `CTA`) kể cả khi nằm trong bảng rỗng `| | | |`.

### 3.2. Kiến trúc giải pháp đã triển khai
- **Tầng 1 — Core Kernel (`.agents/skills/[skill]/SKILL.md`):**
  - Bổ sung chỉ dẫn bắt buộc đọc `references/playbook.md` ở `17/17` skill.
  - Siết trần `EXPANDED_9_SKILLS` trong vùng an toàn `2,550–3,600` bytes UTF-8 (dưới ngưỡng `3,800B` của `v3CoreAndCli.test.ts`).
  - Bảo toàn tuyệt đối nguyên văn `## 6. Mẫu Prompt Điều Phối Cố Định` của `role-reviewer`, `role-tester`, `role-critic`; 4 điều cấm an toàn của `role-devops`; các từ khóa khóa hợp đồng của `TECH_5_SKILLS` và `council-debate`.
- **Tầng 2 — Deep Domain Playbook (`.agents/skills/[skill]/references/playbook.md`):**
  - `17` tài liệu chuyên sâu riêng biệt theo nghề (`>= 1,800B` UTF-8), mỗi file gồm 3 phần chuẩn: `## A. Framework Chuyên Môn Chuẩn Senior`, `## B. Bảng Chống Làm Hời Hợt (FAIL vs PASS)` (`>= 3` hàng), và `## C. Checklist Tự Kiểm Trước Bàn Giao` (`>= 6` checkbox).
- **Tầng 3 — Cổng Kiểm Định Cứng (`.agents/scripts/noncode-gate.mjs`):**
  - Bổ sung `--strict` và `--role [research|marketing|pm|design|video|writer]` với 0 external dependencies (`node:fs`, `node:path`, `node:process`, `node:url`).
  - State-machine `stripNonProse` chống bypass fence lồng nhau, `extractMeaningfulTables` loại bỏ bảng rỗng/placeholder, `extractRealCitations` kiểm chứng nguồn thực, và bộ rule định lượng cho đủ 6 role non-code trong khi vẫn giữ 100% tương thích ngược khi chạy mặc định.
- **Đồng bộ Global Plugin (`34/34` files):** Staging đồng bộ SHA256 tại `scratch/ai-company-global-sync/skills/` giữ nguyên `plugin.json = "2.1.0"`.
