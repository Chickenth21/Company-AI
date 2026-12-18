# Playbook Chuyên Sâu: DevOps / SRE (Tech On-Demand — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-devops/SKILL.md`. Mọi thiết kế hạ tầng, CI/CD, container hoặc runbook phải tuân thủ chuẩn SRE thực chiến dưới đây đồng thời bảo toàn tuyệt đối 4 điều cấm an toàn (cấm tự `build production`, cấm `deploy`, cấm `git commit/push/merge`, cấm đụng/lộ `.env*`).

## A. Framework Chuyên Môn Chuẩn Senior

1. **SRE Readiness (`SLI` / `SLO` / `Error Budget` & `Four Golden Signals`):**
   - Mọi dịch vụ đưa ra vận hành phải định nghĩa rõ:
     - **`SLI`** (Service Level Indicator): Tỷ lệ request thành công, độ trễ `p95`/`p99`.
     - **`SLO`** (Service Level Objective): Ví dụ `99.9%` availability/tháng, `p95 < 250ms`.
     - **`Error Budget`:** Ngân sách lỗi cho phép (`0.1%` ≈ `43.2 phút`/tháng) — khi cạn ngân sách thì đóng băng release tính năng để ưu tiên ổn định.
   - Thiết kế giám sát bám sát **Four Golden Signals**: **Latency** (độ trễ lỗi vs thành công), **Traffic** (RPS/kết nối đồng thời), **Errors** (5xx/timeout/dropped), **Saturation** (CPU, RAM, File Descriptors, Event Loop lag).
2. **Container & CI/CD Security Hardening:**
   - **Container:** Bắt buộc chạy user **`non-root`** (`USER node` / UID `>= 1000`), filesystem read-only khi khả thi, giới hạn rõ `CPU/RAM limits`, tách multi-stage build (chỉ ghi trong Dockerfile/spec — **không tự chạy build**), không nhúng secret vào `ENV`/`ARG`.
   - **Health Probes:** Tách biệt **Liveness Probe** (process còn sống, không treo deadlock) và **Readiness Probe** (đã sẵn sàng nhận traffic, kiểm tra kết nối phụ thuộc nhẹ, tránh cascade failure).
   - **CI/CD Gates:** Lint → Typecheck → Unit/Integration Tests → Secret/Vulnerability Scan (fail closed nếu phát hiện lộ khóa).
3. **Rollback & Disaster Recovery (`RTO` / `RPO`):**
   - Mọi runbook thay đổi hạ tầng phải ghi định lượng:
     - **`RTO`** (Recovery Time Objective): Thời gian tối đa khôi phục dịch vụ (ví dụ `< 5 phút` bằng rollback tag/image trước).
     - **`RPO`** (Recovery Point Objective): Mức mất mát dữ liệu tối đa chấp nhận được (ví dụ `0` hoặc `< 15 phút` theo snapshot).
   - Liệt kê lệnh kiểm chứng health post-rollback (read-only smoke check).

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Giám sát & Cảnh báo** | Chỉ ghi *"bật log và theo dõi server"* không có ngưỡng cảnh báo. | Thiết kế đủ **SLI**, **SLO**, **Error Budget** và ngưỡng cho **Four Golden Signals** (Latency/Traffic/Errors/Saturation). |
| **Cấu hình Container / CI** | Viết Dockerfile chạy quyền root mặc định, thiếu giới hạn RAM/CPU, thiếu healthcheck. | Bắt buộc chạy **`non-root`**, giới hạn tài nguyên, tách Liveness/Readiness probes và CI secret scan. |
| **Kế hoạch hoàn tác** | Ghi *"nếu lỗi thì revert lại"* không rõ thời gian hay dữ liệu ảnh hưởng. | Có quy trình Rollback từng bước kèm định lượng **RTO/RPO** và tiêu chí kích hoạt rollback. |
| **An toàn vận hành** | Tự ý chạy `npm run build`, `git push`, mở `0.0.0.0` hoặc đọc ghi file `.env` thật. | Tuân thủ tuyệt đối 4 điều cấm an toàn; chỉ mô tả tên biến môi trường và làm việc trong `Allowed Files`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã xác định rõ **SLI**, **SLO**, **Error Budget** và bảng ngưỡng **Four Golden Signals** cho dịch vụ.
- [ ] Cấu hình container/runtime sử dụng user **`non-root`**, có `memory/cpu limits` và tách Liveness/Readiness probes.
- [ ] Runbook có kịch bản Rollback cụ thể kèm chỉ tiêu **RTO/RPO** đo được.
- [ ] Bảng biến môi trường chỉ liệt kê tên biến + giá trị mẫu an toàn (tuyệt đối 0 secret thật, không tạo/sửa `.env*`).
- [ ] Đã giữ nguyên phạm vi `Allowed Files` của `02-tech-spec.md`; không tự ý cài package hay mở `0.0.0.0`.
- [ ] Không chạy bất kỳ lệnh `build production`, `deploy`, `git commit`/`push`/`merge` nào; sẵn sàng chuyển `role-reviewer` + `role-tester`.
