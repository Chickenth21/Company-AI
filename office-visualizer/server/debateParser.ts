import type { AgentRoleId, DebateMessage } from '../src/types/office';

export interface ParsedDebateResult {
  messages: DebateMessage[];
  participants: AgentRoleId[];
  resolved: boolean;
}

const BEST_AVAILABLE_CONSENSUS_RE =
  /\[CHỐT TẠM\s*[—–-]\s*BEST AVAILABLE\s*3\/3\]/i;
const CONSENSUS_INNER =
  '(?:\\[ĐÃ CHỐT\\]|\\[CHỐT TẠM\\s*[—–-]\\s*BEST AVAILABLE\\s*3\\/3\\])';
const CONSENSUS_TOKEN_RE = new RegExp(
  `(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?`,
  'i'
);
const CONSENSUS_TOKEN_GLOBAL_RE = new RegExp(
  `(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?`,
  'gi'
);
const START_CONSENSUS_RE = new RegExp(
  `^\\s*(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?\\s*`,
  'i'
);
const END_CONSENSUS_RE = new RegExp(
  `\\s*(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?[.!]?\\s*$`,
  'i'
);
const STANDALONE_CONSENSUS_RE = new RegExp(
  `^(\\s*)(?:>\\s*)?(?:[-*+]\\s+|#{1,6}\\s+)?(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?(?:$|[\\s:.,!—–-])`,
  'i'
);
const HEADING_CONSENSUS_RE = new RegExp(
  `^\\s*#{1,6}\\s+.*(?:\\*{1,2}|\`)?\`?${CONSENSUS_INNER}\`?(?:\\*{1,2})?[.!]?\\s*$`,
  'i'
);
const ROUND_HEADING_RE = /^##\s*Lượt\s*(\d+)/i;
const HORIZONTAL_RULE_RE = /^\s*(?:---+|===+|\*\*\*+)\s*$/;
const MARKDOWN_HEADING_RE = /^\s*#{1,6}\s+(.+)$/;
const ROLE_LINE_RE =
  /^(\s*)[-*]\s*(?:\*\*([^\n*]+)\*\*|\[([^\]]+)\])\s*(.+)$/i;

const CIRCLED_NUM_MAP: Record<string, '1' | '2' | '3'> = {
  '①': '1',
  '②': '2',
  '③': '3',
  '1': '1',
  '2': '2',
  '3': '3',
};

const CIRCLED_SYMBOLS: Record<'1' | '2' | '3', string> = {
  '1': '①',
  '2': '②',
  '3': '③',
};

function detectConsensusType(text: string): 'resolved' | 'best_available' {
  return BEST_AVAILABLE_CONSENSUS_RE.test(text) ? 'best_available' : 'resolved';
}

function mapRoleLabel(
  rawRole: string
): { role: AgentRoleId; speakerLabel?: string } | null {
  const stripped = rawRole
    .replace(/[`*]/g, '')
    .trim()
    .replace(/:+$/, '')
    .replace(/^\[|\]$/g, '')
    .trim();
  const withoutParen = stripped.replace(/\s*\([^)]*\)/g, '').trim();
  const normalized = (withoutParen || stripped)
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (normalized === 'ba' || normalized.includes('business analyst')) {
    return { role: 'ba' };
  }

  const archMatch = normalized.match(/^architect(?:\s*([ab12]))?$/i);
  if (archMatch) {
    const suffix = archMatch[1]?.toLowerCase();
    if (suffix === 'a' || suffix === '1') {
      return { role: 'architect', speakerLabel: 'Architect A' };
    }
    if (suffix === 'b' || suffix === '2') {
      return { role: 'architect', speakerLabel: 'Architect B' };
    }
    return { role: 'architect' };
  }
  if (normalized.includes('architect')) {
    return { role: 'architect' };
  }

  const devMatch = normalized.match(/^(?:dev|developer)(?:\s*([123①②③]))?$/i);
  if (devMatch) {
    const slot = devMatch[1] ? CIRCLED_NUM_MAP[devMatch[1]] : undefined;
    return slot
      ? { role: 'dev', speakerLabel: `Dev ${slot}` }
      : { role: 'dev' };
  }
  if (normalized.includes('developer')) {
    return { role: 'dev' };
  }

  const revMatch = normalized.match(
    /^(?:reviewer|code reviewer|góc)(?:\s*([123①②③]))?$/i
  );
  if (revMatch) {
    const slot = revMatch[1] ? CIRCLED_NUM_MAP[revMatch[1]] : undefined;
    return slot
      ? { role: 'reviewer', speakerLabel: `Reviewer ${CIRCLED_SYMBOLS[slot]}` }
      : { role: 'reviewer' };
  }
  if (normalized.includes('reviewer')) {
    return { role: 'reviewer' };
  }

  if (normalized.includes('tester') || normalized.includes('qa')) {
    return { role: 'tester' };
  }

  // 14 nhãn vai trò mở rộng (4 Khối + Hội đồng) — kiểm tra trước catch-all 'giám đốc'
  if (
    normalized === 'creative director' ||
    normalized === 'giám đốc sáng tạo'
  ) {
    return { role: 'architect', speakerLabel: 'Creative Director' };
  }
  if (
    normalized === 'writer' ||
    normalized === 'biên kịch' ||
    normalized === 'copywriter'
  ) {
    return { role: 'dev', speakerLabel: 'Writer' };
  }
  if (normalized === 'video producer') {
    return { role: 'dev', speakerLabel: 'Video Producer' };
  }
  if (normalized === 'designer' || normalized === 'thiết kế') {
    return { role: 'dev', speakerLabel: 'Designer' };
  }
  if (normalized === 'critic') {
    return { role: 'reviewer', speakerLabel: 'Critic' };
  }
  if (normalized === 'pm' || normalized === 'product manager') {
    return { role: 'ba', speakerLabel: 'PM' };
  }
  if (normalized === 'researcher' || normalized === 'market researcher') {
    return { role: 'ba', speakerLabel: 'Researcher' };
  }
  if (normalized === 'marketer' || normalized === 'growth marketer') {
    return { role: 'dev', speakerLabel: 'Marketer' };
  }
  if (normalized === 'devops' || normalized === 'sre') {
    return { role: 'dev', speakerLabel: 'DevOps' };
  }
  if (normalized === 'docs' || normalized === 'technical writer') {
    return { role: 'dev', speakerLabel: 'Docs' };
  }
  if (normalized === 'góc a') {
    return { role: 'architect', speakerLabel: 'Góc A' };
  }
  if (normalized === 'góc b') {
    return { role: 'architect', speakerLabel: 'Góc B' };
  }
  if (
    normalized === 'risk auditor' ||
    normalized === 'red team' ||
    normalized === 'red-team'
  ) {
    return {
      role: 'reviewer',
      speakerLabel:
        normalized === 'risk auditor' ? 'Risk Auditor' : 'Red-Team',
    };
  }
  if (
    normalized === 'moderator' ||
    normalized === 'coo' ||
    normalized === 'chủ trì'
  ) {
    return {
      role: 'ba',
      speakerLabel:
        normalized === 'coo'
          ? 'COO'
          : normalized.includes('chủ')
            ? 'Chủ trì'
            : 'Moderator',
    };
  }

  if (normalized === 'ceo' || normalized.includes('giám đốc')) {
    return { role: 'ceo' };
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
    speakerLabel?: string;
    kind: string;
    roleIndent: number;
    firstLine: string;
    continuationLines: string[];
    isConsensus: boolean;
    consensusType?: 'resolved' | 'best_available';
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
        currentMsg.consensusType = detectConsensusType(allLines[lastIdx]);
        resolved = true;
        allLines[lastIdx] = allLines[lastIdx]
          .replace(END_CONSENSUS_RE, '')
          .trimEnd();
      }
    }

    const content = allLines.join('\n').trim();
    if (currentMsg.isConsensus) {
      resolved = true;
      currentMsg.consensusType = currentMsg.consensusType ?? 'resolved';
    }

    participantSet.add(currentMsg.role);
    messages.push({
      id: `debate-${currentMsg.round}-${messages.length + 1}`,
      round: currentMsg.round,
      role: currentMsg.role,
      ...(currentMsg.speakerLabel
        ? { speakerLabel: currentMsg.speakerLabel }
        : {}),
      kind: currentMsg.kind || 'Trao đổi',
      content,
      isConsensus: currentMsg.isConsensus,
      ...(currentMsg.isConsensus && currentMsg.consensusType
        ? { consensusType: currentMsg.consensusType }
        : {}),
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
      const cType = detectConsensusType(line);
      resolved = true;
      if (currentMsg) {
        currentMsg.isConsensus = true;
        currentMsg.consensusType = cType;
        flushCurrent();
      } else if (!roundHasBoundarySinceLastMsg && messages.length > 0) {
        messages[messages.length - 1].isConsensus = true;
        messages[messages.length - 1].consensusType = cType;
      }
      continue;
    }

    if (HEADING_CONSENSUS_RE.test(line)) {
      const cType = detectConsensusType(line);
      resolved = true;
      if (currentMsg) {
        currentMsg.isConsensus = true;
        currentMsg.consensusType = cType;
        flushCurrent();
      } else if (!roundHasBoundarySinceLastMsg && messages.length > 0) {
        messages[messages.length - 1].isConsensus = true;
        messages[messages.length - 1].consensusType = cType;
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
      const mappedRole = mapRoleLabel(rawRole);
      const afterRole = roleMatch[4];
      const colonIdx = afterRole.indexOf(':');
      const roleEndsWithColon = rawRole.trim().endsWith(':');
      const hasSeparator = colonIdx !== -1 || roleEndsWithColon;

      const shouldStartNewMessage =
        mappedRole !== null &&
        hasSeparator &&
        (currentMsg === null || lineIndent <= currentMsg.roleIndent);

      if (shouldStartNewMessage && mappedRole) {
        flushCurrent();

        let metaPart = '';
        let contentPart = '';
        let useColonAsKind = colonIdx !== -1;

        if (useColonAsKind) {
          const afterColon = afterRole.slice(colonIdx);
          const candidateMeta = afterRole.slice(0, colonIdx);
          const candidateClean = candidateMeta
            .replace(CONSENSUS_TOKEN_GLOBAL_RE, '')
            .trim();
          const isUrlOrPathColon =
            afterColon.startsWith('://') || /^:[\\/]/.test(afterColon);
          const isHostPortColon =
            /^:\d+(?:[/?#\s.,;)\]]|$)/.test(afterColon) &&
            !/\s/.test(candidateClean) &&
            !candidateClean.startsWith('`') &&
            !candidateClean.startsWith('(');

          if (isUrlOrPathColon || isHostPortColon) {
            useColonAsKind = false;
          } else if (roleEndsWithColon) {
            const isWrappedKind =
              /^`[^`]+`$/.test(candidateClean) ||
              /^\([^)]+\)$/.test(candidateClean);
            const looksLikePlainKind =
              candidateClean.length > 0 &&
              candidateClean.length <= 24 &&
              !/[\\/.]/.test(candidateClean) &&
              candidateClean.split(/\s+/).length <= 3 &&
              !/\b(?:https?|ftp|file)$/i.test(candidateClean);
            useColonAsKind = isWrappedKind || looksLikePlainKind;
          }
        }

        if (useColonAsKind) {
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
        const consensusType = hasConsensusTag
          ? detectConsensusType(`${metaPart} ${contentPart}`)
          : undefined;

        let cleanContent = contentPart;
        if (startHasConsensus) {
          cleanContent = cleanContent.replace(START_CONSENSUS_RE, '').trim();
        }
        if (endHasConsensus) {
          cleanContent = cleanContent.replace(END_CONSENSUS_RE, '').trim();
        }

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

  return {
    messages,
    participants: Array.from(participantSet),
    resolved,
  };
}
