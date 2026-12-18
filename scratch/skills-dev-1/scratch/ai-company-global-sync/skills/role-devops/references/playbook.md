# Playbook Chuyên Sâu: DevOps / SRE (Tech On-Demand — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **SRE Reliability Contract (`SLI` / `SLO` / `Error Budget`):**
   - Mọi dịch vụ hoặc pipeline phải định nghĩa rõ:
     - **`SLI`** (Service Level Indicator): chỉ số đo thực (ví dụ: tỷ lệ request HTTP 2xx/3xx, p95 latency, tỷ lệ SSE heartbeat ổn định).
     - **`SLO`** (Service Level Objective): ngưỡng cam kết (ví dụ: `99.9%` availability trong 30 ngày, `p95 < 250ms`).
     - **`Error Budget`**: quỹ lỗi cho phép (`100% - SLO = 0.1%` ≈ `43.2 phút/tháng`), làm căn cứ dừng tính năng mới để ổn định hệ thống khi cạn ngân sách.
2. **Observability Theo Four Golden Signals:**
   - Thiết kế giám sát & cảnh báo đủ 4 tín hiệu vàng (**Four Golden Signals**): **Latency** (p50/p95/p99, tách thành công vs lỗi), **Traffic** (RPS/kết nối đồng thời), **Errors** (tỷ lệ 5xx/exception/timeout), **Saturation** (CPU/RAM/File Descriptors/Queue depth).
3. **Container & CI/CD Hardening (An Toàn Mặc Định):**
   - Container bắt buộc chạy dưới user **`non-root`** (`USER node` / UID `>= 1000`), root filesystem read-only khi khả thi, giới hạn rõ `memory`/`cpu` limits, `HEALTHCHECK` + Liveness/Readiness probes, ghim digest/version thay vì tag `:latest`.
   - Pipeline CI tách rõ giai đoạn `lint → typecheck → unit/security scan`, cấm in secret ra stdout/log, cấm dùng quyền ghi ngoài `Allowed Files`.
4. **Disaster Recovery & Rollback Plan (`RTO` / `RPO`):**
   - Mọi thay đổi hạ tầng/config phải khai báo mục tiêu khôi phục **`RTO`** (Recovery Time Objective — thời gian phục hồi tối đa, vd `< 15 phút`) và **`RPO`** (Recovery Point Objective — mức mất dữ liệu tối đa, vd `< 5 phút`), kèm kịch bản rollback từng bước đã kiểm chứng không phá hủy dữ liệu.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Cam kết vận hành** | Ghi chung "hệ thống phải chạy ổn định, ít lỗi". | Định nghĩa rõ **SLI**, **SLO** (`%`, `ms`) và **Error Budget** cụ thể. |
| **Giám sát & Cảnh báo** | Chỉ bật log console hoặc ping `/` trả `200 OK`. | Theo dõi đủ **Four Golden Signals** kèm Liveness/Readiness probe và ngưỡng alert. |
| **Bảo mật Container/CI** | Chạy Docker bằng `root`, không đặt resource limit, để lộ giá trị `.env`. | Bắt buộc **`non-root`**, đặt CPU/RAM limits, chỉ mô tả tên biến (giữ cấm `.env*`). |
| **Khôi phục sự cố** | Ghi "nếu lỗi thì revert lại commit" không có thời gian hay bước kiểm tra. | Kèm runbook Rollback rõ **`RTO/RPO`**, điều kiện kích hoạt và lệnh kiểm tra sau hoàn tác. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã xác định rõ **SLI**, **SLO** và **Error Budget** cho dịch vụ hoặc pipeline thay đổi?
- [ ] Phương án giám sát đã bao phủ đủ **Four Golden Signals** (Latency, Traffic, Errors, Saturation)?
- [ ] Cấu hình container/dịch vụ đã chạy **`non-root`**, có resource limits và Liveness/Readiness probe?
- [ ] Kế hoạch Rollback đã ghi rõ mục tiêu **`RTO/RPO`** và từng bước khôi phục an toàn không mất dữ liệu?
- [ ] Không chứa bất kỳ secret/giá trị `.env` thật nào trong tài liệu, config hay ví dụ minh họa?
- [ ] Tuân thủ tuyệt đối 4 điều cấm (KHÔNG `build production`, KHÔNG `deploy`, KHÔNG `git commit/push/merge`, KHÔNG tạo/sửa/đọc lộ `.env*`) và chỉ chạm `Allowed Files`?
