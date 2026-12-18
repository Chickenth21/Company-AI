# Báo Cáo Đánh Giá Tổng Quát Tối Ưu Hóa 3 Đợt (`T0 → T1 → T2 → T3`)

- **Mã tác vụ:** `2026-12-18-three-wave-optimization`
- **Phạm vi đo kiểm:** Toàn bộ hệ thống Công Ty AI (`.agents/scripts/`, `.agents/tasks/`, `scratch/`, `office-visualizer/src/`, `office-visualizer/server/`, `office-visualizer/tests/`, và Global Plugin `C:/Users/admin/.gemini/config/plugins/ai-company/`).
- **Nguyên tắc thực thi:** Cắt bỏ rác dữ liệu, mã trùng lặp và CSS dư thừa trong khi giữ nguyên **100% tính năng, hợp đồng API/SSE/`TaskSnapshot`, cấu trúc 3D Campus và toàn bộ `>= 119` test hành vi nền**.

---

## 1. Trả Lời Thẳng: Mô Hình Tại `T0` Đã Đạt Mức Tối Ưu Nhất Chưa?

**Chưa.** Mặc dù về mặt **năng lực quy trình** (`17` nhân sự 4 Khối + 2-Tier `references/playbook.md` + Global Plugin `v2.1.0`) hệ thống đã chạy ổn định (`22/22` test files PASS ở `T0`), bản thân codebase và kho dữ liệu tại `T0` tồn tại **5 điểm phình lớn làm chậm đọc hiểu và tăng rủi ro lỗi**:
1. **Rác worktree & lịch sử cũ chiếm `~2.63 MB`:** `6` thư mục snapshot cũ trong `scratch/` (`224` files, `41,424` dòng, `1.83 MB`) và `17` hồ sơ task hoàn thành trong `.agents/tasks/` (`801 KB` cả thư mục tasks).
2. **Các file monolith quá dài:** `OfficeEngine.ts` (`1,793L`), `app.css` (`2,310L`), `noncode-gate.mjs` (`930L`), `proceduralDiorama.ts` (`871L`), `useTasksData.ts` (`866L`), `demoScenarios.ts` (`719L`), khiến mỗi lần agent đọc file tốn nhiều context token.
3. **Trùng lặp lớn ở `server/` & `tests/`:** `office-visualizer/server/` (`2,442L`) lặp tiện ích bảo mật HTTP/parsing; `office-visualizer/tests/` (`10,669L`) lặp `MockWebGLRenderer`, `MockOrbitControls`, `MockEventSource`, `makeTask` và bộ fixture governance ở hơn 10 file.
4. **Cảnh báo & thiếu công cụ vận hành:** `npm run test` luôn bắn **1 cảnh báo React `act(...)`** ở `ProjectModal` (`tests/v3UiAndVisuals.test.tsx`); `verify-task-gate.mjs` có bug phân biệt hoa/thường `os.homedir()` trên `win32`; thiếu CLI `sync-global-plugin.mjs` một lệnh cho đồng bộ staging & Global Plugin.

---

## 2. Bảng Số Liệu Đo Thật Qua 4 Mốc (`T0 → T1 → T2 → T3`)

### 2.1. So sánh theo phân vùng toàn hệ thống
| Phân vùng | `T0` Baseline (Files / Lines / Bytes) | `T1` Đợt 1 (-50% rác & lõi) | `T2` Đợt 2 (Giữ 70% / -30%) | `T3` Đợt 3 (Review & Vá) | Biến động `T0 → T3` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`scratch/` 6 thư mục rác** | `224 / 41,424 / 1,830,126` | `0 / 0 / 0` | `0 / 0 / 0` | `0 / 0 / 0` | **`-100%`** (`-224` files) |
| **`.agents/tasks/`** | `121 / 6,407 / 801,723` | `22 / 1,071 / 139,029` | `22 / 1,100 / 141,003` | `24 / 1,197 / 153,095` | **`-81.3%` dòng / `-80.9%` B** |
| **`office-visualizer/src/`** | `23 / 11,350 / 341,895` | `25 / 9,427 / 318,364` | `27 / 9,338 / 315,182` | `27 / 9,339 / 315,222` | **`-17.7%` dòng** |
| **`office-visualizer/server/`** | `5 / 2,442 / 75,074` | `5 / 2,442 / 75,074` | `7 / 1,706 / 62,689` | `7 / 1,708 / 62,798` | **`-30.1%` dòng** |
| **`office-visualizer/tests/`** | `22 / 10,669 / 386,576` | `23 / 11,033 / 401,660` | `25 / 6,763 / 324,227` | `25 / 6,762 / 324,183` | **`-36.6%` dòng** |
| **`.agents/scripts/`** | `3 / 1,552 / 50,628` | `4 / 1,890 / 61,959` | `4 / 1,574 / 58,800` | `4 / 1,656 / 61,714` | Thêm `sync`, giảm gate |
| **`scratch/ai-company-global-sync/`** | `41 / 3,245 / 213,606` | `41 / 3,246 / 213,939` | `41 / 2,930 / 210,780` | `41 / 2,946 / 211,425` | `MISMATCH=0` (`41` files) |

### 2.2. So sánh từng file trọng điểm (`T0 → T3`)
| Thành phần mục tiêu | `T0` (Lines) | `T3` (Lines) | Giảm dòng | Thiết kế mới sau tái cấu trúc |
| :--- | :---: | :---: | :---: | :--- |
| `OfficeEngine.ts` | `1,793` | **`793`** | `-55.8%` | Tách `avatarFactory.ts` (`576L`) & `environmentBuilder.ts` (`379L`) |
| `proceduralDiorama.ts` | `871` | **`501`** | `-42.5%` | Hợp nhất `addMesh` / `getCachedColorMat`, giữ nguyên API pool |
| `app.css` | `2,310` | **`1,119`** | `-51.6%` | Gom selector Glassmorphic, badge, table, button; giữ 100% UI |
| `demoScenarios.ts` | `719` | **`402`** | `-44.1%` | Helper `step(...)`, `logs(...)`, `debateMsg(...)` |
| `useTasksData.ts` | `866` | **`466`** | `-46.2%` | Tách `useProjectsApi.ts` (`124L`) & `tasksToastHelpers.ts` (`181L`) |
| `.agents/scripts/noncode-gate.mjs` | `930` | **`621`** | `-33.2%` | Data-driven `ROLE_RULES`, 1 file 0-dep, đóng TOCTOU & traversal |

---

## 3. Những Gì Đã Cải Thiện Thực Chất Sau 3 Đợt

1. **Giảm tải nhận thức & chi phí token khi agent đọc code:** Toàn bộ các file > 1,700 dòng (`OfficeEngine.ts`, `app.css`) và > 850 dòng (`useTasksData.ts`, `proceduralDiorama.ts`, `noncode-gate.mjs`) đều được thu gọn 33%–56% mà vẫn giữ cấu trúc sạch, có kiểu rõ ràng, không dùng thủ thuật nén 1 dòng.
2. **Làm sạch toàn diện không gian lưu trữ:** Loại bỏ `224` file worktree thừa (`1.83 MB`) và chuẩn hóa quy tắc dọn thư mục worktree tạm `scratch/[branch-name]/` trong `.agents/workflows/doall-playbook.md` cùng CLI `.agents/scripts/sync-global-plugin.mjs` (`MISMATCH=0` across `38` cặp + `41` file Global Plugin).
3. **Chất lượng kiểm thử & độ tin cậy tăng rõ rệt:** Tổng `office-visualizer/tests/` giảm `36.6%` (`10,669L → 6,762L`) trong khi **tăng độ phủ từ `119` lên `125` tests** và đưa cảnh báo `stderr` từ `1` (`ProjectModal` `act(...)`) về **`0`**.
4. **Đợt 3 Review chứng minh giá trị sống còn (không phải thủ tục):** Nếu dừng lại ngay sau Đợt 2 dù toàn bộ test vẫn chạy xanh, hệ thống đã lọt **1 lỗi hồi quy thật (`CR3-01 [Major]` ở `projectsRegistry.ts`)** khi rút gọn nhánh suy `projectPath` cho thư mục `tasks/` độc lập, cùng **7 điểm hardening bảo mật/lifecycle** (`CR2-02` đóng TOCTOU & citation traversal trong `noncode-gate.mjs`, `CR2-03`/`CR-03`/`CR3-03` chặn symlink đích và sai tham số trong `sync-global-plugin.mjs`, `CR3-02` bảo vệ unmount `handleSubmit` trong `ProjectModal.tsx`).

---

## 4. Những Điểm Chưa Hợp Lý & Rủi Ro Cần Lưu Ý Khi Dùng Phương Pháp 3 Đợt

1. **Nguy cơ `Goodhart's Law` (làm việc vì % số dòng thay vì giá trị kiến trúc):** Khi đặt chỉ tiêu cứng kiểu "xóa 50% rồi xóa thêm 30%", mô hình AI rất dễ rơi vào bẫy nén code thành một dòng khó đọc hoặc xóa bớt test/tính năng biên để đạt KPI. Trong dự án này, ta buộc phải hóa giải bằng cách chỉ tính phần giảm dung lượng từ **xóa rác, khử trùng lặp và tách module đơn trách nhiệm**.
2. **Bẫy `Chesterton's Fence` (xóa nhầm dữ liệu đang neo test hoặc phụ thuộc ẩn):** Khảo sát cho thấy nếu xóa bừa `scratch/` hoặc toàn bộ `.agents/tasks/*`, **4 bộ test hệ thống sẽ sập ngay** vì `v3CoreAndCli.test.ts` chạy gate trực tiếp trên `.agents/tasks/2026-12-18-v2-audit-and-evolution/`, còn 3 bộ test khác đối chiếu `SHA256` trên `scratch/ai-company-global-sync/`.
3. **Lãng phí token (*diminishing returns*) nếu ép 2 đợt viết lại cùng 1 module:** Viết lại một file ở Đợt 1 rồi viết lại chính file đó thêm 30% ở Đợt 2 là trùng công sức. Cách làm lần này **chỉ hiệu quả vì Đợt 1 và Đợt 2 được tách theo 2 miền khác nhau** (Đợt 1 đánh vào rác/3D/CSS/Demo; Đợt 2 đánh vào Hooks/Server/CLI Gates/Tests), còn Đợt 3 giữ vai trò kiểm toán đối kháng phát hiện lỗi lọt như `CR3-01`.
4. **Rủi ro mất lịch sử nếu chưa `git commit` trước khi dọn:** `.agents/tasks/*` nằm trong `.gitignore`. Xóa `17` hồ sơ task cũ giúp thư mục nhẹ nhưng không thể khôi phục qua Git nếu trước đó chưa backup hoặc chưa chốt tóm tắt vào `.agents/qa/metrics.tsv` và `.agents/lessons.md`.

---

## 5. Đề Xuất Quy Trình Tối Ưu Hơn Cho Thế Hệ `v4` (Thay Thế Việc Ép `%` Đa Đợt)

Thay vì thỉnh thoảng mở chiến dịch cắt 50% → 30% tốn token, Công Ty AI **v4** nên vận hành theo mô hình **"Continuous Metric-Driven Hygiene"** gồm 3 cơ chế gọn nhẹ hơn:
1. **Ngưỡng phình tự động trong `verify-task-gate.mjs`:** Cảnh báo sớm khi 1 file `.ts`/`.tsx`/`.css`/`.mjs` vượt quá `600–800` dòng hoặc `scratch/` còn thư mục worktree tạm sau khi task chuyển `DONE`.
2. **Một đợt Targeted Refactor + Một đợt Adversarial Review:** Tách thẳng các điểm nghẽn thực tế (theo kích thước/complexity/lặp code) qua 1 pha kiến trúc duy nhất, sau đó dùng ngay Review 3 góc độc lập + Test-First để khóa hồi quy như cách Đợt 3 vừa bắt `CR3-01`.
3. **Đóng gói sẵn `sync-global-plugin.mjs` & `tests/helpers/` vào quy trình chuẩn:** Bắt buộc mọi task sửa `.agents/` phải chạy `node .agents/scripts/sync-global-plugin.mjs --verify` (`MISMATCH=0`), và mọi test mới phải tái sử dụng fixture dùng chung trong `tests/helpers/` thay vì copy-paste mock qua từng file.
