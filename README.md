# Sổ Tay Điều Hành Công Ty AI (Multi-Agent Workspace)

Hệ thống vận hành theo mô hình **1 Giám đốc (Bạn) + 5 Nhân sự AI tự chủ**, tuân thủ chuẩn tự động nạp của Antigravity (`AGENTS.md` + `.agents/skills/`). Giám đốc chỉ cần giao việc bằng **1 cờ duy nhất `#task` (hoặc `#do`)**; đội ngũ tự phân loại quy mô, tự trao đổi phản biện (`BA ↔ Architect`) và tự kiểm định tối đa **3 vòng** trước khi bàn giao.

---

## 1. Sơ Đồ Luồng Làm Việc Tự Chủ

```mermaid
flowchart TD
    CEO["Giám đốc: #task <yêu cầu>"] --> TRIAGE{"Tự phân loại quy mô"}
    TRIAGE -- "Việc nhỏ (<= 3 file, không đổi DB/nghiệp vụ)" --> FAST["Dev: Fast Track -> Báo cáo gọn"]
    TRIAGE -- "Việc lớn / Tính năng mới" --> HUD["Họp nội bộ tự chủ (Tối đa 2 lượt)"]
    HUD --> BA["BA: Phân tích, benchmark -> 01-brd.md"]
    BA <--> |"Phản biện & tự chốt"| ARCH["Architect: Thẩm định hiệu năng & thiết kế -> 02-tech-spec.md"]
    ARCH --> SAFE{"Đụng Vùng Cấm / Cài Package mới?"}
    SAFE -- "Không" --> DEV["Auto-Run: Dev triển khai -> 02b-dev-handoff.md"]
    SAFE -- "Có (hoặc Giám đốc dặn xem trước)" --> G2["Dừng tại WAIT_GATE_2: Trình Bản Chốt Cuối"]
    G2 -- "Giám đốc nhắn ok / duyệt" --> DEV
    DEV --> LOOP{"Tăng bộ đếm vòng: 1/3 -> 3/3"}
    LOOP --> REV["Code Reviewer: Soi git diff -> 03-review-report.md"]
    REV -- "FAIL" --> CHK1{"Đã đến Vòng 3/3?"}
    REV -- "PASS" --> TEST["Tester: Kiểm thử AC -> 04-test-report.md"]
    TEST -- "FAIL" --> CHK2{"Đã đến Vòng 3/3?"}
    TEST -- "PASS" --> DONE["DONE: Báo cáo nghiệm thu Giám đốc"]
    CHK1 -- "Chưa (< 3)" --> DEV
    CHK1 -- "Rồi (= 3)" --> ESC["ESCALATED: Lập 05-escalation-report.md & DỪNG"]
    CHK2 -- "Chưa (< 3)" --> DEV
    CHK2 -- "Rồi (= 3)" --> ESC
    ESC --> CEO_DECIDE["Giám đốc xem xét và quyết định"]
```

---

## 2. Cơ Cấu Nhân Sự & Đầu Ra Tài Liệu

| Nhân sự | Skill kích hoạt | Nhiệm vụ chính | Đầu ra tại `.agents/tasks/<task-slug>/` |
| :--- | :--- | :--- | :--- |
| **BA** | `role-ba` | Phản biện độ hợp lý, benchmark, trao đổi độc lập với Architect (`01b-debate-log.md`) | `01-brd.md`, `01b-debate-log.md`, `status.md` |
| **Architect** | `role-architect` | Thẩm định khả thi, đánh giá hiệu năng, phản biện độc lập với BA, xuất `02-tech-spec.md` | `02-tech-spec.md`, `01b-debate-log.md` |
| **Dev** | `role-dev` | Triển khai code đúng spec, tự chạy lint/test, fix lỗi trong hạn mức 3 vòng | `02b-dev-handoff.md` |
| **Code Reviewer** | `role-reviewer` | Review 2 trục độc lập (`Spec Compliance` + `Code Quality`), soi `git diff`/codebase (Cấm sửa code) | `03-review-report.md` |
| **Tester** | `role-tester` | Kiểm thử độc lập theo `AC-xx` + `Iron Law`, xuất báo cáo (Cấm sửa code sản phẩm) | `04-test-report.md` *(và `05-escalation-report.md` nếu hết 3 vòng)* |
| **Debug Hệ Thống** | `systematic-debugging` | Điều tra gốc rễ 4 pha + dừng đặt lại kiến trúc sau 3 lần vá thất bại | Áp dụng khi bug/rework |

---

## 3. Khởi Động Nhanh (3 Bước)

1. **Kiểm tra hồ sơ dự án:** Đảm bảo [.agents/project-context.md](./.agents/project-context.md) đã có Tech stack, danh sách **Vùng Cấm** và lệnh lint/test.
2. **Giao việc bằng 1 cờ duy nhất:** Gõ `#task` (hoặc `#do`) kèm yêu cầu của bạn.
3. **Theo dõi trực quan trên 3D Office Visualizer:** Chạy `npm run dev` trong `office-visualizer/` và mở `http://localhost:5173` (hỗ trợ bộ chọn đa dự án ngay trên `TopBar` hoặc biến `$env:TASKS_DIR`).

---

## 4. Cách Giám Đốc Giao Việc (1 Cờ Duy Nhất)

> **Cú pháp:** `#task <yêu cầu của bạn>` *(hoặc `#do <yêu cầu của bạn>` — không phân biệt hoa/thường)*

- **Ví dụ giao tính năng mới:**
  > `#task Thêm chức năng xuất báo cáo PDF cho màn hình lịch sử kiểm định`
  *(Team tự họp `BA ⇄ Architect`, tự chốt, tự code và tự kiểm định tới khi `DONE`; chỉ dừng hỏi nếu cần cài package mới hoặc chạm Vùng Cấm).*
- **Ví dụ giao sửa lỗi / chỉnh UI nhỏ:**
  > `#task Sửa lỗi nút Copy lệnh bị lệch trên thanh PipelineBar`
  *(Team tự nhận diện việc nhỏ, chạy nhánh nhanh `Dev` sửa gọn và báo cáo).*
- **Ví dụ giao review / đánh giá hiệu năng (Luồng C — Read-Only):**
  > `#do review lại toàn bộ codebase tìm lỗi và điểm nghẽn hiệu năng`
  *(Team họp `BA ⇄ Architect` chốt phạm vi → `Code Reviewer` độc lập soi mã nguồn xuất `03-review-report.md` → `DONE`, không tự sửa code sản phẩm).*
- **Khi hệ thống dừng xin phép cài package / chạm Vùng Cấm (hoặc khi bạn dặn *"trình bản chốt trước khi code"*):**
  > Chỉ cần trả lời: `"ok"` *(hoặc `"duyệt"`)* để đội ngũ chạy thẳng tới khi hoàn tất.

---

## 5. Vận Hành Với Global Plugin `ai-company`
- Khi cài đặt Global Plugin tại `C:\Users\admin\.gemini\config\plugins\ai-company\`, bạn có thể gõ `#task` / `#do` ở **bất kỳ thư mục dự án nào** trên máy (kể cả repo mới chưa có `.agents/` nhờ Zero-Config Fallback).
- Lưu ý: khi giao việc tại workspace khác, hãy mở **New Conversation** trong workspace đó để nạp đúng ngữ cảnh và rules mới nhất.
