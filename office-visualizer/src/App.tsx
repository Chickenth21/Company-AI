import { PlayCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FloatingCameraDock } from './components/FloatingCameraDock';
import {
  InspectorPanel,
  type InspectorTab,
  type ReplayPhase,
} from './components/InspectorPanel';
import { LiveStatusHud } from './components/LiveStatusHud';
import { LiveToast } from './components/LiveToast';
import { OfficeView2D } from './components/OfficeView2D';
import {
  OfficeViewport3D,
  type CameraCommand,
} from './components/OfficeViewport3D';
import { OrgDirectoryModal } from './components/OrgDirectoryModal';
import { PipelineBar } from './components/PipelineBar';
import { ProjectModal } from './components/ProjectModal';
import { TopBar } from './components/TopBar';
import { useTasksData } from './hooks/useTasksData';
import {
  getCampusZoneForMember,
  type CampusZoneId,
} from './scene/campusLayout';
import {
  ROLE_BY_ID,
  getDefaultDocForRole,
} from './scene/officeLayout';
import type {
  AgentRoleId,
  CameraPresetId,
  DataMode,
  DocumentKey,
  ViewMode,
} from './types/office';

interface AppProps {
  initialViewMode?: ViewMode;
  initialDataMode?: DataMode;
}

export function App({
  initialViewMode = '3d',
  initialDataMode = 'live',
}: AppProps) {
  const tasksData = useTasksData(initialDataMode);

  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);
  const [webglNotice, setWebglNotice] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<AgentRoleId>('ceo');
  const [selectedDocKey, setSelectedDocKey] = useState<DocumentKey>('status');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('docs');
  const [inspectorCollapsed, setInspectorCollapsed] = useState<boolean>(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>(0);
  const [campusZone, setCampusZone] = useState<CampusZoneId | null>('central');
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const cameraSeqRef = useRef<number>(0);
  const [autoFollow, setAutoFollow] = useState<boolean>(true);
  const [projectModalOpen, setProjectModalOpen] = useState<boolean>(false);
  const [orgDirectoryOpen, setOrgDirectoryOpen] = useState<boolean>(false);
  const [projectSwitchError, setProjectSwitchError] = useState<string | null>(
    null
  );

  // State phát lại cuộc họp 3D/2D (nhịp 2.8s/lượt theo thống nhất BA <-> Architect)
  const [replayPhase, setReplayPhase] = useState<ReplayPhase>('idle');
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [replayPaused, setReplayPaused] = useState<boolean>(false);

  const activeTask = tasksData.activeTask;
  const activeTaskRef = useRef(activeTask);
  activeTaskRef.current = activeTask;
  const activeTaskSlug = activeTask?.slug ?? null;
  const debateMessages = useMemo(
    () => activeTask?.debateMessages ?? [],
    [activeTask]
  );

  // Tự reset Replay sạch khi đổi dự án, đổi task, đổi chế độ dữ liệu hoặc đổi 3D/2D
  useEffect(() => {
    setReplayPhase('idle');
    setReplayIndex(0);
    setReplayPaused(false);
  }, [tasksData.activeProjectId, activeTaskSlug, tasksData.dataMode, viewMode]);

  // Máy trạng thái phát lại cuộc họp
  useEffect(() => {
    if (replayPhase === 'idle' || replayPaused) {
      return;
    }

    if (replayPhase === 'entering') {
      const timer = setTimeout(() => {
        if (debateMessages.length > 0) {
          setReplayIndex(0);
          setReplayPhase('speaking');
        } else {
          setReplayPhase('returning');
        }
      }, 2200);
      return () => clearTimeout(timer);
    }

    if (replayPhase === 'speaking') {
      const timer = setTimeout(() => {
        if (replayIndex < debateMessages.length - 1) {
          setReplayIndex((prev) => prev + 1);
        } else {
          setReplayPhase('returning');
        }
      }, 2800);
      return () => clearTimeout(timer);
    }

    if (replayPhase === 'returning') {
      const timer = setTimeout(() => {
        setReplayPhase('idle');
        setReplayIndex(0);
      }, 2200);
      return () => clearTimeout(timer);
    }

    return undefined;
  }, [replayPhase, replayPaused, replayIndex, debateMessages.length]);

  useEffect(() => {
    if (!activeTask) return;
    if (autoFollow) {
      setSelectedRole(activeTask.activeRole);
    }
  }, [activeTask, autoFollow]);

  const meetingRoles = useMemo<AgentRoleId[]>(() => {
    if (!activeTask) return [];
    const participants: AgentRoleId[] =
      activeTask.debateParticipants.length > 0
        ? activeTask.debateParticipants
        : ['ba', 'architect'];

    if (replayPhase === 'entering' || replayPhase === 'speaking') {
      return participants;
    }
    if (replayPhase === 'returning') {
      return [];
    }
    if (activeTask.stage === 'DEBATE') {
      return participants;
    }
    return [];
  }, [activeTask, replayPhase]);

  const activeSpeaker = useMemo<{
    role: AgentRoleId | null;
    text: string | null;
  }>(() => {
    if (replayPhase === 'speaking' && debateMessages[replayIndex]) {
      const msg = debateMessages[replayIndex];
      return { role: msg.role, text: msg.content };
    }
    if (
      replayPhase === 'idle' &&
      activeTask?.stage === 'DEBATE' &&
      debateMessages.length > 0
    ) {
      const latestMsg = debateMessages[debateMessages.length - 1];
      return { role: latestMsg.role, text: latestMsg.content };
    }
    return { role: null, text: null };
  }, [replayPhase, replayIndex, debateMessages, activeTask?.stage]);

  const issueCameraCommand = useCallback(
    (
      cmd:
        | { kind: 'preset'; preset: CameraPresetId }
        | { kind: 'meeting' }
        | { kind: 'zone'; zoneId: CampusZoneId }
        | { kind: 'member'; memberId: string }
    ) => {
      cameraSeqRef.current += 1;
      setCameraCommand({ ...cmd, seq: cameraSeqRef.current });
    },
    []
  );

  const handleSelectRole = useCallback(
    (roleId: AgentRoleId) => {
      setAutoFollow(false);
      setSelectedRole(roleId);
      setSelectedDocKey(getDefaultDocForRole(roleId, activeTaskRef.current));
      setInspectorCollapsed(false);
      const preset = ROLE_BY_ID[roleId]?.presetKey ?? 0;
      setCameraPreset(preset);
      setCampusZone('central');
      issueCameraCommand({ kind: 'preset', preset });
    },
    [issueCameraCommand]
  );

  const handleFocusStep = useCallback(
    (roleId: AgentRoleId, docKey: DocumentKey) => {
      setAutoFollow(false);
      setSelectedRole(roleId);
      setSelectedDocKey(docKey);
      setInspectorTab('docs');
      setInspectorCollapsed(false);
      const preset = ROLE_BY_ID[roleId]?.presetKey ?? 0;
      setCameraPreset(preset);
      setCampusZone('central');
      issueCameraCommand({ kind: 'preset', preset });
    },
    [issueCameraCommand]
  );

  const handleOpenMeetingChat = useCallback(() => {
    setInspectorTab('chat');
    setInspectorCollapsed(false);
    setCampusZone('central');
    issueCameraCommand({ kind: 'meeting' });
  }, [issueCameraCommand]);

  const handleStartReplay = useCallback(() => {
    if (debateMessages.length === 0) return;
    setReplayPaused(false);
    setReplayIndex(0);
    setReplayPhase('entering');
    setCampusZone('central');
    issueCameraCommand({ kind: 'meeting' });
  }, [debateMessages.length, issueCameraCommand]);

  const handleStopReplay = useCallback(() => {
    setReplayPhase('idle');
    setReplayIndex(0);
    setReplayPaused(false);
  }, []);

  const handleSelectCameraPreset = useCallback(
    (preset: CameraPresetId) => {
      if (preset !== 0) {
        setAutoFollow(false);
      }
      setCampusZone('central');
      setCameraPreset(preset);
      issueCameraCommand({ kind: 'preset', preset });
    },
    [issueCameraCommand]
  );

  const handleResetCamera = useCallback(() => {
    setCampusZone('central');
    setCameraPreset(0);
    issueCameraCommand({ kind: 'preset', preset: 0 });
  }, [issueCameraCommand]);

  const handleSelectCampusZone = useCallback(
    (zoneId: CampusZoneId) => {
      if (zoneId !== 'central') {
        setAutoFollow(false);
      } else {
        setCameraPreset(0);
      }
      setCampusZone(zoneId);
      issueCameraCommand({ kind: 'zone', zoneId });
    },
    [issueCameraCommand]
  );

  const handleFocusMember = useCallback(
    (memberId: string, baseRole: AgentRoleId) => {
      setAutoFollow(false);
      setSelectedRole(baseRole);
      setSelectedDocKey(getDefaultDocForRole(baseRole, activeTaskRef.current));
      setInspectorCollapsed(false);
      setCampusZone(getCampusZoneForMember(memberId));
      issueCameraCommand({ kind: 'member', memberId });
    },
    [issueCameraCommand]
  );

  const handleFocusMeetingRoom = useCallback(() => {
    setAutoFollow(false);
    setCampusZone('central');
    issueCameraCommand({ kind: 'meeting' });
  }, [issueCameraCommand]);

  const handleUserCameraControl = useCallback(() => {
    setAutoFollow(false);
    setCampusZone(null);
  }, []);

  const handleWebGLUnavailable = useCallback((reason: string) => {
    setWebglNotice(reason);
    setViewMode('2d');
  }, []);

  const handleSelectProject = useCallback(
    async (id: string) => {
      const result = await tasksData.selectProject(id);
      if (!result.ok) {
        setProjectSwitchError(
          result.error ?? 'Không thể chuyển sang dự án đã chọn.'
        );
      } else {
        setProjectSwitchError(null);
      }
      return result;
    },
    [tasksData]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (projectModalOpen || orgDirectoryOpen) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (/^[0-6]$/.test(event.key)) {
        const preset = Number.parseInt(event.key, 10) as CameraPresetId;
        handleSelectCameraPreset(preset);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleSelectCameraPreset, orgDirectoryOpen, projectModalOpen]);

  const showEmptyLiveState =
    tasksData.dataMode === 'live' && tasksData.liveTasks.length === 0;

  return (
    <div className="app-shell">
      <TopBar
        dataMode={tasksData.dataMode}
        onChangeDataMode={tasksData.setDataMode}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        liveTasks={tasksData.liveTasks}
        selectedTaskSlug={tasksData.selectedTaskSlug}
        onSelectTaskSlug={tasksData.setSelectedTaskSlug}
        connectionStatus={tasksData.connectionStatus}
        lastSyncAt={tasksData.lastSyncAt}
        projects={tasksData.projects}
        activeProjectId={tasksData.activeProjectId}
        onSelectProject={(id) => {
          void handleSelectProject(id);
        }}
        onOpenProjectModal={() => {
          setProjectSwitchError(null);
          setProjectModalOpen(true);
        }}
        onOpenOrgDirectory={() => setOrgDirectoryOpen(true)}
      />

      <OrgDirectoryModal
        open={orgDirectoryOpen}
        task={activeTask}
        onClose={() => setOrgDirectoryOpen(false)}
        onSelectBaseRole={handleSelectRole}
        onFocusMember={handleFocusMember}
      />

      <ProjectModal
        open={projectModalOpen}
        projects={tasksData.projects}
        activeProjectId={tasksData.activeProjectId}
        onClose={() => setProjectModalOpen(false)}
        onAddProject={tasksData.addProject}
        onSelectProject={handleSelectProject}
        onRemoveProject={tasksData.removeProject}
      />

      <main className="workspace-main">
        <div className="stage-area">
          <LiveStatusHud
            task={activeTask}
            dataMode={tasksData.dataMode}
            stageStartedAt={tasksData.stageStartedAt}
            replayPhase={replayPhase}
          />

          <LiveToast
            toast={tasksData.liveToast}
            onDismiss={tasksData.dismissToast}
          />

          {(webglNotice || projectSwitchError) && (
            <div className="floating-notice" role="status">
              <span>{projectSwitchError ?? webglNotice}</span>
              <button
                type="button"
                className="floating-notice-close"
                aria-label="Đóng thông báo"
                onClick={() => {
                  if (projectSwitchError) {
                    setProjectSwitchError(null);
                  } else {
                    setWebglNotice(null);
                  }
                }}
              >
                <X size={13} />
              </button>
            </div>
          )}

          {showEmptyLiveState && (
            <div className="empty-live-banner" data-testid="empty-live-banner">
              <div>
                <strong>Chưa có task nào đang chạy trong `.agents/tasks/`</strong>
                <p>
                  Văn phòng 3D đang ở trạng thái chờ. Bạn có thể giao đề bài từ
                  BA hoặc bật Demo Mode để xem diễn hoạt thử.
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => tasksData.setDataMode('demo')}
              >
                <PlayCircle size={14} />
                <span>Bật Demo Mode</span>
              </button>
            </div>
          )}

          {viewMode === '3d' ? (
            <>
              <OfficeViewport3D
                task={activeTask}
                selectedRole={selectedRole}
                cameraCommand={cameraCommand}
                autoFollow={autoFollow}
                meetingRoles={meetingRoles}
                overrideMeetingRoles={replayPhase !== 'idle'}
                speakerRole={activeSpeaker.role}
                speakerText={activeSpeaker.text}
                onSelectRole={handleSelectRole}
                onSelectMember={handleFocusMember}
                onUserCameraControl={handleUserCameraControl}
                onWebGLUnavailable={handleWebGLUnavailable}
              />
              <FloatingCameraDock
                cameraPreset={cameraPreset}
                onSelectCameraPreset={handleSelectCameraPreset}
                activeZone={campusZone}
                onSelectCampusZone={handleSelectCampusZone}
                autoFollow={autoFollow}
                onToggleAutoFollow={() => setAutoFollow((prev) => !prev)}
                onFocusMeetingRoom={handleFocusMeetingRoom}
                onResetCamera={handleResetCamera}
              />
            </>
          ) : (
            <OfficeView2D
              task={activeTask}
              selectedRole={selectedRole}
              meetingRoles={meetingRoles}
              overrideMeetingRoles={replayPhase !== 'idle'}
              speakerRole={activeSpeaker.role}
              speakerText={activeSpeaker.text}
              onSelectRole={handleSelectRole}
              onSelectMember={handleFocusMember}
            />
          )}
        </div>

        <InspectorPanel
          task={activeTask}
          selectedRole={selectedRole}
          selectedDocKey={selectedDocKey}
          onSelectDocKey={setSelectedDocKey}
          activeTab={inspectorTab}
          onChangeTab={setInspectorTab}
          meetingRoles={meetingRoles}
          replayPhase={replayPhase}
          replayIndex={replayIndex}
          replayPaused={replayPaused}
          onStartReplay={handleStartReplay}
          onToggleReplayPause={() => setReplayPaused((prev) => !prev)}
          onStopReplay={handleStopReplay}
          collapsed={inspectorCollapsed}
          onToggleCollapse={() => setInspectorCollapsed((prev) => !prev)}
        />
      </main>

      <PipelineBar
        task={activeTask}
        dataMode={tasksData.dataMode}
        demoScenarioId={tasksData.demoScenarioId}
        onChangeDemoScenario={tasksData.setDemoScenarioId}
        demoStepIndex={tasksData.demoStepIndex}
        demoTotalSteps={tasksData.demoTotalSteps}
        demoPlaying={tasksData.demoPlaying}
        onToggleDemoPlaying={() =>
          tasksData.setDemoPlaying(!tasksData.demoPlaying)
        }
        onStepDemoNext={tasksData.stepDemoNext}
        onResetDemo={tasksData.resetDemo}
        onFocusStep={handleFocusStep}
        onOpenMeetingChat={handleOpenMeetingChat}
      />
    </div>
  );
}

export default App;
