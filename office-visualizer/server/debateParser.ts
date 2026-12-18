import type { AgentRoleId, DebateMessage } from '../src/types/office';
import { normalizeRoleText, splitLines, trimBlankEdgeLines } from './markdownUtils';

export interface ParsedDebateResult {
  messages: DebateMessage[];
  participants: AgentRoleId[];
  resolved: boolean;
}

const BEST_AVAILABLE_CONSENSUS_RE = /\[CHỐT TẠM\s*[—–-]\s*BEST AVAILABLE\s*3\/3\]/i;
const CONSENSUS_INNER = '(?:\\[ĐÃ CHỐT\\]|\\[CHỐT TẠM\\s*[—–-]\\s*BEST AVAILABLE\\s*3\\/3\\])';
const CONSENSUS_WRAP = `(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?`;
const CONSENSUS_TOKEN_RE = new RegExp(CONSENSUS_WRAP, 'i');
const CONSENSUS_TOKEN_GLOBAL_RE = new RegExp(CONSENSUS_WRAP, 'gi');
const START_CONSENSUS_RE = new RegExp(`^\\s*${CONSENSUS_WRAP}\\s*`, 'i');
const END_CONSENSUS_RE = new RegExp(`\\s*${CONSENSUS_WRAP}[.!]?\\s*$`, 'i');
const STANDALONE_CONSENSUS_RE = new RegExp(
  `^(\\s*)(?:>\\s*)?(?:[-*+]\\s+|#{1,6}\\s+)?${CONSENSUS_WRAP}(?:$|[\\s:.,!—–-])`,
  'i'
);
const HEADING_CONSENSUS_RE = new RegExp(`^\\s*#{1,6}\\s+.*${CONSENSUS_WRAP}[.!]?\\s*$`, 'i');
const ROUND_HEADING_RE = /^##\s*Lượt\s*(\d+)/i;
const HORIZONTAL_RULE_RE = /^\s*(?:---+|===+|\*\*\*+)\s*$/;
const MARKDOWN_HEADING_RE = /^\s*#{1,6}\s+(.+)$/;
const ROLE_LINE_RE = /^(\s*)[-*]\s*(?:\*\*([^\n*]+)\*\*|\[([^\]]+)\])\s*(.+)$/i;

const CIRCLED_NUM_MAP: Record<string, '1' | '2' | '3'> = {
  '①': '1', '②': '2', '③': '3', '1': '1', '2': '2', '3': '3',
};
const CIRCLED_SYMBOLS: Record<'1' | '2' | '3', string> = { '1': '①', '2': '②', '3': '③' };

// Bảng tuple ưu tiên 14 vai trò mở rộng (4 Khối + Hội đồng) — kiểm tra trước catch-all 'giám đốc'
const EXPANDED_ROLE_TUPLES: ReadonlyArray<readonly [readonly string[], AgentRoleId, string]> = [
  [['creative director', 'giám đốc sáng tạo'], 'architect', 'Creative Director'],
  [['writer', 'biên kịch', 'copywriter'], 'dev', 'Writer'],
  [['video producer'], 'dev', 'Video Producer'],
  [['designer', 'thiết kế'], 'dev', 'Designer'],
  [['critic'], 'reviewer', 'Critic'],
  [['pm', 'product manager'], 'ba', 'PM'],
  [['researcher', 'market researcher'], 'ba', 'Researcher'],
  [['marketer', 'growth marketer'], 'dev', 'Marketer'],
  [['devops', 'sre'], 'dev', 'DevOps'],
  [['docs', 'technical writer'], 'dev', 'Docs'],
  [['góc a'], 'architect', 'Góc A'],
  [['góc b'], 'architect', 'Góc B'],
  [['risk auditor'], 'reviewer', 'Risk Auditor'],
  [['red team', 'red-team'], 'reviewer', 'Red-Team'],
  [['moderator'], 'ba', 'Moderator'],
  [['coo'], 'ba', 'COO'],
  [['chủ trì'], 'ba', 'Chủ trì'],
];

const detectConsensusType = (text: string): 'resolved' | 'best_available' =>
  BEST_AVAILABLE_CONSENSUS_RE.test(text) ? 'best_available' : 'resolved';

function mapRoleLabel(rawRole: string): { role: AgentRoleId; speakerLabel?: string } | null {
  const n = normalizeRoleText(rawRole);
  if (n === 'ba' || n.includes('business analyst')) return { role: 'ba' };

  const archMatch = n.match(/^architect(?:\s*([ab12]))?$/i);
  if (archMatch) {
    const s = archMatch[1]?.toLowerCase();
    if (s === 'a' || s === '1') return { role: 'architect', speakerLabel: 'Architect A' };
    if (s === 'b' || s === '2') return { role: 'architect', speakerLabel: 'Architect B' };
    return { role: 'architect' };
  }
  if (n.includes('architect')) return { role: 'architect' };

  const devMatch = n.match(/^(?:dev|developer)(?:\s*([123①②③]))?$/i);
  if (devMatch) {
    const slot = devMatch[1] ? CIRCLED_NUM_MAP[devMatch[1]] : undefined;
    return slot ? { role: 'dev', speakerLabel: `Dev ${slot}` } : { role: 'dev' };
  }
  if (n.includes('developer')) return { role: 'dev' };

  const revMatch = n.match(/^(?:reviewer|code reviewer|góc)(?:\s*([123①②③]))?$/i);
  if (revMatch) {
    const slot = revMatch[1] ? CIRCLED_NUM_MAP[revMatch[1]] : undefined;
    return slot ? { role: 'reviewer', speakerLabel: `Reviewer ${CIRCLED_SYMBOLS[slot]}` } : { role: 'reviewer' };
  }
  if (n.includes('reviewer')) return { role: 'reviewer' };
  if (n.includes('tester') || n.includes('qa')) return { role: 'tester' };

  const expanded = EXPANDED_ROLE_TUPLES.find(([aliases]) => aliases.includes(n));
  if (expanded) return { role: expanded[1], speakerLabel: expanded[2] };

  if (n === 'ceo' || n.includes('giám đốc')) return { role: 'ceo' };
  return null;
}

function normalizeContinuationIndent(continuationLines: string[]): string[] {
  const indents = continuationLines
    .filter((l) => l.trim().length > 0)
    .map((l) => l.match(/^(\s*)/)?.[1].length ?? 0);
  if (indents.length === 0) return continuationLines.map((l) => l.trim());
  const minIndent = Math.min(...indents);
  if (minIndent <= 2) return continuationLines;
  // Đưa khối ngoài cùng về 0 spaces để CommonMark không hiểu nhầm thành code block
  return continuationLines.map((l) => (l.trim().length === 0 ? '' : l.slice(minIndent)));
}

/**
 * Phân tích nhật ký tranh luận trong 01b-debate-log.md.
 */
export function parseDebateMarkdown(rawContent: string): ParsedDebateResult {
  if (!rawContent || rawContent.trim().length === 0) {
    return { messages: [], participants: [], resolved: false };
  }

  const messages: DebateMessage[] = [];
  const participantSet = new Set<AgentRoleId>();
  let currentRound = 1;
  let resolved = false;
  let roundHasBoundarySinceLastMsg = false;

  interface OpenMessage {
    round: number;
    role: AgentRoleId;
    speakerLabel?: string;
    kind: string;
    roleIndent: number;
    firstLine: string;
    continuationLines: string[];
    isConsensus: boolean;
    consensusType?: 'resolved' | 'best_available';
  }
  let currentMsg: OpenMessage | null = null;

  const markConsensus = (cType: 'resolved' | 'best_available'): void => {
    resolved = true;
    if (currentMsg) {
      currentMsg.isConsensus = true;
      currentMsg.consensusType = cType;
      flushCurrent();
    } else if (!roundHasBoundarySinceLastMsg && messages.length > 0) {
      messages[messages.length - 1].isConsensus = true;
      messages[messages.length - 1].consensusType = cType;
    }
  };

  const flushCurrent = (): void => {
    if (!currentMsg) return;
    const allLines = [
      ...(currentMsg.firstLine ? [currentMsg.firstLine] : []),
      ...normalizeContinuationIndent(trimBlankEdgeLines(currentMsg.continuationLines)),
    ];
    if (allLines.length > 0) {
      const lastIdx = allLines.length - 1;
      if (END_CONSENSUS_RE.test(allLines[lastIdx])) {
        currentMsg.isConsensus = true;
        currentMsg.consensusType = detectConsensusType(allLines[lastIdx]);
        resolved = true;
        allLines[lastIdx] = allLines[lastIdx].replace(END_CONSENSUS_RE, '').trimEnd();
      }
    }
    if (currentMsg.isConsensus) {
      resolved = true;
      currentMsg.consensusType = currentMsg.consensusType ?? 'resolved';
    }
    participantSet.add(currentMsg.role);
    messages.push({
      id: `debate-${currentMsg.round}-${messages.length + 1}`,
      round: currentMsg.round,
      role: currentMsg.role,
      ...(currentMsg.speakerLabel ? { speakerLabel: currentMsg.speakerLabel } : {}),
      kind: currentMsg.kind || 'Trao đổi',
      content: allLines.join('\n').trim(),
      isConsensus: currentMsg.isConsensus,
      ...(currentMsg.isConsensus && currentMsg.consensusType
        ? { consensusType: currentMsg.consensusType }
        : {}),
    });
    currentMsg = null;
    roundHasBoundarySinceLastMsg = false;
  };

  for (const line of splitLines(rawContent)) {
    const roundMatch = line.match(ROUND_HEADING_RE);
    if (roundMatch) {
      flushCurrent();
      roundHasBoundarySinceLastMsg = true;
      const parsedRound = Number.parseInt(roundMatch[1], 10);
      if (!Number.isNaN(parsedRound) && parsedRound > 0) currentRound = parsedRound;
      continue;
    }
    if (HORIZONTAL_RULE_RE.test(line)) {
      flushCurrent();
      roundHasBoundarySinceLastMsg = true;
      continue;
    }
    const standaloneMatch = line.match(STANDALONE_CONSENSUS_RE);
    if (standaloneMatch && (currentMsg === null || standaloneMatch[1].length <= currentMsg.roleIndent)) {
      markConsensus(detectConsensusType(line));
      continue;
    }
    if (HEADING_CONSENSUS_RE.test(line)) {
      markConsensus(detectConsensusType(line));
      roundHasBoundarySinceLastMsg = true;
      continue;
    }
    if (MARKDOWN_HEADING_RE.test(line)) {
      flushCurrent();
      roundHasBoundarySinceLastMsg = true;
      continue;
    }

    const roleMatch = line.match(ROLE_LINE_RE);
    if (roleMatch) {
      const lineIndent = roleMatch[1].length;
      const rawRole = roleMatch[2] ?? roleMatch[3] ?? '';
      const mappedRole = mapRoleLabel(rawRole);
      const afterRole = roleMatch[4];
      const colonIdx = afterRole.indexOf(':');
      const roleEndsWithColon = rawRole.trim().endsWith(':');

      if (mappedRole && (colonIdx !== -1 || roleEndsWithColon) && (currentMsg === null || lineIndent <= currentMsg.roleIndent)) {
        flushCurrent();
        let useColonAsKind = colonIdx !== -1;
        if (useColonAsKind) {
          const afterColon = afterRole.slice(colonIdx);
          const candidateClean = afterRole.slice(0, colonIdx).replace(CONSENSUS_TOKEN_GLOBAL_RE, '').trim();
          const isUrlOrPath = afterColon.startsWith('://') || /^:[\\/]/.test(afterColon);
          const isHostPort =
            /^:\d+(?:[/?#\s.,;)\]]|$)/.test(afterColon) &&
            !/\s/.test(candidateClean) &&
            !candidateClean.startsWith('`') &&
            !candidateClean.startsWith('(');
          if (isUrlOrPath || isHostPort) {
            useColonAsKind = false;
          } else if (roleEndsWithColon) {
            const isWrapped = /^`[^`]+`$/.test(candidateClean) || /^\([^)]+\)$/.test(candidateClean);
            const looksPlain =
              candidateClean.length > 0 &&
              candidateClean.length <= 24 &&
              !/[\\/.]/.test(candidateClean) &&
              candidateClean.split(/\s+/).length <= 3 &&
              !/\b(?:https?|ftp|file)$/i.test(candidateClean);
            useColonAsKind = isWrapped || looksPlain;
          }
        }

        const metaPart = useColonAsKind ? afterRole.slice(0, colonIdx) : '';
        const contentPart = (useColonAsKind ? afterRole.slice(colonIdx + 1) : afterRole).trim();
        const metaHasConsensus = CONSENSUS_TOKEN_RE.test(metaPart);
        const cleanMeta = metaPart.replace(CONSENSUS_TOKEN_GLOBAL_RE, '').trim();
        const kindMatch = cleanMeta.match(/^(?:`([^`]+)`|\(([^)]+)\)|(.+))$/);
        const rawKind = (kindMatch?.[1] ?? kindMatch?.[2] ?? kindMatch?.[3] ?? '').trim();

        const startHas = START_CONSENSUS_RE.test(contentPart);
        const endHas = END_CONSENSUS_RE.test(contentPart);
        const hasConsensusTag = metaHasConsensus || startHas || endHas;
        const consensusType = hasConsensusTag ? detectConsensusType(`${metaPart} ${contentPart}`) : undefined;
        let cleanContent = contentPart;
        if (startHas) cleanContent = cleanContent.replace(START_CONSENSUS_RE, '').trim();
        if (endHas) cleanContent = cleanContent.replace(END_CONSENSUS_RE, '').trim();

        currentMsg = {
          round: currentRound,
          role: mappedRole.role,
          speakerLabel: mappedRole.speakerLabel,
          kind: rawKind || 'Trao đổi',
          roleIndent: lineIndent,
          firstLine: cleanContent,
          continuationLines: [],
          isConsensus: hasConsensusTag,
          ...(consensusType ? { consensusType } : {}),
        };
        continue;
      }
    }

    if (currentMsg) {
      if (line.trim() === '' || /^\s+\S/.test(line)) {
        currentMsg.continuationLines.push(line);
      } else {
        flushCurrent();
      }
    }
  }

  flushCurrent();
  return { messages, participants: Array.from(participantSet), resolved };
}
