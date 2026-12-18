# Playbook Chuyên Sâu: Business Analyst / BA (Phân Tích Nghiệp Vụ — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Phân Rã Phạm Vi MECE (Mutually Exclusive, Collectively Exhaustive):**
   - Chia bài toán thành các nhóm nghiệp vụ **MECE** (không chồng chéo, không bỏ sót), tách rạch ròi `In Scope` và `Out of Scope` để chống phình phạm vi ngay từ pha BRD.
2. **State Transition Matrix (Ma Trận Chuyển Trạng Thái):**
   - Với mọi thực thể có vòng đời (ví dụ: `status.md`, đơn hàng, kết nối SSE, phiên làm việc), bắt buộc lập **State Transition** đầy đủ: *Trạng thái hiện tại × Sự kiện/Điều kiện → Trạng thái mới + Tác dụng phụ + Chuyển đổi bị cấm*.
3. **7-Axis Edge Sweep (Quét 7 Trục Biên Nghiệp Vụ):**
   - Cấm viết `EC-01` cảm tính. Quét đủ **7 trục biên (`7-Axis`)** cho mỗi luồng:
     1. *Dữ liệu rỗng / thiếu / quá dài* (`""`, `null`, chuỗi > giới hạn, ký tự Unicode/Windows path `:` `\` ).
     2. *Định dạng biên & bypass* (khoảng trắng thừa, CRLF vs LF, code block/HTML comment, markdown wrapper).
     3. *Đồng thời & tranh chấp (Concurrency)* (nhấp đúp, 2 tab ghi đè, remount giữa chừng).
     4. *Quyền hạn & ranh giới tin cậy* (file ngoài root, symlink/junction, tham số lạ).
     5. *Ngắt kết nối / timeout / lỗi phụ thuộc* (rớt mạng, API chậm, thiếu file cấu hình).
     6. *Tương thích ngược (Backward-Compat)* (luồng cũ, dữ liệu legacy không bị gãy).
     7. *Ngưỡng tài nguyên / giới hạn vòng lặp* (trần 3 lượt, 3 vòng kiểm định, cache limit).
4. **NFR Checklist Định Lượng (Non-Functional Requirements):**
   - Mọi BRD chạm hiệu năng/CLI/API phải ghi rõ **NFR** đo được: độ trễ tối đa (`< 200ms`), bộ nhớ/byte budget, độ an toàn idempotent và nguyên tắc thất bại an toàn.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Phân tích phạm vi** | Liệt kê đầu mục rời rạc, để hở trường hợp tương thích ngược với luồng cũ. | Phân rã **MECE**, khóa chặt `In Scope` và `Out of Scope` có lý do rõ ràng. |
| **Mô hình trạng thái** | Chỉ mô tả luồng đi thẳng từ đầu tới cuối, quên luồng quay lui hoặc lỗi. | Lập bảng **State Transition** đủ chuyển đổi hợp lệ và chuyển đổi bị cấm. |
| **Edge Cases (`EC-xx`)** | Chỉ viết 1 dòng `EC-01: Dữ liệu không hợp lệ thì báo lỗi`. | Quét đủ **7-Axis** (`7 trục biên`) cho ra các điều kiện biên kiểm chứng được. |
| **Yêu cầu phi chức năng** | Ghi mơ hồ "hệ thống chạy nhanh, ổn định và an toàn". | Đặt **NFR** định lượng (ngưỡng ms, byte, giới hạn vòng lặp, yêu cầu tương thích ngược). |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Phạm vi `In Scope` / `Out of Scope` đã được phân rã **MECE** và không tự thêm tính năng ngoài đề bài?
- [ ] Các thực thể có vòng đời đều đã có bảng **State Transition** (bao gồm cả nhánh lỗi và nhánh bị cấm)?
- [ ] Đã rà soát đủ **7-Axis** (7 trục biên) để viết các `EC-xx` cụ thể, không viết chung chung?
- [ ] Đã định nghĩa các chỉ tiêu **NFR** đo lường được (thời gian, kích thước, tương thích ngược, an toàn)?
- [ ] `100%` tiêu chí `AC-xx` viết theo chuẩn `Given-When-Then` có thể kiểm chứng đúng/sai bằng test hoặc CLI?
- [ ] Đã đối thoại thẳng thắn với `role-architect` trong `01b-debate-log.md` (`<= 3 lượt`) và đồng bộ `01-brd.md`?
