#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const FIXED_AGENTS_PAIRS = [
  ['hooks/check-task-flag.cjs', '.agents/hooks-staging/check-task-flag.cjs'],
  ['scripts/noncode-gate.mjs', '.agents/scripts/noncode-gate.mjs'],
  ['scripts/verify-task-gate.mjs', '.agents/scripts/verify-task-gate.mjs'],
  ['workflows/doall-playbook.md', '.agents/workflows/doall-playbook.md'],
];

const STAGING_ONLY_FILES = ['plugin.json', 'README.md', 'rules/AGENTS.md'];

function normalizePathKey(targetPath) {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function isPathInsideRoot(candidatePath, rootPath) {
  const candidateKey = normalizePathKey(candidatePath);
  const rootKey = normalizePathKey(rootPath);
  return candidateKey === rootKey || candidateKey.startsWith(`${rootKey}${path.sep}`);
}

export function inspectSafePath(targetPath, rootDir) {
  let rootReal;
  try {
    rootReal = fs.realpathSync(rootDir);
  } catch (err) {
    return { ok: false, reason: `Không thể truy cập root "${rootDir}": ${err?.message ?? String(err)}` };
  }

  const absTarget = path.resolve(targetPath);
  if (!isPathInsideRoot(absTarget, rootDir)) {
    return { ok: false, reason: `Đường dẫn vượt ngoài root: ${absTarget}` };
  }

  const rel = path.relative(path.resolve(rootDir), absTarget);
  const segments = rel ? rel.split(path.sep).filter(Boolean) : [];
  let cursor = path.resolve(rootDir);

  for (const seg of segments) {
    cursor = path.join(cursor, seg);
    let lstat;
    try {
      lstat = fs.lstatSync(cursor);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return { ok: true, exists: false, rootReal };
      }
      return { ok: false, reason: `Lỗi kiểm tra đường dẫn "${cursor}": ${err?.message ?? String(err)}` };
    }

    let real;
    try {
      real = fs.realpathSync(cursor);
    } catch {
      return { ok: false, reason: `Phát hiện symlink lỗi (dangling): ${cursor}` };
    }

    if (!isPathInsideRoot(real, rootReal)) {
      return { ok: false, reason: `Từ chối symlink trỏ ra ngoài root: ${cursor} -> ${real}` };
    }
  }

  return { ok: true, exists: true, rootReal, realPath: fs.realpathSync(absTarget) };
}

function sha256FileSafe(filePath, rootDir) {
  const check = inspectSafePath(filePath, rootDir);
  if (!check.ok) {
    return { ok: false, error: check.reason };
  }
  if (!check.exists) {
    return { ok: true, exists: false, hash: null };
  }
  try {
    const stat = fs.statSync(check.realPath);
    if (!stat.isFile()) {
      return { ok: false, error: `Không phải regular file: ${filePath}` };
    }
    const buf = fs.readFileSync(check.realPath);
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    return { ok: true, exists: true, hash };
  } catch (err) {
    return { ok: false, error: `Không thể đọc file "${filePath}": ${err?.message ?? String(err)}` };
  }
}

function copyFileSafe(srcPath, srcRoot, destPath, destRoot) {
  const srcCheck = inspectSafePath(srcPath, srcRoot);
  if (!srcCheck.ok) {
    throw new Error(srcCheck.reason);
  }
  if (!srcCheck.exists) {
    throw new Error(`Thiếu file nguồn: ${srcPath}`);
  }
  const destCheck = inspectSafePath(destPath, destRoot);
  if (!destCheck.ok) {
    throw new Error(destCheck.reason);
  }
  try {
    if (fs.lstatSync(destPath).isSymbolicLink()) {
      throw new Error(`Từ chối ghi đè symlink tại đích: ${destPath}`);
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  const destParent = path.dirname(destPath);
  const parentCheck = inspectSafePath(destParent, destRoot);
  if (!parentCheck.ok) {
    throw new Error(parentCheck.reason);
  }
  fs.mkdirSync(destParent, { recursive: true });
  const afterMkdirCheck = inspectSafePath(destParent, destRoot);
  if (!afterMkdirCheck.ok) {
    throw new Error(afterMkdirCheck.reason);
  }
  fs.copyFileSync(srcCheck.realPath, destPath);
}

export function resolveRepoRoot(cwd = process.cwd()) {
  const candidates = [
    path.resolve(cwd),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, '.agents', 'skills'))) {
      return dir;
    }
  }
  return path.resolve(cwd);
}

export function collectSkillPairs(repoRoot) {
  const skillsDir = path.join(repoRoot, '.agents', 'skills');
  const dirCheck = inspectSafePath(skillsDir, repoRoot);
  if (!dirCheck.ok) {
    throw new Error(dirCheck.reason);
  }
  if (!dirCheck.exists) {
    throw new Error(`Thiếu thư mục skills: ${skillsDir}`);
  }

  const pairs = [...FIXED_AGENTS_PAIRS];
  const entries = fs.readdirSync(dirCheck.realPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const entryPath = path.join(skillsDir, entry.name);
    const entryCheck = inspectSafePath(entryPath, repoRoot);
    if (!entryCheck.ok) {
      throw new Error(entryCheck.reason);
    }
    if (!fs.statSync(entryCheck.realPath).isDirectory()) continue;

    pairs.push([`skills/${entry.name}/SKILL.md`, `.agents/skills/${entry.name}/SKILL.md`]);
    const playbookPath = path.join(entryPath, 'references', 'playbook.md');
    const pbCheck = inspectSafePath(playbookPath, repoRoot);
    if (!pbCheck.ok) {
      throw new Error(pbCheck.reason);
    }
    if (pbCheck.exists) {
      pairs.push([
        `skills/${entry.name}/references/playbook.md`,
        `.agents/skills/${entry.name}/references/playbook.md`,
      ]);
    }
  }
  return pairs;
}

function checkGlobalRootSafe(globalRoot) {
  let lstat;
  try {
    lstat = fs.lstatSync(globalRoot);
  } catch (err) {
    if (err?.code === 'ENOENT') return { exists: false, ok: true };
    return { exists: false, ok: false, error: `Không thể truy cập Global Plugin (${globalRoot}): ${err?.message ?? String(err)}` };
  }
  if (lstat.isSymbolicLink()) {
    return { exists: true, ok: false, error: `Từ chối Global Plugin là symlink: ${globalRoot}` };
  }
  let real;
  try {
    real = fs.realpathSync(globalRoot);
  } catch (err) {
    return { exists: true, ok: false, error: `Không thể phân giải Global Plugin (${globalRoot}): ${err?.message ?? String(err)}` };
  }
  if (!fs.statSync(real).isDirectory()) {
    return { exists: true, ok: false, error: `Global Plugin không phải thư mục: ${globalRoot}` };
  }
  return { exists: true, ok: true, realPath: real };
}

function parseArgs(argv) {
  const args = {
    syncStaging: false,
    installGlobal: false,
    verify: false,
    repoRoot: '',
    globalDir: '',
    flagErrors: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--sync-staging') args.syncStaging = true;
    else if (token === '--install-global') args.installGlobal = true;
    else if (token === '--verify') args.verify = true;
    else if (token === '--repo' || token === '--global-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args.flagErrors.push(`Thiếu giá trị hợp lệ cho tham số ${token}`);
      } else if (token === '--repo') {
        args.repoRoot = argv[++i];
      } else {
        args.globalDir = argv[++i];
      }
    } else if (token.startsWith('--repo=') || token.startsWith('--global-dir=')) {
      const eqIdx = token.indexOf('=');
      const flag = token.slice(0, eqIdx);
      const val = token.slice(eqIdx + 1).trim();
      if (!val || val.startsWith('--')) {
        args.flagErrors.push(`Thiếu giá trị hợp lệ cho tham số ${flag}`);
      } else if (flag === '--repo') {
        args.repoRoot = val;
      } else {
        args.globalDir = val;
      }
    } else {
      args.flagErrors.push(`Tham số không hợp lệ: ${token}`);
    }
  }
  if (!args.syncStaging && !args.installGlobal && !args.verify) {
    args.verify = true;
  }
  return args;
}

export function runSyncCli(options = {}) {
  const repoRoot = options.repoRoot ? path.resolve(options.repoRoot) : resolveRepoRoot();
  const stagingRoot = path.join(repoRoot, 'scratch', 'ai-company-global-sync');
  const globalRoot = options.globalDir
    ? path.resolve(options.globalDir)
    : path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ai-company');

  const pairs = collectSkillPairs(repoRoot);
  const logs = [];

  if (options.syncStaging) {
    const stagingCheck = inspectSafePath(stagingRoot, repoRoot);
    if (!stagingCheck.ok) {
      throw new Error(stagingCheck.reason);
    }
    for (const [stagingRel, agentsRel] of pairs) {
      copyFileSafe(
        path.join(repoRoot, agentsRel),
        repoRoot,
        path.join(stagingRoot, stagingRel),
        repoRoot
      );
    }
    logs.push(`[SYNC-STAGING] Copied ${pairs.length} files to ${stagingRoot}`);
  }

  if (options.installGlobal) {
    const preCheck = checkGlobalRootSafe(globalRoot);
    if (!preCheck.ok) {
      throw new Error(preCheck.error);
    }
    fs.mkdirSync(globalRoot, { recursive: true });
    const postCheck = checkGlobalRootSafe(globalRoot);
    if (!postCheck.ok) {
      throw new Error(postCheck.error);
    }
    const allStagingFiles = [...pairs.map(([rel]) => rel), ...STAGING_ONLY_FILES];
    for (const rel of allStagingFiles) {
      copyFileSafe(
        path.join(stagingRoot, rel),
        repoRoot,
        path.join(globalRoot, rel),
        globalRoot
      );
    }
    logs.push(`[INSTALL-GLOBAL] Installed ${allStagingFiles.length} files to ${globalRoot}`);
  }

  if (options.verify || (!options.syncStaging && !options.installGlobal)) {
    let mismatches = 0;
    const mismatchDetails = [];
    const globalCheck = checkGlobalRootSafe(globalRoot);
    const globalExists = globalCheck.ok && globalCheck.exists;
    const verifyGlobal = globalExists || process.env.VERIFY_GLOBAL_PLUGIN === '1';

    if (!globalCheck.ok) {
      mismatches += 1;
      mismatchDetails.push(globalCheck.error);
    } else if (process.env.VERIFY_GLOBAL_PLUGIN === '1' && !globalExists) {
      mismatches += 1;
      mismatchDetails.push(`Global Plugin không tồn tại: ${globalRoot}`);
    }

    for (const [stagingRel, agentsRel] of pairs) {
      const ag = sha256FileSafe(path.join(repoRoot, agentsRel), repoRoot);
      const st = sha256FileSafe(path.join(stagingRoot, stagingRel), repoRoot);

      if (!ag.ok || !ag.exists) {
        mismatches += 1;
        mismatchDetails.push(`AGENTS_ERROR ${agentsRel}: ${ag.error ?? 'missing'}`);
        continue;
      }
      if (!st.ok || !st.exists) {
        mismatches += 1;
        mismatchDetails.push(`STAGING_ERROR ${stagingRel}: ${st.error ?? 'missing'}`);
        continue;
      }
      if (ag.hash !== st.hash) {
        mismatches += 1;
        mismatchDetails.push(`SHA_MISMATCH .agents<->staging: ${stagingRel}`);
      }

      if (verifyGlobal && globalExists) {
        const gl = sha256FileSafe(path.join(globalRoot, stagingRel), globalRoot);
        if (!gl.ok || !gl.exists) {
          mismatches += 1;
          mismatchDetails.push(`GLOBAL_ERROR ${stagingRel}: ${gl.error ?? 'missing'}`);
        } else if (st.hash !== gl.hash) {
          mismatches += 1;
          mismatchDetails.push(`SHA_MISMATCH staging<->global: ${stagingRel}`);
        }
      }
    }

    if (verifyGlobal && globalExists) {
      for (const rel of STAGING_ONLY_FILES) {
        const st = sha256FileSafe(path.join(stagingRoot, rel), repoRoot);
        const gl = sha256FileSafe(path.join(globalRoot, rel), globalRoot);
        if (!st.ok || !st.exists || !gl.ok || !gl.exists) {
          mismatches += 1;
          mismatchDetails.push(`META_ERROR ${rel}: ${st.error ?? gl.error ?? 'missing'}`);
        } else if (st.hash !== gl.hash) {
          mismatches += 1;
          mismatchDetails.push(`SHA_MISMATCH staging<->global: ${rel}`);
        }
      }
    }

    return {
      exitCode: mismatches === 0 ? 0 : 1,
      mismatches,
      mismatchDetails,
      checkedPairs: pairs.length,
      verifiedGlobal: verifyGlobal && globalExists,
      logs,
    };
  }

  return { exitCode: 0, mismatches: 0, mismatchDetails: [], checkedPairs: pairs.length, verifiedGlobal: false, logs };
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.flagErrors.length > 0) {
      for (const err of args.flagErrors) {
        console.error(`[FAIL] ${err}`);
      }
      process.exit(1);
    }
    const res = runSyncCli(args);
    for (const line of res.logs) {
      console.log(line);
    }
    if (args.verify) {
      for (const detail of res.mismatchDetails) {
        console.error(`[MISMATCH] ${detail}`);
      }
      console.log(
        `MISMATCH=${res.mismatches} (pairs=${res.checkedPairs}, global=${res.verifiedGlobal ? 'checked' : 'skipped'})`
      );
    }
    process.exit(res.exitCode);
  } catch (err) {
    console.error(`[FAIL] ${err?.message ?? String(err)}`);
    process.exit(1);
  }
}

const isDirectExecution = (() => {
  if (!process.argv[1]) return false;
  try {
    const selfPath = fs.realpathSync(fileURLToPath(import.meta.url));
    const entryPath = fs.realpathSync(path.resolve(process.argv[1]));
    return normalizePathKey(selfPath) === normalizePathKey(entryPath);
  } catch {
    return normalizePathKey(fileURLToPath(import.meta.url)) === normalizePathKey(process.argv[1]);
  }
})();

if (isDirectExecution) {
  main();
}
