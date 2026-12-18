# Playbook Chuyên Sâu: Điều Tra Lỗi Có Hệ Thống (`systematic-debugging` — Chuẩn Senior)

> Tài liệu Tầng 2 đi kèm `systematic-debugging/SKILL.md`. Kích hoạt ngay khi gặp lỗi dai dẳng, flaky test hoặc sau khi vá thất bại. Tuyệt đối không sửa mò theo kiểu thử-sai.

## A. Framework Chuyên Môn Chuẩn Senior

1. **Ma Trận Đa Giả Thuyết Đối Kháng (`Competing Hypotheses >= 3`):**
   - Cấm bám víu vào giả thuyết đầu tiên xuất hiện (chống tunnel-vision). Trước khi mở file để sửa, liệt kê ít nhất **`>= 3` giả thuyết độc lập** giải thích được triệu chứng hiện tại:
     - *Ví dụ:* (H1) Sai logic parser ở biên dữ liệu; (H2) Race condition / timeout khi chạy song song; (H3) Sai môi trường/cache/CRLF hoặc test fixture lỗi.
   - Gắn cho mỗi giả thuyết **1 phép thử bác bỏ nhanh (disconfirming check)** để loại trừ khoa học bằng log thật.
2. **Tìm Kiếm Nhị Phân & Tối Giản Tái Hiện (`git bisect` / `Binary` Search + `MRE`):**
   - **Tạo `MRE` (Minimal Reproducible Example):** Rút gọn đầu vào/bộ test xuống nhỏ nhất có thể mà vẫn tái hiện `FAIL` 100%.
   - **Chia đôi không gian lỗi (`Binary` Search / `git bisect`):** Nếu không rõ bug phát sinh từ commit nào hay đoạn pipeline nào, chia đôi phạm vi (ví dụ: kiểm tra dữ liệu ở điểm giữa `input → transform → output` hoặc dùng `git bisect`) để thu hẹp vùng nghi ngờ theo $O(\log N)$ thay vì đoán mò.
3. **Playbook Theo Lớp Lỗi:**
   - **Parser / Regex:** Kiểm `\r\n` vs `\n`, thụt lề CommonMark, nested fence, ký tự bọc `**`/`` ` ``, URL chứa `:`.
   - **Test Flaky / Timeout Song Song:** Chạy riêng lẻ vs chạy cả bộ (`--pool=vmThreads`), đo thời gian từng test (`spawnSync` quá nhiều, dọn `tempDirs` ở `afterEach`).
   - **Browser / 3D / Async:** Kiểm `dispose()`, `AbortController`, thứ tự mount/remount và raycast occlusion.
4. **Kiểm Toán Bán Kính Ảnh Hưởng (`Blast Radius` Audit):**
   - Sau khi sửa đúng nguyên nhân gốc (`RED → GREEN`), kiểm tra **Blast Radius**: còn caller, parser, test hoặc file tương tự nào mắc cùng mẫu lỗi không; chạy toàn bộ test/lint/typecheck mới nhất trước khi kết luận.

## B. Bảng Chống Làm Hời Hợt (Làm hời hợt — FAIL vs Làm chuẩn Senior — PASS)

| Hạng mục | Làm hời hợt (FAIL) | Làm chuẩn Senior (PASS) |
| :--- | :--- | :--- |
| **Chẩn đoán ban đầu** | Đoán đại nguyên nhân đầu tiên rồi sửa thử 3–4 chỗ cùng lúc. | Lập bảng **Competing Hypotheses** (`>= 3` giả thuyết) kèm phép kiểm bác bỏ từng giả thuyết. |
| **Khoanh vùng lỗi** | Đọc lướt cả file lớn hoặc chạy lại toàn bộ hệ thống nặng nề để đoán. | Tạo **MRE** nhỏ nhất và dùng kỹ thuật chia đôi (**Binary** Search / **`git bisect`**) khóa đúng `file:dòng`. |
| **Xử lý sau khi sửa** | Thấy 1 test pass là vội kết luận xong, bỏ qua tác dụng phụ lên luồng khác. | Kiểm toán **Blast Radius** sang các caller/module anh em và chạy lại toàn bộ bộ kiểm chứng mới nhất. |
| **Khi sửa thất bại 3 lần** | Cố sửa vá lần 4, lần 5 gây rối tung codebase. | Tuân thủ `3-Fix Architectural Stop`: dừng ngay ở lần 3, báo cáo sai giả định kiến trúc lên Architect / `ESCALATED`. |

## C. Checklist Tự Kiểm Trước Bàn Giao

- [ ] Đã tái hiện lỗi ổn định bằng **MRE** (lệnh + log + `Exit Code` thất bại thực tế).
- [ ] Đã liệt kê và kiểm chứng loại trừ tối thiểu 3 **Competing Hypotheses** trước khi sửa code.
- [ ] Đã khoanh vùng đúng nguyên nhân gốc bằng log điểm giữa (**Binary** Search hoặc **`git bisect`**).
- [ ] Đã viết test `RED` tái hiện đúng lỗi trước khi áp dụng bản vá tối thiểu (`GREEN`).
- [ ] Đã rà soát **Blast Radius** (các chỗ dùng chung pattern tương tự) và bổ sung Regression TC vào `.agents/qa/regression-tc.md` + `.agents/lessons.md`.
- [ ] Đã chạy lại toàn bộ `lint`, `typecheck`, `test` sau bản sửa cuối đạt `Exit Code 0` (hoặc dừng ngay theo `3-Fix Architectural Stop`).
