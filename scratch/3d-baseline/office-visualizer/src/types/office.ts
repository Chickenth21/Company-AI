export type WorkflowStage =
  | 'BA'
  | 'DEBATE'
  | 'WAIT_GATE_1'
  | 'ARCHITECT'
  | 'WAIT_GATE_2'
  | 'DEV'
  | 'REVIEW'
  | 'TEST'
  | 'DONE'
  | 'ESCALATED'
  | 'IDLE';

export type AgentRoleId = 'ceo' | 'ba' | 'architect' | 'dev' | 'reviewer' | 'tester';

export type DepartmentRoomId =
  | 'executive'
  | 'meeting_room'
  | 'product_arch'
  | 'engineering'
  | 'qa_review';

export type AgentVisualState =
  | 'idle'
  | 'meeting'
  | 'working'
  | 'waiting_gate'
  | 'rework'
  | 'escalated'
  | 'done';

export type CoreDocumentKey =
  | 'status'
  | 'brd'
  | 'debate_log'
  | 'tech_spec'
  | 'dev_handoff'
  | 'review_report'
  | 'test_report'
  | 'escalation_report';

export type DocumentKey = CoreDocumentKey | 'council_synthesis' | 'master_brief';

export type HandoffType = 'forward' | 'gate' | 'rework' | 'escalated';

export type ViewMode = '3d' | '2d';

export type DataMode = 'live' | 'demo';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export type DemoScenarioId = 'pass-flow' | 'escalated-loop3';

export type CameraPresetId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DebateMessage {
  id: string;
  round: number;
  role: AgentRoleId;
  speakerLabel?: string;
  kind: string;
  content: string;
  isConsensus: boolean;
  consensusType?: 'resolved' | 'best_available';
}

export interface LoopLogEntry {
  loop: string;
  reviewerResult: string;
  testerResult: string;
  note: string;
}

export interface TaskDocument {
  key: DocumentKey;
  fileName: string;
  exists: boolean;
  content: string;
  updatedAt: string | null;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  role: AgentRoleId;
  summary: string;
  level: 'info' | 'warning' | 'error' | 'success';
}

export interface LiveToastEvent {
  id: string;
  message: string;
  role: AgentRoleId | null;
  level: 'info' | 'warning' | 'error' | 'success';
}

export interface TaskSnapshot {
  slug: string;
  title: string;
  flow: 'Full Flow' | 'Fast Track';
  department?: string;
  stage: WorkflowStage;
  gate1Approved: boolean;
  gate2Approved: boolean;
  loopCount: number;
  maxLoops: 3;
  activeRole: AgentRoleId;
  handoffFrom?: AgentRoleId;
  handoffTo?: AgentRoleId;
  handoffType?: HandoffType;
  isReworkActive: boolean;
  loopLogs: LoopLogEntry[];
  debateMessages: DebateMessage[];
  debateParticipants: AgentRoleId[];
  debateResolved: boolean;
  documents: Record<CoreDocumentKey, TaskDocument> &
    Partial<Record<Exclude<DocumentKey, CoreDocumentKey>, TaskDocument>>;
  activities: ActivityEvent[];
  parseWarnings: string[];
  updatedAt: string;
  contentHash: string;
}

export interface ProjectConfig {
  id: string;
  name: string;
  projectPath: string;
  tasksRoot: string;
  isDefault?: boolean;
  hasAgentsDir?: boolean;
}

export interface ProjectsPayload {
  projects: ProjectConfig[];
  activeProjectId: string;
}

export interface TasksPayload {
  projectId?: string;
  tasks: TaskSnapshot[];
  serverTime: string;
}
