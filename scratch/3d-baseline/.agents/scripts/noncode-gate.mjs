#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function parseArgs(argv) {
  const args = { task: '', file: '', critic: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--task' && i + 1 < argv.length) {
      args.task = argv[++i];
    } else if (token === '--file' && i + 1 < argv.length) {
      args.file = argv[++i];
    } else if (token === '--critic' && i + 1 < argv.length) {
      args.critic = argv[++i];
    }
  }
  return args;
}

function stripNonProse(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

function checkDeliverableFile(filePath, errors, checks) {
  if (!fs.existsSync(filePath)) {
    errors.push(`Không tìm thấy file: ${filePath}`);
    return;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  if (!raw.trim()) {
    errors.push(`File rỗng: ${filePath}`);
    return;
  }

  const prose = stripNonProse(raw);
  if (!/^\s*#{1,6}\s+\S/m.test(prose)) {
    errors.push(`${path.basename(filePath)} thiếu heading Markdown (#)`);
  }

  if (/\b(?:TBD|TODO|FIXME)\b/.test(prose)) {
    errors.push(`${path.basename(filePath)} còn placeholder TBD/TODO/FIXME`);
  }

  const anglePlaceholders = Array.from(prose.matchAll(/<([^>\n]{2,60})>/g))
    .map((m) => m[1].trim())
    .filter(
      (inner) =>
        !/^(?:https?:\/\/|mailto:|br\s*\/?|hr\s*\/?|\/?(?:details|summary|code|kbd|sup|sub|small|strong|em|a|span)\b)/i.test(
          inner
        )
    );
  if (anglePlaceholders.length > 0) {
    errors.push(
      `${path.basename(filePath)} còn placeholder chưa điền: <${anglePlaceholders[0]}>`
    );
  }

  const base = path.basename(filePath).toLowerCase();
  const h1 = prose.match(/^\s*#\s+(.+)$/m)?.[1]?.toLowerCase() ?? '';
  const combinedHint = `${base} ${h1}`;

  if (/(?:research|nghiên\s*cứu)/i.test(combinedHint)) {
    const hasFact = /\[Fact\]/i.test(prose);
    const hasInferenceOrSource = /\[Suy luận\]|Nguồn/i.test(prose);
    if (!hasFact || !hasInferenceOrSource) {
      errors.push(`${path.basename(filePath)} (Research) thiếu nhãn [Fact] hoặc [Suy luận]/Nguồn`);
    }
  }

  if (/(?:marketing|gtm|chiến\s*dịch)/i.test(combinedHint)) {
    if (!/\bKPI\b/i.test(prose) || !/\bCTA\b/i.test(prose)) {
      errors.push(`${path.basename(filePath)} (Marketing) thiếu KPI hoặc CTA`);
    }
  }

  if (/(?:video|storyboard|shot\s*list|kịch\s*bản)/i.test(combinedHint)) {
    const hasVideoCue =
      /\bTimecode\b/i.test(prose) ||
      /\bShot\b/i.test(prose) ||
      /^\s*\|.+\|/m.test(prose);
    if (!hasVideoCue) {
      errors.push(`${path.basename(filePath)} (Video) thiếu Timecode/Shot hoặc bảng cảnh`);
    }
  }

  checks.push(`Deliverable OK: ${path.basename(filePath)}`);
}

function checkCriticReport(criticPath, errors, checks) {
  if (!fs.existsSync(criticPath)) {
    errors.push(`Không tìm thấy báo cáo Critic: ${criticPath}`);
    return;
  }
  const content = fs.readFileSync(criticPath, 'utf8');
  const hasVerdict = /\*\*(?:Kết luận|Verdict):?\*\*\s*:?\s*`?(PASS|FAIL)`?/i.test(content) ||
    /\b(PASS|FAIL)\b/.test(content);
  if (!hasVerdict) {
    errors.push(`${path.basename(criticPath)} thiếu kết luận PASS/FAIL`);
  }

  const criteriaMatches = content.match(/^\s*(?:\d+\.|[-*]\s*\*\*|\|[^\n]+\|\s*`?(?:PASS|FAIL)`?)/gim) ?? [];
  const hasRubricHeading = /Rubric|5\s*tiêu\s*chí/i.test(content);
  if (!hasRubricHeading || criteriaMatches.length < 5) {
    errors.push(`${path.basename(criticPath)} thiếu đủ 5 tiêu chí Rubric PASS/FAIL`);
  } else {
    checks.push(`Critic Rubric OK: ${path.basename(criticPath)}`);
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const errors = [];
  const checks = [];

  if (!args.file && !args.critic && !args.task) {
    console.error('[FAIL] Cần truyền --file, --critic hoặc --task');
    process.exit(1);
  }

  if (args.file) {
    checkDeliverableFile(path.resolve(cwd, args.file), errors, checks);
  }

  if (args.critic) {
    checkCriticReport(path.resolve(cwd, args.critic), errors, checks);
  }

  if (args.task && !args.file && !args.critic) {
    const taskDir = fs.existsSync(path.resolve(cwd, args.task))
      ? path.resolve(cwd, args.task)
      : path.join(cwd, '.agents', 'tasks', args.task);
    if (!fs.existsSync(taskDir)) {
      errors.push(`Không tìm thấy thư mục task: ${args.task}`);
    } else {
      const criticFile = path.join(taskDir, '03-critic-report.md');
      if (fs.existsSync(criticFile)) {
        checkCriticReport(criticFile, errors, checks);
      }
      const mdFiles = fs
        .readdirSync(taskDir)
        .filter((f) => f.endsWith('.md') && f !== 'status.md' && f !== '03-critic-report.md');
      for (const f of mdFiles) {
        checkDeliverableFile(path.join(taskDir, f), errors, checks);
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
