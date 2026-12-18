#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function parseArgs(argv) {
  const args = { target: '', name: '', apply: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--target' && i + 1 < argv.length) {
      args.target = argv[++i];
    } else if (token === '--name' && i + 1 < argv.length) {
      args.name = argv[++i];
    } else if (token === '--apply') {
      args.apply = true;
    } else if (token === '--dry-run') {
      args.apply = false;
    }
  }
  return args;
}

function detectStack(targetDir) {
  const stacks = [];
  let lintCmd = 'echo "Chưa cấu hình lint"';
  let typecheckCmd = 'echo "Chưa cấu hình typecheck"';
  let testCmd = 'echo "Chưa cấu hình test"';

  const pkgPath = path.join(targetDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    stacks.push('Node.js / npm');
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const scripts = pkg.scripts ?? {};
      if (scripts.lint) lintCmd = 'npm run lint';
      if (scripts.typecheck) typecheckCmd = 'npm run typecheck';
      if (scripts.test) testCmd = 'npm run test';
    } catch {
      // Bỏ qua lỗi parse package.json
    }
  }
  if (fs.existsSync(path.join(targetDir, 'pyproject.toml'))) {
    stacks.push('Python');
    if (testCmd.startsWith('echo')) testCmd = 'pytest';
  }
  if (fs.existsSync(path.join(targetDir, 'go.mod'))) {
    stacks.push('Go');
    if (testCmd.startsWith('echo')) testCmd = 'go test ./...';
  }
  if (fs.existsSync(path.join(targetDir, 'Cargo.toml'))) {
    stacks.push('Rust');
    if (testCmd.startsWith('echo')) testCmd = 'cargo test';
  }

  return {
    stackLabel: stacks.length > 0 ? stacks.join(', ') : 'Chưa xác định (khảo sát thủ công)',
    lintCmd,
    typecheckCmd,
    testCmd,
  };
}

function buildTemplates(projectName, detected) {
  const safeName = projectName || 'Dự Án Mới';
  return {
    'project-context.md': [
      `# Hồ Sơ Dự Án: ${safeName}`,
      '',
      '## 1. Tech Stack Phát Hiện Tự Động (Read-Only)',
      `- **Tên dự án:** \`${safeName}\``,
      `- **Stack:** ${detected.stackLabel}`,
      '',
      '## 2. Danh Sách Vùng Cấm Tuyệt Đối',
      '- `.env`, `.env.*` (không tạo mới hoặc chỉnh sửa)',
      '- Schema / migration DB khi chưa có phê duyệt Gate 2',
      '- Lockfile (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`) & shared core UI',
      '',
      '## 3. Lệnh Kiểm Tra Được Phép (Hard Gate)',
      `- **Lint:** \`${detected.lintCmd}\``,
      `- **Typecheck:** \`${detected.typecheckCmd}\``,
      `- **Test:** \`${detected.testCmd}\``,
      '',
    ].join('\n'),
    'lessons.md': [
      '# Bộ Nhớ Lỗi Quy Trình (Lessons Learned)',
      '',
      '| Lỗi | Lọt ở khâu | Luật thêm vào role nào |',
      '| :--- | :--- | :--- |',
      '',
    ].join('\n'),
    'qa/regression-tc.md': [
      '# Sổ Tay Regression Test Cases (No-Bug-Twice)',
      '',
      '| Mã TC | Task / Bug Gốc | Module / Phạm Vi | Lệnh Kiểm Chứng | Kết Quả Mong Đợi | Trạng Thái |',
      '| :--- | :--- | :--- | :--- | :--- | :---: |',
      '',
    ].join('\n'),
    'tasks/_template/status.md': [
      '# Trạng Thái Task',
      '',
      '- **Task:** `<Tên ngắn gọn>`',
      '- **Slug:** `<YYYY-MM-DD-task-slug>`',
      '- **Luồng:** `Full Flow`',
      '- **Khối / Đội hình:** `Tech`',
      '- **Trạng thái hiện tại:** `BA`',
      '- **Gate 1 (BRD):** `Chưa duyệt`',
      '- **Gate 2 (Tech Spec):** `Chưa duyệt`',
      '- **Vòng kiểm định:** `0/3`',
      '',
    ].join('\n'),
    'tasks/_template/00-master-brief.md': [
      '# Master Brief Liên Phòng Ban (`00-master-brief.md`)',
      '',
      '- **Task:** `<Tên ngắn gọn>`',
      '- **Khối chủ trì:** `Mixed`',
      '- **Mục tiêu & KPI:** `<Điền mục tiêu đo lường được>`',
      '',
    ].join('\n'),
  };
}

function isInsideRealRoot(realRoot, realCandidate) {
  const rel = path.relative(realRoot, realCandidate);
  return (
    rel === '' ||
    (rel !== '..' &&
      !rel.startsWith(`..${path.sep}`) &&
      !rel.startsWith('../') &&
      !path.isAbsolute(rel))
  );
}

function inspectSafeDestination(targetDir, realTargetRoot, relPath) {
  const segments = ['.agents', ...relPath.split('/')];
  let cur = targetDir;
  let destExists = false;

  for (let i = 0; i < segments.length; i += 1) {
    cur = path.join(cur, segments[i]);
    const isFinal = i === segments.length - 1;
    let stat;
    try {
      stat = fs.lstatSync(cur);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        break;
      }
      throw err;
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`Từ chối symlink không an toàn tại: ${cur}`);
    }

    if (!isFinal) {
      if (!stat.isDirectory()) {
        throw new Error(`Đường dẫn cha không phải thư mục: ${cur}`);
      }
      const realCur = fs.realpathSync(cur);
      if (!isInsideRealRoot(realTargetRoot, realCur)) {
        throw new Error(`Thư mục vượt ra ngoài phạm vi targetDir: ${cur}`);
      }
    } else {
      destExists = true;
    }
  }

  return destExists;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.target) {
    console.error('[FAIL] Thiếu tham số bắt buộc --target <dir>');
    process.exit(1);
  }
  const targetDir = path.resolve(args.target);
  let targetLstat;
  try {
    targetLstat = fs.lstatSync(targetDir);
  } catch {
    console.error(`[FAIL] Thư mục không tồn tại: ${targetDir}`);
    process.exit(1);
  }
  if (targetLstat.isSymbolicLink() || !targetLstat.isDirectory()) {
    console.error(`[FAIL] Thư mục đích không hợp lệ hoặc là symlink: ${targetDir}`);
    process.exit(1);
  }

  const realTargetRoot = fs.realpathSync(targetDir);
  const projectName = args.name || path.basename(targetDir);
  const detected = detectStack(targetDir);
  const files = buildTemplates(projectName, detected);
  const agentsRoot = path.join(targetDir, '.agents');

  console.log(`[onboard] Target: ${targetDir} (${args.apply ? 'APPLY' : 'DRY-RUN'})`);
  console.log(`[onboard] Stack: ${detected.stackLabel}`);

  for (const [relPath, content] of Object.entries(files)) {
    const dest = path.join(agentsRoot, relPath);
    let destExists = false;
    try {
      destExists = inspectSafeDestination(targetDir, realTargetRoot, relPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[FAIL] ${msg}`);
      process.exit(1);
    }

    if (destExists) {
      console.log(`[SKIP exists] ${dest}`);
      continue;
    }
    if (!args.apply) {
      console.log(`[DRY-RUN CREATE] ${dest}`);
      continue;
    }
    const parentDir = path.dirname(dest);
    fs.mkdirSync(parentDir, { recursive: true });
    const realParent = fs.realpathSync(parentDir);
    if (!isInsideRealRoot(realTargetRoot, realParent)) {
      console.error(`[FAIL] Thư mục cha vượt ra ngoài phạm vi targetDir: ${parentDir}`);
      process.exit(1);
    }
    fs.writeFileSync(dest, content, { encoding: 'utf8', flag: 'wx' });
    console.log(`[CREATE] ${dest}`);
  }
}

main();
