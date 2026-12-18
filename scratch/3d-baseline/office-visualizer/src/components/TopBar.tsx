import {
  Activity,
  Box,
  FolderPlus,
  Layers,
  PlayCircle,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  ConnectionStatus,
  DataMode,
  ProjectConfig,
  TaskSnapshot,
  ViewMode,
} from '../types/office';

interface TopBarProps {
  dataMode: DataMode;
  onChangeDataMode: (mode: DataMode) => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  liveTasks: TaskSnapshot[];
  selectedTaskSlug: string | null;
  onSelectTaskSlug: (slug: string) => void;
  connectionStatus: ConnectionStatus;
  lastSyncAt: string | null;
  projects?: ProjectConfig[];
  activeProjectId?: string | null;
  onSelectProject?: (id: string) => void;
  onOpenProjectModal?: () => void;
  onOpenOrgDirectory?: () => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return '--:--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString('vi-VN', { hour12: false });
}

export function TopBar({
  dataMode,
  onChangeDataMode,
  viewMode,
  onChangeViewMode,
  liveTasks,
  selectedTaskSlug,
  onSelectTaskSlug,
  connectionStatus,
  lastSyncAt,
  projects = [],
  activeProjectId = null,
  onSelectProject,
  onOpenProjectModal,
  onOpenOrgDirectory,
}: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <div className="brand-title">
          <span className="brand-badge">
            <Box size={15} />
          </span>
          <span>3D Office Visualizer</span>
        </div>

        <div className="segmented-control" role="group" aria-label="Chế độ dữ liệu">
          <button
            type="button"
            className={dataMode === 'live' ? 'active' : ''}
            aria-pressed={dataMode === 'live'}
            onClick={() => onChangeDataMode('live')}
          >
            <Activity size={14} />
            <span>Live Mode</span>
          </button>
          <button
            type="button"
            className={dataMode === 'demo' ? 'active' : ''}
            aria-pressed={dataMode === 'demo'}
            onClick={() => onChangeDataMode('demo')}
          >
            <PlayCircle size={14} />
            <span>Demo Mode</span>
          </button>
        </div>

        {dataMode === 'demo' ? (
          <span className="demo-warning-badge" data-testid="demo-mode-banner">
            CHẾ ĐỘ MÔ PHỎNG
          </span>
        ) : (
          <>
            {onOpenProjectModal && (
              <div className="project-switcher-wrap">
                <label htmlFor="project-select" className="sr-only">
                  Chọn dự án
                </label>
                <select
                  id="project-select"
                  aria-label="Chọn dự án"
                  className="project-select"
                  value={activeProjectId ?? projects[0]?.id ?? 'default'}
                  onChange={(e) => onSelectProject?.(e.target.value)}
                >
                  {projects.length === 0 ? (
                    <option value="default">Dự án mặc định</option>
                  ) : (
                    projects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.name}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  className="project-manage-btn"
                  data-testid="manage-projects-btn"
                  aria-label="Quản lý dự án"
                  title="Thêm hoặc quản lý đường dẫn dự án"
                  onClick={onOpenProjectModal}
                >
                  <FolderPlus size={14} />
                </button>
              </div>
            )}

            <div className="task-selector-wrap">
              <label htmlFor="task-select" className="sr-only">
                Chọn task
              </label>
              <select
                id="task-select"
                className="task-select"
                value={selectedTaskSlug ?? ''}
                disabled={liveTasks.length === 0}
                onChange={(e) => onSelectTaskSlug(e.target.value)}
              >
                {liveTasks.length === 0 ? (
                  <option value="">Chưa có task trong .agents/tasks/</option>
                ) : (
                  liveTasks.map((task) => (
                    <option key={task.slug} value={task.slug}>
                      {task.title} ({task.stage} • {task.loopCount}/3)
                    </option>
                  ))
                )}
              </select>
            </div>
          </>
        )}
      </div>

      <div className="top-bar-right">
        <button
          type="button"
          className="org-directory-btn"
          data-testid="org-directory-btn"
          onClick={() => onOpenOrgDirectory?.()}
          title="Xem danh mục 17 nhân sự thuộc 4 Khối"
        >
          <Users size={14} />
          <span>Đội ngũ (17)</span>
        </button>

        {dataMode === 'live' && (
          <div
            className={`sync-indicator sync-${connectionStatus}`}
            data-testid="sync-indicator"
          >
            {connectionStatus === 'disconnected' ? (
              <>
                <WifiOff size={14} />
                <span>Mất kết nối</span>
              </>
            ) : (
              <>
                <span
                  className={`sync-pulse-dot ${connectionStatus === 'connected' ? 'online' : ''}`}
                  aria-hidden="true"
                />
                <Wifi size={14} />
                <span>
                  {connectionStatus === 'connected'
                    ? `Đang đồng bộ • ${formatSyncTime(lastSyncAt)}`
                    : 'Đang kết nối...'}
                </span>
              </>
            )}
          </div>
        )}

        <div className="segmented-control" role="group" aria-label="Chế độ hiển thị">
          <button
            type="button"
            className={viewMode === '3d' ? 'active' : ''}
            aria-pressed={viewMode === '3d'}
            onClick={() => onChangeViewMode('3d')}
          >
            <Box size={14} />
            <span>3D Office</span>
          </button>
          <button
            type="button"
            className={viewMode === '2d' ? 'active' : ''}
            aria-pressed={viewMode === '2d'}
            onClick={() => onChangeViewMode('2d')}
          >
            <Layers size={14} />
            <span>2D Lite</span>
          </button>
        </div>
      </div>
    </header>
  );
}
