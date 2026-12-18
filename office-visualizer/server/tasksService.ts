import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AgentRoleId,
  DocumentKey,
  TaskDocument,
  TaskSnapshot,
  TasksPayload,
} from '../src/types/office';
import { parseDebateMarkdown } from './debateParser';
import { buildActivityEvents, parseStatusMarkdown } from './statusParser';

export const MAX_MARKDOWN_READ_BYTES = 256 * 1024;
const TRUNCATED_SUFFIX =
  '\n\n[...Nội dung vượt 256KB, đã rút gọn để đảm bảo hiệu năng...]';

const DOCUMENT_WHITELIST: ReadonlyArray<{ key: DocumentKey; fileName: string }> = [
  { key: 'status', fileName: 'status.md' },
  { key: 'master_brief', fileName: '00-master-brief.md' },
  { key: 'brd', fileName: '01-brd.md' },
  { key: 'debate_log', fileName: '01b-debate-log.md' },
  { key: 'council_synthesis', fileName: '01c-council-synthesis.md' },
  { key: 'tech_spec', fileName: '02-tech-spec.md' },
  { key: 'dev_handoff', fileName: '02b-dev-handoff.md' },
  { key: 'review_report', fileName: '03-review-report.md' },
  { key: 'test_report', fileName: '04-test-report.md' },
  { key: 'escalation_report', fileName: '05-escalation-report.md' },
];

export const MAX_TASK_CACHE_ENTRIES = 200;

interface CachedTaskEntry {
  signature: string;
  snapshot: TaskSnapshot;
}

const taskSnapshotCache = new Map<string, CachedTaskEntry>();

export function clearTasksServiceCache(): void {
  taskSnapshotCache.clear();
}

export function getTasksServiceCacheSize(): number {
  return taskSnapshotCache.size;
}

function setCacheEntry(taskDir: string, entry: CachedTaskEntry): void {
  taskSnapshotCache.delete(taskDir);
  taskSnapshotCache.set(taskDir, entry);
  while (taskSnapshotCache.size > MAX_TASK_CACHE_ENTRIES) {
    const oldestKey = taskSnapshotCache.keys().next().value;
    if (oldestKey === undefined) break;
    taskSnapshotCache.delete(oldestKey);
  }
}

function pruneDeletedTasksFromCache(
  tasksRoot: string,
  activeTaskDirs?: ReadonlySet<string>
): void {
  const resolvedRoot = path.resolve(tasksRoot);
  for (const key of Array.from(taskSnapshotCache.keys())) {
    if (path.dirname(key) === resolvedRoot && !activeTaskDirs?.has(key)) {
      taskSnapshotCache.delete(key);
    }
  }
}

export function isValidTaskSlug(slug: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(slug) && slug !== '_template';
}

export function resolveSafeTaskDir(tasksRoot: string, slug: string): string | null {
  if (!isValidTaskSlug(slug)) {
    return null;
  }
  const resolvedRoot = path.resolve(tasksRoot);
  const resolvedTarget = path.resolve(resolvedRoot, slug);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (
    rel.length === 0 ||
    rel.startsWith('..') ||
    path.isAbsolute(rel) ||
    rel.includes(path.sep)
  ) {
    return null;
  }
  return resolvedTarget;
}

interface WhitelistedFileStat {
  key: DocumentKey;
  fileName: string;
  filePath: string;
  exists: boolean;
  mtimeMs: number;
  size: number;
}

async function statWhitelistedFile(
  taskDir: string,
  key: DocumentKey,
  fileName: string
): Promise<WhitelistedFileStat> {
  const filePath = path.join(taskDir, fileName);
  try {
    const stat = await fs.lstat(filePath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      return {
        key,
        fileName,
        filePath,
        exists: false,
        mtimeMs: 0,
        size: 0,
      };
    }
    return {
      key,
      fileName,
      filePath,
      exists: true,
      mtimeMs: stat.mtimeMs,
      size: stat.size,
    };
  } catch {
    return {
      key,
      fileName,
      filePath,
      exists: false,
      mtimeMs: 0,
      size: 0,
    };
  }
}

async function readCappedUtf8(filePath: string, size: number): Promise<string> {
  if (size <= MAX_MARKDOWN_READ_BYTES) {
    return fs.readFile(filePath, 'utf8');
  }

  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(MAX_MARKDOWN_READ_BYTES);
    const { bytesRead } = await handle.read(
      buffer,
      0,
      MAX_MARKDOWN_READ_BYTES,
      0
    );
    const sliced = buffer
      .subarray(0, bytesRead)
      .toString('utf8')
      .replace(/\uFFFD+$/g, '');
    return `${sliced}${TRUNCATED_SUFFIX}`;
  } finally {
    await handle.close();
  }
}

async function readDocFromStat(
  fileStat: WhitelistedFileStat
): Promise<TaskDocument> {
  if (!fileStat.exists) {
    return {
      key: fileStat.key,
      fileName: fileStat.fileName,
      exists: false,
      content: '',
      updatedAt: null,
    };
  }
  try {
    const content = await readCappedUtf8(fileStat.filePath, fileStat.size);
    return {
      key: fileStat.key,
      fileName: fileStat.fileName,
      exists: true,
      content,
      updatedAt: new Date(fileStat.mtimeMs).toISOString(),
    };
  } catch {
    return {
      key: fileStat.key,
      fileName: fileStat.fileName,
      exists: false,
      content: '',
      updatedAt: null,
    };
  }
}

export async function loadTaskBySlug(
  tasksRoot: string,
  slug: string
): Promise<TaskSnapshot | null> {
  const taskDir = resolveSafeTaskDir(tasksRoot, slug);
  if (!taskDir) {
    return null;
  }

  let dirStat;
  try {
    dirStat = await fs.lstat(taskDir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      taskSnapshotCache.delete(taskDir);
      return null;
    }
  } catch {
    taskSnapshotCache.delete(taskDir);
    return null;
  }

  const statsArray = await Promise.all(
    DOCUMENT_WHITELIST.map((item) =>
      statWhitelistedFile(taskDir, item.key, item.fileName)
    )
  );

  let latestMs = 0;
  const sigParts: string[] = [];
  for (const s of statsArray) {
    sigParts.push(`${s.key}:${s.exists ? 1 : 0}:${s.mtimeMs}:${s.size}`);
    if (s.exists && s.mtimeMs > latestMs) {
      latestMs = s.mtimeMs;
    }
  }
  const effectiveLatestMs = latestMs > 0 ? latestMs : dirStat.mtimeMs;
  const signature = `${effectiveLatestMs}|${sigParts.join(';')}`;

  const cached = taskSnapshotCache.get(taskDir);
  if (cached && cached.signature === signature) {
    setCacheEntry(taskDir, cached);
    return cached.snapshot;
  }

  const docsArray = await Promise.all(statsArray.map(readDocFromStat));
  const documents = {} as Record<DocumentKey, TaskDocument>;
  const hash = crypto.createHash('sha256');

  for (const doc of docsArray) {
    documents[doc.key] = doc;
    hash.update(`${doc.key}:${doc.exists ? '1' : '0'}:${doc.content}\n`);
  }

  const updatedAt = new Date(effectiveLatestMs).toISOString();
  const statusDoc = documents.status;
  const parsed = parseStatusMarkdown(
    statusDoc.exists ? statusDoc.content : '',
    slug
  );
  if (!statusDoc.exists) {
    parsed.parseWarnings.unshift(
      'Chưa tìm thấy file status.md trong thư mục task.'
    );
  }

  // Phát hiện audit kể cả khi chưa ghi rõ "Review / Audit" trong Luồng
  const inferredAudit =
    parsed.isAudit ||
    (documents.review_report.exists &&
      !documents.dev_handoff.exists &&
      !documents.test_report.exists);
  if (inferredAudit && !parsed.isAudit) {
    parsed.isAudit = true;
    if (parsed.stage === 'DONE') {
      parsed.handoffFrom = 'reviewer';
    } else if (parsed.stage === 'REVIEW') {
      parsed.handoffFrom = 'architect';
    }
  }

  const activities = buildActivityEvents(parsed, documents, updatedAt);
  const debateDoc = documents.debate_log;
  const debateParsed = parseDebateMarkdown(
    debateDoc.exists ? debateDoc.content : ''
  );
  const debateParticipants: AgentRoleId[] =
    debateParsed.participants.length > 0
      ? debateParsed.participants
      : parsed.stage === 'DEBATE'
        ? ['ba', 'architect']
        : [];

  if (
    parsed.flow === 'Full Flow' &&
    (parsed.stage === 'WAIT_GATE_2' ||
      parsed.stage === 'DEV' ||
      parsed.stage === 'REVIEW' ||
      parsed.stage === 'TEST' ||
      parsed.stage === 'DONE' ||
      parsed.stage === 'ESCALATED') &&
    (debateParsed.participants.length < 2 || !debateParsed.resolved)
  ) {
    parsed.parseWarnings.push(
      'Cảnh báo quy trình: Cần >= 2 vai trò trao đổi và [ĐÃ CHỐT] trong 01b-debate-log.md trước khi triển khai.'
    );
  }

  const snapshot: TaskSnapshot = {
    slug,
    title: parsed.title,
    flow: parsed.flow,
    ...(parsed.department ? { department: parsed.department } : {}),
    stage: parsed.stage,
    gate1Approved: parsed.gate1Approved,
    gate2Approved: parsed.gate2Approved,
    loopCount: parsed.loopCount,
    maxLoops: parsed.maxLoops,
    activeRole: parsed.activeRole,
    handoffFrom: parsed.handoffFrom,
    handoffTo: parsed.handoffTo,
    handoffType: parsed.handoffType,
    isReworkActive: parsed.isReworkActive,
    loopLogs: parsed.loopLogs,
    debateMessages: debateParsed.messages,
    debateParticipants,
    debateResolved: debateParsed.resolved,
    documents,
    activities,
    parseWarnings: parsed.parseWarnings,
    updatedAt,
    contentHash: hash.digest('hex'),
  };

  setCacheEntry(taskDir, { signature, snapshot });
  return snapshot;
}

export async function tasksDirectoryExists(tasksRoot: string): Promise<boolean> {
  try {
    const stat = await fs.stat(tasksRoot);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

export async function loadAllTasks(
  tasksRoot: string,
  projectId?: string
): Promise<TasksPayload> {
  const serverTime = new Date().toISOString();
  const basePayload = (tasks: TaskSnapshot[]): TasksPayload =>
    projectId ? { projectId, tasks, serverTime } : { tasks, serverTime };

  const exists = await tasksDirectoryExists(tasksRoot);
  if (!exists) {
    pruneDeletedTasksFromCache(tasksRoot);
    return basePayload([]);
  }

  let entries;
  try {
    entries = await fs.readdir(tasksRoot, { withFileTypes: true });
  } catch {
    pruneDeletedTasksFromCache(tasksRoot);
    return basePayload([]);
  }

  const slugs = entries
    .filter(
      (entry) =>
        !entry.isSymbolicLink() &&
        entry.isDirectory() &&
        isValidTaskSlug(entry.name)
    )
    .map((entry) => entry.name);

  const activeTaskDirs = new Set<string>();
  for (const slug of slugs) {
    const safeDir = resolveSafeTaskDir(tasksRoot, slug);
    if (safeDir) {
      activeTaskDirs.add(safeDir);
    }
  }
  pruneDeletedTasksFromCache(tasksRoot, activeTaskDirs);

  const loaded = await Promise.all(
    slugs.map((slug) => loadTaskBySlug(tasksRoot, slug))
  );

  const tasks = loaded
    .filter((task): task is TaskSnapshot => task !== null)
    .sort((a, b) =>
      b.updatedAt > a.updatedAt ? 1 : b.updatedAt < a.updatedAt ? -1 : 0
    );

  return basePayload(tasks);
}

export function computePayloadHash(payload: TasksPayload): string {
  const hash = crypto.createHash('sha256');
  hash.update(`project:${payload.projectId ?? 'default'};`);
  for (const task of payload.tasks) {
    hash.update(`${task.slug}:${task.contentHash};`);
  }
  return hash.digest('hex');
}
