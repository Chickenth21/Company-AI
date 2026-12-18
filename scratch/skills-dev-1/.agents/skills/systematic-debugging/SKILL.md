---
name: systematic-debugging
description: >-
  Activate whenever debugging a persistent bug, test failure, runtime error, or
  loop-back defect from Review/Test. Enforces a 4-phase root-cause workflow and
  stops blind patching after 3 failed fix attempts.
---

# Kỹ Năng: Điều Tra Lỗi Có Hệ Thống (`systematic-debugging`)

> **Luật cốt lõi:** Cấm đoán mò và sửa triệu chứng (`trial-and-error`). Đọc **`references/playbook.md`** (Competing Hypotheses `>= 3`, `git bisect`/Binary-Search, MRE & Blast Radius) và không chạm vào mã nguồn để vá trước khi xác minh xong **nguyên nhân gốc rễ** qua 4 pha bên dưới.

## 1. Quy Trình 4 Pha Bắt Buộc

1. **Pha 1 — Thu thập triệu chứng & Tái hiện ổn định:**
   - Đọc đầy đủ stack trace, exit code, log lỗi thực tế và môi trường tái hiện (`node`, browser, API, SSE, dữ liệu đầu vào).
   - Xác định đường đi tái hiện nhỏ nhất lập lại được 100%. Không suy diễn khi chưa tự nhìn thấy lỗi fail thật.
2. **Pha 2 — Khoanh vùng & Truy vết gốc rễ (`Root-Cause Tracing`):**
   - Lần ngược dòng dữ liệu từ điểm nổ lỗi về nguồn phát sinh ban đầu (request → parser/service → hook/state → UI).
   - Loại trừ từng lớp bằng phép đo/nhật ký tối giản hoặc đọc trực tiếp file liên quan; tìm thay đổi gần nhất hoặc điều kiện biên bị bỏ sót.
3. **Pha 3 — Đặt giả thuyết tối giản & Viết test `RED`:**
   - Phát biểu rõ giả thuyết 1 câu: *"Lỗi X xảy ra tại `<file:dòng>` vì `<nguyên nhân>` trong điều kiện `<biên>`."*
   - Viết test case tái hiện đúng lỗi đó và chạy xác nhận **FAIL (`RED`)** trước khi sửa logic (nếu vùng có test framework).
4. **Pha 4 — Sửa tối thiểu (`GREEN`), Dọn sạch (`REFACTOR`) & Verify mới nhất:**
   - Chỉ sửa đúng nguyên nhân gốc, không lan man sang file ngoài phạm vi.
   - Chạy lại **toàn bộ** test/lint/typecheck mới nhất (Iron Law) để xác nhận hết lỗi và không gây hồi quy.

## 2. Quy Tắc Dừng Đặt Lại Kiến Trúc (`3-Fix Architectural Stop`)

- Nếu đã thử **3 lần vá liên tiếp** cho cùng một lỗi gốc mà vẫn thất bại hoặc phát sinh lỗi dây chuyền ở vùng lân cận:
  1. **DỪNG NGAY** mọi nỗ lực vá cục bộ lần thứ 4.
  2. Ghi nhận đây là dấu hiệu **sai giả định kiến trúc hoặc đặc tả**.
  3. Chuyển về phối hợp `Architect` / kích hoạt `ESCALATED` báo cáo Giám đốc (theo cơ chế ngắt mạch 3 vòng) kèm phân tích 3 lần thử đã qua.

## 3. Cờ Đỏ Tự Dừng (`Red Flags`)
- Nghe thấy suy nghĩ *"thử đổi chỗ này xem sao"*, *"chắc do cache thôi"*, *"sửa vội cho qua test này đã"*, hoặc chưa giải thích được vì sao lần sửa trước thất bại đã vội viết bản vá tiếp theo → **Quay lại Pha 1–2 ngay.**
