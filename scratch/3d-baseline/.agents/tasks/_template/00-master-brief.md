# Master Brief Liên Phòng Ban (`00-master-brief.md`)

- **Task / Sáng kiến:** `<Tên ngắn gọn của tác vụ>`
- **Slug:** `<YYYY-MM-DD-task-slug>`
- **Khối chủ trì & phối hợp:** `Mixed` *(liệt kê các Khối tham gia: Tech / Creative / Business & Marketing)*
- **Mức độ tranh biện:** `Cấp 2 (Hội đồng #council)` <!-- hoặc Cấp 1 (Song đấu) -->

---

## 1. Mục Tiêu Kinh Doanh & KPI Đo Lường
- **Vấn đề cốt lõi:** `<Nêu rõ bài toán của Giám đốc và giá trị người dùng>`
- **KPI / Chỉ số thành công:** `<Ví dụ: Thời gian thao tác giảm 40%, FPY >= 70%, CVR >= 3%>`

## 2. Nguồn Sự Thật Chung & Ràng Buộc (Vùng Cấm)
- **Phạm vi In-Scope:** `<Các hạng mục bắt buộc bàn giao>`
- **Phạm vi Out-of-Scope:** `<Những gì không làm ở đợt này>`
- **Vùng Cấm bất biến:** Không sửa `.env*`, schema DB chưa duyệt, `tokens.css`, `officeLayout.ts`, `package.json`, lockfile; không tự `npm run build` / `git commit` / `git push`.

## 3. Phân Công Đầu Ra Theo Từng Khối
| Khối | Vai trò tham gia | Tài liệu / Đầu ra phụ trách | Cổng kiểm định (QA Gate) |
| :--- | :--- | :--- | :--- |
| **Business / Marketing** | `PM`, `Researcher`, `Marketer` | Strategy Brief, Research (`[Fact]`/`[Suy luận]`), GTM | `noncode-gate.mjs` |
| **Creative** | `Creative Director`, `Writer`, `Designer`, `Video Producer`, `Critic` | Creative Brief, Script/Copy, Visual Spec, `03-critic-report.md` | `role-critic` + `noncode-gate.mjs` |
| **Tech** | `BA`, `Architect`, `Dev`, `Reviewer`, `Tester`, `DevOps`, `Docs` | `01-brd.md`, `02-tech-spec.md`, Code, `03-review-report.md`, `04-test-report.md` | `Hard Gate` + `verify-task-gate.mjs` |

## 4. Đồng Thuận Liên Phòng Ban & Chốt Phương Án
- **Trạng thái chốt:** `[ĐÃ CHỐT]` <!-- hoặc `[CHỐT TẠM — BEST AVAILABLE 3/3]` -->
- **Điều kiện chuyển pha thực thi:** `<Tóm tắt quyết định chung từ 01b-debate-log.md / 01c-council-synthesis.md>`
