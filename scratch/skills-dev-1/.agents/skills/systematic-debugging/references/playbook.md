# Playbook Chuyên Sâu: Systematic Debugging (Điều Tra Lỗi Có Hệ Thống — Chuẩn Senior)

## A. Framework Chuyên Môn Chuẩn Senior

1. **Competing Hypotheses Matrix (Ma Trận `>= 3` Giả Thuyết Cạnh Tranh):**
   - Chống bệnh **tunnel-vision** (bám chặt vào suy đoán đầu tiên). Trước khi chạm code, liệt kê tối thiểu **`3` giả thuyết cạnh tranh (`Competing Hypotheses`)** giải thích cùng triệu chứng, kèm: *Bằng chứng ủng hộ*, *Bằng chứng bác bỏ*, và *Thí nghiệm phân tách nhanh nhất* để loại trừ từng giả thuyết.
2. **Binary-Search Isolation & `git bisect`:**
   - Khi bug không rõ vị trí phát sinh theo thời gian hoặc dữ liệu lớn:
     - Theo lịch sử mã nguồn: dùng **`git bisect`** (hoặc đối chiếu `git diff` từng commit/hàm) chia đôi không gian tìm kiếm thay vì đọc mò tuần tự.
     - Theo luồng dữ liệu: đặt điểm kiểm tra tại **điểm giữa (`Binary` midpoint)** của pipeline (`input → parser → state → render`) để cắt đôi vùng nghi ngờ sau mỗi phép đo.
3. **Minimal Reproducible Example (`MRE`):**
   - Thu gọn kịch bản tái hiện lỗi xuống **`MRE`** nhỏ nhất (1 input đầu vào, 1 hàm, 1 test case `RED` chạy dưới 1 giây, không phụ thuộc state rườm rà) trước khi viết bản vá.
4. **Post-Fix Blast Radius & Regression Lock:**
   - Sau khi sửa nguyên nhân gốc và đạt `GREEN`, rà soát **Blast Radius** (mọi caller, edge case tương tự trong repo có dùng chung pattern lỗi không) và khóa lỗi bằng Regression TC theo luật `No-Bug-Twice`.

---

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Tiêu chí | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Lập giả thuyết** | Nghĩ ra 1 nguyên nhân duy nhất rồi sửa thử ngay vào code. | Lập bảng **Competing Hypotheses (`>= 3`)**, thiết kế phép đo loại trừ từng giả thuyết. |
| **Khoanh vùng lỗi** | Đọc lan man toàn bộ repo hoặc đặt `console.log` vô tội vạ. | Dùng kỹ thuật **`Binary`** chia đôi luồng dữ liệu hoặc **`git bisect`** tìm đúng điểm gãy. |
| **Tái hiện lỗi** | Tái hiện thủ công cồng kềnh, lúc lỗi lúc không (flaky). | Cô lập thành **`MRE`** tái hiện lỗi `100%` (test `RED`) trước khi sửa một dòng code nào. |
| **Kiểm soát sau vá** | Chỉ chạy 1 test mới rồi báo xong, làm gãy ngầm luồng khác hoặc lặp lại bug cũ. | Đánh giá **Blast Radius**, chạy toàn bộ bộ test (`x2` nếu song song) và ghi Regression TC. |

---

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã liệt kê tối thiểu `>= 3` **Competing Hypotheses** và kiểm chứng bằng bằng chứng thực trước khi sửa?
- [ ] Đã khoanh vùng nguyên nhân gốc bằng phương pháp **Binary** chia đôi luồng hoặc **`git bisect`**?
- [ ] Đã tạo được **`MRE`** tối giản tái hiện lỗi ổn định 100% (`FAIL / RED`) trước khi viết bản vá?
- [ ] Đã kiểm tra **Blast Radius** tại các caller và module anh em dùng chung logic/pattern?
- [ ] Đã dừng đúng quy tắc `3-Fix Architectural Stop` nếu 3 lần sửa liên tiếp không giải quyết triệt để?
- [ ] Đã chạy lại toàn bộ lệnh kiểm chứng mới nhất sau lần sửa cuối và bổ sung Regression TC (`.agents/qa/regression-tc.md` + `.agents/lessons.md`) nếu là lỗi lọt?
