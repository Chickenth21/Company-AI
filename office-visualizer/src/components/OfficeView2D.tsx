import { useMemo } from 'react';
import { normalizeDepartment } from '../data/orgRoster';
import {
  CAMPUS_ROLE_STATIONS,
  CAMPUS_WING_ROOMS,
  deriveCampusMemberState,
  deriveSafeActiveOrgMemberIds,
} from '../scene/campusLayout';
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
  onSelectMember?: (memberId: string, baseRole: AgentRoleId) => void;
}

export function OfficeView2D({
  task,
  selectedRole,
  meetingRoles = [],
  overrideMeetingRoles = false,
  speakerRole = null,
  speakerText = null,
  onSelectRole,
  onSelectMember,
}: OfficeView2DProps) {
  const roster = useMemo(
    () => deriveExtendedStaff(task, meetingRoles, overrideMeetingRoles),
    [task, meetingRoles, overrideMeetingRoles]
  );
  const activeOrgIds = useMemo(() => deriveSafeActiveOrgMemberIds(task), [task]);
  const debateSpeakersByRole = useMemo(() => {
    const map = new Map<AgentRoleId, string[]>();
    for (const msg of task?.debateMessages ?? []) {
      if (!msg.speakerLabel) continue;
      const list = map.get(msg.role) ?? [];
      if (!list.includes(msg.speakerLabel)) {
        list.push(msg.speakerLabel);
        map.set(msg.role, list);
      }
    }
    return map;
  }, [task?.debateMessages]);
  const deptId = normalizeDepartment(task?.department);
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
    const subLabels = new Set(subMembers.map((m) => m.label));
    const extraSpeakers = (debateSpeakersByRole.get(station.id) ?? []).filter(
      (label) => !subLabels.has(label)
    );
    const isSelected = station.id === selectedRole;

    return (
      <button
        key={station.id}
        type="button"
        className={`station-card-2d ${isSelected ? 'selected' : ''} ${isInMeeting ? 'in-meeting' : ''} ${state !== 'idle' ? 'is-active-pulse' : ''}`}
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
        {(subMembers.length > 0 || extraSpeakers.length > 0) && (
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
            {extraSpeakers.map((speaker) => (
              <span
                key={speaker}
                className="substaff-chip"
                data-state={state}
              >
                {speaker}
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
        <div className="office-2d-header-left">
          <span className="badge-pill badge-neutral">
            Chế độ 2D Lite (8 Phòng • 18 Vị Trí • Không dây nối)
          </span>
          {task && (
            <span
              className="badge-pill badge-dept"
              data-testid="office-2d-dept-badge"
              data-department={deptId}
            >
              Khối: {task.department ?? deptId}
            </span>
          )}
        </div>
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

      <div className="office-2d-wings-grid" data-testid="office-2d-wings-grid">
        {CAMPUS_WING_ROOMS.map((wing) => {
          const wingMembers = CAMPUS_ROLE_STATIONS.filter(
            (m) =>
              m.roomId === wing.id ||
              (wing.id === 'tech_ops_lab' && m.id === 'council-debate')
          );
          const wingTitle =
            wing.id === 'tech_ops_lab'
              ? 'Trung Tâm Vận Hành & Hội Đồng'
              : wing.name;
          const wingSubtitle =
            wing.id === 'tech_ops_lab'
              ? `${wing.subtitle} • Hội Đồng`
              : wing.subtitle;
          return (
            <div
              key={wing.id}
              className="room-zone-2d wing-zone-2d"
              data-room={wing.id}
              data-department={wing.department}
              style={{
                backgroundColor: wing.floorHex,
                borderColor: `${wing.accentHex}55`,
              }}
            >
              <div
                className="room-zone-2d-title"
                style={{ color: wing.accentHex }}
              >
                <span>{wingTitle}</span>
                <small>{wingSubtitle}</small>
              </div>
              <div className="campus-member-grid-2d">
                {wingMembers.map((member) => {
                  const memberState = deriveCampusMemberState(
                    task,
                    member,
                    activeOrgIds,
                    meetingRoles,
                    overrideMeetingRoles
                  );
                  const isActive = memberState !== 'idle';
                  const dotColor = isActive
                    ? VISUAL_STATE_COLORS[memberState].color
                    : '#94a3b8';
                  return (
                    <button
                      key={member.id}
                      type="button"
                      className={`campus-member-card-2d ${isActive ? 'is-active-pulse' : ''}`}
                      data-member={member.id}
                      data-department={member.department}
                      data-state={memberState}
                      onClick={() =>
                        onSelectMember
                          ? onSelectMember(member.id, member.baseRole)
                          : onSelectRole(member.baseRole)
                      }
                    >
                      <div className="campus-member-card-top">
                        <span
                          className="status-dot"
                          style={{ backgroundColor: dotColor }}
                        />
                        <strong>{member.shortLabel}</strong>
                      </div>
                      <div className="campus-member-subtitle-2d">
                        {member.subtitle}
                      </div>
                      <span
                        className="campus-member-state-2d"
                        data-state={memberState}
                      >
                        {isActive ? 'Đang tham gia' : 'Trực chiến'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
