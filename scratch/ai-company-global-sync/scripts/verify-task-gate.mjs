#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const VALID_STAGES = new Set([
  'BA',
  'DEBATE',
  'WAIT_GATE_1',
  'ARCHITECT',
  'WAIT_GATE_2',
  'DEV',
  'REVIEW',
  'TEST',
  'DONE',
  'ESCALATED',
  'IDLE',
]);

function parseArgs(argv) {
  const args = { task: '', checkScope: false, checkWorktrees: false, strict: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--task' && i + 1 < argv.length) {
      args.task = argv[++i];
    } else if (token === '--check-scope') {
      args.checkScope = true;
    } else if (token === '--check-worktrees') {
      args.checkWorktrees = true;
    } else if (token === '--strict') {
      args.strict = true;
    }
  }
  return args;
}

function stripComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '');
}

function extractField(content, labelRegexStr) {
  const re = new RegExp(`^\\s*-\\s*\\*\\*(?:${labelRegexStr}):?\\*\\*\\s*:?\\s*(.+)$`, 'im');
  const m = content.match(re);
  return m?.[1] ? m[1].trim().replace(/^`+|`+$/g, '').trim() : null;
}

function resolveTaskDir(cwd, taskArg) {
  if (taskArg) {
    const asPath = path.resolve(cwd, taskArg);
    if (fs.existsSync(asPath) && fs.statSync(asPath).isDirectory()) {
      return { taskDir: asPath, repoRoot: findRepoRoot(asPath, cwd) };
    }
    const underTasks = path.join(cwd, '.agents', 'tasks', taskArg);
    if (fs.existsSync(underTasks) && fs.statSync(underTasks).isDirectory()) {
      return { taskDir: underTasks, repoRoot: cwd };
    }
    return { taskDir: null, repoRoot: cwd };
  }

  const tasksRoot = path.join(cwd, '.agents', 'tasks');
  if (!fs.existsSync(tasksRoot)) {
    return { taskDir: null, repoRoot: cwd };
  }
  const dirs = fs
    .readdirSync(tasksRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_template')
    .map((d) => ({
      name: d.name,
      full: path.join(tasksRoot, d.name),
      mtimeMs: fs.statSync(path.join(tasksRoot, d.name)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return { taskDir: dirs[0]?.full ?? null, repoRoot: cwd };
}

function normalizePathKey(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isProjectAgentsDir(dir) {
  const resolvedDir = path.resolve(dir);
  if (normalizePathKey(resolvedDir) === normalizePathKey(os.homedir())) {
    return false;
  }
  const agentsDir = path.join(resolvedDir, '.agents');
  if (!fs.existsSync(agentsDir)) {
    return false;
  }
  return (
    fs.existsSync(path.join(agentsDir, 'tasks')) ||
    fs.existsSync(path.join(agentsDir, 'scripts')) ||
    fs.existsSync(path.join(agentsDir, 'lessons.md')) ||
    fs.existsSync(path.join(agentsDir, 'project-context.md'))
  );
}

function findRepoRoot(taskDir, fallbackCwd) {
  let cur = path.resolve(taskDir);
  const homeKey = normalizePathKey(os.homedir());
  for (let i = 0; i < 6; i += 1) {
    if (
      normalizePathKey(cur) !== homeKey &&
      (isProjectAgentsDir(cur) || fs.existsSync(path.join(cur, 'AGENTS.md')))
    ) {
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return fallbackCwd;
}

function parseSpecScope(specContent) {
  const allowed = [];
  const forbidden = [];
  const exemptions = [];
  const lines = specContent.split(/\r?\n/);
  let mode = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{2,3}\s+Allowed\s+Files/i.test(trimmed)) {
      mode = 'allowed';
      continue;
    }
    if (/^#{2,3}\s+Forbidden\s+Files/i.test(trimmed)) {
      mode = 'forbidden';
      continue;
    }
    if (/^#{2,3}\s+Baseline\s+Exemptions/i.test(trimmed)) {
      mode = 'exemptions';
      continue;
    }
    if (/^#{1,3}\s+/.test(trimmed)) {
      mode = null;
      continue;
    }
    if (!mode || /^####\s+/.test(trimmed)) continue;
    if (!/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) continue;

    const backtickMatches = Array.from(line.matchAll(/`([^`]+)`/g)).map((m) => m[1].trim());
    for (const token of backtickMatches) {
      if (
        !token ||
        /^(?:CREATE|MODIFY|DELETE|MIRROR\/SYNC|TEST-FIRST.*)$/i.test(token)
      ) {
        continue;
      }
      const norm = token.replace(/\\/g, '/').replace(/^\.\//, '');
      if (mode === 'allowed') allowed.push(norm);
      if (mode === 'forbidden') forbidden.push(norm);
      if (mode === 'exemptions') exemptions.push(norm);
    }
  }
  return { allowed, forbidden, exemptions };
}

function globToRegExp(pattern) {
  let regexStr = '^';
  let i = 0;
  while (i < pattern.length) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        if (pattern[i + 2] === '/') {
          regexStr += '(?:.*/)?';
          i += 3;
          continue;
        }
        regexStr += '.*';
        i += 2;
        continue;
      }
      regexStr += '[^/]*';
      i += 1;
      continue;
    }
    if (ch === '?') {
      regexStr += '[^/]';
      i += 1;
      continue;
    }
    regexStr += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    i += 1;
  }
  regexStr += '$';
  return new RegExp(regexStr);
}

function matchesScopePattern(filePath, pattern) {
  const normFile = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  const normPat = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
  if (normFile === normPat) return true;
  if (normPat.endsWith('/**')) {
    const prefix = normPat.slice(0, -3);
    return normFile === prefix || normFile.startsWith(`${prefix}/`);
  }
  if (normPat.endsWith('/*')) {
    const prefix = normPat.slice(0, -2);
    if (normFile.startsWith(`${prefix}/`)) return true;
  }
  if (normPat.endsWith('/')) {
    return normFile.startsWith(normPat);
  }
  if (normPat.includes('*') || normPat.includes('?')) {
    return globToRegExp(normPat).test(normFile);
  }
  return false;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const { taskDir, repoRoot } = resolveTaskDir(cwd, args.task);
  const errors = [];
  const checks = [];

  if (!taskDir) {
    console.error(`[FAIL] Không tìm thấy thư mục task: ${args.task || '(auto)'}`);
    process.exit(1);
  }

  const statusPath = path.join(taskDir, 'status.md');
  if (!fs.existsSync(statusPath)) {
    errors.push('Thiếu file status.md');
  } else {
    const statusClean = stripComments(fs.readFileSync(statusPath, 'utf8'));
    const taskName = extractField(statusClean, 'Task');
    const stageRaw = extractField(statusClean, 'Trạng thái hiện tại');
    const stageToken = stageRaw ? stageRaw.split(/[\s(]/)[0].toUpperCase() : '';
    const flowRaw = extractField(statusClean, 'Luồng') ?? '';
    const loopRaw = extractField(statusClean, 'Vòng kiểm định') ?? '0/3';
    const loopMatch = loopRaw.match(/(\d+)\s*\/\s*3/);
    const loopCount = loopMatch ? Number.parseInt(loopMatch[1], 10) : 0;

    if (!taskName) errors.push('status.md thiếu trường Task');
    if (!VALID_STAGES.has(stageToken)) {
      errors.push(`status.md có trạng thái không hợp lệ: "${stageRaw ?? ''}"`);
    } else {
      checks.push(`status.md OK (stage=${stageToken}, loop=${loopCount}/3)`);
    }

    const isFastTrack = /fast\s*track/i.test(flowRaw);
    const debatePath = path.join(taskDir, '01b-debate-log.md');
    if (!isFastTrack && fs.existsSync(debatePath)) {
      const debateText = fs.readFileSync(debatePath, 'utf8');
      const roundMatches = Array.from(debateText.matchAll(/^##\s*Lượt\s*(\d+)/gim));
      const roundNums = roundMatches.map((m) => Number.parseInt(m[1], 10));
      const maxRound = roundNums.length > 0 ? Math.max(...roundNums) : 0;
      const hasConsensus =
        /\[ĐÃ CHỐT\]|\[CHỐT TẠM\s*[—–-]\s*BEST AVAILABLE\s*3\/3\]/i.test(debateText);
      if (roundMatches.length > 3 || maxRound > 3) {
        errors.push(`01b-debate-log.md vượt trần 3 lượt (tìm thấy ${Math.max(roundMatches.length, maxRound)} lượt)`);
      } else if (roundMatches.length > 0 && !hasConsensus) {
        errors.push('01b-debate-log.md thiếu token chốt [ĐÃ CHỐT] hoặc [CHỐT TẠM — BEST AVAILABLE 3/3]');
      } else {
        checks.push(`01b-debate-log.md OK (${roundMatches.length} lượt)`);
      }
    }

    const testReportPath = path.join(taskDir, '04-test-report.md');
    if (fs.existsSync(testReportPath)) {
      const testRaw = fs.readFileSync(testReportPath, 'utf8');
      const hasFinalReport =
        /#\s*Test Report/i.test(testRaw) ||
        /\*\*Kết luận:?\*\*/i.test(testRaw);
      if (hasFinalReport) {
        const hasCmd = /(?:Lệnh Test Đã Chạy|Lệnh đã chạy|\bnpm\b|\bnode\b|\bnpx\b)/i.test(testRaw);
        const hasExitCode = /Exit\s*Code:?\*\*\s*:?\s*`?\d+`?|Exit\s*Code\s*:\s*\d+/i.test(testRaw);
        if (!hasCmd || !hasExitCode) {
          errors.push('04-test-report.md thiếu lệnh đã chạy hoặc Exit Code thực tế');
        } else {
          checks.push('04-test-report.md OK (có lệnh + Exit Code)');
        }
      }
    }

    if (loopCount >= 1 && fs.existsSync(path.join(repoRoot, '.agents'))) {
      const lessonsPath = path.join(repoRoot, '.agents', 'lessons.md');
      const regPath = path.join(repoRoot, '.agents', 'qa', 'regression-tc.md');
      if (!fs.existsSync(lessonsPath)) {
        errors.push('Vòng >= 1 nhưng thiếu .agents/lessons.md (No-Bug-Twice)');
      }
      if (!fs.existsSync(regPath)) {
        errors.push('Vòng >= 1 nhưng thiếu .agents/qa/regression-tc.md (No-Bug-Twice)');
      }
      if (fs.existsSync(lessonsPath) && fs.existsSync(regPath)) {
        checks.push('No-Bug-Twice files OK');
      }
    }
  }

  const agentsPath = path.join(repoRoot, 'AGENTS.md');
  if (fs.existsSync(agentsPath)) {
    const bytes = Buffer.byteLength(fs.readFileSync(agentsPath, 'utf8'), 'utf8');
    if (bytes >= 16384) {
      errors.push(`AGENTS.md vượt trần 16384B (${bytes}B)`);
    } else {
      checks.push(`AGENTS.md OK (${bytes}B < 16384B)`);
    }
  }

  if (args.checkScope) {
    const specPath = path.join(taskDir, '02-tech-spec.md');
    if (!fs.existsSync(specPath)) {
      errors.push('--check-scope cần file 02-tech-spec.md');
    } else {
      const { allowed, forbidden, exemptions } = parseSpecScope(
        fs.readFileSync(specPath, 'utf8')
      );
      const porcelain = execFileSync('git', ['status', '--porcelain', '-u'], {
        cwd: repoRoot,
        encoding: 'utf8',
      });
      const changedFiles = porcelain
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .map((l) => {
          const rawPath = l.slice(3).trim();
          const arrowIdx = rawPath.indexOf(' -> ');
          return (arrowIdx !== -1 ? rawPath.slice(arrowIdx + 4) : rawPath)
            .replace(/^"|"$/g, '')
            .replace(/\\/g, '/');
        });

      const currentSlug = path.basename(taskDir);
      const currentTaskPrefix = `.agents/tasks/${currentSlug}/`;
      const scopeErrorsBefore = errors.length;

      for (const file of changedFiles) {
        const isCurrentTaskArtifact =
          file === `.agents/tasks/${currentSlug}` || file.startsWith(currentTaskPrefix);
        if (isCurrentTaskArtifact) {
          continue;
        }
        if (exemptions.some((pat) => matchesScopePattern(file, pat))) {
          continue;
        }
        const isExplicitlyAllowed =
          allowed.length > 0 && allowed.some((pat) => matchesScopePattern(file, pat));
        const isForbidden = forbidden.some((pat) => {
          if (pat === '.agents/tasks/*' && isExplicitlyAllowed) {
            return false;
          }
          return matchesScopePattern(file, pat);
        });
        if (isForbidden) {
          errors.push(`Chạm Forbidden File: ${file}`);
          continue;
        }
        if (allowed.length > 0 && !isExplicitlyAllowed) {
          errors.push(`Sửa file ngoài Allowed Files: ${file}`);
        }
      }
      if (errors.length === scopeErrorsBefore) {
        checks.push(`Scope Lock OK (${changedFiles.length} file kiểm tra)`);
      }
    }
  }

  if (args.checkWorktrees || args.strict) {
    const gitPath = path.join(repoRoot, '.git');
    if (fs.existsSync(gitPath)) {
      try {
        const wtOut = execFileSync('git', ['worktree', 'list', '--porcelain'], {
          cwd: repoRoot,
          encoding: 'utf8',
        });
        const wtCount = wtOut
          .split(/\r?\n/)
          .filter((line) => line.startsWith('worktree ')).length;
        if (wtCount > 1) {
          errors.push(`Phát hiện ${wtCount} git worktrees chưa dọn`);
        } else {
          checks.push('git worktree list sạch (1)');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`Lỗi kiểm tra git worktree list: ${msg}`);
      }
    }
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`[FAIL] ${err}`);
    }
    process.exit(1);
  }

  for (const ok of checks) {
    console.log(`[PASS] ${ok}`);
  }
  process.exit(0);
}

main();
