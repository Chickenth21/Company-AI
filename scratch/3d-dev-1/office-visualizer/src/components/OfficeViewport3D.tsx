import { memo, useEffect, useRef } from 'react';
import type { CampusZoneId } from '../scene/campusLayout';
import type {
  AgentRoleId,
  CameraPresetId,
  TaskSnapshot,
} from '../types/office';
import { OfficeEngine } from '../scene/OfficeEngine';

interface OfficeViewport3DProps {
  task: TaskSnapshot | null;
  selectedRole: AgentRoleId;
  cameraPreset: CameraPresetId;
  cameraPresetTrigger: number;
  focusMeetingTrigger: number;
  campusZone?: CampusZoneId;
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
  cameraPreset,
  cameraPresetTrigger,
  focusMeetingTrigger,
  campusZone = 'central',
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
        onSelectMember: (memberId, baseRole) => {
          if (callbacksRef.current.onSelectMember) {
            callbacksRef.current.onSelectMember(memberId, baseRole);
          } else {
            callbacksRef.current.onSelectRole(baseRole);
          }
        },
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
      selectedMemberId: focusMemberId,
      autoFollow,
      meetingRoles,
      overrideMeetingRoles,
      speakerRole,
      speakerText,
    });
  }, [
    task,
    selectedRole,
    focusMemberId,
    autoFollow,
    meetingRoles,
    overrideMeetingRoles,
    speakerRole,
    speakerText,
  ]);

  useEffect(() => {
    engineRef.current?.focusPreset(cameraPreset);
  }, [cameraPreset, cameraPresetTrigger]);

  useEffect(() => {
    if (focusMeetingTrigger > 0) {
      engineRef.current?.focusMeetingRoom();
    }
  }, [focusMeetingTrigger]);

  useEffect(() => {
    if (campusZoneTrigger > 0) {
      engineRef.current?.focusCampusZone?.(campusZone);
    }
  }, [campusZone, campusZoneTrigger]);

  useEffect(() => {
    if (focusMemberTrigger > 0 && focusMemberId) {
      engineRef.current?.focusMember?.(focusMemberId);
    }
  }, [focusMemberId, focusMemberTrigger]);

  return (
    <div
      ref={containerRef}
      className="office-viewport-3d"
      aria-label="Không gian văn phòng 3D Công ty AI"
    />
  );
});
