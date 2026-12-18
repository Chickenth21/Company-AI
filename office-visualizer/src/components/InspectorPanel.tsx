import {
  AlertTriangle,
  ChevronRight,
  FileText,
  History,
  MessageSquare,
  PanelRightOpen,
  Pause,
  Play,
  Square,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ROLE_BY_ID,
  VISUAL_STATE_COLORS,
  getRoleVisualState,
} from '../scene/officeLayout';
import { deriveExtendedStaff } from '../scene/staffRoster';
import type {
  AgentRoleId,
  DocumentKey,
  TaskSnapshot,
} from '../types/office';

export type InspectorTab = 'docs' | 'chat' | 'logs';

export type ReplayPhase = 'idle' | 'entering' | 'speaking' | 'returning';

interface InspectorPanelProps {
  task: TaskSnapshot | null;
  selectedRole: AgentRoleId;
  selectedDocKey: DocumentKey;
  onSelectDocKey: (docKey: DocumentKey) => void;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  meetingRoles: AgentRoleId[];
  replayPhase: ReplayPhase;
  replayIndex: number;
  replayPaused: boolean;
  onStartReplay: () => void;
  onToggleReplayPause: () => void;
  onStopReplay: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const DOC_TABS: ReadonlyArray<{ key: DocumentKey; shortLabel: string }> = [
  { key: 'status', shortLabel: 'status.md' },
  { key: 'master_brief', shortLabel: '00-brief' },
  { key: 'brd', shortLabel: '01-brd' },
  { key: 'debate_log', shortLabel: '01b-debate' },
  { key: 'council_synthesis', shortLabel: '01c-council' },
  { key: 'tech_spec', shortLabel: '02-spec' },
  { key: 'dev_handoff', shortLabel: '02b-dev' },
  { key: 'review_report', shortLabel: '03-review' },
  { key: 'test_report', shortLabel: '04-test' },
  { key: 'escalation_report', shortLabel: '05-escalate' },
];

const MemoizedMarkdown = memo(function MemoizedMarkdown({
  content,
}: {
  content: string;
}) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>;
});

export function InspectorPanel({
  task,
  selectedRole,
  selectedDocKey,
  onSelectDocKey,
  activeTab,
  onChangeTab,
  meetingRoles,
  replayPhase,
  replayIndex,
  replayPaused,
  onStartReplay,
  onToggleReplayPause,
  onStopReplay,
  collapsed,
  onToggleCollapse,
}: InspectorPanelProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | AgentRoleId>('all');
  const [speakerFilter, setSpeakerFilter] = useState<string>('all');
  const docScrollRef = useRef<HTMLDivElement | null>(null);
  const lastViewKeyRef = useRef<string>('');
  const activeCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRoleFilter('all');
    setSpeakerFilter('all');
  }, [task?.slug]);

  const roster = useMemo(
    () => deriveExtendedStaff(task, meetingRoles, replayPhase !== 'idle'),
    [task, meetingRoles, replayPhase]
  );

  const debateMessages = useMemo(
    () => task?.debateMessages ?? [],
    [task?.debateMessages]
  );

  const speakerOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const msg of debateMessages) {
      const key = msg.speakerLabel ?? msg.role;
      const label = msg.speakerLabel ?? ROLE_BY_ID[msg.role]?.shortLabel ?? msg.role;
      if (!seen.has(key)) {
        seen.set(key, label);
      }
    }
    return Array.from(seen.entries());
  }, [debateMessages]);

  const hasSpeakerOption =
    speakerFilter === 'all' ||
    speakerOptions.some(([key]) => key === speakerFilter);
  const effectiveSpeakerFilter = hasSpeakerOption ? speakerFilter : 'all';

  useEffect(() => {
    if (!hasSpeakerOption) {
      setSpeakerFilter('all');
    }
  }, [hasSpeakerOption]);

  // Chỉ reset cuộn khi người dùng đổi task hoặc đổi tài liệu đang xem
  useEffect(() => {
    const viewKey = `${task?.slug ?? 'none'}:${selectedDocKey}`;
    if (lastViewKeyRef.current !== viewKey) {
      lastViewKeyRef.current = viewKey;
      if (docScrollRef.current) {
        docScrollRef.current.scrollTop = 0;
      }
    }
  }, [task?.slug, selectedDocKey]);

  // Cuộn mượt thẻ người đang phát biểu trong Replay vào vùng nhìn thấy
  useEffect(() => {
    if (replayPhase === 'speaking') {
      activeCardRef.current?.scrollIntoView?.({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [replayPhase, replayIndex]);

  if (collapsed) {
    return (
      <button
        type="button"
        className="inspector-reopen-btn"
        onClick={onToggleCollapse}
        title="Mở bảng chi tiết tài liệu"
      >
        <PanelRightOpen size={16} />
        <span>Chi tiết</span>
      </button>
    );
  }

  const roleMeta = ROLE_BY_ID[selectedRole];
  let roleState = getRoleVisualState(
    task,
    selectedRole,
    meetingRoles,
    replayPhase !== 'idle'
  );
  if (selectedRole === 'tester' && roster.isTestFirstActive && roleState === 'idle') {
    roleState = 'working';
  }
  const stateMeta = VISUAL_STATE_COLORS[roleState];
  const headerSubMembers = roster.membersByBaseRole[selectedRole] ?? [];
  const currentDoc = task?.documents[selectedDocKey];
  const visibleDebateMessages = debateMessages
    .map((msg, idx) => ({ msg, idx }))
    .filter(
      ({ msg }) =>
        effectiveSpeakerFilter === 'all' ||
        (msg.speakerLabel ?? msg.role) === effectiveSpeakerFilter
    );
  const filteredActivities = (task?.activities ?? []).filter(
    (act) => roleFilter === 'all' || act.role === roleFilter
  );

  return (
    <aside
      className="inspector-panel"
      aria-label="Bảng chi tiết nhân sự và tài liệu"
    >
      <div className="inspector-header">
        <div>
          <div className="inspector-role-row">
            <span
              className="status-dot"
              style={{ backgroundColor: stateMeta.color }}
            />
            <strong>{roleMeta.title}</strong>
          </div>
          <div className="inspector-subtitle">
            {roleMeta.subtitle} •{' '}
            <span className="state-text" data-state={roleState}>
              {selectedRole === 'tester' && roster.isTestFirstActive
                ? 'Test-First (Đang viết Test Plan)'
                : stateMeta.label}
            </span>
          </div>
          {headerSubMembers.length > 0 && (
            <div className="inspector-substaff-chips">
              {headerSubMembers.map((member) => (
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
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleCollapse}
          title="Thu gọn bảng chi tiết"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {task && task.parseWarnings.length > 0 && (
        <div className="parse-warning-box" role="alert">
          <AlertTriangle size={14} />
          {task.parseWarnings.length === 1 ? (
            <span>{task.parseWarnings[0]}</span>
          ) : (
            <ul className="parse-warning-list">
              {task.parseWarnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div
        className="inspector-main-tabs inspector-tabs-3"
        role="tablist"
        aria-label="Ngăn thông tin chi tiết"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'docs'}
          className={activeTab === 'docs' ? 'active' : ''}
          onClick={() => onChangeTab('docs')}
        >
          <FileText size={14} />
          <span>Tài liệu</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'chat'}
          className={activeTab === 'chat' ? 'active' : ''}
          onClick={() => onChangeTab('chat')}
        >
          <MessageSquare size={14} />
          <span>Phòng Họp ({debateMessages.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'logs'}
          className={activeTab === 'logs' ? 'active' : ''}
          onClick={() => onChangeTab('logs')}
        >
          <History size={14} />
          <span>Nhật ký</span>
        </button>
      </div>

      {activeTab === 'docs' && (
        <div className="inspector-docs-body">
          <div className="doc-pills">
            {DOC_TABS.map((tab) => {
              const exists = Boolean(task?.documents[tab.key]?.exists);
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={selectedDocKey === tab.key}
                  className={`doc-pill ${selectedDocKey === tab.key ? 'active' : ''} ${exists ? 'exists' : 'missing'}`}
                  onClick={() => onSelectDocKey(tab.key)}
                >
                  {tab.shortLabel}
                </button>
              );
            })}
          </div>

          <div
            ref={docScrollRef}
            className="markdown-scroll-container"
            data-testid="markdown-viewer"
          >
            {!task ? (
              <div className="empty-doc-state">
                Chưa có task nào được chọn. Hãy khởi tạo task từ BA hoặc bật
                Demo Mode.
              </div>
            ) : !currentDoc || !currentDoc.exists ? (
              <div className="empty-doc-state">
                <strong>Tài liệu chưa được tạo</strong>
                <p>
                  File <code>{currentDoc?.fileName ?? selectedDocKey}</code> chưa
                  xuất hiện ở giai đoạn hiện tại của task.
                </p>
              </div>
            ) : (
              <div className="markdown-content">
                <MemoizedMarkdown content={currentDoc.content} />
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'chat' && (
        <div className="inspector-chat-body">
          <div
            className="replay-toolbar"
            data-testid="meeting-replay-controls"
          >
            {replayPhase === 'idle' ? (
              <button
                type="button"
                className="btn-primary"
                disabled={debateMessages.length === 0}
                onClick={onStartReplay}
              >
                <Play size={14} />
                <span>Phát lại cuộc họp</span>
              </button>
            ) : (
              <div className="replay-active-actions">
                <button
                  type="button"
                  className="action-btn"
                  onClick={onToggleReplayPause}
                >
                  {replayPaused ? <Play size={14} /> : <Pause size={14} />}
                  <span>{replayPaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
                </button>
                <button
                  type="button"
                  className="action-btn"
                  onClick={onStopReplay}
                >
                  <Square size={12} />
                  <span>Dừng</span>
                </button>
              </div>
            )}
            <span className="replay-status-text">
              {replayPhase === 'entering' && 'Đang đi bộ vào Phòng Họp...'}
              {replayPhase === 'speaking' &&
                `Lượt ${replayIndex + 1}/${debateMessages.length}`}
              {replayPhase === 'returning' && 'Đã chốt — Đang đi về bàn...'}
              {replayPhase === 'idle' &&
                (task?.debateResolved ? 'Đã chốt đồng thuận' : 'Hội thoại theo vai trò')}
            </span>
          </div>

          {speakerOptions.length > 0 && (
            <>
              <div className="chat-filter-bar">
                <label htmlFor="chat-speaker-filter" className="chat-filter-label">
                  Người nói:
                </label>
                <select
                  id="chat-speaker-filter"
                  aria-label="Lọc tin nhắn theo người nói"
                  className="chat-speaker-select"
                  value={effectiveSpeakerFilter}
                  onChange={(e) => setSpeakerFilter(e.target.value)}
                >
                  <option value="all">Tất cả ({debateMessages.length})</option>
                  {speakerOptions.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="chat-speaker-chips" data-testid="chat-speaker-chips">
                <button
                  type="button"
                  className={`speaker-chip-btn ${effectiveSpeakerFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setSpeakerFilter('all')}
                >
                  Tất cả
                </button>
                {speakerOptions.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`speaker-chip-btn ${effectiveSpeakerFilter === key ? 'active' : ''}`}
                    onClick={() => setSpeakerFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="debate-chat-list" data-testid="debate-chat-list">
            {visibleDebateMessages.length === 0 ? (
              <div className="empty-doc-state">
                <strong>Chưa có nhật ký thảo luận</strong>
                <p>
                  Task này chưa có file <code>01b-debate-log.md</code> hoặc
                  chưa tới bước họp phản biện.
                </p>
              </div>
            ) : (
              visibleDebateMessages.map(({ msg, idx }) => {
                const role = ROLE_BY_ID[msg.role];
                const displaySpeaker =
                  msg.speakerLabel ?? role?.shortLabel ?? msg.role;
                const isReplaySpeaker =
                  replayPhase === 'speaking' && replayIndex === idx;
                const isLiveSpeaker =
                  replayPhase === 'idle' &&
                  task?.stage === 'DEBATE' &&
                  idx === debateMessages.length - 1;
                const isSpeakingNow = isReplaySpeaker || isLiveSpeaker;
                return (
                  <div
                    key={msg.id}
                    ref={isReplaySpeaker ? activeCardRef : undefined}
                    className={`debate-msg-card ${isSpeakingNow ? 'active-speaker' : ''} ${msg.isConsensus ? 'consensus' : ''}`}
                    data-role={msg.role}
                  >
                    <div className="debate-msg-header">
                      <span
                        className="debate-avatar-badge"
                        style={{ backgroundColor: role?.accentHex ?? '#475569' }}
                      >
                        {displaySpeaker}
                      </span>
                      <span className="debate-round-tag">Lượt {msg.round}</span>
                      <span className="debate-kind-tag">{msg.kind}</span>
                      {isLiveSpeaker && !msg.isConsensus && (
                        <span className="debate-live-badge">LIVE</span>
                      )}
                      {msg.isConsensus &&
                        (msg.consensusType === 'best_available' ? (
                          <span
                            className="debate-consensus-badge best-available"
                            data-testid="consensus-best-available-badge"
                          >
                            CHỐT TẠM 3/3
                          </span>
                        ) : (
                          <span
                            className="debate-consensus-badge"
                            data-testid="consensus-resolved-badge"
                          >
                            ĐÃ CHỐT
                          </span>
                        ))}
                    </div>
                    <div className="debate-msg-content">
                      <MemoizedMarkdown content={msg.content} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="inspector-logs-body">
          <section className="loop-table-section">
            <h4>Nhật ký vòng lặp kiểm định (tối đa 3 vòng)</h4>
            {task ? (
              <table className="loop-log-table" data-testid="loop-log-table">
                <thead>
                  <tr>
                    <th>Vòng</th>
                    <th>Reviewer</th>
                    <th>Tester</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {task.loopLogs.map((row) => (
                    <tr key={row.loop}>
                      <td>{row.loop}</td>
                      <td>{row.reviewerResult}</td>
                      <td>{row.testerResult}</td>
                      <td>{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty-doc-state">Chưa có dữ liệu vòng lặp.</p>
            )}
          </section>

          <section className="activity-feed-section">
            <div className="activity-header">
              <h4>Hoạt động gần đây</h4>
              <select
                aria-label="Lọc hoạt động theo vai trò"
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as 'all' | AgentRoleId)
                }
              >
                <option value="all">Tất cả vai trò</option>
                <option value="ceo">Giám đốc</option>
                <option value="ba">BA</option>
                <option value="architect">Architect</option>
                <option value="dev">Dev</option>
                <option value="reviewer">Reviewer</option>
                <option value="tester">Tester</option>
              </select>
            </div>

            <ul className="activity-list">
              {filteredActivities.length === 0 ? (
                <li className="activity-empty">Chưa có hoạt động nào.</li>
              ) : (
                filteredActivities.map((act) => (
                  <li key={act.id} className={`activity-item level-${act.level}`}>
                    <span className="activity-role">
                      {ROLE_BY_ID[act.role]?.shortLabel ?? act.role}
                    </span>
                    <span className="activity-text">{act.summary}</span>
                  </li>
                ))
              )}
            </ul>
          </section>
        </div>
      )}
    </aside>
  );
}
