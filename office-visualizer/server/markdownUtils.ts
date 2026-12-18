import path from 'node:path';

export const splitLines = (raw: string): string[] => raw.split(/\r?\n/);

export const stripHtmlComments = (raw: string): string =>
  raw.replace(/<!--[\s\S]*?-->/g, '');

export const cleanFieldValue = (raw: string): string =>
  raw.trim().replace(/^`+|`+$/g, '').trim();

export function extractFieldWithRegex(content: string, regex: RegExp): string | null {
  const match = content.match(regex);
  if (!match?.[1]) return null;
  const value = cleanFieldValue(match[1]);
  return value.length > 0 ? value : null;
}

export function normalizeRoleText(rawRole: string): string {
  const stripped = rawRole.replace(/[`*]/g, '').trim().replace(/:+$/, '').replace(/^\[|\]$/g, '').trim();
  const withoutParen = stripped.replace(/\s*\([^)]*\)/g, '').trim();
  return (withoutParen || stripped).replace(/\s+/g, ' ').trim().toLowerCase();
}

export function trimBlankEdgeLines(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') start += 1;
  while (end > start && lines[end - 1].trim() === '') end -= 1;
  return lines.slice(start, end);
}

export const hasFailToken = (raw: string): boolean => raw.toUpperCase().includes('FAIL');

export const compareDescIso = (a: string, b: string): number => (b > a ? 1 : b < a ? -1 : 0);

export function normalizePathKey(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}
