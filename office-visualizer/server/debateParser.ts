import type { AgentRoleId, DebateMessage } from '../src/types/office';

export interface ParsedDebateResult {
  messages: DebateMessage[];
  participants: AgentRoleId[];
  resolved: boolean;
}

const CONSENSUS_TOKEN_RE = /(?:\*{1,2}|`)?`?\[ĐÃ CHỐT\]`?(?:\*{1,2})?/i;
const CONSENSUS_TOKEN_GLOBAL_RE =
  /(?:\*{1,2}|`)?`?\[ĐÃ CHỐT\]`?(?:\*{1,2})?/gi;
const START_CONSENSUS_RE =
  /^\s*(?:\*{1,2}|`)?`?\[ĐÃ CHỐT\]`?(?:\*{1,2})?\s*/i;
const END_CONSENSUS_RE =
  /\s*(?:\*{1,2}|`)?`?\[ĐÃ CHỐT\]`?(?:\*{1,2})?[.!]?\s*$/i;
const STANDALONE_CONSENSUS_RE =
  /^(\s*)(?:>\s*)?(?:[-*+]\s+|#{1,6}\s+)?(?:\*{1,2}|`)?`?\[ĐÃ CHỐT\]`?(?:\*{1,2})?(?:$|[\s:.,—–-])/i;
const HEADING_CONSENSUS_RE =
  /^\s*#{1,6}\s+.*(?:\*{1,2}|`)?`?\[ĐÃ CHỐT\]`?(?:\*{1,2})?[.!]?\s*$/i;
const ROUND_HEADING_RE = /^##\s*Lượt\s*(\d+)/i;
const HORIZONTAL_RULE_RE = /^\s*(?:---+|===+|\*\*\*+)\s*$/;
const MARKDOWN_HEADING_RE = /^\s*#{1,6}\s+(.+)$/;
const ROLE_LINE_RE =
  /^(\s*)[-*]\s*(?:\*\*([^\n*]+)\*\*|\[([^\]]+)\])\s*(.+)$/i;

function mapRoleLabel(rawRole: string): AgentRoleId | null {
  const normalized = rawRole
    .trim()
    .replace(/:+$/, '')
    .replace(/^\[|\]$/g, '')
    .trim()
    .toLowerCase();
  if (normalized === 'ba' || normalized.includes('business analyst')) {
    return 'ba';
  }
  if (normalized.includes('architect')) {
    return 'architect';
  }
  if (normalized === 'dev' || normalized.includes('developer')) {
    return 'dev';
  }
  if (normalized.includes('reviewer')) {
    return 'reviewer';
  }
  if (normalized.includes('tester') || normalized.includes('qa')) {
    return 'tester';
  }
  if (normalized === 'ceo' || normalized.includes('giám đốc')) {
    return 'ceo';
  }
  return null;
}

function normalizeContinuationIndent(continuationLines: string[]): string[] {
  const nonEmptyIndents = continuationLines
    .filter((line) => line.trim().length > 0)
    .map((line) => line.match(/^(\s*)/)?.[1].length ?? 0);

  if (nonEmptyIndents.length === 0) {
    return continuationLines.map((line) => line.trim());
  }

  const minIndent = Math.min(...nonEmptyIndents);
  if (minIndent <= 2) {
    return continuationLines;
  }

  // Giữ chênh lệch cấp con, đưa khối ngoài cùng về 0 spaces để CommonMark không hiểu nhầm thành code block 4 spaces
  return continuationLines.map((line) =>
    line.trim().length === 0 ? '' : line.slice(minIndent)
  );
}

/**
 * Phân tích nhật ký tranh luận trong 01b-debate-log.md.
 * Hỗ trợ:
 * - Đa dòng + sub-bullet thụt lề thuộc cùng lượt phát biểu
 * - `- **[BA]** \`Đề xuất\`: Nội dung ... [ĐÃ CHỐT]` / `**[ĐÃ CHỐT]**` / `` **`[ĐÃ CHỐT]`** ``
 * - `- **Architect** [ĐÃ CHỐT] \`Chốt\`: Nội dung ...`
 * - Dòng hoặc heading `[ĐÃ CHỐT]` độc lập (`**[ĐÃ CHỐT]**`, `### **[ĐÃ CHỐT]**`)
 * Không tính `[ĐÃ CHỐT]` nếu chỉ được nhắc giữa câu mô tả thường.
 */
export function parseDebateMarkdown(rawContent: string): ParsedDebateResult {
  if (!rawContent || rawContent.trim().length === 0) {
    return { messages: [], participants: [], resolved: false };
  }

  const lines = rawContent.split(/\r?\n/);
  const messages: DebateMessage[] = [];
  const participantSet = new Set<AgentRoleId>();
  let currentRound = 1;
  let resolved = false;
  let roundHasBoundarySinceLastMsg = false;

  interface OpenMessage {
    round: number;
    role: AgentRoleId;
    kind: string;
    roleIndent: number;
    firstLine: string;
    continuationLines: string[];
    isConsensus: boolean;
  }

  let currentMsg: OpenMessage | null = null;

  const flushCurrent = (): void => {
    if (!currentMsg) return;

    const trimmedContinuation = [...currentMsg.continuationLines];
    while (
      trimmedContinuation.length > 0 &&
      trimmedContinuation[trimmedContinuation.length - 1].trim() === ''
    ) {
      trimmedContinuation.pop();
    }
    while (
      trimmedContinuation.length > 0 &&
      trimmedContinuation[0].trim() === ''
    ) {
      trimmedContinuation.shift();
    }

    const normalizedContinuation =
      normalizeContinuationIndent(trimmedContinuation);

    const allLines = [
      ...(currentMsg.firstLine ? [currentMsg.firstLine] : []),
      ...normalizedContinuation,
    ];

    if (allLines.length > 0) {
      const lastIdx = allLines.length - 1;
      if (END_CONSENSUS_RE.test(allLines[lastIdx])) {
        currentMsg.isConsensus = true;
        resolved = true;
        allLines[lastIdx] = allLines[lastIdx]
          .replace(END_CONSENSUS_RE, '')
          .trimEnd();
      }
    }

    const content = allLines.join('\n').trim();
    if (currentMsg.isConsensus) {
      resolved = true;
    }

    participantSet.add(currentMsg.role);
    messages.push({
      id: `debate-${currentMsg.round}-${messages.length + 1}`,
      round: currentMsg.round,
      role: currentMsg.role,
      kind: currentMsg.kind || 'Trao đổi',
      content,
      isConsensus: currentMsg.isConsensus,
    });

    currentMsg = null;
    roundHasBoundarySinceLastMsg = false;
  };

  for (const line of lines) {
    const roundMatch = line.match(ROUND_HEADING_RE);
    if (roundMatch) {
      flushCurrent();
      roundHasBoundarySinceLastMsg = true;
      const parsedRound = Number.parseInt(roundMatch[1], 10);
      if (!Number.isNaN(parsedRound) && parsedRound > 0) {
        currentRound = parsedRound;
      }
      continue;
    }

    if (HORIZONTAL_RULE_RE.test(line)) {
      flushCurrent();
      roundHasBoundarySinceLastMsg = true;
      continue;
    }

    const standaloneMatch = line.match(STANDALONE_CONSENSUS_RE);
    if (
      standaloneMatch &&
      (currentMsg === null || standaloneMatch[1].length <= currentMsg.roleIndent)
    ) {
      resolved = true;
      if (currentMsg) {
        currentMsg.isConsensus = true;
        flushCurrent();
      } else if (!roundHasBoundarySinceLastMsg && messages.length > 0) {
        messages[messages.length - 1].isConsensus = true;
      }
      continue;
    }

    if (HEADING_CONSENSUS_RE.test(line)) {
      resolved = true;
      if (currentMsg) {
        currentMsg.isConsensus = true;
        flushCurrent();
      } else if (!roundHasBoundarySinceLastMsg && messages.length > 0) {
        messages[messages.length - 1].isConsensus = true;
      }
      roundHasBoundarySinceLastMsg = true;
      continue;
    }

    const headingMatch = line.match(MARKDOWN_HEADING_RE);
    if (headingMatch) {
      flushCurrent();
      roundHasBoundarySinceLastMsg = true;
      continue;
    }

    const roleMatch = line.match(ROLE_LINE_RE);
    if (roleMatch) {
      const lineIndent = roleMatch[1].length;
      const rawRole = roleMatch[2] ?? roleMatch[3] ?? '';
      const roleId = mapRoleLabel(rawRole);
      const afterRole = roleMatch[4];
      const colonIdx = afterRole.indexOf(':');
      const hasSeparator = colonIdx !== -1 || rawRole.trim().endsWith(':');

      const shouldStartNewMessage =
        roleId !== null &&
        hasSeparator &&
        (currentMsg === null || lineIndent <= currentMsg.roleIndent);

      if (shouldStartNewMessage && roleId) {
        flushCurrent();

        let metaPart = '';
        let contentPart = '';
        if (colonIdx !== -1) {
          metaPart = afterRole.slice(0, colonIdx);
          contentPart = afterRole.slice(colonIdx + 1).trim();
        } else {
          contentPart = afterRole.trim();
        }

        const metaHasConsensus = CONSENSUS_TOKEN_RE.test(metaPart);
        const cleanMeta = metaPart
          .replace(CONSENSUS_TOKEN_GLOBAL_RE, '')
          .trim();
        const kindMatch = cleanMeta.match(
          /^(?:`([^`]+)`|\(([^)]+)\)|(.+))$/
        );
        const rawKind = (
          kindMatch?.[1] ??
          kindMatch?.[2] ??
          kindMatch?.[3] ??
          ''
        ).trim();

        const startHasConsensus = START_CONSENSUS_RE.test(contentPart);
        const endHasConsensus = END_CONSENSUS_RE.test(contentPart);
        const hasConsensusTag =
          metaHasConsensus || startHasConsensus || endHasConsensus;

        let cleanContent = contentPart;
        if (startHasConsensus) {
          cleanContent = cleanContent.replace(START_CONSENSUS_RE, '').trim();
        }
        if (endHasConsensus) {
          cleanContent = cleanContent.replace(END_CONSENSUS_RE, '').trim();
        }

        currentMsg = {
          round: currentRound,
          role: roleId,
          kind: rawKind || 'Trao đổi',
          roleIndent: lineIndent,
          firstLine: cleanContent,
          continuationLines: [],
          isConsensus: hasConsensusTag,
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

  return {
    messages,
    participants: Array.from(participantSet),
    resolved,
  };
}
