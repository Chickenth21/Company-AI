import type { AgentRoleId, DebateMessage } from '../src/types/office';

export interface ParsedDebateResult {
  messages: DebateMessage[];
  participants: AgentRoleId[];
  resolved: boolean;
}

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

/**
 * Phân tích nhật ký tranh luận trong 01b-debate-log.md.
 * Hỗ trợ:
 * - `- **[BA]** \`Đề xuất\`: Nội dung ... [ĐÃ CHỐT]`
 * - `- **Architect** [ĐÃ CHỐT] \`Chốt\`: Nội dung ...`
 * - `- **BA:** \`Đề xuất\`: Nội dung`
 * - `- **Architect** \`Xác nhận\`: \`[ĐÃ CHỐT]\` Nội dung`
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

  for (const line of lines) {
    const roundMatch = line.match(/^##\s*Lượt\s*(\d+)/i);
    if (roundMatch) {
      const parsedRound = Number.parseInt(roundMatch[1], 10);
      if (!Number.isNaN(parsedRound) && parsedRound > 0) {
        currentRound = parsedRound;
      }
      continue;
    }

    const rolePrefixMatch = line.match(
      /^\s*[-*]\s*(?:\*\*([^\n*]+)\*\*|\[([^\]]+)\])\s*(.+)$/i
    );
    if (!rolePrefixMatch) continue;

    const rawRole = rolePrefixMatch[1] ?? rolePrefixMatch[2] ?? '';
    const roleId = mapRoleLabel(rawRole);
    if (!roleId) continue;

    const afterRole = rolePrefixMatch[3];
    const colonIdx = afterRole.indexOf(':');
    let metaPart = '';
    let contentPart = '';

    if (colonIdx !== -1) {
      metaPart = afterRole.slice(0, colonIdx);
      contentPart = afterRole.slice(colonIdx + 1).trim();
    } else if (rawRole.trim().endsWith(':')) {
      contentPart = afterRole.trim();
    } else {
      continue;
    }

    const metaHasConsensus = /`?\[ĐÃ CHỐT\]`?/i.test(metaPart);
    const cleanMeta = metaPart.replace(/`?\[ĐÃ CHỐT\]`?/gi, '').trim();
    const kindMatch = cleanMeta.match(
      /^(?:`([^`]+)`|\(([^)]+)\)|(.+))$/
    );
    const rawKind = (
      kindMatch?.[1] ??
      kindMatch?.[2] ??
      kindMatch?.[3] ??
      ''
    ).trim();

    const startConsensusRe = /^\s*`?\[ĐÃ CHỐT\]`?\s*/i;
    const endConsensusRe = /\s*`?\[ĐÃ CHỐT\]`?[.!]?\s*$/i;
    const contentHasEdgeConsensus =
      startConsensusRe.test(contentPart) || endConsensusRe.test(contentPart);

    const hasConsensusTag = metaHasConsensus || contentHasEdgeConsensus;
    let cleanContent = contentPart;
    if (hasConsensusTag) {
      cleanContent = cleanContent
        .replace(startConsensusRe, '')
        .replace(endConsensusRe, '')
        .trim();
      resolved = true;
    }

    participantSet.add(roleId);

    messages.push({
      id: `debate-${currentRound}-${messages.length + 1}`,
      round: currentRound,
      role: roleId,
      kind: rawKind || 'Trao đổi',
      content: cleanContent,
      isConsensus: hasConsensusTag,
    });
  }

  return {
    messages,
    participants: Array.from(participantSet),
    resolved,
  };
}
