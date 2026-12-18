#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const VALID_ROLES = ['research', 'marketing', 'pm', 'design', 'video', 'writer'];

export const SYSTEM_WORKFLOW_FILES = new Set([
  'status.md',
  '00-master-brief.md',
  '01-brd.md',
  '01b-debate-log.md',
  '01c-council-synthesis.md',
  '02-tech-spec.md',
  '02b-dev-handoff.md',
  '03-review-report.md',
  '03-critic-report.md',
  '04-test-report.md',
  '05-escalation-report.md',
]);

const PLACEHOLDER_CELL_RE = /^(?:tbd|todo|fixme|n\/a|na|none|null|[-–—.\s]+)$/i;

const AI_SLOP_PHRASES = [
  /trong bối cảnh hiện đại/i,
  /không thể phủ nhận/i,
  /giải pháp toàn diện/i,
  /tuyệt vời và hữu ích/i,
  /một cách hiệu quả/i,
  /chìa khóa thành công/i,
  /kỷ nguyên số/i,
  /đột phá vượt bậc/i,
  /trên toàn quốc/i,
  /mọi người dùng hiện nay/i,
  /mang lại giá trị vượt trội/i,
];

function parseArgs(argv) {
  const args = {
    task: '',
    file: '',
    critic: '',
    strict: false,
    role: '',
    roleProvided: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--task' && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args.task = argv[++i];
    } else if (token === '--file' && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args.file = argv[++i];
    } else if (token === '--critic' && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args.critic = argv[++i];
    } else if (token === '--strict') {
      args.strict = true;
    } else if (token === '--role') {
      args.roleProvided = true;
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        args.role = argv[++i].trim().toLowerCase();
      } else {
        args.role = '';
      }
    }
  }
  return args;
}

export function stripNonProse(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const kept = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (const line of lines) {
    if (!inFence) {
      const openMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
      if (openMatch) {
        const marker = openMatch[1];
        const info = openMatch[2] ?? '';
        // CommonMark: backtick fence info string cannot contain backticks
        if (marker[0] === '~' || !info.includes('`')) {
          inFence = true;
          fenceChar = marker[0];
          fenceLen = marker.length;
          continue;
        }
      }
      kept.push(line);
    } else {
      const closeMatch = line.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (
        closeMatch &&
        closeMatch[1][0] === fenceChar &&
        closeMatch[1].length >= fenceLen
      ) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
    }
  }

  return kept.join('\n').replace(/<!--[\s\S]*?-->/g, '');
}

export function extractMeaningfulTables(prose) {
  const lines = String(prose ?? '').replace(/\r\n/g, '\n').split('\n');
  const rows = [];
  let seenSeparator = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) {
      seenSeparator = false;
      continue;
    }
    if (/^\|[\s|:-]+\|$/.test(line)) {
      seenSeparator = true;
      continue;
    }
    if (!seenSeparator) {
      continue;
    }

    const rawCells = line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|');

    const meaningfulCells = [];
    for (const rawCell of rawCells) {
      const cleaned = rawCell.replace(/[`*_~]/g, '').trim();
      if (!cleaned) continue;
      if (PLACEHOLDER_CELL_RE.test(cleaned)) continue;
      if (!/[\p{L}\p{N}]/u.test(cleaned)) continue;
      meaningfulCells.push(cleaned);
    }

    if (meaningfulCells.length >= 2) {
      rows.push(meaningfulCells);
    }
  }

  return rows;
}

export function extractRealCitations(prose) {
  const text = String(prose ?? '');
  const citations = [];

  const linkRegex = /\[[^\]]+\]\((https?:\/\/[^\s)]+|[^)\s]+\.[a-z0-9]{1,8}(?:#[^\s)]+)?)\)/gi;
  for (const m of text.matchAll(linkRegex)) {
    citations.push(m[1].trim());
  }

  const bareUrlRegex = /(?:^|[\s(])(https?:\/\/[^\s)>]+)/gi;
  for (const m of text.matchAll(bareUrlRegex)) {
    const url = m[1].trim();
    if (!citations.includes(url)) {
      citations.push(url);
    }
  }

  const sourceRegex = /(?:Nguồn|Source)\s*:\s*([^\n|)]+)/gi;
  for (const m of text.matchAll(sourceRegex)) {
    const cleaned = m[1].replace(/[`*_<>[\]]/g, '').trim();
    if (
      cleaned.length >= 4 &&
      !PLACEHOLDER_CELL_RE.test(cleaned) &&
      /[\p{L}\p{N}]{2,}/u.test(cleaned)
    ) {
      citations.push(cleaned);
    }
  }

  return citations;
}

function matchRolePattern(text) {
  if (!text) return '';
  if (/(?:research|nghiên\s*cứu)/i.test(text)) return 'research';
  if (/(?:marketing|gtm|chiến\s*dịch|growth)/i.test(text)) return 'marketing';
  if (/(?:^|[-_\s/])pm(?:[-_.\s]|$)|\bprd\b|product[-_\s]?brief/i.test(text)) return 'pm';
  if (/(?:design|ui[-_\s]?spec|wireframe|visual[-_\s]?asset|thiết\s*kế)/i.test(text)) return 'design';
  // Video MUST be checked before writer because "video-kich-ban.md" / "# Kịch bản Video"
  if (/(?:video|storyboard|shot[-_\s]?list)/i.test(text)) return 'video';
  if (/(?:writer|copy|article|script|kịch\s*bản|bài\s*viết)/i.test(text)) return 'writer';
  return '';
}

export function inferRole(filePath, prose) {
  const base = path.basename(String(filePath ?? '')).toLowerCase();
  const byName = matchRolePattern(base);
  if (byName) return byName;

  const h1 = String(prose ?? '').match(/^\s*#\s+(.+)$/m)?.[1]?.toLowerCase() ?? '';
  return matchRolePattern(h1);
}

function countProseWords(prose) {
  const noSeparators = String(prose ?? '')
    .split('\n')
    .filter((line) => !/^\s*\|[\s|:-]+\|\s*$/.test(line))
    .join('\n');
  const tokens = noSeparators
    .replace(/https?:\/\/\S+/g, ' link ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  return tokens.length;
}

function checkLegacyRoleHints(baseLabel, prose, filePath, errors) {
  const base = path.basename(String(filePath ?? '')).toLowerCase();
  const h1 = prose.match(/^\s*#\s+(.+)$/m)?.[1]?.toLowerCase() ?? '';
  const combinedHint = `${base} ${h1}`;

  if (/(?:research|nghiên\s*cứu)/i.test(combinedHint)) {
    const hasFact = /\[Fact\]/i.test(prose);
    const hasInferenceOrSource = /\[Suy luận\]|Nguồn/i.test(prose);
    if (!hasFact || !hasInferenceOrSource) {
      errors.push(`${baseLabel} (Research) thiếu nhãn [Fact] hoặc [Suy luận]/Nguồn`);
    }
  }

  if (/(?:marketing|gtm|chiến\s*dịch)/i.test(combinedHint)) {
    if (!/\bKPI\b/i.test(prose) || !/\bCTA\b/i.test(prose)) {
      errors.push(`${baseLabel} (Marketing) thiếu KPI hoặc CTA`);
    }
  }

  if (/(?:video|storyboard|shot\s*list|kịch\s*bản)/i.test(combinedHint)) {
    const hasVideoCue =
      /\bTimecode\b/i.test(prose) ||
      /\bShot\b/i.test(prose) ||
      /^\s*\|.+\|/m.test(prose);
    if (!hasVideoCue) {
      errors.push(`${baseLabel} (Video) thiếu Timecode/Shot hoặc bảng cảnh`);
    }
  }
}

function checkStrictRoleRules(baseLabel, role, prose, errors) {
  const meaningfulRows = extractMeaningfulTables(prose);

  switch (role) {
    case 'research': {
      const facts = prose.match(/\[Fact\]/gi) ?? [];
      const citations = extractRealCitations(prose);
      const inferences = prose.match(/\[Suy luận\]/gi) ?? [];
      const hasDepth =
        /(?:disconfirm|phản chứng|rủi ro|Confidence|Tier\s*[123])/i.test(prose) ||
        meaningfulRows.length >= 2;
      const hasImplication = /(?:Khoảng trống|So What|Hàm ý)/i.test(prose);

      if (facts.length < 2) {
        errors.push(`${baseLabel} [strict:research] cần >= 2 nhãn [Fact] (hiện có ${facts.length})`);
      }
      if (citations.length < 2) {
        errors.push(
          `${baseLabel} [strict:research] cần >= 2 citation/nguồn thật (hiện có ${citations.length})`
        );
      }
      if (inferences.length < 1) {
        errors.push(`${baseLabel} [strict:research] thiếu nhãn [Suy luận]`);
      }
      if (!hasDepth) {
        errors.push(
          `${baseLabel} [strict:research] thiếu bằng chứng phản chứng/Confidence/Tier 1-3 hoặc bảng so sánh >= 2 hàng`
        );
      }
      if (!hasImplication) {
        errors.push(`${baseLabel} [strict:research] thiếu mục Khoảng trống dữ liệu hoặc So What / Hàm ý`);
      }
      break;
    }

    case 'marketing': {
      const hasQuantifiedKpi = /\bKPI\b/i.test(prose) && /\d/.test(prose);
      const hasCta = /\bCTA\b/i.test(prose);
      const metricTokens = ['CAC', 'LTV', 'CVR', 'CTR', 'ROAS', 'Payback', 'AARRR'].filter((m) =>
        new RegExp(`\\b${m}\\b`, 'i').test(prose)
      );
      const hasExperiment = /(?:A\/B|giả thuyết|\bMDE\b|\bICE\b|\bkill\b|\bscale\b)/i.test(prose);

      if (!hasQuantifiedKpi) {
        errors.push(`${baseLabel} [strict:marketing] thiếu KPI kèm con số định lượng`);
      }
      if (!hasCta) {
        errors.push(`${baseLabel} [strict:marketing] thiếu CTA`);
      }
      if (metricTokens.length < 2) {
        errors.push(
          `${baseLabel} [strict:marketing] cần >= 2 chỉ số phễu/kinh tế (CAC/LTV/CVR/CTR/ROAS/Payback/AARRR)`
        );
      }
      if (!hasExperiment) {
        errors.push(
          `${baseLabel} [strict:marketing] thiếu giả thuyết thử nghiệm (A/B, MDE, ICE, kill/scale)`
        );
      }
      if (meaningfulRows.length < 2) {
        errors.push(
          `${baseLabel} [strict:marketing] cần bảng funnel/kênh >= 2 hàng dữ liệu thực`
        );
      }
      break;
    }

    case 'pm': {
      const hasProblem = /(?:Problem|JTBD|Jobs-To-Be-Done|Vấn đề)/i.test(prose);
      const hasPriority = /(?:\bRICE\b|MoSCoW|\bP0\b|Cost[- ]of[- ]Delay)/i.test(prose);
      const hasOutOfScope = /(?:Out of Scope|Ngoài phạm vi)/i.test(prose);
      const hasQuantifiedGuardrail =
        /(?:Baseline|Mục tiêu|Guardrail|North Star)/i.test(prose) && /\d/.test(prose);

      if (!hasProblem) {
        errors.push(`${baseLabel} [strict:pm] thiếu Problem Statement hoặc JTBD`);
      }
      if (!hasPriority) {
        errors.push(`${baseLabel} [strict:pm] thiếu phân loại ưu tiên (RICE/MoSCoW/P0/Cost-of-Delay)`);
      }
      if (!hasOutOfScope) {
        errors.push(`${baseLabel} [strict:pm] thiếu mục Out of Scope / Ngoài phạm vi`);
      }
      if (!hasQuantifiedGuardrail) {
        errors.push(
          `${baseLabel} [strict:pm] thiếu chỉ số định lượng (Baseline/Mục tiêu/Guardrail/North Star kèm số)`
        );
      }
      break;
    }

    case 'design': {
      const hasLayout = /(?:Focal Point|Layout|Hierarchy|Phân cấp|8pt|Grid|Breakpoint)/i.test(prose);
      const hasContrast = /(?:WCAG|4\.5:1|Contrast|tương phản)/i.test(prose);
      const uiStates = [
        'Default',
        'Hover',
        'Focus-Visible',
        'Focus',
        'Disabled',
        'Loading',
        'Empty',
        'Error',
      ].filter((s) => new RegExp(`\\b${s}\\b`, 'i').test(prose));
      const hasSafeZoneAndSize =
        /Safe-Zone/i.test(prose) && /(?:\d+:\d+|\d+\s*px)/i.test(prose);

      if (!hasLayout) {
        errors.push(`${baseLabel} [strict:design] thiếu đặc tả Layout/Hierarchy/8pt Grid/Breakpoint`);
      }
      if (!hasContrast) {
        errors.push(`${baseLabel} [strict:design] thiếu kiểm tra tương phản WCAG AA (4.5:1)`);
      }
      if (uiStates.length < 3 && !hasSafeZoneAndSize) {
        errors.push(
          `${baseLabel} [strict:design] cần >= 3 trạng thái UI (Default/Hover/Focus-Visible/Disabled/Loading/Empty/Error) hoặc Safe-Zone kèm kích thước`
        );
      }
      break;
    }

    case 'video': {
      const timestamps = prose.match(/\b\d{1,2}:\d{2}\b/g) ?? [];
      const hasShotCue =
        /(?:\bShot\b|\bECU\b|\bCU\b|\bMS\b|\bWS\b|Cận cảnh|Trung cảnh|Toàn cảnh)/i.test(prose);
      const hasAudioCue =
        /(?:\bLUFS\b|\bdB\b|\bWPM\b|\bVO\b|\bSFX\b|Pattern Interrupt)/i.test(prose);
      const hasSafeZone = /(?:Safe-Zone|9:16|16:9)/i.test(prose);

      if (meaningfulRows.length < 2) {
        errors.push(`${baseLabel} [strict:video] cần bảng Shot List >= 2 hàng dữ liệu thực`);
      }
      if (timestamps.length < 2) {
        errors.push(`${baseLabel} [strict:video] cần >= 2 timestamp dạng MM:SS`);
      }
      if (!hasShotCue) {
        errors.push(`${baseLabel} [strict:video] thiếu góc máy (Shot/ECU/CU/MS/WS)`);
      }
      if (!hasAudioCue) {
        errors.push(`${baseLabel} [strict:video] thiếu thông số âm thanh/nhịp (LUFS/dB/WPM/VO/SFX/Pattern Interrupt)`);
      }
      if (!hasSafeZone) {
        errors.push(`${baseLabel} [strict:video] thiếu Safe-Zone hoặc tỷ lệ khung hình 9:16 / 16:9`);
      }
      break;
    }

    case 'writer': {
      const hasHook = /\bHook\b/i.test(prose);
      const hasCta = /(?:\bCTA\b|Payoff)/i.test(prose);
      const hasPacing = /(?:\bWPM\b|từ\/phút|\d+\s*(?:giây|phút|từ))/i.test(prose);
      const hookCount = (prose.match(/\bHook\b/gi) ?? []).length;
      const hasFrameworkOrVariants =
        /(?:\bPAS\b|\bAIDA\b|\bBAB\b|StoryBrand|3-Act|biến thể Hook|Hook Variants)/i.test(prose) ||
        hookCount >= 2 ||
        meaningfulRows.length >= 2;
      const slopHits = AI_SLOP_PHRASES.filter((re) => re.test(prose));

      if (!hasHook) {
        errors.push(`${baseLabel} [strict:writer] thiếu Hook`);
      }
      if (!hasCta) {
        errors.push(`${baseLabel} [strict:writer] thiếu CTA hoặc Payoff`);
      }
      if (!hasPacing) {
        errors.push(`${baseLabel} [strict:writer] thiếu định lượng nhịp/thời lượng (WPM/giây/từ)`);
      }
      if (!hasFrameworkOrVariants) {
        errors.push(
          `${baseLabel} [strict:writer] thiếu framework (PAS/AIDA/BAB/StoryBrand/3-Act) hoặc biến thể Hook`
        );
      }
      if (slopHits.length >= 2) {
        errors.push(`${baseLabel} [strict:writer] dính >= 2 cụm văn mẫu AI-Slop`);
      }
      break;
    }

    default:
      break;
  }
}

export function evaluateDeliverable(raw, options = {}) {
  const filePath = options.filePath ?? '';
  const strict = Boolean(options.strict);
  const explicitRole = options.role !== undefined ? String(options.role).trim().toLowerCase() : '';
  const baseLabel = filePath ? path.basename(filePath) : '<deliverable>';
  const errors = [];
  const checks = [];

  if (options.role !== undefined && !VALID_ROLES.includes(explicitRole)) {
    errors.push(
      `Role không hợp lệ "${options.role}". Danh sách hợp lệ: ${VALID_ROLES.join(', ')}`
    );
    return {
      ok: false,
      passed: false,
      valid: false,
      role: explicitRole,
      errors,
      checks,
    };
  }

  if (!String(raw ?? '').trim()) {
    errors.push(`File rỗng: ${filePath || baseLabel}`);
    return {
      ok: false,
      passed: false,
      valid: false,
      role: explicitRole,
      errors,
      checks,
    };
  }

  const prose = stripNonProse(raw);
  if (!/^\s*#{1,6}\s+\S/m.test(prose)) {
    errors.push(`${baseLabel} thiếu heading Markdown (#)`);
  }

  if (/\b(?:TBD|TODO|FIXME)\b/.test(prose)) {
    errors.push(`${baseLabel} còn placeholder TBD/TODO/FIXME`);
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
    errors.push(`${baseLabel} còn placeholder chưa điền: <${anglePlaceholders[0]}>`);
  }

  const effectiveRole = explicitRole || inferRole(filePath, prose);

  if (!strict && !explicitRole) {
    checkLegacyRoleHints(baseLabel, prose, filePath, errors);
  } else {
    if (strict) {
      const words = countProseWords(prose);
      if (words < 60) {
        errors.push(`${baseLabel} [strict] quá mỏng (${words} từ < 60 từ prose thực chất)`);
      }
      if (/^\s*\|.+\|/m.test(prose) && extractMeaningfulTables(prose).length < 1) {
        errors.push(`${baseLabel} [strict] chỉ có bảng rỗng hoặc toàn placeholder`);
      }
    }

    if (effectiveRole && VALID_ROLES.includes(effectiveRole)) {
      checkStrictRoleRules(baseLabel, effectiveRole, prose, errors);
    }
  }

  if (errors.length === 0) {
    checks.push(
      `Deliverable OK${strict ? ' [strict]' : ''}: ${baseLabel}${effectiveRole ? ` (${effectiveRole})` : ''}`
    );
  }

  return {
    ok: errors.length === 0,
    passed: errors.length === 0,
    valid: errors.length === 0,
    role: effectiveRole,
    errors,
    checks,
  };
}

export function checkDeliverableFile(filePath, errors, checks, options = {}) {
  if (!fs.existsSync(filePath)) {
    errors.push(`Không tìm thấy file: ${filePath}`);
    return false;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const res = evaluateDeliverable(raw, { ...options, filePath });
  errors.push(...res.errors);
  checks.push(...res.checks);
  return res.ok;
}

export function checkCriticReport(criticPath, errors, checks, options = {}) {
  if (!fs.existsSync(criticPath)) {
    errors.push(`Không tìm thấy báo cáo Critic: ${criticPath}`);
    return false;
  }
  const content = fs.readFileSync(criticPath, 'utf8');
  const baseLabel = path.basename(criticPath);
  const localErrors = [];

  const hasVerdict =
    /\*\*(?:Kết luận|Verdict):?\*\*\s*:?\s*`?(PASS|FAIL)`?/i.test(content) ||
    /\b(PASS|FAIL)\b/.test(content);
  if (!hasVerdict) {
    localErrors.push(`${baseLabel} thiếu kết luận PASS/FAIL`);
  }

  const criteriaMatches =
    content.match(/^\s*(?:\d+\.|[-*]\s*\*\*|\|[^\n]+\|\s*`?(?:PASS|FAIL)`?)/gim) ?? [];
  const hasRubricHeading = /Rubric|5\s*tiêu\s*chí/i.test(content);
  if (!hasRubricHeading || criteriaMatches.length < 5) {
    localErrors.push(`${baseLabel} thiếu đủ 5 tiêu chí Rubric PASS/FAIL`);
  }

  if (options.strict) {
    const prose = stripNonProse(content);
    const tableEvidence = extractMeaningfulTables(prose).length;
    const bulletEvidence = (
      prose.match(/^\s*[-*]\s+(?!\*\*(?:Kết luận|Sản phẩm kiểm duyệt|Verdict)\*\*)[^\n]{10,}/gim) ?? []
    ).length;
    if (Math.max(tableEvidence, bulletEvidence) < 3) {
      localErrors.push(`${baseLabel} [strict] cần >= 3 dẫn chứng cụ thể theo Cảnh/Mục`);
    }
  }

  if (localErrors.length > 0) {
    errors.push(...localErrors);
    return false;
  }
  checks.push(`Critic Rubric OK${options.strict ? ' [strict]' : ''}: ${baseLabel}`);
  return true;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const errors = [];
  const checks = [];

  if (args.roleProvided && !VALID_ROLES.includes(args.role)) {
    console.error(
      `[FAIL] --role không hợp lệ "${args.role}". Danh sách hợp lệ: ${VALID_ROLES.join(', ')}`
    );
    process.exit(1);
  }

  if (!args.file && !args.critic && !args.task) {
    console.error('[FAIL] Cần truyền --file, --critic hoặc --task');
    process.exit(1);
  }

  const evalOpts = {
    strict: args.strict,
    ...(args.roleProvided ? { role: args.role } : {}),
  };

  if (args.file) {
    checkDeliverableFile(path.resolve(cwd, args.file), errors, checks, evalOpts);
  }

  if (args.critic) {
    checkCriticReport(path.resolve(cwd, args.critic), errors, checks, { strict: args.strict });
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
        checkCriticReport(criticFile, errors, checks, { strict: args.strict });
      }
      const mdFiles = fs
        .readdirSync(taskDir)
        .filter((f) => {
          if (!f.endsWith('.md')) return false;
          if (args.strict) return !SYSTEM_WORKFLOW_FILES.has(f);
          return f !== 'status.md' && f !== '03-critic-report.md';
        });
      for (const f of mdFiles) {
        checkDeliverableFile(path.join(taskDir, f), errors, checks, evalOpts);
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

const isDirectExecution = (() => {
  if (!process.argv[1]) return false;
  try {
    return (
      path.resolve(fileURLToPath(import.meta.url)).toLowerCase() ===
      path.resolve(process.argv[1]).toLowerCase()
    );
  } catch {
    return false;
  }
})();

if (isDirectExecution) {
  main();
}
