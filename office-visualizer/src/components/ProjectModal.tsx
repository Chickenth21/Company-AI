import { Check, Copy, FolderPlus, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { ProjectActionResult } from '../hooks/useTasksData';
import type { ProjectConfig } from '../types/office';

interface ProjectModalProps {
  open: boolean;
  projects: ProjectConfig[];
  activeProjectId: string | null;
  onClose: () => void;
  onAddProject: (input: {
    name?: string;
    path: string;
  }) => Promise<ProjectActionResult>;
  onSelectProject: (id: string) => Promise<ProjectActionResult>;
  onRemoveProject: (id: string) => Promise<ProjectActionResult>;
}

export function ProjectModal({
  open,
  projects,
  activeProjectId,
  onClose,
  onAddProject,
  onSelectProject,
  onRemoveProject,
}: ProjectModalProps) {
  const [nameInput, setNameInput] = useState('');
  const [pathInput, setPathInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedProjectId, setCopiedProjectId] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;

    openerRef.current = document.activeElement as HTMLElement | null;
    setErrorMsg(null);
    const focusTimer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (openerRef.current && document.contains(openerRef.current)) {
        openerRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const isBusy = busyAction !== null;

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (isBusy) return;
    const trimmedPath = pathInput.trim();
    if (!trimmedPath) {
      setErrorMsg('Vui lòng nhập đường dẫn thư mục dự án.');
      return;
    }

    setErrorMsg(null);
    setBusyAction('add');
    try {
      const res = await onAddProject({
        name: nameInput.trim() || undefined,
        path: trimmedPath,
      });
      if (!mountedRef.current) return;
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Không thể thêm dự án.');
        return;
      }
      setNameInput('');
      setPathInput('');
      onClose();
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleSelect = async (id: string): Promise<void> => {
    if (isBusy) return;
    setErrorMsg(null);
    setBusyAction(`select:${id}`);
    try {
      const res = await onSelectProject(id);
      if (!res.ok) {
        if (mountedRef.current) setErrorMsg(res.error ?? 'Không thể chuyển dự án.');
        return;
      }
      onClose();
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleRemove = async (id: string): Promise<void> => {
    if (isBusy) return;
    setErrorMsg(null);
    setBusyAction(`remove:${id}`);
    try {
      const res = await onRemoveProject(id);
      if (!res.ok && mountedRef.current) {
        setErrorMsg(res.error ?? 'Không thể xóa dự án.');
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleCopyOnboardCmd = async (
    projId: string,
    cmd: string
  ): Promise<void> => {
    try {
      await navigator.clipboard.writeText(cmd);
      if (!mountedRef.current) return;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      setCopiedProjectId(projId);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        if (mountedRef.current) {
          setCopiedProjectId((prev) => (prev === projId ? null : prev));
        }
      }, 2000);
    } catch {
      // Bỏ qua nếu clipboard không khả dụng
    }
  };

  return (
    <div
      className="project-modal-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="project-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
        data-testid="project-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="project-modal-header">
          <div className="project-modal-title-wrap">
            <FolderPlus size={18} />
            <h2 id="project-modal-title">Quản lý Dự án Theo Dõi</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Đóng cửa sổ quản lý dự án"
          >
            <X size={16} />
          </button>
        </div>

        <form className="project-add-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="project-form-row">
            <label htmlFor="project-name-input">Tên gợi nhớ (tùy chọn)</label>
            <input
              ref={nameInputRef}
              id="project-name-input"
              aria-label="Tên dự án"
              type="text"
              placeholder="Ví dụ: Dự Án Bán Hàng"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
          </div>

          <div className="project-form-row">
            <label htmlFor="project-path-input">
              Đường dẫn thư mục dự án (tuyệt đối)
            </label>
            <input
              id="project-path-input"
              aria-label="Đường dẫn thư mục dự án"
              type="text"
              placeholder="Ví dụ: D:\DuAnB hoặc D:\DuAnB\.agents\tasks"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
            />
          </div>

          {errorMsg && (
            <div
              className="project-modal-error"
              role="alert"
              data-testid="project-modal-error"
            >
              {errorMsg}
            </div>
          )}

          <div className="project-form-actions">
            <button type="submit" className="btn-primary" disabled={isBusy}>
              <FolderPlus size={14} />
              <span>
                {busyAction === 'add' ? 'Đang kiểm tra...' : 'Thêm & Theo dõi'}
              </span>
            </button>
          </div>
        </form>

        <div className="project-list-section">
          <h3>Danh sách dự án đã lưu</h3>
          <ul className="project-list" data-testid="project-list">
            {projects.map((proj) => {
              const isActive = proj.id === activeProjectId;
              const isReady = proj.hasAgentsDir !== false;
              const safeTargetPath = proj.projectPath.replace(/(["`$])/g, '\\$1');
              const onboardCmd = `node .agents/scripts/onboard-project.mjs --target "${safeTargetPath}" --apply`;
              const isCopied = copiedProjectId === proj.id;
              return (
                <li
                  key={proj.id}
                  className={`project-list-item ${isActive ? 'active' : ''}`}
                >
                  <div className="project-item-info">
                    <div className="project-item-title">
                      <strong>{proj.name}</strong>
                      {proj.isDefault && (
                        <span className="project-tag default">Mặc định</span>
                      )}
                      {isActive && (
                        <span className="project-tag active">Đang xem</span>
                      )}
                      <span
                        className={`project-tag ${isReady ? 'ready' : 'uninit'}`}
                        data-testid="project-onboard-status"
                      >
                        {isReady ? 'Sẵn sàng' : 'Chưa khởi tạo .agents/tasks/'}
                      </span>
                    </div>
                    <div className="project-item-path" title={proj.tasksRoot}>
                      {proj.projectPath}
                    </div>
                    <div className="project-onboard-row">
                      <code
                        className="project-onboard-cli"
                        data-testid="project-onboard-cli"
                      >
                        {onboardCmd}
                      </code>
                      <button
                        type="button"
                        className="action-btn project-copy-cmd-btn"
                        data-testid="copy-onboard-cmd-btn"
                        onClick={() => void handleCopyOnboardCmd(proj.id, onboardCmd)}
                        title="Sao chép lệnh khởi tạo .agents/ cho dự án này"
                      >
                        {isCopied ? <Check size={12} /> : <Copy size={12} />}
                        <span>{isCopied ? 'Đã chép' : 'Copy CLI'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="project-item-actions">
                    {!isActive && (
                      <button
                        type="button"
                        className="action-btn"
                        disabled={isBusy}
                        onClick={() => void handleSelect(proj.id)}
                      >
                        Chọn
                      </button>
                    )}
                    {!proj.isDefault && (
                      <button
                        type="button"
                        className="action-btn project-delete-btn"
                        disabled={isBusy}
                        onClick={() => void handleRemove(proj.id)}
                        aria-label={`Xóa dự án ${proj.name}`}
                      >
                        <Trash2 size={13} />
                        <span>Xóa</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="project-safety-note">
            Xóa khỏi danh sách chỉ gỡ liên kết theo dõi, không xóa dữ liệu{' '}
            <code>.agents/tasks/</code> trên đĩa.
          </p>
        </div>
      </div>
    </div>
  );
}
