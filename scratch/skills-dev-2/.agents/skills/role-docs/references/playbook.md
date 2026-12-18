# Playbook Chuyên Sâu: Docs / Technical Writer (Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `role-docs/SKILL.md`. Mọi tài liệu kỹ thuật (`README`, API doc, runbook, changelog, onboarding) phải tuân thủ kiến trúc **Diátaxis** và kiểm chứng 100% thực tế trên mã nguồn trước khi bàn giao `role-reviewer`.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Kiến Trúc Tài Liệu `Diátaxis` (Tách Bạch 4 Loại Tài Liệu):**
   Không nhồi nhét mọi thứ vào một văn bản hỗn độn. Xác định rõ tài liệu thuộc góc phần tư nào của **Diátaxis**:
   - **`Tutorial`** (Học qua thực hành): Dẫn người mới đi từng bước tuyến tính tới kết quả chạy được đầu tiên trong `<= 2–5 phút`.
   - **`How-to`** (Giải quyết vấn đề thực tế): Các bước ngắn gọn, hướng mục tiêu cụ thể cho người đã biết nền tảng (ví dụ: *Cách thêm role mới vào gate*).
   - **`Reference`** (Tra cứu chính xác): Mô tả khô khan, đầy đủ 100% chữ ký hàm, tham số CLI, mã lỗi, biến môi trường — khớp tuyệt đối code thật.
   - **`Explanation`** (Giải thích kiến trúc/tại sao): Phân tích bối cảnh, đánh đổi thiết kế (trade-off), luồng dữ liệu — không lẫn lộn với hướng dẫn gõ lệnh.
2. **2-Minute Quickstart & Copy-Paste Verification:**
   - Mọi hướng dẫn khởi động nhanh phải đạt tiêu chuẩn **chạy được trong 2 phút**, tách rõ điều kiện tiên quyết, lệnh thực thi và output kỳ vọng.
   - **Code-to-Doc Parity Audit:** Mọi đường dẫn file, tên hàm, cờ CLI, port và JSON schema viết trong doc đều phải đối chiếu trực tiếp bằng `read_file` / tìm kiếm trong workspace — **cấm** viết từ trí nhớ.
3. **`Troubleshooting` Matrix (Bảng Xử Lý Sự Cố Thực Tế):**
   - Mọi tài liệu vận hành hoặc CLI bắt buộc có mục **`Troubleshooting`** dạng: `Triệu chứng / Mã lỗi → Nguyên nhân gốc → Lệnh kiểm tra & Cách khắc phục`.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Cấu trúc nội dung** | Viết một bài dài trộn lẫn triết lý thiết kế, lệnh cài đặt và bảng API vào một chỗ. | Phân loại rành mạch theo **Diátaxis**: tách rõ **Tutorial**, **How-to**, **Reference** và **Explanation**. |
| **Độ chính xác kỹ thuật** | Ghi tên cờ CLI hoặc đường dẫn file theo trí nhớ dẫn đến sai tên hoặc link hỏng. | Thực hiện Parity Audit trực tiếp trên file thật trong workspace; mọi lệnh đều kiểm tra tồn tại trong `package.json`/scripts. |
| **Hỗ trợ khắc phục lỗi** | Kết thúc tài liệu ngay sau lệnh chạy happy-path, người dùng gặp lỗi không biết sửa sao. | Bổ sung bảng **Troubleshooting** thực tế với triệu chứng, nguyên nhân và cách xử lý rõ ràng. |
| **Bảo mật & Phạm vi** | Dán nhầm token/path nhạy cảm hoặc tự ý sửa code sản phẩm khi thấy bug. | Sạch secret, sạch chữ giữ chỗ và chỉ sửa file tài liệu trong `Allowed Files`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã xác định rõ loại tài liệu theo **Diátaxis** (**Tutorial** / **How-to** / **Reference** / **Explanation**).
- [ ] Mọi đường dẫn file, tên hàm, tham số CLI và biến môi trường đã đối chiếu trực tiếp trong codebase (0 đoán mò).
- [ ] Phần **Tutorial** / Quickstart có đầy đủ điều kiện tiên quyết, lệnh chuẩn và output mẫu xác thực.
- [ ] Phần **Reference** liệt kê đủ tham số bắt buộc/tùy chọn, giá trị mặc định và mã lỗi trả về.
- [ ] Đã bổ sung mục **Troubleshooting** với các lỗi phổ biến và cách xử lý.
- [ ] Không còn link nội bộ gãy, không chữ giữ chỗ, không lộ thông tin nhạy cảm; sẵn sàng chuyển `role-reviewer`.
