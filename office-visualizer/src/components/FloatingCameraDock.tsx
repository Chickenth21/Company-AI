import { Compass, MessageSquare, RotateCcw } from 'lucide-react';
import { CAMPUS_CAMERA_ZONES, type CampusZoneId } from '../scene/campusLayout';
import { CAMERA_PRESETS } from '../scene/officeLayout';
import type { CameraPresetId } from '../types/office';

interface FloatingCameraDockProps {
  cameraPreset: CameraPresetId;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  activeZone?: CampusZoneId | null;
  onSelectCampusZone?: (zoneId: CampusZoneId) => void;
  autoFollow: boolean;
  onToggleAutoFollow: () => void;
  onFocusMeetingRoom: () => void;
  onResetCamera: () => void;
}

export function FloatingCameraDock({
  cameraPreset,
  onSelectCameraPreset,
  activeZone = 'central',
  onSelectCampusZone,
  autoFollow,
  onToggleAutoFollow,
  onFocusMeetingRoom,
  onResetCamera,
}: FloatingCameraDockProps) {
  const presets = Object.values(CAMERA_PRESETS);

  return (
    <div
      className="floating-camera-dock"
      data-testid="floating-camera-dock"
      role="toolbar"
      aria-label="Điều khiển góc nhìn 3D"
    >
      <div className="preset-group" aria-label="Góc nhìn nhanh">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={`Phím tắt ${preset.id}: ${preset.label}`}
            className={`preset-btn ${cameraPreset === preset.id ? 'active' : ''}`}
            aria-pressed={cameraPreset === preset.id}
            onClick={() => onSelectCameraPreset(preset.id)}
          >
            {preset.id}
          </button>
        ))}
      </div>

      <span className="dock-divider" aria-hidden="true" />

      <button
        type="button"
        className="action-btn dock-btn"
        onClick={onFocusMeetingRoom}
        title="Đưa góc nhìn vào Phòng Họp"
      >
        <MessageSquare size={14} />
        <span>Phòng Họp</span>
      </button>

      <button
        type="button"
        className={`action-btn dock-btn ${autoFollow ? 'active' : ''}`}
        aria-pressed={autoFollow}
        onClick={onToggleAutoFollow}
        title="Tự động lia camera theo nhân sự đang hoạt động"
      >
        <Compass size={14} />
        <span>Auto-Follow</span>
      </button>

      <div
        className="campus-zone-group"
        data-testid="campus-zone-group"
        role="group"
        aria-label="Chuyển khu vực Campus"
      >
        {CAMPUS_CAMERA_ZONES.map((zone) => (
          <button
            key={zone.id}
            type="button"
            className={`campus-zone-btn ${activeZone === zone.id ? 'active' : ''}`}
            aria-pressed={activeZone === zone.id}
            onClick={() => onSelectCampusZone?.(zone.id)}
          >
            {zone.label}
          </button>
        ))}
      </div>

      <span className="dock-divider" aria-hidden="true" />

      <button
        type="button"
        className="action-btn dock-btn"
        onClick={onResetCamera}
        title="Đặt lại góc nhìn toàn cảnh (Phím 0)"
      >
        <RotateCcw size={14} />
        <span>Reset</span>
      </button>
    </div>
  );
}
