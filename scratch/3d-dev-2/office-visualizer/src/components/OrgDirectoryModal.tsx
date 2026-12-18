import { Users, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ORG_DEPARTMENTS,
  ORG_ROSTER,
  type OrgDepartmentId,
  deriveActiveOrgMemberIds,
} from '../data/orgRoster';
import { ROLE_BY_ID } from '../scene/officeLayout';
import type { AgentRoleId, TaskSnapshot } from '../types/office';

interface OrgDirectoryModalProps {
  open: boolean;
  task: TaskSnapshot | null;
  onClose: () => void;
  onSelectBaseRole?: (roleId: AgentRoleId) => void;
  onFocusMember?: (memberId: string, baseRole: AgentRoleId) => void;
}

export function OrgDirectoryModal({
  open,
  task,
  onClose,
  onSelectBaseRole,
  onFocusMember,
}: OrgDirectoryModalProps) {
  const [deptFilter, setDeptFilter] = useState<'all' | OrgDepartmentId>('all');

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const activeMemberIds = useMemo(() => deriveActiveOrgMemberIds(task), [task]);
  const filteredMembers = useMemo(
    () =>
      deptFilter === 'all'
        ? ORG_ROSTER
        : ORG_ROSTER.filter((m) => m.department === deptFilter),
    [deptFilter]
  );

  if (!open) {
    return null;
  }

  return (
    <div
      className="project-modal-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="org-directory-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="org-directory-title"
        data-testid="org-directory-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="project-modal-header">
          <div className="project-modal-title-wrap">
            <Users size={18} />
            <div>
              <h2 id="org-directory-title">Thư Mục Đội Ngũ Công Ty AI (17 Skills)</h2>
              <p className="org-modal-subtitle">
                4 Khối phòng ban • Ánh xạ trực tiếp lên 6 trạm văn phòng 3D/2D
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            data-testid="close-org-directory-btn"
            onClick={onClose}
            aria-label="Đóng thư mục đội ngũ"
          >
            <X size={16} />
          </button>
        </div>

        <div className="org-dept-filters" role="group" aria-label="Lọc theo Khối phòng ban">
          <button
            type="button"
            className={`org-dept-filter-btn ${deptFilter === 'all' ? 'active' : ''}`}
            onClick={() => setDeptFilter('all')}
          >
            Tất cả ({ORG_ROSTER.length})
          </button>
          {ORG_DEPARTMENTS.map((dept) => {
            const count = ORG_ROSTER.filter((m) => m.department === dept.id).length;
            return (
              <button
                key={dept.id}
                type="button"
                data-department={dept.id}
                className={`org-dept-filter-btn ${deptFilter === dept.id ? 'active' : ''}`}
                onClick={() => setDeptFilter(dept.id)}
              >
                {dept.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="org-member-grid">
          {filteredMembers.map((member) => {
            const isActive = activeMemberIds.has(member.id);
            const baseStation = ROLE_BY_ID[member.baseRole];
            return (
              <article
                key={member.id}
                className={`org-member-card ${isActive ? 'is-active' : ''}`}
                data-department={member.department}
                data-skill={member.roleSkill}
                title={`Skill: ${member.roleSkill}`}
              >
                <div className="org-member-card-head">
                  <strong>{member.label}</strong>
                  <span
                    className="org-dept-chip"
                    data-department={member.department}
                  >
                    {member.department}
                  </span>
                </div>
                <div className="org-member-meta">
                  <span className="org-station-link">
                    Trạm: {baseStation?.shortLabel ?? member.baseRole}
                  </span>
                  {isActive && <span className="org-active-badge">Đang tham gia</span>}
                </div>
                <p className="org-member-desc">{member.description}</p>
                <div className="org-member-deliverables">
                  {member.deliverables.map((item) => (
                    <span key={item} className="org-deliverable-pill">
                      {item}
                    </span>
                  ))}
                  {(onFocusMember || onSelectBaseRole) && (
                    <button
                      type="button"
                      className="org-focus-btn"
                      onClick={() => {
                        if (onFocusMember) {
                          onFocusMember(member.id, member.baseRole);
                        } else {
                          onSelectBaseRole?.(member.baseRole);
                        }
                        onClose();
                      }}
                    >
                      Xem trạm
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
