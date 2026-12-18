#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const VALID_ROLES = Object.freeze(['research', 'marketing', 'pm', 'design', 'video', 'writer']);

export const SYSTEM_WORKFLOW_FILES = new Set([
  'status.md', '00-master-brief.md', '01-brd.md', '01b-debate-log.md', '01c-council-synthesis.md',
  '02-tech-spec.md', '02b-dev-handoff.md', '03-review-report.md', '03-critic-report.md',
  '04-test-report.md', '05-escalation-report.md',
]);

const PLACEHOLDER_CELL_RE = /^(?:tbd|todo|fixme|n\/a|na|none|null|-+|—+|\.{2,}|<[^>\n]+>)$/i;
const AI_SLOP_PHRASES = [
  /trong thế giới hiện đại/i, /trong kỷ nguyên số/i, /tối ưu hóa toàn diện/i, /trải nghiệm tuyệt vời/i,
  /giải pháp đột phá/i, /nâng tầm đẳng cấp/i, /hữu ích cho mọi người/i, /không thể phủ nhận rằng/i,
  /trong bối cảnh ngày nay/i, /hành trình khám phá/i,
];
const ROLE_PATTERNS = [
  ['video', /(?:video|storyboard|shot\s*list|shot-list|timecode|kịch\s*bản\s*video|kich[-_\s]?ban[-_\s]?video)/i],
  ['research', /(?:research|nghiên\s*cứu|nghien[-_\s]?cuu|khảo\s*sát|khao[-_\s]?sat)/i],
  ['marketing', /(?:marketing|gtm|chiến\s*dịch|chien[-_\s]?dich|funnel|growth|tăng\s*trưởng)/i],
  ['pm', /(?:\bprd\b|\bpm\b|product[-_\s]?brief|master[-_\s]?brief|sáng\s*kiến|roadmap)/i],
  ['design', /(?:design|ui\/ux|wireframe|thiết\s*kế|thiet[-_\s]?ke|visual[-_\s]?spec|figma)/i],
  ['writer', /(?:writer|copywriting|copy|article|blog|bài\s*viết|bai[-_\s]?viet|kịch\s*bản|kich[-_\s]?ban|script)/i],
];
const VALID_FILE_EXT_RE =
  /^(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:ts|tsx|js|jsx|mjs|cjs|md|txt|json|yml|yaml|py|go|rs|css|html|csv|tsv|pdf|sql)(?::\d+)?$/i;
const PREFIX_FILE_PATH_RE = /^(?:\.{1,2}|\.agents)\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?::\d+)?$/;
const LINE_SUFFIX_FILE_RE = /^(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*:(\d+)$/;

function parseArgs(argv) {
  const args = {
    task: '', file: '', critic: '', role: '',
    roleProvided: false, roleInvalidValue: false, strict: false, flagErrors: [],
  };
  const valueFlags = new Set(['--task', '--file', '--critic']);
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (valueFlags.has(token)) {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args.flagErrors.push(`Thiếu giá trị hợp lệ cho tham số ${token}`);
      else args[token.slice(2)] = argv[++i];
      continue;
    }
    const eqMatch = token.match(/^--(task|file|critic)=(.*)$/);
    if (eqMatch) {
      const trimmed = eqMatch[2].trim();
      if (!trimmed) args.flagErrors.push(`Thiếu giá trị hợp lệ cho tham số --${eqMatch[1]}`);
      else args[eqMatch[1]] = trimmed;
      continue;
    }
    if (token === '--strict') args.strict = true;
    else if (token === '--role') {
      args.roleProvided = true;
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args.roleInvalidValue = true;
      else args.role = argv[++i].trim().toLowerCase();
    } else if (token.startsWith('--role=')) {
      args.roleProvided = true;
      args.role = token.slice('--role='.length).trim().toLowerCase();
      if (!args.role) args.roleInvalidValue = true;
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
        const [, marker, info = ''] = openMatch;
        if (marker[0] === '`' && info.includes('`')) {
          kept.push(line);
          continue;
        }
        fenceChar = marker[0];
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
  return cell.trim().replace(/^[`*_]+|[`*_]+$/g, '').trim();
}

function isMeaningfulCell(cell) {
  const cleaned = cleanTableCell(cell);
  return Boolean(cleaned) && !PLACEHOLDER_CELL_RE.test(cleaned) && /[\p{L}\p{N}]/u.test(cleaned);
}

function extractTableBlocks(prose) {
  const lines = String(prose ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let current = null;
  const flush = () => {
    if (current?.hasSeparator) blocks.push(current);
    current = null;
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) {
      flush();
      continue;
    }
    if (!current) current = { hasSeparator: false, rows: [] };
    if (/^\|[\s|:-]+\|$/.test(line)) {
      current.hasSeparator = true;
      continue;
    }
    if (current.hasSeparator) {
      const meaningful = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cleanTableCell).filter(isMeaningfulCell);
      if (meaningful.length >= 2) current.rows.push(meaningful);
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

function isExistingRegularFile(filePath) {
  try {
    const cwd = process.cwd();
    const resolved = path.resolve(cwd, filePath);
    if (!isPathInsideRoot(resolved, cwd)) return false;
    const realFile = fs.realpathSync(resolved);
    if (!isPathInsideRoot(realFile, fs.realpathSync(cwd))) return false;
    return fs.statSync(realFile).isFile();
  } catch {
    return false;
  }
}

/**
 * Extract verifiable citations (URLs, repo file paths, or `Nguồn:` with >= 4 real chars).
 */
export function extractRealCitations(prose) {
  const text = String(prose ?? '');
  const citations = [];
  for (const match of text.matchAll(/https?:\/\/[^\s)>\]]+/gi)) citations.push(match[0]);
  for (const match of text.matchAll(/(?:^|[\s(`\[])([^\s)`\],;!?]+)(?=$|[\s)`\],.;:!?])/gm)) {
    const candidate = match[1];
    if (!candidate || /^https?:/i.test(candidate)) continue;
    if (VALID_FILE_EXT_RE.test(candidate) || PREFIX_FILE_PATH_RE.test(candidate)) {
      citations.push(candidate);
      continue;
    }
    const lineMatch = candidate.match(LINE_SUFFIX_FILE_RE);
    if (lineMatch && isExistingRegularFile(candidate.slice(0, candidate.length - lineMatch[1].length - 1))) {
      citations.push(candidate);
    }
  }
  for (const match of text.matchAll(/(?:Nguồn|Source)\s*:\s*([^)\n]+)/gi)) {
    const sourceText = cleanTableCell(match[1]);
    if (!PLACEHOLDER_CELL_RE.test(sourceText) && (sourceText.match(/[\p{L}\p{N}]/gu) ?? []).length >= 4) {
      citations.push(sourceText);
    }
  }
  return citations;
}

function matchRolePattern(text) {
  if (!text) return '';
  return ROLE_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? '';
}

/**
 * Infer deliverable role prioritizing filename first, then H1 heading,
 * matching `video` before `writer`.
 */
export function inferRole(filePath = '', prose = '') {
  const fromFile = matchRolePattern(path.basename(String(filePath || '')).toLowerCase());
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
  return withoutSeparators
    .replace(/https?:\/\/[^\s)>\]]+/gi, ' link ')
    .replace(/[`*_#|>\[\]().,:;!?"'\\/+-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

function checkPlaceholders(prose, label, errors) {
  if (/\b(?:TBD|TODO|FIXME)\b/.test(prose)) errors.push(`${label} còn placeholder TBD/TODO/FIXME`);
  const anglePlaceholders = Array.from(prose.matchAll(/<([^>\n]{2,60})>/g))
    .map((m) => m[1].trim())
    .filter(
      (inner) =>
        !/^(?:https?:\/\/|mailto:|br\s*\/?|hr\s*\/?|\/?(?:details|summary|code|kbd|sup|sub|small|strong|em|a|span)\b)/i.test(inner)
    );
  if (anglePlaceholders.length > 0) errors.push(`${label} còn placeholder chưa điền: <${anglePlaceholders[0]}>`);
}

const ROLE_RULES = {
  research: [
    ({ prose, label }) => {
      const factLines = prose.split('\n').filter((l) => /\[Fact\]/i.test(l));
      return factLines.length >= 2 && factLines.filter((l) => extractRealCitations(l).length > 0).length >= 2
        ? null : `${label} (Research strict) cần >= 2 [Fact] kèm nguồn/citation thật`;
    },
    [/\[Suy luận\]/i, '(Research strict) thiếu nhãn [Suy luận]'],
    ({ prose, tableRows, label }) =>
      /(?:disconfirm|phản\s*chứng|rủi\s*ro|confidence|tier\s*[123])/i.test(prose) || tableRows.length >= 2
        ? null : `${label} (Research strict) thiếu bằng chứng phản chứng / Confidence / Tier hoặc bảng đối chiếu >= 2 hàng`,
    [/(?:khoảng\s*trống|so\s*what|hàm\s*ý|quyết\s*định)/i, '(Research strict) thiếu Khoảng trống dữ liệu hoặc So What / Hàm ý hành động'],
  ],
  marketing: [
    ({ prose, label }) => (/\bKPI\b/i.test(prose) && /\d/.test(prose) ? null : `${label} (Marketing strict) thiếu KPI định lượng kèm số liệu`),
    [/\bCTA\b/i, '(Marketing strict) thiếu CTA rõ ràng'],
    ({ prose, label }) => {
      const count = ['CAC', 'LTV', 'CVR', 'CTR', 'ROAS', 'Payback', 'AARRR'].filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(prose)).length;
      return count >= 2 ? null : `${label} (Marketing strict) cần >= 2 chỉ số phễu/đơn vị (CAC/LTV/CVR/CTR/ROAS/Payback/AARRR)`;
    },
    [/(?:A\/B|giả\s*thuyết|\bMDE\b|\bICE\b|kill|scale|ngưỡng\s*dừng)/i, '(Marketing strict) thiếu giả thuyết thử nghiệm A/B, MDE/ICE hoặc ngưỡng Kill/Scale'],
    ({ tableRows, label }) => (tableRows.length >= 2 ? null : `${label} (Marketing strict) cần bảng Funnel/Kênh >= 2 hàng dữ liệu thực`),
  ],
  pm: [
    [/(?:\bProblem\b|\bJTBD\b|Jobs[- ]To[- ]Be[- ]Done|vấn\s*đề\s*cốt\s*lõi)/i, '(PM strict) thiếu Problem Statement hoặc JTBD'],
    [/(?:\bRICE\b|\bMoSCoW\b|\bP0\b|Cost[- ]of[- ]Delay|Cost\s+of\s+Delay)/i, '(PM strict) thiếu khung ưu tiên RICE / MoSCoW / Cost-of-Delay / P0'],
    [/(?:Out\s+of\s+Scope|Ngoài\s+phạm\s+vi)/i, '(PM strict) thiếu mục Out of Scope / Ngoài phạm vi'],
    ({ prose, label }) =>
      /(?:Baseline|Mục\s*tiêu|Guardrail|North\s*Star)/i.test(prose) && /\d/.test(prose)
        ? null : `${label} (PM strict) thiếu chỉ số Baseline/Mục tiêu/Guardrail/North Star kèm con số`,
  ],
  design: [
    [/(?:Focal\s*Point|Layout|Hierarchy|Phân\s*cấp\s*thị\s*giác|8pt|Grid|Breakpoint)/i, '(Design strict) thiếu đặc tả Layout/Hierarchy/8pt Grid/Breakpoint'],
    [/(?:\bWCAG\b|4\.5:1|Contrast|tương\s*phản)/i, '(Design strict) thiếu kiểm tra độ tương phản WCAG / 4.5:1'],
    ({ prose, label }) => {
      const states = [/\bdefault\b/i, /\bhover\b/i, /\bfocus(?:-visible)?\b/i, /\bactive\b/i, /\bdisabled\b/i, /\bloading\b/i, /\bempty\b/i, /\berror\b/i].filter((re) => re.test(prose));
      const hasAssetSpecs = /Safe-Zone/i.test(prose) && /\b(?:\d+\s*[x×:]\s*\d+|\d+px)\b/i.test(prose);
      return states.length >= 3 || hasAssetSpecs
        ? null : `${label} (Design strict) cần >= 3 trạng thái UI (Default/Hover/Focus/Error...) hoặc Asset Safe-Zone + kích thước`;
    },
  ],
  video: [
    ({ tableRows, label }) => (tableRows.length >= 2 ? null : `${label} (Video strict) cần bảng Shot List >= 2 hàng dữ liệu thực`),
    ({ prose, label }) => ((prose.match(/\b\d{1,2}:\d{2}\b/g) ?? []).length >= 2 ? null : `${label} (Video strict) cần >= 2 mốc thời gian (Timecode mm:ss)`),
    [/(?:\bShot\b|\bECU\b|\bCU\b|\bMS\b|\bWS\b|Góc\s*máy|Cận\s*cảnh|Trung\s*cảnh|Toàn\s*cảnh)/i, '(Video strict) thiếu chỉ dẫn góc máy (Shot/ECU/CU/MS/WS)'],
    [/(?:\bLUFS\b|\bdB\b|\bWPM\b|\bVO\b|\bSFX\b|Pattern\s*Interrupt)/i, '(Video strict) thiếu thông số âm thanh/nhịp (LUFS/dB/WPM/VO/SFX/Pattern Interrupt)'],
    [/(?:Safe-Zone|9:16|16:9)/i, '(Video strict) thiếu ràng buộc Safe-Zone hoặc tỷ lệ khung hình (9:16/16:9)'],
  ],
  writer: [
    [/\bHook\b/i, '(Writer strict) thiếu Hook mở đầu'],
    [/(?:\bCTA\b|Payoff|kêu\s*gọi\s*hành\s*động)/i, '(Writer strict) thiếu CTA hoặc Payoff'],
    ({ prose, label }) =>
      /(?:\bWPM\b|từ\/phút|giây)/i.test(prose) || /(?:^|[^\p{L}\p{N}])\d+\s*từ(?=$|[^\p{L}\p{N}])/iu.test(prose)
        ? null : `${label} (Writer strict) thiếu định lượng nhịp đọc / thời lượng (WPM/giây/từ)`,
    ({ prose, tableRows, label }) => {
      const hookVariants = (prose.match(/biến\s*thể\s*Hook|Hook\s*(?:1|2|3|chính)/gi) ?? []).length;
      const ok = /(?:\bPAS\b|\bAIDA\b|\bBAB\b|StoryBrand|3-Act)/i.test(prose) || hookVariants >= 2 || tableRows.length >= 2;
      return ok ? null : `${label} (Writer strict) thiếu framework (PAS/AIDA/BAB/StoryBrand/3-Act), >= 2 biến thể Hook hoặc bảng triển khai`;
    },
    ({ prose, label }) => {
      const hits = AI_SLOP_PHRASES.filter((re) => re.test(prose));
      return hits.length >= 2 ? `${label} (Writer strict) vi phạm Anti-AI-Slop (${hits.length} cụm sáo rỗng AI)` : null;
    },
  ],
};

function evaluateNonStrictRole(filePath, prose, label, errors) {
  const base = path.basename(filePath).toLowerCase();
  const h1 = prose.match(/^\s*#\s+(.+)$/m)?.[1]?.toLowerCase() ?? '';
  const combinedHint = `${base} ${h1}`;
  if (/(?:research|nghiên\s*cứu)/i.test(combinedHint)) {
    if (!/\[Fact\]/i.test(prose) || !/\[Suy luận\]|Nguồn/i.test(prose)) {
      errors.push(`${label} (Research) thiếu nhãn [Fact] hoặc [Suy luận]/Nguồn`);
    }
  }
  if (/(?:marketing|gtm|chiến\s*dịch)/i.test(combinedHint)) {
    if (!/\bKPI\b/i.test(prose) || !/\bCTA\b/i.test(prose)) errors.push(`${label} (Marketing) thiếu KPI hoặc CTA`);
  }
  if (/(?:video|storyboard|shot\s*list|kịch\s*bản)/i.test(combinedHint)) {
    if (!/\bTimecode\b/i.test(prose) && !/\bShot\b/i.test(prose) && !/^\s*\|.+\|/m.test(prose)) {
      errors.push(`${label} (Video) thiếu Timecode/Shot hoặc bảng cảnh`);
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
    errors.push(`Role không hợp lệ: "${explicitRole}". Các role hợp lệ: ${VALID_ROLES.join(', ')}`);
    return { ok: false, passed: false, role: explicitRole, strict, errors, checks };
  }
  if (!String(raw ?? '').trim()) {
    errors.push(`File rỗng: ${label}`);
    return { ok: false, passed: false, role: explicitRole, strict, errors, checks };
  }

  const prose = stripNonProse(raw);
  if (!/^\s*#{1,6}\s+\S/m.test(prose)) errors.push(`${label} thiếu heading Markdown (#)`);
  checkPlaceholders(prose, label, errors);

  const inferredRole = explicitRole || inferRole(filePath, prose);
  if (!strict) {
    evaluateNonStrictRole(filePath, prose, label, errors);
  } else {
    const wordCount = countMeaningfulProseWords(prose);
    if (wordCount < 60) errors.push(`${label} (Strict) nội dung quá mỏng (${wordCount} từ < 60 từ prose thực chất)`);
    const tableBlocks = extractTableBlocks(prose);
    if (tableBlocks.some((block) => block.rows.length < 1)) {
      errors.push(`${label} (Strict) chứa bảng rỗng hoặc toàn placeholder`);
    }
    const rules = ROLE_RULES[inferredRole];
    if (rules) {
      const tableRows = tableBlocks.flatMap((b) => b.rows);
      const ctx = { prose, tableRows, label };
      for (const rule of rules) {
        const err = Array.isArray(rule) ? (rule[0].test(prose) ? null : `${label} ${rule[1]}`) : rule(ctx);
        if (err) errors.push(err);
      }
    }
  }

  if (errors.length === 0) checks.push(`Deliverable OK${strict ? ' (strict)' : ''}: ${label}`);
  return { ok: errors.length === 0, passed: errors.length === 0, role: inferredRole, strict, errors, checks };
}

function isPathInsideRoot(targetRealPath, rootRealPath) {
  const normTarget = process.platform === 'win32' ? targetRealPath.toLowerCase() : targetRealPath;
  const normRoot = process.platform === 'win32' ? rootRealPath.toLowerCase() : rootRealPath;
  const rel = path.relative(normRoot, normTarget);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function inspectSafeEntry(targetPath, { type, rootDir = '', rootReal = '', enforceBoundary } = {}) {
  let lstat;
  try {
    lstat = fs.lstatSync(targetPath);
  } catch (err) {
    return { status: err?.code === 'ENOENT' ? 'missing' : 'lstat-error', path: targetPath, err };
  }
  let real;
  try {
    real = fs.realpathSync(targetPath);
  } catch (err) {
    return { status: 'dangling', path: targetPath, err };
  }
  const checkRoot = Boolean(rootDir || rootReal) && (enforceBoundary ?? Boolean(rootDir || rootReal));
  if (checkRoot) {
    let resolvedRoot = rootReal;
    if (!resolvedRoot) {
      try {
        resolvedRoot = fs.realpathSync(rootDir);
      } catch (err) {
        return { status: 'root-error', path: targetPath, err };
      }
    }
    if (!isPathInsideRoot(real, resolvedRoot)) return { status: 'escaped', path: targetPath };
  }
  try {
    const stat = fs.statSync(real);
    if (type === 'file' ? !stat.isFile() : !stat.isDirectory()) {
      return { status: 'wrong-type', path: targetPath, isSymlink: lstat.isSymbolicLink() };
    }
    return { status: 'ok', path: targetPath, realPath: real };
  } catch (err) {
    return { status: 'stat-error', path: targetPath, err };
  }
}

function readRegularFileSafe(targetPath, label, errors, rootDir = '', options = {}) {
  const res = inspectSafeEntry(targetPath, {
    type: 'file',
    rootDir,
    rootReal: options.rootReal ?? '',
    enforceBoundary: options.enforceBoundary ?? Boolean(rootDir || options.rootReal),
  });
  if (res.status !== 'ok') {
    const msgMap = {
      missing: `Không tìm thấy ${label}: ${targetPath}`,
      'lstat-error': `Không thể truy cập ${label} (${targetPath}): ${res.err?.message ?? String(res.err)}`,
      dangling: `Symlink lỗi hoặc không thể phân giải ${label} (${targetPath}): ${res.err?.message ?? String(res.err)}`,
      'root-error': `Không thể xác thực thư mục gốc cho symlink (${targetPath}): ${res.err?.message ?? String(res.err)}`,
      escaped: `Từ chối symlink trỏ ra ngoài thư mục cho phép (${label}): ${targetPath}`,
      'stat-error': `Không thể đọc trạng thái ${label} (${targetPath}): ${res.err?.message ?? String(res.err)}`,
      'wrong-type': `Đường dẫn ${label} không phải tệp thường: ${targetPath}`,
    };
    errors.push(msgMap[res.status]);
    return null;
  }
  try {
    return fs.readFileSync(res.realPath, 'utf8');
  } catch (err) {
    errors.push(`Lỗi đọc ${label} (${targetPath}): ${err?.message ?? String(err)}`);
    return null;
  }
}

export function checkDeliverableFile(filePath, errors, checks, options = {}) {
  const raw = readRegularFileSafe(filePath, 'file', errors, options.rootDir ?? '');
  if (raw === null) return { ok: false, errors, checks };
  const result = evaluateDeliverable(raw, { ...options, filePath });
  errors.push(...result.errors);
  checks.push(...result.checks);
  return result;
}

function hasFileLineCitation(text) {
  return extractRealCitations(text).some((c) => !/^https?:/i.test(c) && /:\d+$/.test(c));
}

function isRubricTableRow(cells) {
  if (/\bCR-\d+\b/i.test(cells.join(' '))) return false;
  const first = cells[0] ?? '';
  const hasVerdictCell = cells.some((c) => /^(?:PASS|FAIL)$/i.test(c));
  return hasVerdictCell && (/^\d+\./.test(first) || /^tiêu\s*chí/i.test(first) || !/^(?:Mục|Cảnh|Đoạn)\b/i.test(first));
}

function isEvidenceTableRow(cells) {
  if (isRubricTableRow(cells)) return false;
  const joined = cells.join(' ');
  return /\bCR-\d+\b/i.test(joined) || /^(?:Mục|Cảnh|Đoạn)\b/i.test(cells[0] ?? '') || hasFileLineCitation(joined);
}

function isEvidenceBulletLine(rawLine) {
  const bulletMatch = rawLine.trim().match(/^[-*]\s+(.+)$/);
  if (!bulletMatch) return false;
  const body = bulletMatch[1].trim();
  const cleanBody = body.replace(/^[`*_]+/, '').trim();
  if (/^\d+\./.test(cleanBody) && /:\s*`?(?:PASS|FAIL)`?\s*$/i.test(body)) return false;
  return /^(?:CR-\d+\b|(?:Mục|Cảnh|Đoạn)\b)/i.test(cleanBody) || /\bCR-\d+\b/i.test(body) || hasFileLineCitation(body);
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

  const tableBlocks = options.strict ? extractTableBlocks(prose) : [];
  if (options.strict) {
    checkPlaceholders(prose, label, localErrors);
    if (tableBlocks.some((block) => block.rows.length < 1)) {
      localErrors.push(`${label} (Strict) chứa bảng rỗng hoặc toàn placeholder`);
    }
  }
  const hasVerdict = /\*\*(?:Kết luận|Verdict):?\*\*\s*:?\s*`?(PASS|FAIL)`?/i.test(prose) || /\b(PASS|FAIL)\b/.test(prose);
  if (!hasVerdict) localErrors.push(`${label} thiếu kết luận PASS/FAIL`);

  const criteriaMatches = prose.match(/^\s*(?:\d+\.|[-*]\s*\*\*|\|[^\n]+\|\s*`?(?:PASS|FAIL)`?)/gim) ?? [];
  if (!/Rubric|5\s*tiêu\s*chí/i.test(prose) || criteriaMatches.length < 5) {
    localErrors.push(`${label} thiếu đủ 5 tiêu chí Rubric PASS/FAIL`);
  }
  if (options.strict) {
    const tableRows = tableBlocks.flatMap((b) => b.rows);
    const totalEvidence =
      prose.split('\n').filter(isEvidenceBulletLine).length +
      tableRows.filter(isEvidenceTableRow).length;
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
  const candidates = [
    [path.resolve(cwd, taskArg), false],
    [path.join(cwd, '.agents', 'tasks', taskArg), true],
  ];
  const results = [];
  for (const [candidatePath, enforce] of candidates) {
    const res = inspectSafeEntry(candidatePath, {
      type: 'dir',
      rootReal: cwdReal,
      enforceBoundary: enforce || isPathInsideRoot(candidatePath, cwd),
    });
    results.push(res);
    if (res.status === 'escaped') {
      errors.push(`Từ chối thư mục task symlink trỏ ra ngoài cwd: ${res.path}`);
      return null;
    }
    if (res.status === 'dangling') {
      errors.push(`Thư mục task chứa symlink lỗi: ${res.path}`);
      return null;
    }
    if (res.status === 'ok') return { taskDir: res.path, taskDirReal: res.realPath };
  }
  if (results.some((r) => r.status === 'wrong-type' || r.status === 'stat-error')) {
    errors.push(`Đường dẫn task không phải thư mục: ${taskArg}`);
  } else {
    errors.push(`Không tìm thấy thư mục task: ${taskArg}`);
  }
  return null;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const errors = [...args.flagErrors];
  const checks = [];

  if (args.roleProvided && (args.roleInvalidValue || !VALID_ROLES.includes(args.role))) {
    errors.push(`Role không hợp lệ "${args.role}". Các role hợp lệ: ${VALID_ROLES.join(', ')}`);
  }
  if (errors.length === 0 && !args.file && !args.critic && !args.task) {
    errors.push('Cần truyền --file, --critic hoặc --task');
  }
  if (errors.length > 0) {
    errors.forEach((err) => console.error(`[FAIL] ${err}`));
    process.exit(1);
  }

  const evalOptions = { strict: args.strict || Boolean(args.role), role: args.role };
  if (args.file) checkDeliverableFile(path.resolve(cwd, args.file), errors, checks, evalOptions);
  if (args.critic) checkCriticReport(path.resolve(cwd, args.critic), errors, checks, evalOptions);
  if (args.task && !args.file && !args.critic) {
    const resolvedTask = resolveTaskDirSafe(cwd, args.task, errors);
    if (resolvedTask) {
      const criticFile = path.join(resolvedTask.taskDir, '03-critic-report.md');
      let hasCriticEntry = false;
      try {
        fs.lstatSync(criticFile);
        hasCriticEntry = true;
      } catch (err) {
        if (err?.code !== 'ENOENT') {
          errors.push(`Không thể kiểm tra báo cáo Critic (${criticFile}): ${err?.message ?? String(err)}`);
        }
      }
      if (hasCriticEntry) {
        checkCriticReport(criticFile, errors, checks, { ...evalOptions, rootDir: resolvedTask.taskDirReal });
      }
      let entries = [];
      try {
        entries = fs.readdirSync(resolvedTask.taskDir);
      } catch (err) {
        errors.push(`Không thể đọc thư mục task ${resolvedTask.taskDir}: ${err?.message ?? String(err)}`);
      }
      const mdFiles = entries.filter((f) =>
        f.endsWith('.md') && (evalOptions.strict ? !SYSTEM_WORKFLOW_FILES.has(f) : f !== 'status.md' && f !== '03-critic-report.md')
      );
      for (const f of mdFiles) {
        checkDeliverableFile(path.join(resolvedTask.taskDir, f), errors, checks, {
          ...evalOptions,
          rootDir: resolvedTask.taskDirReal,
        });
      }
    }
  }

  if (errors.length > 0) {
    errors.forEach((err) => console.error(`[FAIL] ${err}`));
    process.exit(1);
  }
  checks.forEach((ok) => console.log(`[PASS] ${ok}`));
  process.exit(0);
}

const isDirectExecution = (() => {
  if (!process.argv[1]) return false;
  const norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  try {
    return norm(fs.realpathSync(fileURLToPath(import.meta.url))) === norm(fs.realpathSync(path.resolve(process.argv[1])));
  } catch {
    return norm(path.resolve(fileURLToPath(import.meta.url))) === norm(path.resolve(process.argv[1]));
  }
})();

if (isDirectExecution) main();
