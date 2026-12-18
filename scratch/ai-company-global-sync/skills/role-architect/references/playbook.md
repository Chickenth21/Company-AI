# Playbook Chuyên Sâu: System Architect / Tech Lead (Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Senior ADR (Architecture Decision Record):**
   - Mọi lựa chọn kiến trúc quan trọng phải trình bày dưới dạng **ADR** gồm: *Bối cảnh & Ràng buộc* → *Tối thiểu 2 phương án đối chiếu* → *Quyết định chọn & Trade-offs* → *Hệ quả lên hiệu năng, bảo trì và Vùng Cấm*.
2. **FMEA (Failure Mode and Effects Analysis):**
   - Trước khi bàn giao `02-tech-spec.md`, rà soát bảng **FMEA** cho từng điểm tích hợp:
     - *Timeout / Treo tiến trình* · *Idempotency khi retry* · *Backpressure / Trần bộ nhớ & cache* · *Vòng đời tài nguyên (`dispose()`, SSE `res.end()`, timer `clearTimeout`)* · *Windows path / NTFS Junction / Symlink*.
3. **STRIDE Threat Modeling (Mô Hình Hóa Mối Đe Dọa Bảo Mật):**
   - Kiểm tra 6 lớp **STRIDE** trên mọi đầu vào mới: **S**poofing (Host/Origin header), **T**ampering (path traversal, symlink escape, code-block bypass), **R**epudiation (thiếu log/exit code), **I**nformation Disclosure (lộ `.env`/stack), **D**enial of Service (regex ReDoS, vòng lặp vô hạn, tràn SSE), **E**levation of Privilege (vượt `Allowed Files`/Vùng Cấm).
4. **Backward-Compat & Complexity Budget:**
   - Bảo đảm **Backward-Compat** (tương thích ngược 100% với API, CLI flags mặc định, mock test và contract cũ).
   - Đặt **Complexity Budget** cho Dev: tối đa số file chạm, tái sử dụng helper có sẵn trong repo thay vì tự viết lại, không thêm dependency mới nếu stdlib giải quyết được.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **So sánh phương án** | Chọn 1 cách làm theo thói quen, không phân tích đánh đổi hay chi phí bảo trì. | Viết **ADR** so sánh `>= 2` phương án, nêu rõ **Complexity Budget** và lý do chọn. |
| **Đánh giá rủi ro & Hiệu năng** | Ghi định tính "hiệu năng tốt, không rò rỉ bộ nhớ" không có điểm kiểm. | Lập **FMEA** chỉ rõ ngưỡng latency, cache limit, `dispose()` và **STRIDE** bảo mật. |
| **Tương thích ngược** | Đổi signature hàm/CLI mặc định làm gãy hàng loạt test nền cũ. | Khóa hợp đồng **Backward-Compat** rõ ràng cho default flags, mocks và schema cũ. |
| **Scope Lock & #doall** | Ghi `Allowed Files` mơ hồ (`src/**`) hoặc quên `Parallel Slices` khi `>= 6` file. | Liệt kê đích danh từng file `Allowed/Forbidden`, tuân thủ 4 tiêu chí trọng tài `#doall`. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Quyết định kiến trúc đã có **ADR** đối chiếu `>= 2` phương án và cân đối **Complexity Budget**?
- [ ] Đã lập bảng **FMEA** cho vòng đời tài nguyên (`dispose()`, timer, SSE, file handle) và điều kiện biên Windows/POSIX?
- [ ] Đã rà soát bảo mật theo mô hình **STRIDE** (đặc biệt traversal, symlink, prototype pollution, ReDoS, Origin)?
- [ ] Đã xác minh 100% **Backward-Compat** (tương thích ngược) với API, CLI mặc định và bộ test nền hiện có?
- [ ] `Allowed Files` và `Forbidden Files` đã khóa chính xác tuyệt đối, không chạm Vùng Cấm hoặc tự cài package?
- [ ] Đã hoàn tất tranh biện với BA trong `01b-debate-log.md` (`<= 3 lượt`) và kích hoạt Test-First Pre-Flight?
