# Hồ Sơ Dự Án (Project Context)

## 1. Thông Tin Chung & Tech Stack
- **Tên dự án:** `3D Office Visualizer — Công Ty AI`
- **Mô tả ngắn:** Ứng dụng web local trực quan hóa không gian văn phòng 3D/2D của Công ty AI (5 nhân sự + Giám đốc), đồng bộ thời gian thực từ `.agents/tasks/`.
- **Frontend:** `Vite 6` + `React 18` + `TypeScript 5` + CSS thuần (`tokens.css` / `app.css`)
- **Đồ họa 3D:** `three` (`OrbitControls`, `CSS2DRenderer`) — Low-poly Stylized Isometric
- **Markdown Viewer:** `react-markdown` + `remark-gfm` (render an toàn, không dùng `dangerouslySetInnerHTML`)
- **Backend / Live Sync:** Vite custom server middleware (`Node 20`, đọc chỉ đọc `.agents/tasks/`, đồng bộ SSE)
- **Database:** Không sử dụng (chỉ đọc file Markdown cục bộ)
- **Package Manager:** `npm` (`10.8.2`)

---

## 2. Cấu Trúc Thư Mục Chính
```text
d:\Công Ty AI\
├── AGENTS.md
├── .agents/
│   ├── project-context.md
│   ├── skills/               # 5 nhân sự AI (BA, Architect, Dev, Reviewer, Tester)
│   └── tasks/                # Dữ liệu task được theo dõi (Read-Only từ app)
└── office-visualizer/        # Mã nguồn ứng dụng 3D Office Visualizer
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    ├── vitest.config.ts
    ├── eslint.config.js
    ├── server/               # Parser + TasksService + Vite SSE plugin (Read-Only)
    ├── src/
    │   ├── types/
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
- **Cấu hình cục bộ & Lockfile:** `office-visualizer/.projects-registry.json`, `office-visualizer/package-lock.json`
- **Nội quy & Skills hệ thống:** `AGENTS.md`, `.agents/skills/**`, `.agents/tasks/_template/**`
- **Core / Shared UI dùng chung:** `office-visualizer/src/styles/tokens.css`, `office-visualizer/server/tasksService.ts` (không phá vỡ contract `TaskSnapshot` / API hiện có)
- **Dữ liệu Task:** `.agents/tasks/**` (ứng dụng `office-visualizer/` chỉ được ĐỌC, tuyệt đối không ghi/sửa/xóa)
- **Database & Auth:** Không áp dụng (dự án local không có DB/Auth)

---

## 4. Coding Conventions & Chuẩn UI
- **Ngôn ngữ / Style:** TypeScript `strict: true`, functional React components, không dùng `any` bừa bãi, không `dangerouslySetInnerHTML`.
- **Design System / UI chuẩn:** Giao diện sáng sủa, tương phản cao, biến màu tập trung trong `src/styles/tokens.css`, nhãn & thông báo bằng tiếng Việt rõ ràng.
- **Quy ước API:** Các endpoint `/api/tasks*` và `/api/health` **chỉ đọc (`GET`)**, validate `:slug` chống path traversal, trả `405` cho mọi non-GET. Nhóm `/api/projects*` chỉ quản lý registry cục bộ `office-visualizer/.projects-registry.json`, bắt buộc kiểm tra `Origin` nội bộ (`localhost`/`127.0.0.1`) + `Content-Type: application/json` và tuyệt đối không ghi vào `.agents/tasks/`.

---

## 5. Lệnh Kiểm Tra ĐƯỢC PHÉP Chạy
*(Chạy tại thư mục `office-visualizer/`. KHÔNG chạy `npm run build`)*

- **Lint:** `npm run lint`
- **Typecheck:** `npm run typecheck`
- **Unit / Integration Test:** `npm run test`
- **Test Framework:** `Vitest` + `@testing-library/react` + `jsdom`
