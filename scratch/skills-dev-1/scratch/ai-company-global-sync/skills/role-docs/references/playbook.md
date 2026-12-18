# Playbook Chuyên Sâu: Docs / Technical Writer (Tech On-Demand — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Diátaxis Documentation Architecture (Phân Loại 4 Trục Chuẩn):**
   - Không trộn lẫn 4 loại tài liệu vào cùng 1 đoạn rối rắm. Phân tách rõ theo **Diátaxis**:
     - **`Tutorial`** (Learning-oriented): Hướng dẫn người mới chạy thành công lần đầu từ con số 0 (từng bước tuần tự, không rẽ nhánh).
     - **`How-to`** (Task-oriented): Giải quyết 1 bài toán cụ thể của người đã biết nền (ví dụ: cấu hình cổng kiểm định strict cho CI).
     - **`Reference`** (Information-oriented): Bảng tra cứu khô khan, chính xác 100% về CLI flags, API schema, exit code, env vars.
     - **`Explanation`** (Understanding-oriented): Giải thích kiến trúc, lý do thiết kế, đánh đổi (trade-offs).
2. **2-Minute Quickstart Rule (Quy Tắc Chạy Thử Trong 2 Phút):**
   - Mọi README hoặc onboarding guide phải giúp kỹ sư mới chạy được lệnh kiểm chứng đầu tiên trong `<= 2 phút`: ghi rõ điều kiện tiên quyết (Node/Python version), lệnh copy-paste chạy thật, và kết quả mẫu mong đợi.
3. **Code-to-Doc Parity Audit (Kiểm Chứng Chéo Mã Nguồn 100%):**
   - Trước khi bàn giao, đối chiếu từng đường dẫn file, tên symbol/hàm, tham số CLI, tên script trong `package.json`, HTTP status code và output mẫu với **file thật trong workspace** (tuyệt đối không viết từ trí nhớ).
4. **Troubleshooting Matrix (Ma Trận Xử Lý Sự Cố Thực Tế):**
   - Luôn có bảng **`Troubleshooting`** gồm 3 cột: *Triệu chứng / Mã lỗi thực tế → Nguyên nhân gốc → Cách khắc phục từng bước* (ví dụ: kẹt NTFS Junction trên Windows, lỗi Exit Code 1 khi thiếu flag).

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Cấu trúc tài liệu** | Viết 1 trang dài trộn lẫn lý thuyết kiến trúc vào giữa hướng dẫn cài đặt. | Phân tách rạch ròi theo **Diátaxis** (**Tutorial**, **How-to**, **Reference**, **Explanation**). |
| **Độ chính xác kỹ thuật** | Chép tên file, lệnh CLI hoặc API flag theo trí nhớ dẫn đến sai cú pháp. | Thực hiện Code-to-Doc Parity Audit 100% đối chiếu trực tiếp file & script thực tế. |
| **Khởi động nhanh** | Thiếu phiên bản môi trường, thiếu output mẫu khiến người đọc không biết chạy đúng hay sai. | Có Quickstart chạy được trong 2 phút kèm lệnh kiểm chứng và kết quả đầu ra mẫu. |
| **Xử lý lỗi thường gặp** | Bỏ trống mục sự cố hoặc chỉ ghi "liên hệ admin nếu gặp lỗi". | Có bảng **Troubleshooting** thực chiến gắn thông báo lỗi thật và lệnh xử lý an toàn. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Tài liệu đã phân định rõ vai trò theo mô hình **Diátaxis** (**Tutorial**, **How-to**, **Reference**, **Explanation**)?
- [ ] Phần **Tutorial** / Quickstart có thể chạy thực tế trong 2 phút kèm điều kiện tiên quyết rõ ràng?
- [ ] 100% tên file, tên hàm, CLI flag và API endpoint trong phần **Reference** đã được đọc/đối chiếu trực tiếp từ mã nguồn hiện tại?
- [ ] Phần **Explanation** giải thích rõ lý do thiết kế / ràng buộc thay vì lặp lại mô tả code?
- [ ] Đã có bảng **Troubleshooting** tối thiểu 3 lỗi phổ biến kèm nguyên nhân và cách sửa kiểm chứng được?
- [ ] Không còn broken internal link, không chứa secret/token thật, sạch placeholder chưa điền và chỉ sửa trong `Allowed Files`?
