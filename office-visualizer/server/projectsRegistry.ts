import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import type { ProjectConfig, ProjectsPayload } from '../src/types/office';

export interface ProjectsRegistryOptions {
  defaultTasksRoot: string;
  defaultName?: string;
  registryPath?: string;
  forceDefaultActive?: boolean;
}

interface StoredRegistryFile {
  activeProjectId?: string;
  projects?: ProjectConfig[];
}

export type ResolvePathResult =
  | { ok: true; projectPath: string; tasksRoot: string }
  | { ok: false; error: string };

function isDirectorySafe(dirPath: string): boolean {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export async function resolveProjectPaths(
  rawPath: string
): Promise<ResolvePathResult> {
  const trimmed = rawPath.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng nhập đường dẫn thư mục dự án.' };
  }

  if (!path.isAbsolute(trimmed)) {
    return {
      ok: false,
      error:
        'Đường dẫn dự án phải là đường dẫn tuyệt đối (ví dụ: D:\\DuAnB).',
    };
  }

  const resolved = path.resolve(trimmed);
  try {
    await fsPromises.access(resolved);
    const stat = await fsPromises.stat(resolved);
    if (!stat.isDirectory()) {
      return {
        ok: false,
        error: 'Đường dẫn đã chọn không phải là một thư mục.',
      };
    }
  } catch {
    return {
      ok: false,
      error: `Không tìm thấy thư mục tại "${resolved}".`,
    };
  }

  const tasksSuffix = `${path.sep}.agents${path.sep}tasks`.toLowerCase();
  if (resolved.toLowerCase().endsWith(tasksSuffix)) {
    return {
      ok: true,
      projectPath: path.dirname(path.dirname(resolved)),
      tasksRoot: resolved,
    };
  }

  let hasTemplateInside = false;
  try {
    await fsPromises.access(path.join(resolved, '_template'));
    hasTemplateInside = true;
  } catch {
    hasTemplateInside = false;
  }
  if (path.basename(resolved).toLowerCase() === 'tasks' && hasTemplateInside) {
    const parent = path.dirname(resolved);
    const projectPath =
      path.basename(parent).toLowerCase() === '.agents'
        ? path.dirname(parent)
        : parent;
    return {
      ok: true,
      projectPath,
      tasksRoot: resolved,
    };
  }

  return {
    ok: true,
    projectPath: resolved,
    tasksRoot: path.join(resolved, '.agents', 'tasks'),
  };
}

function normalizePathKey(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function inferProjectRootFromTasksRoot(resolvedTasksRoot: string): string {
  const parent = path.dirname(resolvedTasksRoot);
  if (path.basename(parent).toLowerCase() === '.agents') {
    return path.dirname(parent);
  }
  return resolvedTasksRoot;
}

function makeProjectSlug(name: string, existingIds: Set<string>): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'project';

  let candidate = base;
  let counter = 2;
  while (existingIds.has(candidate) || candidate === 'default') {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export class ProjectsRegistry {
  private readonly defaultProject: ProjectConfig;
  private readonly registryPath?: string;
  private projects: ProjectConfig[];
  private activeProjectId: string;

  constructor(options: ProjectsRegistryOptions) {
    const resolvedTasksRoot = path.resolve(options.defaultTasksRoot);
    const projectPath = inferProjectRootFromTasksRoot(resolvedTasksRoot);
    const defaultName =
      options.defaultName?.trim() || path.basename(projectPath) || 'Mặc định';

    this.defaultProject = {
      id: 'default',
      name: defaultName,
      projectPath,
      tasksRoot: resolvedTasksRoot,
      isDefault: true,
    };
    this.registryPath = options.registryPath;
    this.projects = [this.defaultProject];
    this.activeProjectId = 'default';

    this.loadFromDisk(Boolean(options.forceDefaultActive));
  }

  private loadFromDisk(forceDefaultActive: boolean): void {
    if (!this.registryPath) return;
    try {
      if (!fs.existsSync(this.registryPath)) return;
      const raw = fs.readFileSync(this.registryPath, 'utf8');
      const parsed = JSON.parse(raw) as StoredRegistryFile;
      const customProjects = Array.isArray(parsed.projects)
        ? parsed.projects.filter(
            (item): item is ProjectConfig =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              item.id !== 'default' &&
              typeof item.name === 'string' &&
              typeof item.projectPath === 'string' &&
              typeof item.tasksRoot === 'string'
          )
        : [];

      const seenRoots = new Set<string>([
        normalizePathKey(this.defaultProject.tasksRoot),
      ]);
      const deduped: ProjectConfig[] = [];
      for (const proj of customProjects) {
        const key = normalizePathKey(proj.tasksRoot);
        if (seenRoots.has(key)) continue;
        seenRoots.add(key);
        deduped.push({
          id: proj.id,
          name: proj.name,
          projectPath: path.resolve(proj.projectPath),
          tasksRoot: path.resolve(proj.tasksRoot),
          isDefault: false,
        });
      }

      this.projects = [this.defaultProject, ...deduped];
      if (
        !forceDefaultActive &&
        typeof parsed.activeProjectId === 'string' &&
        this.projects.some((p) => p.id === parsed.activeProjectId)
      ) {
        this.activeProjectId = parsed.activeProjectId;
      }
    } catch {
      // Giữ cấu hình mặc định an toàn nếu file registry lỗi định dạng
      this.projects = [this.defaultProject];
      this.activeProjectId = 'default';
    }
  }

  private saveToDisk(): void {
    if (!this.registryPath) return;
    const data: StoredRegistryFile = {
      activeProjectId: this.activeProjectId,
      projects: this.projects.filter((p) => !p.isDefault),
    };
    const jsonText = JSON.stringify(data, null, 2);
    const tmpPath = `${this.registryPath}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(this.registryPath), { recursive: true });
      fs.writeFileSync(tmpPath, jsonText, 'utf8');
      fs.renameSync(tmpPath, this.registryPath);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.rmSync(tmpPath, { force: true });
        }
        fs.writeFileSync(this.registryPath, jsonText, 'utf8');
      } catch {
        // Không làm gián đoạn server nếu ổ đĩa tạm không ghi được registry
      }
    }
  }

  getPayload(): ProjectsPayload {
    return {
      projects: this.projects.map((p) => ({
        ...p,
        hasAgentsDir: isDirectorySafe(p.tasksRoot),
      })),
      activeProjectId: this.activeProjectId,
    };
  }

  getActiveProject(): ProjectConfig {
    return (
      this.projects.find((p) => p.id === this.activeProjectId) ??
      this.defaultProject
    );
  }

  async addProject(input: {
    name?: string;
    path: string;
  }): Promise<
    | { ok: true; project: ProjectConfig; payload: ProjectsPayload }
    | { ok: false; status: number; error: string }
  > {
    const resolved = await resolveProjectPaths(input.path);
    if (!resolved.ok) {
      return { ok: false, status: 400, error: resolved.error };
    }

    const resolvedKey = normalizePathKey(resolved.tasksRoot);
    const existing = this.projects.find(
      (p) => normalizePathKey(p.tasksRoot) === resolvedKey
    );
    if (existing) {
      this.activeProjectId = existing.id;
      this.saveToDisk();
      return {
        ok: true,
        project: { ...existing },
        payload: this.getPayload(),
      };
    }

    const trimmedName = input.name?.trim();
    const projectName =
      trimmedName && trimmedName.length > 0
        ? trimmedName
        : path.basename(resolved.projectPath) || 'Dự án mới';

    const existingIds = new Set(this.projects.map((p) => p.id));
    const newProject: ProjectConfig = {
      id: makeProjectSlug(projectName, existingIds),
      name: projectName,
      projectPath: resolved.projectPath,
      tasksRoot: resolved.tasksRoot,
      isDefault: false,
    };

    this.projects.push(newProject);
    this.activeProjectId = newProject.id;
    this.saveToDisk();

    return {
      ok: true,
      project: { ...newProject },
      payload: this.getPayload(),
    };
  }

  selectProject(
    id: string
  ):
    | { ok: true; project: ProjectConfig; payload: ProjectsPayload }
    | { ok: false; status: number; error: string } {
    const target = this.projects.find((p) => p.id === id);
    if (!target) {
      return {
        ok: false,
        status: 404,
        error: 'Không tìm thấy dự án trong danh sách.',
      };
    }
    this.activeProjectId = target.id;
    this.saveToDisk();
    return {
      ok: true,
      project: { ...target },
      payload: this.getPayload(),
    };
  }

  removeProject(
    id: string
  ):
    | { ok: true; payload: ProjectsPayload }
    | { ok: false; status: number; error: string } {
    if (id === 'default') {
      return {
        ok: false,
        status: 400,
        error: 'Không thể xóa dự án mặc định.',
      };
    }
    const index = this.projects.findIndex((p) => p.id === id);
    if (index === -1) {
      return {
        ok: false,
        status: 404,
        error: 'Không tìm thấy dự án cần xóa.',
      };
    }

    this.projects.splice(index, 1);
    if (this.activeProjectId === id) {
      this.activeProjectId = 'default';
    }
    this.saveToDisk();
    return {
      ok: true,
      payload: this.getPayload(),
    };
  }
}

export function createProjectsRegistry(
  options: ProjectsRegistryOptions
): ProjectsRegistry {
  return new ProjectsRegistry(options);
}
