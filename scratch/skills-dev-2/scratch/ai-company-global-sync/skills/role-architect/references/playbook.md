# Playbook Chuyên Sâu: System Architect / Tech Lead (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-architect/SKILL.md`. Mọi `02-tech-spec.md` phải đạt độ sâu thiết kế kiến trúc định lượng, dự phòng hỏng hóc và khóa phạm vi `Allowed/Forbidden Files` chặt chẽ trước khi chuyển sang pha Test-First.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Architecture Decision Record (`ADR`) Nhỏ Gọn:**
   Mỗi quyết định kiến trúc lớn trong Mục 2 của `02-tech-spec.md` phải theo cấu trúc **ADR**:
   - **Context:** Ràng buộc hiện tại của codebase và yêu cầu `NFR`.
   - **Options Considered (`>= 2` phương án):** Phương án A vs Phương án B kèm chi phí triển khai và rủi ro.
   - **Decision & Rationale:** Lý do chọn theo 4 tiêu chí ưu tiên (Không đụng Vùng Cấm → Ít file hơn → Rủi ro hiệu năng thấp hơn → Đơn giản hơn).
   - **Consequences:** Trade-off chấp nhận và điều kiện phải cẩn trọng khi triển khai.
2. **Failure Mode & Effects Analysis (`FMEA`) & Vòng Đời Tài Nguyên:**
   - Rà soát điểm gãy cho mọi luồng I/O, mạng, 3D/GPU, cache và tiến trình con:
     - **Timeout & Retry/Backoff:** Mọi request/spawn phải có giới hạn thời gian và trần bộ nhớ.
     - **Idempotency & Race Condition:** Xử lý ghi trùng, unmount/remount giữa chừng (`AbortController` / token hủy).
     - **Cleanup (`dispose()`):** Mọi listener, timer, SSE stream, WebGL geometry/material/texture phải có điểm giải phóng tường minh.
3. **Mô Hình Đe Dọa `STRIDE` & Bảo Toàn Vùng Cấm:**
   - Kiểm nhanh **STRIDE** (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege): xác thực `Host`/`Origin`, chống path traversal (`lstatSync` + `realpathSync` từng đoạn thay cho `existsSync` khi làm việc với file/symlink), chống ReDoS, không nuốt lỗi.
4. **`Backward-Compat` & Chiến Lược Tiến Hóa Contract / Mock:**
   - Khi thay đổi chữ ký hàm, API hoặc payload: giữ tham số tùy chọn mặc định để không gãy caller và test mock hiện hữu; ghi rõ chiến lược chuyển tiếp ở Mục 5 `02-tech-spec.md`.
5. **Complexity Budget & Scope Lock:**
   - Chỉ định rõ **`Complexity Budget`** (ví dụ: 0 external deps, thuật toán $O(N)$ không lồng vòng lặp nặng, tách `Parallel Slices` nếu `>= 6` file độc lập) và khóa chặt `Allowed Files` / `Forbidden Files`.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **So sánh phương án** | Chỉ trình bày 1 phương án duy nhất hoặc nhận xét cảm tính *"Phương án A tốt hơn"*. | Viết rõ **ADR** so sánh tối thiểu 2 phương án kèm số file, tác động hiệu năng và trade-off. |
| **Đánh giá rủi ro & Bảo mật** | Ghi *"hiệu năng ổn, an toàn"* không có kiểm chứng điểm gãy. | Thực hiện **FMEA** (timeout, race, `dispose()`) và **STRIDE** (path traversal, symlink, Origin, ReDoS). |
| **Thay đổi Interface / API** | Sửa thẳng contract làm vỡ test nền hoặc caller cũ không cảnh báo. | Thiết kế **Backward-Compat** (tùy chọn opt-in/overload) và kiểm tra ảnh hưởng lên toàn bộ mock/test liên quan. |
| **Ngân sách độ phức tạp** | Để Dev tự thêm package hoặc viết giải pháp rườm rà nhiều lớp thừa. | Khóa **Complexity Budget**, `Allowed/Forbidden Files` rõ ràng và kích hoạt Test-First Pre-Flight trước `DEV`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã khảo sát trực tiếp mã nguồn thật và đối chiếu `.agents/lessons.md` trước khi chốt thiết kế.
- [ ] Mục 2 của `02-tech-spec.md` có **ADR** so sánh `>= 2` phương án và phân tích hiệu năng định lượng.
- [ ] Đã quét đủ rủi ro **FMEA** (timeout, concurrency, cleanup `dispose()`) và mô hình đe dọa **STRIDE**.
- [ ] Đã xác nhận khả năng **Backward-Compat** với contract/mock/test hiện tại và kiểm soát **Complexity Budget**.
- [ ] `Allowed Files` và `Forbidden Files` đầy đủ, rõ ràng; nếu đụng Vùng Cấm/package mới đã đặt `WAIT_GATE_2`.
- [ ] Giữ `status.md` ở `ARCHITECT` để điều phối chạy Test-First Pre-Flight trước khi sang `DEV`; tuyệt đối không sửa source code.
