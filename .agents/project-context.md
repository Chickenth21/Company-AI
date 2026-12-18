# Hồ Sơ Dự Án (Project Context)

## 1. Thông Tin Chung & Tech Stack
- **Tên dự án:** `3D Office Visualizer — Công Ty AI v3`
- **Mô tả ngắn:** Ứng dụng web local trực quan hóa không gian văn phòng 3D/2D của Công ty AI (17 nhân sự thuộc 4 Khối phòng ban + Giám đốc), đồng bộ thời gian thực từ `.agents/tasks/`.
- **Frontend:** `Vite 6` + `React 18` + `TypeScript 5` + CSS thuần (`tokens.css` / `app.css`)
- **Đồ họa 3D:** `three` (`OrbitControls`, `CSS2DRenderer`) — Low-poly Stylized Isometric + Idle Frame-Throttling
- **Markdown Viewer:** `react-markdown` + `remark-gfm` (render an toàn, không dùng `dangerouslySetInnerHTML`)
- **Backend / Live Sync:** Vite custom server middleware (`Node 20`, chỉ đọc `.agents/tasks/`, đồng bộ SSE)
- **Database:** Không sử dụng (chỉ đọc file Markdown cục bộ)
- **Package Manager:** `npm` (`10.8.2`)

---

## 2. Cấu Trúc Thư Mục Chính
```text
d:\Công Ty AI\
├── AGENTS.md                       # Kernel quy trình cô đọng (<= 10,500B)
├── .agents/
│   ├── project-context.md
│   ├── lessons.md                  # Bộ nhớ lỗi No-Bug-Twice
│   ├── qa/                         # regression-tc.md & metrics.tsv
│   ├── workflows/doall-playbook.md # Playbook chi tiết cho #doall/#taskall
│   ├── scripts/                    # CLI Gates 0-dep: verify-task-gate.mjs, noncode-gate.mjs, onboard-project.mjs
│   ├── skills/                     # 17 skills nhân sự AI thuộc 4 Khối (Tech, Creative, Business, Mixed) + systematic-debugging + council-debate
│   └── tasks/                      # Dữ liệu task được theo dõi (Read-Only từ app)
└── office-visualizer/              # Mã nguồn ứng dụng 3D Office Visualizer
    ├── index.html
    ├── package.json                # Vùng Cấm — không tự ý cài thêm package
    ├── vite.config.ts
    ├── vitest.config.ts
    ├── eslint.config.js
    ├── server/                     # Parser + TasksService + Vite SSE plugin (Read-Only)
    ├── src/
    │   ├── types/
    │   ├── data/                   # Danh mục 17 nhân sự & 4 Khối (orgRoster.ts)
    │   ├── demo/
    │   ├── hooks/
    │   ├── scene/
    │   ├── components/
    │   └── styles/
    └── tests/
```

---

## 3. Danh Sách Vùng Cấm Tuyệt Đối
- **Biến môi trường:** `.env`, `.env.*` (không tạo mới hoặc sửa)
- **Cấu hình cục bộ, Package & Lockfile:** `office-visualizer/.projects-registry.json`, `office-visualizer/package.json`, `office-visualizer/package-lock.json`
- **Nội quy & Skills hệ thống:** `AGENTS.md`, `.agents/skills/**`, `.agents/tasks/_template/**`
- **Core / Shared UI & Scene Layout dùng chung:** `office-visualizer/src/styles/tokens.css`, `office-visualizer/src/scene/officeLayout.ts`, `office-visualizer/server/tasksVitePlugin.ts`, `office-visualizer/server/tasksService.ts` (không phá vỡ contract `TaskSnapshot` / API hiện có)
- **Dữ liệu Task:** `.agents/tasks/**` (ứng dụng `office-visualizer/` chỉ được ĐỌC, tuyệt đối không ghi/sửa/xóa)
- **Database & Auth:** Không áp dụng (dự án local không có DB/Auth)

---

## 4. Coding Conventions & Chuẩn UI
- **Ngôn ngữ / Style:** TypeScript `strict: true`, functional React components, không dùng `any` bừa bãi, không `dangerouslySetInnerHTML`.
- **Design System / UI chuẩn:** Giao diện Command-Center Glassmorphic sáng rõ, tương phản cao; giữ nguyên `:root` trong `src/styles/tokens.css`, mọi biến màu bổ sung cho 4 Khối định nghĩa cục bộ trong `src/styles/app.css`; nhãn & thông báo bằng tiếng Việt rõ ràng.
- **Quy ước API:** Các endpoint `/api/tasks*` và `/api/health` **chỉ đọc (`GET`)**, validate `:slug` chống path traversal, trả `405` cho mọi non-GET. Nhóm `/api/projects*` chỉ quản lý registry cục bộ `office-visualizer/.projects-registry.json`, kiểm tra `Origin` nội bộ (`localhost`/`127.0.0.1`) + `Content-Type: application/json` và tuyệt đối không ghi vào `.agents/tasks/`.

---

## 5. Lệnh Kiểm Tra & CLI Gates ĐƯỢC PHÉP Chạy
*(Chạy test UI tại `office-visualizer/` và CLI Gate tại root repo. KHÔNG chạy `npm run build`)*

- **Lint:** `npm run lint`
- **Typecheck:** `npm run typecheck`
- **Unit / Integration Test:** `npm run test`
- **Task Hard Gate CLI:** `node .agents/scripts/verify-task-gate.mjs --task <slug>` *(thêm `--check-scope` / `--check-worktrees` khi cần)*
- **Non-Code QA Gate CLI:** `node .agents/scripts/noncode-gate.mjs --file <mdPath> --critic <03-critic-report.md>`
- **Onboard Project CLI:** `node .agents/scripts/onboard-project.mjs --target <dir>` *(mặc định `--dry-run`; truyền `--apply` mới ghi)*
- **Test Framework:** `Vitest` + `@testing-library/react` + `jsdom` / `node`
