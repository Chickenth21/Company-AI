# Sổ Tay Regression Test Cases (No-Bug-Twice)

> **Quy tắc bắt buộc (`No-Bug-Twice`):** Mọi lỗi bị phát hiện trong vòng kiểm định (`REVIEW` / `TEST`) hoặc lỗi lọt sau bàn giao **BẮT BUỘC** phải sinh tối thiểu **1 Regression TC** ghi vào sổ tay này (hoặc mục Regression trong `04-test-report.md` nếu là tác vụ phi mã nguồn), đồng thời liên kết với bài học trong `.agents/lessons.md` để lỗi cùng loại không tái diễn.

## Danh Sách Regression TC Đang Duy Trì

| Mã TC | Task / Bug Gốc | Module / Phạm Vi | Bước Tái Hiện & Lệnh Kiểm Chứng | Kết Quả Mong Đợi (Invariant) | Trạng Thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `REG-01` | `debateParser` mất thụt lề sub-bullet & `[ĐÃ CHỐT]` có hậu tố | `office-visualizer/server/debateParser.ts` | `npm run test` (`debateParser.test.ts`) | Giữ nguyên phân cấp CommonMark, nhận diện đủ biến thể `[ĐÃ CHỐT]` và không chốt giả giữa câu | `Active` |
| `REG-02` | Regex hook `#do`/`#doall` cắt nhầm URL fragment, mã màu, từ ghép | `hooks/check-task-flag.cjs` | `npm run test` (`closeGapsServerAndProcess.test.ts`) | Chặn `abc#do`, `#do-something`, `https://x/#do`, `#fff`; pass dấu ngoặc/backtick và fail-open khi `invocationNum !== 1` | `Active` |
| `REG-03` | Sót `Host`/`Origin`, SSE leak và cache vô hạn | `tasksService.ts`, `tasksVitePlugin.ts` | `npm run test` (`sseLivePlugin.test.ts`, `closeGapsServerAndProcess.test.ts`) | Giới hạn `MAX_TASK_CACHE_ENTRIES = 200`, `MAX_SSE_CLIENTS`, trả `403` sai `Host`/`Origin`, đóng SSE khi `teardown()` | `Active` |
| `REG-04` | Lệch `staffRoster` khi `speakerLabel` mới xuất hiện hoặc test raycast bị che | `staffRoster.ts`, `OfficeEngine.ts` | `npm run test` (`allRoundV2.test.tsx`) | Chỉ slot `Architect A/B`, `Dev 1/2/3`, `Reviewer ①②③` kích hoạt chế độ mở rộng `#doall`/`3 góc` | `Active` |
| `REG-05` | `npm run test` song song 17 file timeout `5000ms` ở `multiProjectServer.test.ts` dù chạy riêng `1039ms` | `office-visualizer/vitest.config.ts`, `tests/allRoundV2.test.tsx` | `cd office-visualizer && npm run test` (chạy 2 lượt liên tiếp) | Toàn bộ 17/17 file test hoàn tất không timeout (`Exit Code 0` cả 2 lượt) | `Active` |
| `REG-06` | `verify-task-gate.mjs` thiếu glob `*`/`?`/`**`, miễn nhầm `.agents/tasks/_template/**`, thiếu `### Baseline Exemptions`, nuốt lỗi `git worktree` (`CR2-01`, `CR2-03`) | `.agents/scripts/verify-task-gate.mjs` | `node .agents/scripts/verify-task-gate.mjs --task 2026-12-18-v3-all-in-upgrade-and-ui --check-scope --check-worktrees` | Chặn `.env*` và `.agents/tasks/*` lịch sử; chỉ miễn `.agents/tasks/<slug>/` và `### Baseline Exemptions`; trả `Exit Code 0` khi hợp lệ | `Active` |
| `REG-07` | `onboard-project.mjs` dùng `existsSync` đi xuyên symlink/dangling symlink khi `--apply` (`CR2-02`) | `.agents/scripts/onboard-project.mjs` | `node .agents/scripts/onboard-project.mjs --target <symlinked-dir> --apply` | Kiểm tra `lstatSync` từng đoạn + `realpathSync` trong `targetDir`; từ chối symlink/dangling symlink với `Exit Code 1` | `Active` |

## Quy Trình Bổ Sung Khi Phát Hiện Bug Mới
1. **Dev:** Tái hiện lỗi thành test FAIL (`RED`) trước khi vá (`GREEN`).
2. **Reviewer / Tester:** Kiểm tra có Regression TC mới trong `tests/` hoặc trong bảng trên trước khi ký `PASS`.
3. **Format dòng mới:** `REG-XX | <slug/mô tả bug> | <file/module> | <lệnh hoặc kịch bản> | <invariant> | Active`.
