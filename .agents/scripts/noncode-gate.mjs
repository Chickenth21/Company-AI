#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const VALID_ROLES = Object.freeze([
  'research',
  'marketing',
  'pm',
  'design',
  'video',
  'writer',
]);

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

const PLACEHOLDER_CELL_RE = /^(?:tbd|todo|fixme|n\/a|na|none|null|-+|—+|\.{2,}|<[^>\n]+>)$/i;
const AI_SLOP_PHRASES = [
  /trong thế giới hiện đại/i,
  /trong kỷ nguyên số/i,
  /tối ưu hóa toàn diện/i,
  /trải nghiệm tuyệt vời/i,
  /giải pháp đột phá/i,
  /nâng tầm đẳng cấp/i,
  /hữu ích cho mọi người/i,
  /không thể phủ nhận rằng/i,
  /trong bối cảnh ngày nay/i,
  /hành trình khám phá/i,
];

function parseArgs(argv) {
  const args = {
    task: '',
    file: '',
    critic: '',
    role: '',
    roleProvided: false,
    roleInvalidValue: false,
    strict: false,
    flagErrors: [],
  };

  const valueFlags = new Set(['--task', '--file', '--critic']);
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (valueFlags.has(token)) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args.flagErrors.push(`Thiếu giá trị hợp lệ cho tham số ${token}`);
      } else {
        args[key] = argv[++i];
      }
      continue;
    }

    const eqMatch = token.match(/^--(task|file|critic)=(.*)$/);
    if (eqMatch) {
      const [, key, val] = eqMatch;
      const trimmed = val.trim();
      if (!trimmed) {
        args.flagErrors.push(`Thiếu giá trị hợp lệ cho tham số --${key}`);
      } else {
        args[key] = trimmed;
      }
      continue;
    }

    if (token === '--strict') {
      args.strict = true;
    } else if (token === '--role') {
      args.roleProvided = true;
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args.roleInvalidValue = true;
      } else {
        args.role = argv[++i].trim().toLowerCase();
      }
    } else if (token.startsWith('--role=')) {
      args.roleProvided = true;
      args.role = token.slice('--role='.length).trim().toLowerCase();
      if (!args.role) {
        args.roleInvalidValue = true;
      }
    }
  }
  return args;
}

/**
 * Strip fenced code blocks (supporting nested backtick/tilde fences by length)
 * and HTML comments from markdown so template examples cannot bypass checks.
 */
export function stripNonProse(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const kept = [];
  let fenceChar = '';
  let fenceLen = 0;

  for (const line of lines) {
    if (!fenceChar) {
      const openMatch = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (openMatch) {
        const marker = openMatch[1];
        const info = openMatch[2] ?? '';
        const ch = marker[0];
        if (ch === '`' && info.includes('`')) {
          kept.push(line);
          continue;
        }
        fenceChar = ch;
        fenceLen = marker.length;
        continue;
      }
      kept.push(line);
    } else {
      const closeMatch = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        fenceChar = '';
        fenceLen = 0;
      }
    }
  }

  return kept.join('\n').replace(/<!--[\s\S]*?-->/g, '');
}

function cleanTableCell(cell) {
  return cell
    .trim()
    .replace(/^[`*_]+|[`*_]+$/g, '')
    .trim();
}

function isMeaningfulCell(cell) {
  const cleaned = cleanTableCell(cell);
  if (!cleaned) return false;
  if (PLACEHOLDER_CELL_RE.test(cleaned)) return false;
  return /[\p{L}\p{N}]/u.test(cleaned);
}

function extractTableBlocks(prose) {
  const lines = String(prose ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let current = null;

  const flush = () => {
    if (current && current.hasSeparator) {
      blocks.push(current);
    }
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) {
      flush();
      continue;
    }
    if (!current) {
      current = { hasSeparator: false, rows: [] };
    }
    if (/^\|[\s|:-]+\|$/.test(line)) {
      current.hasSeparator = true;
      continue;
    }
    if (current.hasSeparator) {
      const rawCells = line.replace(/^\|/, '').replace(/\|$/, '').split('|');
      const meaningful = rawCells.map(cleanTableCell).filter(isMeaningfulCell);
      if (meaningful.length >= 2) {
        current.rows.push(meaningful);
      }
    }
  }
  flush();
  return blocks;
}

/**
 * Extract Markdown table data rows that contain at least 2 real non-placeholder cells.
 */
export function extractMeaningfulTables(prose) {
  return extractTableBlocks(prose).flatMap((block) => block.rows);
}

const VALID_FILE_EXT_RE =
  /^(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:ts|tsx|js|jsx|mjs|cjs|md|txt|json|yml|yaml|py|go|rs|css|html|csv|tsv|pdf|sql)(?::\d+)?$/i;
const PREFIX_FILE_PATH_RE =
  /^(?:\.{1,2}|\.agents)\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?::\d+)?$/;
const LINE_SUFFIX_FILE_RE =
  /^(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*:(\d+)$/;

function isExistingRegularFile(filePath) {
  try {
    return fs.statSync(path.resolve(process.cwd(), filePath)).isFile();
  } catch {
    // Non-existent or inaccessible paths fail real-file citation validation.
    return false;
  }
}

/**
 * Extract verifiable citations (URLs, repo file paths, or `Nguồn:` with >= 4 real chars).
 */
export function extractRealCitations(prose) {
  const text = String(prose ?? '');
  const citations = [];

  for (const match of text.matchAll(/https?:\/\/[^\s)>\]]+/gi)) {
    citations.push(match[0]);
  }

  for (const match of text.matchAll(
    /(?:^|[\s(`\[])([^\s)`\],;!?]+)(?=$|[\s)`\],.;:!?])/gm
  )) {
    const candidate = match[1];
    if (!candidate || /^https?:/i.test(candidate)) continue;
    if (VALID_FILE_EXT_RE.test(candidate) || PREFIX_FILE_PATH_RE.test(candidate)) {
      citations.push(candidate);
      continue;
    }
    const lineMatch = candidate.match(LINE_SUFFIX_FILE_RE);
    if (lineMatch) {
      const rawPath = candidate.slice(0, candidate.length - lineMatch[1].length - 1);
      if (isExistingRegularFile(rawPath)) {
        citations.push(candidate);
      }
    }
  }

  for (const match of text.matchAll(/(?:Nguồn|Source)\s*:\s*([^)\n]+)/gi)) {
    const sourceText = cleanTableCell(match[1]);
    const realChars = sourceText.match(/[\p{L}\p{N}]/gu) ?? [];
    if (!PLACEHOLDER_CELL_RE.test(sourceText) && realChars.length >= 4) {
      citations.push(sourceText);
    }
  }

  return citations;
}

function matchRolePattern(text) {
  if (!text) return '';
  if (/(?:video|storyboard|shot\s*list|shot-list|timecode|kịch\s*bản\s*video|kich[-_\s]?ban[-_\s]?video)/i.test(text)) {
    return 'video';
  }
  if (/(?:research|nghiên\s*cứu|nghien[-_\s]?cuu|khảo\s*sát|khao[-_\s]?sat)/i.test(text)) {
    return 'research';
  }
  if (/(?:marketing|gtm|chiến\s*dịch|chien[-_\s]?dich|funnel|growth|tăng\s*trưởng)/i.test(text)) {
    return 'marketing';
  }
  if (/(?:\bprd\b|\bpm\b|product[-_\s]?brief|master[-_\s]?brief|sáng\s*kiến|roadmap)/i.test(text)) {
    return 'pm';
  }
  if (/(?:design|ui\/ux|wireframe|thiết\s*kế|thiet[-_\s]?ke|visual[-_\s]?spec|figma)/i.test(text)) {
    return 'design';
  }
  if (/(?:writer|copywriting|copy|article|blog|bài\s*viết|bai[-_\s]?viet|kịch\s*bản|kich[-_\s]?ban|script)/i.test(text)) {
    return 'writer';
  }
  return '';
}

/**
 * Infer deliverable role prioritizing filename first, then H1 heading,
 * matching `video` before `writer`.
 */
export function inferRole(filePath = '', prose = '') {
  const base = path.basename(String(filePath || '')).toLowerCase();
  const fromFile = matchRolePattern(base);
  if (fromFile) return fromFile;

  const h1 = String(prose ?? '').match(/^\s*#\s+(.+)$/m)?.[1]?.toLowerCase() ?? '';
  return matchRolePattern(h1);
}

function countMeaningfulProseWords(prose) {
  const withoutSeparators = String(prose ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*\|[\s|:-]+\|\s*$/.test(line))
    .join('\n');

  const tokens = withoutSeparators
    .replace(/https?:\/\/[^\s)>\]]+/gi, ' link ')
    .replace(/[`*_#|>\[\]().,:;!?"'\\/+-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => /[\p{L}\p{N}]/u.test(t));

  return tokens.length;
}

function checkPlaceholders(prose, label, errors) {
  if (/\b(?:TBD|TODO|FIXME)\b/.test(prose)) {
    errors.push(`${label} còn placeholder TBD/TODO/FIXME`);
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
    errors.push(`${label} còn placeholder chưa điền: <${anglePlaceholders[0]}>`);
  }
}

function checkBaseHygiene(raw, label, errors) {
  if (!String(raw ?? '').trim()) {
    errors.push(`File rỗng: ${label}`);
    return null;
  }

  const prose = stripNonProse(raw);
  if (!/^\s*#{1,6}\s+\S/m.test(prose)) {
    errors.push(`${label} thiếu heading Markdown (#)`);
  }

  checkPlaceholders(prose, label, errors);

  return prose;
}

function evaluateRoleStrict(role, prose, label, errors) {
  const tableRows = extractMeaningfulTables(prose);

  if (role === 'research') {
    const factLines = prose
      .split('\n')
      .filter((line) => /\[Fact\]/i.test(line));
    const citedFacts = factLines.filter((line) => extractRealCitations(line).length > 0);
    if (factLines.length < 2 || citedFacts.length < 2) {
      errors.push(`${label} (Research strict) cần >= 2 [Fact] kèm nguồn/citation thật`);
    }
    if (!/\[Suy luận\]/i.test(prose)) {
      errors.push(`${label} (Research strict) thiếu nhãn [Suy luận]`);
    }
    const hasDepth =
      /(?:disconfirm|phản\s*chứng|rủi\s*ro|confidence|tier\s*[123])/i.test(prose) ||
      tableRows.length >= 2;
    if (!hasDepth) {
      errors.push(`${label} (Research strict) thiếu bằng chứng phản chứng / Confidence / Tier hoặc bảng đối chiếu >= 2 hàng`);
    }
    if (!/(?:khoảng\s*trống|so\s*what|hàm\s*ý|quyết\s*định)/i.test(prose)) {
      errors.push(`${label} (Research strict) thiếu Khoảng trống dữ liệu hoặc So What / Hàm ý hành động`);
    }
    return;
  }

  if (role === 'marketing') {
    const hasQuantKpi = /\bKPI\b/i.test(prose) && /\d/.test(prose);
    if (!hasQuantKpi) {
      errors.push(`${label} (Marketing strict) thiếu KPI định lượng kèm số liệu`);
    }
    if (!/\bCTA\b/i.test(prose)) {
      errors.push(`${label} (Marketing strict) thiếu CTA rõ ràng`);
    }
    const metricTokens = ['CAC', 'LTV', 'CVR', 'CTR', 'ROAS', 'Payback', 'AARRR'].filter((tok) =>
      new RegExp(`\\b${tok}\\b`, 'i').test(prose)
    );
    if (metricTokens.length < 2) {
      errors.push(`${label} (Marketing strict) cần >= 2 chỉ số phễu/đơn vị (CAC/LTV/CVR/CTR/ROAS/Payback/AARRR)`);
    }
    if (!/(?:A\/B|giả\s*thuyết|\bMDE\b|\bICE\b|kill|scale|ngưỡng\s*dừng)/i.test(prose)) {
      errors.push(`${label} (Marketing strict) thiếu giả thuyết thử nghiệm A/B, MDE/ICE hoặc ngưỡng Kill/Scale`);
    }
    if (tableRows.length < 2) {
      errors.push(`${label} (Marketing strict) cần bảng Funnel/Kênh >= 2 hàng dữ liệu thực`);
    }
    return;
  }

  if (role === 'pm') {
    if (!/(?:\bProblem\b|\bJTBD\b|Jobs[- ]To[- ]Be[- ]Done|vấn\s*đề\s*cốt\s*lõi)/i.test(prose)) {
      errors.push(`${label} (PM strict) thiếu Problem Statement hoặc JTBD`);
    }
    if (!/(?:\bRICE\b|\bMoSCoW\b|\bP0\b|Cost[- ]of[- ]Delay|Cost\s+of\s+Delay)/i.test(prose)) {
      errors.push(`${label} (PM strict) thiếu khung ưu tiên RICE / MoSCoW / Cost-of-Delay / P0`);
    }
    if (!/(?:Out\s+of\s+Scope|Ngoài\s+phạm\s+vi)/i.test(prose)) {
      errors.push(`${label} (PM strict) thiếu mục Out of Scope / Ngoài phạm vi`);
    }
    const hasMetrics =
      /(?:Baseline|Mục\s*tiêu|Guardrail|North\s*Star)/i.test(prose) && /\d/.test(prose);
    if (!hasMetrics) {
      errors.push(`${label} (PM strict) thiếu chỉ số Baseline/Mục tiêu/Guardrail/North Star kèm con số`);
    }
    return;
  }

  if (role === 'design') {
    if (!/(?:Focal\s*Point|Layout|Hierarchy|Phân\s*cấp\s*thị\s*giác|8pt|Grid|Breakpoint)/i.test(prose)) {
      errors.push(`${label} (Design strict) thiếu đặc tả Layout/Hierarchy/8pt Grid/Breakpoint`);
    }
    if (!/(?:\bWCAG\b|4\.5:1|Contrast|tương\s*phản)/i.test(prose)) {
      errors.push(`${label} (Design strict) thiếu kiểm tra độ tương phản WCAG / 4.5:1`);
    }
    const uiStates = [
      /\bdefault\b/i,
      /\bhover\b/i,
      /\bfocus(?:-visible)?\b/i,
      /\bactive\b/i,
      /\bdisabled\b/i,
      /\bloading\b/i,
      /\bempty\b/i,
      /\berror\b/i,
    ].filter((re) => re.test(prose));
    const hasAssetSpecs =
      /Safe-Zone/i.test(prose) && /\b(?:\d+\s*[x×:]\s*\d+|\d+px)\b/i.test(prose);
    if (uiStates.length < 3 && !hasAssetSpecs) {
      errors.push(`${label} (Design strict) cần >= 3 trạng thái UI (Default/Hover/Focus/Error...) hoặc Asset Safe-Zone + kích thước`);
    }
    return;
  }

  if (role === 'video') {
    if (tableRows.length < 2) {
      errors.push(`${label} (Video strict) cần bảng Shot List >= 2 hàng dữ liệu thực`);
    }
    const timestamps = prose.match(/\b\d{1,2}:\d{2}\b/g) ?? [];
    if (timestamps.length < 2) {
      errors.push(`${label} (Video strict) cần >= 2 mốc thời gian (Timecode mm:ss)`);
    }
    if (!/(?:\bShot\b|\bECU\b|\bCU\b|\bMS\b|\bWS\b|Góc\s*máy|Cận\s*cảnh|Trung\s*cảnh|Toàn\s*cảnh)/i.test(prose)) {
      errors.push(`${label} (Video strict) thiếu chỉ dẫn góc máy (Shot/ECU/CU/MS/WS)`);
    }
    if (!/(?:\bLUFS\b|\bdB\b|\bWPM\b|\bVO\b|\bSFX\b|Pattern\s*Interrupt)/i.test(prose)) {
      errors.push(`${label} (Video strict) thiếu thông số âm thanh/nhịp (LUFS/dB/WPM/VO/SFX/Pattern Interrupt)`);
    }
    if (!/(?:Safe-Zone|9:16|16:9)/i.test(prose)) {
      errors.push(`${label} (Video strict) thiếu ràng buộc Safe-Zone hoặc tỷ lệ khung hình (9:16/16:9)`);
    }
    return;
  }

  if (role === 'writer') {
    if (!/\bHook\b/i.test(prose)) {
      errors.push(`${label} (Writer strict) thiếu Hook mở đầu`);
    }
    if (!/(?:\bCTA\b|Payoff|kêu\s*gọi\s*hành\s*động)/i.test(prose)) {
      errors.push(`${label} (Writer strict) thiếu CTA hoặc Payoff`);
    }
    if (
      !/(?:\bWPM\b|từ\/phút|giây)/i.test(prose) &&
      !/(?:^|[^\p{L}\p{N}])\d+\s*từ(?=$|[^\p{L}\p{N}])/iu.test(prose)
    ) {
      errors.push(`${label} (Writer strict) thiếu định lượng nhịp đọc / thời lượng (WPM/giây/từ)`);
    }
    const hookVariants = (prose.match(/biến\s*thể\s*Hook|Hook\s*(?:1|2|3|chính)/gi) ?? []).length;
    const hasFramework =
      /(?:\bPAS\b|\bAIDA\b|\bBAB\b|StoryBrand|3-Act)/i.test(prose) ||
      hookVariants >= 2 ||
      tableRows.length >= 2;
    if (!hasFramework) {
      errors.push(`${label} (Writer strict) thiếu framework (PAS/AIDA/BAB/StoryBrand/3-Act), >= 2 biến thể Hook hoặc bảng triển khai`);
    }
    const slopHits = AI_SLOP_PHRASES.filter((re) => re.test(prose));
    if (slopHits.length >= 2) {
      errors.push(`${label} (Writer strict) vi phạm Anti-AI-Slop (${slopHits.length} cụm sáo rỗng AI)`);
    }
  }
}

/**
 * Evaluate raw markdown deliverable content with default backward-compat or strict mode.
 */
export function evaluateDeliverable(raw, options = {}) {
  const filePath = options.filePath ?? '';
  const label = filePath ? path.basename(filePath) : 'deliverable.md';
  const explicitRole = typeof options.role === 'string' ? options.role.trim().toLowerCase() : '';
  const strict = Boolean(options.strict) || Boolean(explicitRole);
  const errors = [];
  const checks = [];

  if (explicitRole && !VALID_ROLES.includes(explicitRole)) {
    errors.push(
      `Role không hợp lệ: "${explicitRole}". Các role hợp lệ: ${VALID_ROLES.join(', ')}`
    );
    return {
      ok: false,
      passed: false,
      role: explicitRole,
      strict,
      errors,
      checks,
    };
  }

  const prose = checkBaseHygiene(raw, label, errors);
  if (prose === null) {
    return {
      ok: false,
      passed: false,
      role: explicitRole,
      strict,
      errors,
      checks,
    };
  }

  const inferredRole = explicitRole || inferRole(filePath, prose);

  if (!strict) {
    const base = path.basename(filePath).toLowerCase();
    const h1 = prose.match(/^\s*#\s+(.+)$/m)?.[1]?.toLowerCase() ?? '';
    const combinedHint = `${base} ${h1}`;

    if (/(?:research|nghiên\s*cứu)/i.test(combinedHint)) {
      const hasFact = /\[Fact\]/i.test(prose);
      const hasInferenceOrSource = /\[Suy luận\]|Nguồn/i.test(prose);
      if (!hasFact || !hasInferenceOrSource) {
        errors.push(`${label} (Research) thiếu nhãn [Fact] hoặc [Suy luận]/Nguồn`);
      }
    }

    if (/(?:marketing|gtm|chiến\s*dịch)/i.test(combinedHint)) {
      if (!/\bKPI\b/i.test(prose) || !/\bCTA\b/i.test(prose)) {
        errors.push(`${label} (Marketing) thiếu KPI hoặc CTA`);
      }
    }

    if (/(?:video|storyboard|shot\s*list|kịch\s*bản)/i.test(combinedHint)) {
      const hasVideoCue =
        /\bTimecode\b/i.test(prose) ||
        /\bShot\b/i.test(prose) ||
        /^\s*\|.+\|/m.test(prose);
      if (!hasVideoCue) {
        errors.push(`${label} (Video) thiếu Timecode/Shot hoặc bảng cảnh`);
      }
    }
  } else {
    const wordCount = countMeaningfulProseWords(prose);
    if (wordCount < 60) {
      errors.push(`${label} (Strict) nội dung quá mỏng (${wordCount} từ < 60 từ prose thực chất)`);
    }

    const tableBlocks = extractTableBlocks(prose);
    if (tableBlocks.some((block) => block.rows.length < 1)) {
      errors.push(`${label} (Strict) chứa bảng rỗng hoặc toàn placeholder`);
    }

    if (inferredRole) {
      evaluateRoleStrict(inferredRole, prose, label, errors);
    }
  }

  if (errors.length === 0) {
    checks.push(`Deliverable OK${strict ? ' (strict)' : ''}: ${label}`);
  }

  return {
    ok: errors.length === 0,
    passed: errors.length === 0,
    role: inferredRole,
    strict,
    errors,
    checks,
  };
}

function isPathInsideRoot(targetRealPath, rootRealPath) {
  const normTarget = process.platform === 'win32' ? targetRealPath.toLowerCase() : targetRealPath;
  const normRoot = process.platform === 'win32' ? rootRealPath.toLowerCase() : rootRealPath;
  const rel = path.relative(normRoot, normTarget);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function readRegularFileSafe(targetPath, label, errors, rootDir = '') {
  let lstat;
  try {
    lstat = fs.lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      errors.push(`Không tìm thấy ${label}: ${targetPath}`);
    } else {
      errors.push(`Không thể truy cập ${label} (${targetPath}): ${err?.message ?? String(err)}`);
    }
    return null;
  }

  let targetReal;
  try {
    targetReal = fs.realpathSync(targetPath);
  } catch (err) {
    errors.push(`Symlink lỗi hoặc không thể phân giải ${label} (${targetPath}): ${err?.message ?? String(err)}`);
    return null;
  }

  if (lstat.isSymbolicLink() && rootDir) {
    try {
      const rootReal = fs.realpathSync(rootDir);
      if (!isPathInsideRoot(targetReal, rootReal)) {
        errors.push(`Từ chối symlink trỏ ra ngoài thư mục cho phép (${label}): ${targetPath}`);
        return null;
      }
    } catch (err) {
      errors.push(`Không thể xác thực thư mục gốc cho symlink (${targetPath}): ${err?.message ?? String(err)}`);
      return null;
    }
  }

  let stat;
  try {
    stat = fs.statSync(targetPath);
  } catch (err) {
    errors.push(`Không thể đọc trạng thái ${label} (${targetPath}): ${err?.message ?? String(err)}`);
    return null;
  }

  if (!stat.isFile()) {
    errors.push(`Đường dẫn ${label} không phải tệp thường: ${targetPath}`);
    return null;
  }

  try {
    return fs.readFileSync(targetPath, 'utf8');
  } catch (err) {
    errors.push(`Lỗi đọc ${label} (${targetPath}): ${err?.message ?? String(err)}`);
    return null;
  }
}

export function checkDeliverableFile(filePath, errors, checks, options = {}) {
  const raw = readRegularFileSafe(filePath, 'file', errors, options.rootDir ?? '');
  if (raw === null) {
    return { ok: false, errors, checks };
  }
  const result = evaluateDeliverable(raw, { ...options, filePath });
  errors.push(...result.errors);
  checks.push(...result.checks);
  return result;
}

function hasFileLineCitation(text) {
  return extractRealCitations(text).some((c) => !/^https?:/i.test(c) && /:\d+$/.test(c));
}

function isRubricTableRow(cells) {
  const joined = cells.join(' ');
  if (/\bCR-\d+\b/i.test(joined)) return false;
  const hasVerdictCell = cells.some((c) => /^(?:PASS|FAIL)$/i.test(c));
  const first = cells[0] ?? '';
  const isCriterionLabel = /^\d+\./.test(first) || /^tiêu\s*chí/i.test(first);
  return hasVerdictCell && (isCriterionLabel || !/^(?:Mục|Cảnh|Đoạn)\b/i.test(first));
}

function isEvidenceTableRow(cells) {
  if (isRubricTableRow(cells)) return false;
  const joined = cells.join(' ');
  const first = cells[0] ?? '';
  if (/\bCR-\d+\b/i.test(joined)) return true;
  if (/^(?:Mục|Cảnh|Đoạn)\b/i.test(first)) return true;
  if (hasFileLineCitation(joined)) return true;
  return false;
}

function isEvidenceBulletLine(rawLine) {
  const trimmed = rawLine.trim();
  const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
  if (!bulletMatch) return false;
  const body = bulletMatch[1].trim();
  const cleanBody = body.replace(/^[`*_]+/, '').trim();
  if (/^\d+\./.test(cleanBody) && /:\s*`?(?:PASS|FAIL)`?\s*$/i.test(body)) {
    return false;
  }
  if (/^(?:CR-\d+\b|(?:Mục|Cảnh|Đoạn)\b)/i.test(cleanBody)) return true;
  if (/\bCR-\d+\b/i.test(body)) return true;
  if (hasFileLineCitation(body)) return true;
  return false;
}

export function checkCriticReport(criticPath, errors, checks, options = {}) {
  const localErrors = [];
  const content = readRegularFileSafe(criticPath, 'báo cáo Critic', localErrors, options.rootDir ?? '');
  if (content === null) {
    errors.push(...localErrors);
    return { ok: false };
  }
  const prose = stripNonProse(content);
  const label = path.basename(criticPath);

  if (options.strict) {
    checkPlaceholders(prose, label, localErrors);
    const tableBlocks = extractTableBlocks(prose);
    if (tableBlocks.some((block) => block.rows.length < 1)) {
      localErrors.push(`${label} (Strict) chứa bảng rỗng hoặc toàn placeholder`);
    }
  }

  const hasVerdict =
    /\*\*(?:Kết luận|Verdict):?\*\*\s*:?\s*`?(PASS|FAIL)`?/i.test(prose) ||
    /\b(PASS|FAIL)\b/.test(prose);
  if (!hasVerdict) {
    localErrors.push(`${label} thiếu kết luận PASS/FAIL`);
  }

  const criteriaMatches =
    prose.match(/^\s*(?:\d+\.|[-*]\s*\*\*|\|[^\n]+\|\s*`?(?:PASS|FAIL)`?)/gim) ?? [];
  const hasRubricHeading = /Rubric|5\s*tiêu\s*chí/i.test(prose);
  if (!hasRubricHeading || criteriaMatches.length < 5) {
    localErrors.push(`${label} thiếu đủ 5 tiêu chí Rubric PASS/FAIL`);
  }

  if (options.strict) {
    const bulletEvidence = prose.split('\n').filter(isEvidenceBulletLine);
    const tableEvidence = extractMeaningfulTables(prose).filter(isEvidenceTableRow);
    const totalEvidence = bulletEvidence.length + tableEvidence.length;
    if (totalEvidence < 3) {
      localErrors.push(`${label} (Strict) cần >= 3 dẫn chứng cụ thể (CR-xx / Cảnh / Mục / file:dòng)`);
    }
  }

  if (localErrors.length > 0) {
    errors.push(...localErrors);
    return { ok: false };
  }

  checks.push(`Critic Rubric OK${options.strict ? ' (strict)' : ''}: ${label}`);
  return { ok: true };
}

function resolveTaskDirSafe(cwd, taskArg, errors) {
  let cwdReal;
  try {
    cwdReal = fs.realpathSync(cwd);
  } catch (err) {
    errors.push(`Không thể xác thực thư mục làm việc hiện tại: ${err?.message ?? String(err)}`);
    return null;
  }

  const directCandidate = path.resolve(cwd, taskArg);
  const tasksCandidate = path.join(cwd, '.agents', 'tasks', taskArg);

  const inspectCandidate = (candidatePath, enforceCwdBoundary) => {
    let lstat;
    try {
      lstat = fs.lstatSync(candidatePath);
    } catch {
      // Missing candidate; fallback checks handle reporting.
      return { status: 'missing' };
    }

    let real;
    try {
      real = fs.realpathSync(candidatePath);
    } catch {
      return { status: 'dangling', path: candidatePath };
    }

    if ((enforceCwdBoundary || isPathInsideRoot(candidatePath, cwd)) && !isPathInsideRoot(real, cwdReal)) {
      return { status: 'escaped', path: candidatePath };
    }

    try {
      const stat = fs.statSync(candidatePath);
      if (!stat.isDirectory()) {
        return { status: 'not-dir', path: candidatePath, isSymlink: lstat.isSymbolicLink() };
      }
      return { status: 'ok', path: candidatePath, realPath: real };
    } catch {
      // Unreadable directory target.
      return { status: 'not-dir', path: candidatePath };
    }
  };

  const r1 = inspectCandidate(directCandidate, false);
  if (r1.status === 'escaped') {
    errors.push(`Từ chối thư mục task symlink trỏ ra ngoài cwd: ${r1.path}`);
    return null;
  }
  if (r1.status === 'dangling') {
    errors.push(`Thư mục task chứa symlink lỗi: ${r1.path}`);
    return null;
  }
  if (r1.status === 'ok') {
    return { taskDir: r1.path, taskDirReal: r1.realPath };
  }

  const r2 = inspectCandidate(tasksCandidate, true);
  if (r2.status === 'escaped') {
    errors.push(`Từ chối thư mục task symlink trỏ ra ngoài cwd: ${r2.path}`);
    return null;
  }
  if (r2.status === 'dangling') {
    errors.push(`Thư mục task chứa symlink lỗi: ${r2.path}`);
    return null;
  }
  if (r2.status === 'ok') {
    return { taskDir: r2.path, taskDirReal: r2.realPath };
  }

  if (r1.status === 'not-dir' || r2.status === 'not-dir') {
    errors.push(`Đường dẫn task không phải thư mục: ${taskArg}`);
    return null;
  }

  errors.push(`Không tìm thấy thư mục task: ${taskArg}`);
  return null;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const errors = [...args.flagErrors];
  const checks = [];

  if (args.roleProvided && (args.roleInvalidValue || !VALID_ROLES.includes(args.role))) {
    errors.push(
      `Role không hợp lệ "${args.role}". Các role hợp lệ: ${VALID_ROLES.join(', ')}`
    );
  }

  if (errors.length === 0 && !args.file && !args.critic && !args.task) {
    errors.push('Cần truyền --file, --critic hoặc --task');
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`[FAIL] ${err}`);
    }
    process.exit(1);
  }

  const evalOptions = {
    strict: args.strict || Boolean(args.role),
    role: args.role,
  };

  if (args.file) {
    checkDeliverableFile(path.resolve(cwd, args.file), errors, checks, evalOptions);
  }

  if (args.critic) {
    checkCriticReport(path.resolve(cwd, args.critic), errors, checks, evalOptions);
  }

  if (args.task && !args.file && !args.critic) {
    const resolvedTask = resolveTaskDirSafe(cwd, args.task, errors);
    if (resolvedTask) {
      const criticFile = path.join(resolvedTask.taskDir, '03-critic-report.md');
      let hasCriticEntry = false;
      try {
        fs.lstatSync(criticFile);
        hasCriticEntry = true;
      } catch {
        // Optional 03-critic-report.md is absent in task directory.
        hasCriticEntry = false;
      }
      if (hasCriticEntry) {
        checkCriticReport(criticFile, errors, checks, {
          ...evalOptions,
          rootDir: resolvedTask.taskDirReal,
        });
      }

      let entries = [];
      try {
        entries = fs.readdirSync(resolvedTask.taskDir);
      } catch (err) {
        errors.push(`Không thể đọc thư mục task ${resolvedTask.taskDir}: ${err?.message ?? String(err)}`);
      }

      const mdFiles = entries.filter((f) => {
        if (!f.endsWith('.md')) return false;
        if (evalOptions.strict) {
          return !SYSTEM_WORKFLOW_FILES.has(f);
        }
        return f !== 'status.md' && f !== '03-critic-report.md';
      });
      for (const f of mdFiles) {
        checkDeliverableFile(path.join(resolvedTask.taskDir, f), errors, checks, {
          ...evalOptions,
          rootDir: resolvedTask.taskDirReal,
        });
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
    const selfPath = fs.realpathSync(fileURLToPath(import.meta.url));
    const entryPath = fs.realpathSync(path.resolve(process.argv[1]));
    return process.platform === 'win32'
      ? selfPath.toLowerCase() === entryPath.toLowerCase()
      : selfPath === entryPath;
  } catch {
    // Fallback to raw path comparison when argv[1] cannot be realpath-resolved (e.g., virtual/missing entry).
    const selfRaw = path.resolve(fileURLToPath(import.meta.url));
    const entryRaw = path.resolve(process.argv[1]);
    return process.platform === 'win32'
      ? selfRaw.toLowerCase() === entryRaw.toLowerCase()
      : selfRaw === entryRaw;
  }
})();

if (isDirectExecution) {
  main();
}
