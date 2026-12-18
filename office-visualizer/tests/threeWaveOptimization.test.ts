// @vitest-environment node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDebateMarkdown } from '../server/debateParser';
import { parseStatusMarkdown } from '../server/statusParser';
import { buildDemoTaskSnapshot } from '../src/demo/demoScenarios';
import { createProceduralDioramaPool } from '../src/scene/proceduralDiorama';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const VISUALIZER_ROOT = path.resolve(__dirname, '..');
const SCRATCH_DIR = path.join(REPO_ROOT, 'scratch');
const TASKS_DIR = path.join(REPO_ROOT, '.agents', 'tasks');
const STAGING_SYNC_DIR = path.join(SCRATCH_DIR, 'ai-company-global-sync');

const tempDirs: string[] = [];

function countLines(filePath: string): number {
  const raw = fsSync.readFileSync(filePath, 'utf8');
  if (raw.length === 0) return 0;
  return raw.split(/\r?\n/).length;
}

function sha256(filePath: string): string {
  return crypto.createHash('sha256').update(fsSync.readFileSync(filePath)).digest('hex');
}

function collectTestFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fsSync.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTestFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('3-Wave Optimization Acceptance Criteria (AC-01..AC-06)', () => {
  it('AC-01: xoa sach 6 thu muc rac trong scratch/, giu dung 4 thu muc neo trong .agents/tasks/ va bao toan staging sync', () => {
    const deletedScratchDirs = [
      '3d-baseline',
      '3d-dev-1',
      '3d-dev-2',
      'skills-baseline',
      'skills-dev-1',
      'skills-dev-2',
    ];
    for (const dirName of deletedScratchDirs) {
      expect(
        fsSync.existsSync(path.join(SCRATCH_DIR, dirName)),
        `Con ton tai thu muc rac scratch/${dirName}`
      ).toBe(false);
    }

    const remainingTasks = fsSync
      .readdirSync(TASKS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect(remainingTasks).toEqual(
      [
        '_template',
        '2026-12-18-global-plugin-scripts-and-playbook',
        '2026-12-18-three-wave-optimization',
        '2026-12-18-v2-audit-and-evolution',
      ].sort()
    );

    const pluginJson = JSON.parse(
      fsSync.readFileSync(path.join(STAGING_SYNC_DIR, 'plugin.json'), 'utf8')
    ) as { version?: string };
    expect(pluginJson.version).toBe('2.1.0');
    expect(fsSync.existsSync(path.join(STAGING_SYNC_DIR, 'rules', 'AGENTS.md'))).toBe(true);
    expect(fsSync.existsSync(path.join(STAGING_SYNC_DIR, 'hooks', 'check-task-flag.cjs'))).toBe(true);
    expect(fsSync.existsSync(path.join(STAGING_SYNC_DIR, 'skills', 'role-tester', 'SKILL.md'))).toBe(true);
  });

  it('AC-02: dat tran so dong Wave 1, tach module 3D, giu contract CSS/Diorama/Demo va co sync-global-plugin.mjs', () => {
    const avatarFactoryPath = path.join(VISUALIZER_ROOT, 'src', 'scene', 'avatarFactory.ts');
    const envBuilderPath = path.join(VISUALIZER_ROOT, 'src', 'scene', 'environmentBuilder.ts');
    const enginePath = path.join(VISUALIZER_ROOT, 'src', 'scene', 'OfficeEngine.ts');
    const dioramaPath = path.join(VISUALIZER_ROOT, 'src', 'scene', 'proceduralDiorama.ts');
    const cssPath = path.join(VISUALIZER_ROOT, 'src', 'styles', 'app.css');
    const demoPath = path.join(VISUALIZER_ROOT, 'src', 'demo', 'demoScenarios.ts');

    expect(fsSync.existsSync(avatarFactoryPath)).toBe(true);
    expect(fsSync.existsSync(envBuilderPath)).toBe(true);
    expect(countLines(enginePath)).toBeLessThanOrEqual(850);
    expect(countLines(dioramaPath)).toBeLessThanOrEqual(520);
    expect(countLines(cssPath)).toBeLessThanOrEqual(1300);
    expect(countLines(demoPath)).toBeLessThanOrEqual(420);

    const avatarSrc = fsSync.readFileSync(avatarFactoryPath, 'utf8');
    for (const sym of [
      'AvatarLocation',
      'StationObjects',
      'SubAvatarObjects',
      'CampusStationObjects',
      'SUB_AVATAR_CONFIGS',
      'createCoreStations',
      'createSubAvatars',
      'createCampusStations',
      'animateAvatarPose',
      'applyStationStatusGlow',
    ]) {
      expect(avatarSrc, `avatarFactory.ts thieu export ${sym}`).toContain(sym);
    }

    const envSrc = fsSync.readFileSync(envBuilderPath, 'utf8');
    expect(envSrc).toContain('buildOfficeEnvironmentScene');

    const engineSrc = fsSync.readFileSync(enginePath, 'utf8');
    for (const field of [
      'renderer',
      'controls',
      'raycaster',
      'clock',
      'scene',
      'camera',
      'clickableMeshes',
      'stations',
      'subAvatars',
      'campusStations',
      'dispose()',
    ]) {
      expect(engineSrc, `OfficeEngine.ts thieu ${field}`).toContain(field);
    }

    const pool = createProceduralDioramaPool();
    expect(typeof pool.buildErgonomicChair).toBe('function');
    expect(typeof pool.buildStationDesk).toBe('function');
    expect(typeof pool.buildAvatarMeshes).toBe('function');
    expect(typeof pool.buildServerRack42U).toBe('function');
    expect(typeof pool.buildSoftboxTripod).toBe('function');
    expect(typeof pool.buildEasel).toBe('function');
    expect(typeof pool.buildWallBoard).toBe('function');
    expect(typeof pool.owns).toBe('function');
    expect(() => pool.dispose()).not.toThrow();

    const cssSrc = fsSync.readFileSync(cssPath, 'utf8');
    expect(cssSrc).toContain('.markdown-content');
    expect(cssSrc).toContain('overflow-wrap: anywhere');
    expect(cssSrc).toContain('.markdown-content pre');
    expect(cssSrc).toContain('overflow-x: auto');
    expect(cssSrc).toContain('backdrop-filter');
    expect(cssSrc).toContain('data-department');
    expect(cssSrc).toContain('.station-card-2d.is-active-pulse');

    const demoSnap = buildDemoTaskSnapshot('pass-flow', 0);
    expect(demoSnap.slug).toBeTruthy();
    expect(demoSnap.activities.length).toBeGreaterThan(0);

    const syncScript = path.join(REPO_ROOT, '.agents', 'scripts', 'sync-global-plugin.mjs');
    expect(fsSync.existsSync(syncScript)).toBe(true);
    const syncSrc = fsSync.readFileSync(syncScript, 'utf8');
    const importMatches = syncSrc.matchAll(/(?:from\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g);
    for (const m of importMatches) {
      const spec = m[1] ?? m[2] ?? '';
      if (spec) expect(spec.startsWith('node:')).toBe(true);
    }
    expect(syncSrc).toContain('--sync-staging');
    expect(syncSrc).toContain('--install-global');
    expect(syncSrc).toContain('--verify');

    const verifyRes = spawnSync(process.execPath, [syncScript, '--verify'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      timeout: 10000,
    });
    expect(verifyRes.status).toBe(0);
    expect(verifyRes.stdout).toContain('MISMATCH=0');

    const playbookMain = path.join(REPO_ROOT, '.agents', 'workflows', 'doall-playbook.md');
    const playbookMirror = path.join(STAGING_SYNC_DIR, 'workflows', 'doall-playbook.md');
    expect(sha256(playbookMain)).toBe(sha256(playbookMirror));
    expect(fsSync.readFileSync(playbookMain, 'utf8')).toMatch(/scratch\/.*DONE|DONE.*scratch\//is);
  });

  it('AC-03: dat tran Wave 2 (useTasksData, server/, noncode-gate) & giu 9 exports + contract', async () => {
    const useTasksPath = path.join(VISUALIZER_ROOT, 'src', 'hooks', 'useTasksData.ts');
    const useProjectsApiPath = path.join(VISUALIZER_ROOT, 'src', 'hooks', 'useProjectsApi.ts');
    const toastHelpersPath = path.join(VISUALIZER_ROOT, 'src', 'hooks', 'tasksToastHelpers.ts');
    expect(fsSync.existsSync(useProjectsApiPath)).toBe(true);
    expect(fsSync.existsSync(toastHelpersPath)).toBe(true);
    expect(countLines(useTasksPath)).toBeLessThanOrEqual(520);

    const serverDir = path.join(VISUALIZER_ROOT, 'server');
    expect(fsSync.existsSync(path.join(serverDir, 'markdownUtils.ts'))).toBe(true);
    expect(fsSync.existsSync(path.join(serverDir, 'httpSecurity.ts'))).toBe(true);
    expect(fsSync.existsSync(path.join(serverDir, 'tasksService.ts'))).toBe(true);
    const serverFiles = fsSync
      .readdirSync(serverDir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => path.join(serverDir, f));
    const totalServerLines = serverFiles.reduce((sum, f) => sum + countLines(f), 0);
    expect(totalServerLines).toBeLessThanOrEqual(1800);

    const debateMsgs = parseDebateMarkdown(
      '## Lượt 1\n- **Architect A:** Đề xuất A [ĐÃ CHỐT]\n'
    );
    expect(debateMsgs.messages.length).toBeGreaterThan(0);
    const statusParsed = parseStatusMarkdown(
      '- **Task:** Demo\n- **Slug:** demo\n- **Trạng thái hiện tại:** `DEV`\n',
      'demo'
    );
    expect(statusParsed.stage).toBe('DEV');

    const noncodePath = path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs');
    const noncodeMirror = path.join(STAGING_SYNC_DIR, 'scripts', 'noncode-gate.mjs');
    expect(countLines(noncodePath)).toBeLessThanOrEqual(650);
    expect(sha256(noncodePath)).toBe(sha256(noncodeMirror));
    expect(fsSync.readFileSync(noncodePath, 'utf8')).toContain('ROLE_RULES');

    const mod = (await import(/* @vite-ignore */ noncodePath)) as Record<string, unknown>;
    const expected9Exports = [
      'VALID_ROLES',
      'SYSTEM_WORKFLOW_FILES',
      'stripNonProse',
      'extractMeaningfulTables',
      'extractRealCitations',
      'inferRole',
      'evaluateDeliverable',
      'checkDeliverableFile',
      'checkCriticReport',
    ];
    for (const exp of expected9Exports) {
      expect(mod[exp], `noncode-gate.mjs thieu export ${exp}`).toBeDefined();
    }

    const evaluateDeliverable = mod.evaluateDeliverable as (
      raw: string,
      opts?: { role?: string; strict?: boolean; filePath?: string }
    ) => { ok: boolean; errors: string[] };

    const unknownRoleRes = evaluateDeliverable('Valid content with enough words.', {
      role: 'invalid-role',
      strict: true,
    });
    expect(unknownRoleRes.ok).toBe(false);

    const researcherNoCite = evaluateDeliverable(
      '# Market Report\n\n| Metric | Value |\n| :--- | :--- |\n| TAM | 10M |\n\n' +
        'Summary '.repeat(70),
      { role: 'researcher', strict: true }
    );
    expect(researcherNoCite.ok).toBe(false);
  });

  it('AC-03 (Negative/Boundary): verify-task-gate.mjs loai tru homedir khac hoa/thuong tren win32 va AGENTS.md tai homedir', async () => {
    const verifyGatePath = path.join(REPO_ROOT, '.agents', 'scripts', 'verify-task-gate.mjs');
    const verifyGateMirror = path.join(STAGING_SYNC_DIR, 'scripts', 'verify-task-gate.mjs');
    expect(sha256(verifyGatePath)).toBe(sha256(verifyGateMirror));

    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'vtg-home-'));
    tempDirs.push(tmpRoot);

    const fakeHome = path.join(tmpRoot, 'FakeHomeDir');
    const fakeTaskDir = path.join(fakeHome, '.agents', 'tasks', 'demo-task');
    await fs.mkdir(fakeTaskDir, { recursive: true });
    await fs.writeFile(path.join(fakeHome, 'AGENTS.md'), '# Decoy Home AGENTS\n', 'utf8');
    await fs.writeFile(
      path.join(fakeTaskDir, 'status.md'),
      '- **Task:** Demo\n- **Slug:** demo-task\n- **Trạng thái hiện tại:** `ARCHITECT`\n- **Vòng kiểm định:** `0/3`\n',
      'utf8'
    );
    await fs.writeFile(path.join(fakeTaskDir, '01-brd.md'), '# BRD\n', 'utf8');
    await fs.writeFile(
      path.join(fakeTaskDir, '02-tech-spec.md'),
      '## Allowed Files\n- `README.md`\n\n## Forbidden Files\n- `.env`\n',
      'utf8'
    );

    const cleanCwd = path.join(tmpRoot, 'clean-repo');
    await fs.mkdir(cleanCwd, { recursive: true });
    spawnSync('git', ['init'], { cwd: cleanCwd, encoding: 'utf8', timeout: 5000 });
    await fs.writeFile(path.join(cleanCwd, '.gitignore'), '*\n', 'utf8');

    const toggledHome =
      process.platform === 'win32'
        ? fakeHome.toUpperCase()
        : fakeHome;

    const res = spawnSync(
      process.execPath,
      [verifyGatePath, '--task', fakeTaskDir, '--check-scope'],
      {
        cwd: cleanCwd,
        env: {
          ...process.env,
          USERPROFILE: toggledHome,
          HOME: toggledHome,
        },
        encoding: 'utf8',
        timeout: 10000,
      }
    );
    // Neu findRepoRoot nhan nham fakeHome (khong phai git repo), git status se fail (status != 0).
    // Khi fallback dung ve cleanCwd, verify-task-gate se PASS voi Exit Code 0.
    expect(res.status, `verify-task-gate stdout=${res.stdout} stderr=${res.stderr}`).toBe(0);
  });

  it('AC-04: gop tests/helpers/governanceFixtures.ts & taskFixtures.ts, tong tests <= 7800L, sua act() warning ProjectModal', () => {
    const testsDir = path.join(VISUALIZER_ROOT, 'tests');
    const govFixture = path.join(testsDir, 'helpers', 'governanceFixtures.ts');
    const taskFixture = path.join(testsDir, 'helpers', 'taskFixtures.ts');
    expect(fsSync.existsSync(govFixture)).toBe(true);
    expect(fsSync.existsSync(taskFixture)).toBe(true);

    const allTestFiles = collectTestFiles(testsDir);
    const totalLines = allTestFiles.reduce((sum, f) => sum + countLines(f), 0);
    expect(totalLines).toBeLessThanOrEqual(7800);

    const projectModalSrc = fsSync.readFileSync(
      path.join(VISUALIZER_ROOT, 'src', 'components', 'ProjectModal.tsx'),
      'utf8'
    );
    expect(projectModalSrc).toContain('mountedRef');

    const v3UiTestSrc = fsSync.readFileSync(
      path.join(testsDir, 'v3UiAndVisuals.test.tsx'),
      'utf8'
    );
    expect(v3UiTestSrc).toMatch(/act\s*\(\s*async\s*\(\)\s*=>[\s\S]*copy-onboard-cmd-btn|copy-onboard-cmd-btn[\s\S]*act\s*\(/);
  });

  it('AC-05 & AC-06: bao cao 3-wave-optimization-evaluation.md du bang T0..T3, phan tich phan bien va dat noncode-gate --strict', async () => {
    const evalPath = path.join(REPO_ROOT, '.agents', 'qa', '3-wave-optimization-evaluation.md');
    expect(fsSync.existsSync(evalPath)).toBe(true);
    const content = fsSync.readFileSync(evalPath, 'utf8');
    expect(content).toContain('T0');
    expect(content).toContain('T1');
    expect(content).toContain('T2');
    expect(content).toContain('T3');
    expect(content).toMatch(/Goodhart/i);
    expect(content).toMatch(/Chesterton/i);
    expect(content).toMatch(/v4/i);

    const noncodePath = path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs');
    const mod = (await import(/* @vite-ignore */ noncodePath)) as {
      checkDeliverableFile: (
        filePath: string,
        errors: string[],
        checks: string[],
        options?: { strict?: boolean }
      ) => void;
    };
    const errors: string[] = [];
    const checks: string[] = [];
    mod.checkDeliverableFile(evalPath, errors, checks, { strict: true });
    expect(errors).toEqual([]);
  });
});
