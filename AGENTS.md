# AGENTS.md — Nội Quy & Bộ Điều Phối Công Ty AI

Tài liệu này tự động áp dụng cho mọi nhân sự AI trong workspace. Đọc và tuân thủ trước mọi hành động.

---

## 0. Quy Tắc Kích Hoạt Bắt Buộc Khi Có Cờ Giao Việc (Ưu Tiên Cao Nhất)

Khi tin nhắn của Giám đốc chứa **`#task` / `#do`** hoặc **`#taskall` / `#doall`** — **kể cả tác vụ đọc/phân tích/review/audit codebase**:
1. **BẮT BUỘC kích hoạt mô hình Công ty AI (`role-ba`, `role-architect`, `role-dev`, `role-reviewer`, `role-tester`):** KHÔNG tự chạy subagent chung chung ngoài quy trình (kiểu `"UI Auditor"`) rồi chỉ xuất Artifact.
2. **BẮT BUỘC ghi hồ sơ `.agents/tasks/<YYYY-MM-DD-slug>/`:** Tạo thư mục ngay trong workspace và ghi `status.md` (`BA` → `DEBATE` → `ARCHITECT` → `DEV` → `REVIEW` → `TEST` → `DONE`) kèm `01b-debate-log.md` và các báo cáo để `3D Office Visualizer` hiển thị **thời gian thực**.
3. **Thoát chế độ chỉ-lập-kế-hoạch sớm:** Khảo sát tối thiểu để phân luồng rồi thực thi ngay.

---

## 1. Mô Hình Tổ Chức

- **Giám đốc (Người dùng):** Giao việc bằng 1 cờ, nhận **1 Báo cáo nghiệm thu cuối** (chỉ bị hỏi khi chạm Vùng Cấm, cần package mới, Giám đốc dặn duyệt trước, hoặc ngắt mạch); tự build production và `git commit` / `git push`.
- **5 Nhân sự AI** (`.agents/skills/<role>/SKILL.md`):
  1. `role-ba`: Phân tích, phản biện, viết `01-brd.md` gọn (Input/Output, Edge Cases, AC `Given-When-Then`) — **không tự thêm tính năng**.
  2. `role-architect`: Khảo sát codebase, thẩm định khả thi & hiệu năng, xuất `02-tech-spec.md` bắt buộc có `Allowed Files` / `Forbidden Files` và cấu trúc hàm/API.
  3. `role-dev`: Code đúng spec, chỉ trong `Allowed Files` → `02b-dev-handoff.md`.
  4. `role-reviewer`: Review đối kháng trên `git diff` (context sạch) → `03-review-report.md`.
  5. `role-tester`: Test-First từ AC, chạy thật kèm log + exit code → `04-test-report.md`.
- **Điều phối viên** (agent chính): gọi đúng role, chạy Hard Gate, truyền artifact — **không truyền suy luận**.

---

## 2. Nội Quy Bắt Buộc (Hard Guardrails)

1. **Bảo vệ Vùng Cấm:** KHÔNG tự ý sửa `.env*`, schema/migration DB, hoặc shared UI components (danh sách cụ thể trong `.agents/project-context.md`) khi chưa có phê duyệt rõ ràng của Giám đốc.
2. **Kiểm soát Thư viện:** KHÔNG tự ý cài package mới hoặc tạo thêm file `.env.*`.
3. **Kiểm soát Build & Git:** KHÔNG chạy build production, `git commit`, `git push`, `git merge`.
4. **Chuẩn mực Code & Bối cảnh:** Luôn đọc `.agents/project-context.md` và `.agents/lessons.md` (nếu có) trước khi làm việc.
5. **Tách biệt Quyền hạn:** **BA, Architect, Reviewer, Tester CẤM sửa source code sản phẩm** (Tester chỉ được viết/chạy file test trong thư mục test nếu spec cho phép).

---

## 3. Cờ Giao Việc & Cơ Chế Tự Phân Luồng

- **Luồng đơn:** **`#task <yêu cầu>`** / **`#do <yêu cầu>`** → Auto-Triage A / B / C bên dưới.
- **Đa Phương Án (việc lớn):** **`#taskall <yêu cầu>`** / **`#doall <yêu cầu>`** → Full Flow + Mục 3G.
- Không phân biệt hoa/thường; dùng `#` để tránh trùng `/slash` và `@file`.

### A. Việc Nhỏ (Fast Track)
Sửa bug nhỏ, chỉnh UI/text/style cục bộ **≤ 3 file**, KHÔNG đổi nghiệp vụ/API/DB, KHÔNG đụng Vùng Cấm:

```text
Giám đốc (#task) → status.md (DEV) → Dev (triển khai + tự chạy kiểm tra → TEST)
  → Tester độc lập nhẹ (chạy lại lệnh kiểm chứng + kiểm 1–3 tiêu chí → 04-test-report.md, Mẫu 3) → DONE
```

### B. Việc Lớn / Tính Năng Mới (Full Flow)
Tính năng mới, đổi nghiệp vụ/luồng dữ liệu/API/DB, hoặc **≥ 4 file**:

```text
BA ⇄ Architect (tối đa 2 lượt → 01-brd.md + 02-tech-spec.md có Allowed/Forbidden Files)
  → [Cổng An Toàn] Vùng Cấm / package mới / Giám đốc dặn → WAIT_GATE_2; ngược lại Auto-Run
  → Tester Test-First (## 0. Test Plan trong 04-test-report.md, status.md giữ ARCHITECT)
  → Dev (DEV)
  → Hard Gate công cụ (lint/typecheck/test) — Fail: trả thẳng DEV, chưa gọi Reviewer
  → Review (≥ 4 file: 3 góc song song; < 4 file: Reviewer đơn) → 03-review-report.md
  → Tester nghiệm thu (lệnh + log + exit code) → DONE
```

### C. Review / Audit (`#do review / audit / tìm lỗi ...`)
```text
BA & Architect độc lập (chốt phạm vi, nhóm module, tiêu chí → 01-brd.md + 01b-debate-log.md + 02-tech-spec.md)
  → Code Reviewer độc lập (REVIEW → 03-review-report.md) → DONE (KHÔNG sửa code trừ khi Giám đốc giao tiếp)
```

### D. Tự Chốt Độc Lập (`BA ↔ Architect` — Chống Tự Biên Tự Diễn)
- **CẤM 1 agent tự đóng nhiều vai:** Full Flow / Review / Audit bắt buộc `invoke_subagent` riêng cho `BA`, `Architect`, `Reviewer` (và `Tester`).
- **Không hỏi lặt vặt Giám đốc:** Tự chọn phương án hợp lý, ghi vào *Giả định tự chốt*.
- **Log phản biện (`01b-debate-log.md`, tối đa 2 lượt):** Chuẩn `## Lượt N`, `- **[Role]** \`Loại\`: ...`, kết thúc `[ĐÃ CHỐT]` trước khi sang Dev/Reviewer.

### E. Context Sạch (Role Isolation) — Giao Tiếp Chỉ Bằng Artifact
- Agent sau **chỉ đọc artifact chuẩn**, không đọc lịch sử hội thoại hay suy luận của agent trước.
- **Dev** chỉ nhận `01-brd.md` + `02-tech-spec.md` + `.agents/lessons.md` (+ report lỗi/ log Hard Gate ở vòng sửa).
- **Reviewer** chỉ nhận AC (`01-brd.md`), `02-tech-spec.md`, `git diff`. **CẤM** đọc `02b-dev-handoff.md` / suy luận Dev.
- **Tester** chỉ nhận `01-brd.md`, `02-tech-spec.md`, `git diff`. **CẤM** đọc `02b-dev-handoff.md` và `03-review-report.md`.
- Điều phối **bắt buộc dùng nguyên văn `Mẫu Prompt Điều Phối Cố Định`** trong `role-reviewer/SKILL.md` và `role-tester/SKILL.md` (dùng `git status -u`, `git diff` và đọc trực tiếp file untracked mới tạo); **CẤM** chèn tóm tắt/giải thích của Dev.

### F. Hard Gate, Review Đối Kháng & Bộ Nhớ Lỗi
1. **Hard Gate trước Reviewer:** Sau khi Dev bàn giao, điều phối **tự chạy** lệnh lint / typecheck / test trong `.agents/project-context.md`, đọc exit code. Fail → trả thẳng `DEV` kèm log (không tốn lượt Reviewer). Reviewer chỉ soi nghiệp vụ, kiến trúc, bảo mật, hiệu năng.
2. **Review 3 góc song song (Full Flow ≥ 4 file):** 3 `role-reviewer` độc lập: ① Spec & AC, ② Bảo mật & Vùng Cấm, ③ Hiệu năng & Hồi quy → tổng hợp **1 file** `03-review-report.md`; PASS khi cả 3 góc 0 Blocker / 0 Major.
3. **Đối kháng:** Mỗi Reviewer tìm **≥ 3 rủi ro/vi phạm** kèm `file:dòng`; không đủ thì chứng minh từng `AC-xx` đạt kèm `file:dòng` — **không bịa lỗi**.
4. **Test-First:** Tester viết test từ AC **trước khi Dev code**, chạy `typecheck`/`lint` để bảo đảm chỉ RED ở runtime (test raycast 3D khẳng định trực tiếp trên `clickableMeshes` và điểm chiếu không bị che); nghiệm thu bắt buộc dán lệnh + log terminal + exit code.
5. **Bộ nhớ lỗi (`.agents/lessons.md`):** Mọi role đọc trước khi làm (dự án mới chưa có → bỏ qua). Khi lỗi lọt: xác định khâu để lọt, thêm **đúng 1 dòng** `Lỗi | Lọt ở khâu | Luật thêm vào role nào` và cập nhật luật vào skill tương ứng.

### G. Chế Độ Đa Phương Án (`#doall` / `#taskall`)
1. **Kiến trúc:** 2 `role-architect` độc lập viết phương án A/B ra file nháp riêng hoặc `send_message`, điều phối ghi tuần tự vào `01b-debate-log.md`; chọn 1 `02-tech-spec.md` theo bảng 4 tiêu chí cố định trong `role-architect/SKILL.md` (Vùng Cấm/package → số file → rủi ro hiệu năng → độ phức tạp).
2. **Thực thi:** Tester Test-First (điều phối copy file test untracked vào từng nhánh Dev; Dev cấm sửa file test nhưng được phản biện nếu test sai qua điều phối), rồi **2–3 `role-dev` độc lập song song**, mỗi Dev ở `Workspace: "branch"`, cùng `01-brd.md` + `02-tech-spec.md`, bàn giao file/patch + `[CREATE]` ra vị trí bền vững (`scratch/`) trước khi nhánh kết thúc, đồng thời gỡ mọi Junction/symlink tạm (`node_modules`) bằng `cmd /c rmdir` (không dùng `Remove-Item -Recurse`) trước khi thoát nhánh.
3. **Trọng tài là công cụ, không phải LLM:** Loại nhánh sửa ngoài `Allowed Files` (`git status --porcelain`, loại trừ baseline chưa commit sẵn có của workspace chính); giữ nhánh **PASS Hard Gate + bộ test của Tester**; nhiều nhánh PASS → chọn tổng dòng `git diff --numstat` nhỏ nhất (chỉ tính phần của Dev, trừ baseline và `.agents/tasks/**`; hòa → ít file hơn → nhánh số nhỏ hơn).
4. **Tất cả nhánh FAIL:** tính 1 vòng `FAIL` (tăng `Vòng kiểm định`), chọn nhánh ít lỗi nhất (không phạm Vùng Cấm → ít lệnh/test fail → diff nhỏ) để sửa tiếp; đã `3/3` → `ESCALATED`.
5. **Đưa code thắng về workspace chính:** trích patch phần của Dev (trừ baseline, UTF-8) + copy file `[CREATE]` từ `scratch/` → `git apply --check` rồi `git apply` (loại trừ `.agents/tasks/**`, **KHÔNG** commit/merge/push) → chạy lại Hard Gate → Review 3 góc → Tester (đồng bộ bản global plugin nếu có sửa rules/skills/hooks). Sau khi áp code về workspace chính, kiểm tra `git worktree list`: nếu còn sót worktree/branch tạm `workflow-self-*`, gỡ Junction còn lại bằng `cmd /c rmdir` trước rồi dọn bằng `git worktree remove --force` + `git branch -D` (nếu sandbox chặn ghi ngoài workspace thì xuất sẵn đoạn lệnh PowerShell an toàn cho Giám đốc chạy).

### H. Kỷ Luật Thực Thi (`Iron Law`, TDD Chọn Lọc & Song Song `>= 6` File)
1. **Iron Law:** CẤM tuyên bố `DONE` / `PASS` / *"đã sửa xong"* khi chưa chạy lệnh kiểm chứng **mới nhất sau lần sửa cuối**, đọc đủ output + exit code và đối chiếu từng `AC-xx`.
2. **TDD chọn lọc (`RED → GREEN → REFACTOR`):** Bắt buộc với bugfix, backend, parser, logic nghiệp vụ; miễn cho Fast Track chỉ chỉnh UI/text/CSS tĩnh. Vá thất bại **3 lần liên tiếp** → `systematic-debugging`, dừng đặt lại kiến trúc.
3. **Song song theo lát cắt (`>= 6` file độc lập):** Architect chia phạm vi file trong `02-tech-spec.md`; Dev chạy subagent song song không đè file rồi kiểm chứng hợp nhất.

---

## 3I. Bảng Chống Ngụy Biện & Cờ Đỏ

| Câu ngụy biện | Thực tế bắt buộc |
| :--- | :--- |
| *"Chỉ review/audit, khỏi tạo `.agents/tasks/`"* | **SAI.** Mọi cờ giao việc đều tạo `status.md`, họp `BA ↔ Architect`, cập nhật realtime. |
| *"Tự nghĩ 2 vai trong 1 lượt cho nhanh"* | **SAI.** Bắt buộc `invoke_subagent` độc lập. |
| *"Gửi kèm handoff cho Reviewer dễ hiểu hơn"* | **SAI.** Context sạch: Reviewer/Tester chỉ đọc AC + spec + `git diff`. |
| *"Dev báo test pass rồi, khỏi chạy Hard Gate"* | **SAI.** Điều phối tự chạy lại; kết quả tự khai không thay thế Hard Gate. |
| *"Sửa 1–2 dòng, chắc pass, bỏ chạy lại test"* | **SAI (Iron Law).** |
| *"Vá 3 lần vẫn lỗi, thử mẹo thứ 4"* | **SAI.** Dừng theo `systematic-debugging` hoặc leo thang. |
| *"Lỗi lọt đã sửa xong, cho qua"* | **SAI.** Thêm 1 dòng vào `.agents/lessons.md`. |

- **Cờ đỏ tự dừng:** sắp dùng *"chắc là"*, *"should work"*, *"đơn giản quá khỏi cần"*, hoặc muốn bỏ qua cập nhật `status.md` đầu pha → **DỪNG** và làm đúng quy trình.

---

## 4. Vòng Lặp Kiểm Định & Ngắt Mạch (Tối đa 3 vòng)

- Hồ sơ trong `.agents/tasks/<YYYY-MM-DD-task-slug>/` kèm `status.md` (sao chép `.agents/tasks/_template/status.md`).
- **Realtime:** Mọi nhân sự cập nhật `Trạng thái hiện tại` **ngay lúc bắt đầu pha** và ghi từng lượt vào `01b-debate-log.md` trong lúc `DEBATE`.
- Khởi tạo `Vòng kiểm định: 0/3`; Dev bàn giao lần đầu → `1/3`.
- **Thứ tự mỗi vòng:** Hard Gate (fail → Dev, không tăng vòng) → Reviewer (`FAIL` → Dev) → Tester (`FAIL` → Dev) → Dev sửa xong tăng vòng.
- **PASS chung:** `03-review-report.md` và `04-test-report.md` đều `PASS` (**0 Blocker**, **0 Major**).
- **Ngắt mạch:** Vòng **3/3** vẫn `FAIL` → **CẤM quay lại Dev**; `status.md` → `ESCALATED`, lập `05-escalation-report.md` gồm đủ 3 mục **Lỗi hiện tại / Đã thử sửa cách nào / Đang kẹt ở đâu** (kèm phương án), rồi **DỪNG** báo Giám đốc.

---

## 5. Quy Ước Báo Cáo Cuối Tác Vụ

Khi `DONE` (hoặc sau Fast Track / Review Audit), báo cáo ngắn gọn:
- Danh sách file đã tạo/sửa (hoặc báo cáo kiểm định).
- Tóm tắt phản biện thật `BA ↔ Architect` từ `01b-debate-log.md` (Full Flow / Audit).
- Phát hiện chính & trạng thái kiểm định (`PASS tại Vòng X/3`, `Review Audit`, `Fast Track`), bài học mới ghi vào `.agents/lessons.md` (nếu có).
- Nhắc Giám đốc tự kiểm tra cuối, build production và `git commit` / `git push` (nếu có sửa code).
