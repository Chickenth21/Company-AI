import { memo, useEffect, useRef } from 'react';
import type {
  AgentRoleId,
  CameraPresetId,
  TaskSnapshot,
} from '../types/office';
import { OfficeEngine } from '../scene/OfficeEngine';
import type { CampusZoneId } from '../scene/campusLayout';

export type CameraCommand =
  | { seq: number; kind: 'preset'; preset: CameraPresetId }
  | { seq: number; kind: 'meeting' }
  | { seq: number; kind: 'zone'; zoneId: CampusZoneId }
  | { seq: number; kind: 'member'; memberId: string };

interface OfficeViewport3DProps {
  task: TaskSnapshot | null;
  selectedRole: AgentRoleId;
  cameraCommand?: CameraCommand | null;
  cameraPreset?: CameraPresetId;
  cameraPresetTrigger?: number;
  focusMeetingTrigger?: number;
  campusZone?: CampusZoneId | null;
  campusZoneTrigger?: number;
  focusMemberId?: string | null;
  focusMemberTrigger?: number;
  autoFollow: boolean;
  meetingRoles: AgentRoleId[];
  overrideMeetingRoles?: boolean;
  speakerRole: AgentRoleId | null;
  speakerText: string | null;
  onSelectRole: (roleId: AgentRoleId) => void;
  onSelectMember?: (memberId: string, baseRole: AgentRoleId) => void;
  onUserCameraControl: () => void;
  onWebGLUnavailable: (reason: string) => void;
}

export const OfficeViewport3D = memo(function OfficeViewport3D({
  task,
  selectedRole,
  cameraCommand,
  cameraPreset = 0,
  cameraPresetTrigger = 0,
  focusMeetingTrigger = 0,
  campusZone = null,
  campusZoneTrigger = 0,
  focusMemberId = null,
  focusMemberTrigger = 0,
  autoFollow,
  meetingRoles,
  overrideMeetingRoles = false,
  speakerRole,
  speakerText,
  onSelectRole,
  onSelectMember,
  onUserCameraControl,
  onWebGLUnavailable,
}: OfficeViewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OfficeEngine | null>(null);
  const lastCommandSeqRef = useRef<number | null>(null);
  const callbacksRef = useRef({
    onSelectRole,
    onSelectMember,
    onUserCameraControl,
    onWebGLUnavailable,
  });

  callbacksRef.current = {
    onSelectRole,
    onSelectMember,
    onUserCameraControl,
    onWebGLUnavailable,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let engine: OfficeEngine | null = null;
    const handleContextLost = (event: Event): void => {
      event.preventDefault();
      callbacksRef.current.onWebGLUnavailable(
        'WebGL context bị gián đoạn — đã tự động chuyển sang chế độ 2D Lite.'
      );
    };

    try {
      engine = new OfficeEngine({
        container,
        onSelectRole: (roleId) => callbacksRef.current.onSelectRole(roleId),
        onSelectMember: (memberId, baseRole) =>
          callbacksRef.current.onSelectMember
            ? callbacksRef.current.onSelectMember(memberId, baseRole)
            : callbacksRef.current.onSelectRole(baseRole),
        onUserCameraControl: () =>
          callbacksRef.current.onUserCameraControl(),
      });
      engineRef.current = engine;
      const canvas = container.querySelector('canvas');
      canvas?.addEventListener('webglcontextlost', handleContextLost);

      return () => {
        canvas?.removeEventListener('webglcontextlost', handleContextLost);
        engine?.dispose();
        engineRef.current = null;
        lastCommandSeqRef.current = null;
      };
    } catch {
      callbacksRef.current.onWebGLUnavailable(
        'Trình duyệt không hỗ trợ WebGL — đã tự động chuyển sang chế độ 2D Lite.'
      );
      return undefined;
    }
  }, []);

  useEffect(() => {
    engineRef.current?.updateSceneState({
      snapshot: task,
      selectedRole,
      autoFollow,
      meetingRoles,
      overrideMeetingRoles,
      speakerRole,
      speakerText,
    });
  }, [
    task,
    selectedRole,
    autoFollow,
    meetingRoles,
    overrideMeetingRoles,
    speakerRole,
    speakerText,
  ]);

  useEffect(() => {
    if (!cameraCommand) return;
    const engine = engineRef.current;
    if (!engine) return;
    if (lastCommandSeqRef.current === cameraCommand.seq) return;
    lastCommandSeqRef.current = cameraCommand.seq;

    switch (cameraCommand.kind) {
      case 'preset':
        engine.focusPreset(cameraCommand.preset);
        break;
      case 'meeting':
        engine.focusMeetingRoom();
        break;
      case 'zone':
        engine.focusCampusZone?.(cameraCommand.zoneId);
        break;
      case 'member':
        engine.focusMember?.(cameraCommand.memberId);
        break;
    }
  }, [cameraCommand]);

  useEffect(() => {
    if (cameraCommand !== undefined) return;
    engineRef.current?.focusPreset(cameraPreset);
  }, [cameraCommand, cameraPreset, cameraPresetTrigger]);

  useEffect(() => {
    if (cameraCommand !== undefined) return;
    if (focusMeetingTrigger > 0) {
      engineRef.current?.focusMeetingRoom();
    }
  }, [cameraCommand, focusMeetingTrigger]);

  useEffect(() => {
    if (cameraCommand !== undefined) return;
    if (campusZoneTrigger > 0 && campusZone) {
      engineRef.current?.focusCampusZone?.(campusZone);
    }
  }, [cameraCommand, campusZone, campusZoneTrigger]);

  useEffect(() => {
    if (cameraCommand !== undefined) return;
    if (focusMemberTrigger > 0 && focusMemberId) {
      engineRef.current?.focusMember?.(focusMemberId);
    }
  }, [cameraCommand, focusMemberId, focusMemberTrigger]);

  return (
    <div
      ref={containerRef}
      className="office-viewport-3d"
      aria-label="Không gian văn phòng 3D Công ty AI"
    />
  );
});
