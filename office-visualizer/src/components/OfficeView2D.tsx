import { useMemo } from 'react';
import {
  OFFICE_ROOMS,
  ROLE_STATIONS,
  VISUAL_STATE_COLORS,
  getRoleVisualState,
  getSpeechBubbleText,
} from '../scene/officeLayout';
import { deriveExtendedStaff } from '../scene/staffRoster';
import type { AgentRoleId, TaskSnapshot } from '../types/office';

interface OfficeView2DProps {
  task: TaskSnapshot | null;
  selectedRole: AgentRoleId;
  meetingRoles?: AgentRoleId[];
  overrideMeetingRoles?: boolean;
  speakerRole?: AgentRoleId | null;
  speakerText?: string | null;
  onSelectRole: (roleId: AgentRoleId) => void;
}

export function OfficeView2D({
  task,
  selectedRole,
  meetingRoles = [],
  overrideMeetingRoles = false,
  speakerRole = null,
  speakerText = null,
  onSelectRole,
}: OfficeView2DProps) {
  const roster = useMemo(
    () => deriveExtendedStaff(task, meetingRoles, overrideMeetingRoles),
    [task, meetingRoles, overrideMeetingRoles]
  );
  const meetingSet = new Set(meetingRoles);
  const deskStations = ROLE_STATIONS.filter((station) => {
    const inMeeting =
      meetingSet.has(station.id) ||
      (!overrideMeetingRoles &&
        task?.stage === 'DEBATE' &&
        (task.debateParticipants.length > 0
          ? task.debateParticipants
          : ['ba', 'architect']
        ).includes(station.id));
    return !inMeeting;
  });

  const meetingStations = ROLE_STATIONS.filter((station) => {
    return (
      meetingSet.has(station.id) ||
      (!overrideMeetingRoles &&
        task?.stage === 'DEBATE' &&
        (task.debateParticipants.length > 0
          ? task.debateParticipants
          : ['ba', 'architect']
        ).includes(station.id))
    );
  });

  const renderStationCard = (
    station: (typeof ROLE_STATIONS)[number],
    isInMeeting: boolean
  ) => {
    let state = getRoleVisualState(
      task,
      station.id,
      meetingRoles,
      overrideMeetingRoles
    );
    if (station.id === 'tester' && roster.isTestFirstActive && state === 'idle') {
      state = 'working';
    }
    const stateMeta = VISUAL_STATE_COLORS[state];
    let bubble = getSpeechBubbleText(
      task,
      station.id,
      speakerRole,
      speakerText
    );
    if (station.id === 'tester' && roster.isTestFirstActive && !bubble) {
      bubble = 'Đang chuẩn bị 04-test-report.md (Test Plan)';
    }
    const subMembers = roster.membersByBaseRole[station.id] ?? [];
    const isSelected = station.id === selectedRole;

    return (
      <button
        key={station.id}
        type="button"
        className={`station-card-2d ${isSelected ? 'selected' : ''} ${isInMeeting ? 'in-meeting' : ''}`}
        data-state={state}
        data-role={station.id}
        aria-pressed={isSelected}
        style={
          isInMeeting
            ? {
                borderColor: state !== 'idle' ? stateMeta.color : undefined,
              }
            : {
                left: `${station.position2D.x}%`,
                top: `${station.position2D.y}%`,
                borderColor: state !== 'idle' ? stateMeta.color : undefined,
              }
        }
        onClick={() => onSelectRole(station.id)}
      >
        <div className="station-card-top">
          <span
            className="status-dot"
            style={{ backgroundColor: stateMeta.color }}
          />
          <strong>{station.shortLabel}</strong>
          <span className="station-preset-key">#{station.presetKey}</span>
        </div>
        {!isInMeeting && (
          <div className="station-card-subtitle">{station.subtitle}</div>
        )}
        <div className="station-state-pill" data-state={state}>
          {station.id === 'tester' && roster.isTestFirstActive
            ? 'Test-First'
            : stateMeta.label}
        </div>
        {subMembers.length > 0 && (
          <div className="station-substaff-chips">
            {subMembers.map((member) => (
              <span
                key={member.id}
                className="substaff-chip"
                data-state={member.state}
              >
                {member.label}
              </span>
            ))}
          </div>
        )}
        {bubble && (
          <div className="station-bubble-2d" data-state={state}>
            {bubble}
          </div>
        )}
      </button>
    );
  };

  return (
    <div
      className="office-view-2d"
      data-testid="office-view-2d"
      aria-label="Sơ đồ văn phòng 2D Lite"
    >
      <div className="office-2d-header">
        <span className="badge-pill badge-neutral">
          Chế độ 2D Lite (5 Phòng • Không dây nối)
        </span>
        {task && (
          <span className="badge-pill badge-loop">
            Vòng kiểm định: {task.loopCount}/{task.maxLoops}
          </span>
        )}
      </div>

      <div className="office-2d-canvas">
        {OFFICE_ROOMS.map((room) => (
          <div
            key={room.id}
            className="room-zone-2d"
            data-room={room.id}
            style={{
              left: `${room.bounds2D.left}%`,
              top: `${room.bounds2D.top}%`,
              width: `${room.bounds2D.width}%`,
              height: `${room.bounds2D.height}%`,
              backgroundColor: room.floorHex,
              borderColor: `${room.accentHex}55`,
            }}
          >
            <div
              className="room-zone-2d-title"
              style={{ color: room.accentHex }}
            >
              <span>{room.name}</span>
              <small>{room.subtitle}</small>
            </div>
            {room.id === 'meeting_room' && meetingStations.length > 0 && (
              <div
                className="meeting-room-grid-2d"
                data-testid="meeting-room-grid-2d"
              >
                {meetingStations.map((station) =>
                  renderStationCard(station, true)
                )}
              </div>
            )}
          </div>
        ))}

        {deskStations.map((station) => renderStationCard(station, false))}
      </div>
    </div>
  );
}
