# Playbook Chuyên Sâu: Business Analyst / BA (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-ba/SKILL.md`. Đảm bảo `01-brd.md` chặt chẽ về mô hình nghiệp vụ, không sót biên hệ thống và đủ kiểm chứng trước khi tranh biện với `role-architect`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Phân Rã Phạm Vi `MECE` & Anti-Scope-Creep:**
   - Phân rã yêu cầu thành các nhánh **MECE** (Mutually Exclusive, Collectively Exhaustive — không trùng lặp, không bỏ sót).
   - Mọi tính năng phụ không nằm trong mục tiêu cốt lõi của Giám đốc phải đẩy ngay sang `Out of Scope` (không tự ý mở rộng đề bài).
2. **Domain Modeling & `State Transition` Matrix:**
   - Với mọi thực thể có vòng đời (ví dụ: `task status`, `đơn hàng`, `phiên kết nối`), lập bảng **`State Transition`** rõ ràng: `Trạng thái hiện tại → Sự kiện/Hành động → Điều kiện bảo vệ (Guard) → Trạng thái đích → Hành động khi chuyển sai`.
   - Khóa chặt các chuyển đổi bất hợp pháp (ví dụ: không cho từ `3/3 FAIL` quay lại `DEV`).
3. **7-Axis Edge Sweep (`7-Axis` Quét 7 Trục Biên):**
   Thay vì viết `EC-01` cảm tính, quét đủ **7 trục biên** để rút ra các `EC-xx` thực chất:
   1. *Rỗng / Null / Thiếu dữ liệu* (0 item, chuỗi rỗng, file không tồn tại).
   2. *Vượt ngưỡng / Giới hạn* (quá dài, tràn bộ nhớ, quá số lượng tối đa).
   3. *Định dạng đặc biệt* (Unicode tiếng Việt, CRLF/LF, dấu câu/ngoặc, ký tự đặc biệt).
   4. *Đồng thời / Trạng thái bất thường* (double-click, race condition, timeout, mất kết nối).
   5. *Quyền hạn & An toàn* (truy cập trái phép, path traversal, dữ liệu giả mạo).
   6. *Tương thích ngược* (dữ liệu cũ, chế độ mặc định không cờ mới).
   7. *Vòng đời & Dọn dẹp* (hủy giữa chừng, ngắt mạch 3 vòng).
4. **Checklist `NFR` (Non-Functional Requirements):**
   - Định lượng tối thiểu 4 nhóm **`NFR`**: **Latency** (ngưỡng thời gian phản hồi), **Concurrency/Scale** (tải đồng thời), **Security/Privacy** (Vùng Cấm, đầu vào không tin cậy), **Backward-Compat** (không phá luồng cũ).
5. **AC Chuẩn Given-When-Then Kiểm Chứng Nhị Phân:**
   - Mỗi `AC-xx` phải đo được Đúng/Sai bằng lệnh CLI, test tự động hoặc đọc file cụ thể — cấm dùng tính từ mơ hồ (*"nhanh, đẹp, mượt"*).

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Chuyển trạng thái** | Chỉ mô tả luồng xuôi từ đầu đến cuối, bỏ qua nhánh lỗi và nhánh ngắt mạch. | Vẽ rõ **State Transition** Matrix, khóa các bước chuyển bất hợp pháp và xử lý lỗi. |
| **Edge Cases (`EC-xx`)** | Ghi 1–2 dòng lấy lệ *"nếu lỗi thì báo lỗi"*. | Quét hệ thống qua **7-Axis** Edge Sweep, nêu rõ đầu vào biên và hành vi mong đợi cho từng biên. |
| **Phi chức năng (`NFR`)** | Bỏ trống yêu cầu hiệu năng, bảo mật và tương thích ngược. | Định lượng đủ **NFR** (Latency, Concurrency, Security, Backward-Compat) làm chuẩn cho Architect. |
| **Phân tích phạm vi** | Gom chung yêu cầu chính với ý tưởng phụ gây phình spec hoặc hỏi lặt vặt Giám đốc. | Phân rã **MECE**, tự chốt giả định hợp lý, đẩy phần thừa sang `Out of Scope` và chốt với Architect `<= 3` lượt. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã phân rã yêu cầu theo nguyên tắc **MECE**, tách bạch `In Scope` và `Out of Scope`.
- [ ] Có bảng **State Transition** (nếu bài toán có luồng trạng thái hoặc vòng đời thực thể).
- [ ] Đã quét đủ **7-Axis** để lập danh sách `EC-xx` thực chất, không bỏ sót biên dữ liệu/đồng thời/tương thích ngược.
- [ ] Đã định lượng nhóm **NFR** trọng yếu (độ trễ, an toàn, tương thích ngược) trong `01-brd.md`.
- [ ] `100%` `AC-xx` viết theo Given-When-Then kiểm chứng được đúng/sai bằng test hoặc lệnh cụ thể.
- [ ] Đã đọc `.agents/lessons.md`, ghi lượt phát biểu vào `01b-debate-log.md` và không sửa bất kỳ dòng source code sản phẩm nào.
