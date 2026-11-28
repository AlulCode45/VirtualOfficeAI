export type AgentState =
  | "idle"
  | "walking"
  | "thinking"
  | "reading"
  | "typing"
  | "talking"
  | "waiting_approval"
  | "error"
  | "done";

export type EventSource = "agy_hook" | "agy_stream" | "orchestrator" | "system";

export type ExecutionMode = "plan" | "accept-edits" | "auto";
export type EffortLevel = "low" | "medium" | "high";

export interface SeatCoord {
  x: number;
  y: number;
  facing: "up" | "down" | "left" | "right";
}

export interface AvatarTheme {
  shirt: string;
  accent: string;
  accessory: "glasses" | "clipboard" | "headphones" | "mug" | "badge" | "none";
}

export interface RoleProfile {
  roleId: string;
  name: string;
  title: string;
  deskZoneId: string;
  seat: SeatCoord;
  avatarTheme: AvatarTheme;
  skillPath: string;
  defaultModel: string;
  defaultEffort: EffortLevel;
  maxTimeoutSec: number;
  executionMode: ExecutionMode;
  isDefault: boolean;
}

export interface AgentRuntimeState {
  agentId: string;
  roleId: string;
  conversationId: string | null;
  state: AgentState;
  currentTaskId: string | null;
  currentTool: string | null;
  speechText: string | null;
  targetRoleId: string | null;
  recentFiles?: string[];
  posX: number;
  posY: number;
  updatedAt: string;
}

export interface OfficeEventPayload {
  toolName?: string | null;
  summary: string;
  mappedState: AgentState;
  targetRoleId?: string | null;
  error?: string | null;
  rawHookEvent?: string | null;
  argsPreview?: unknown;
}

export interface OfficeEvent {
  eventId: string;
  timestamp: string;
  source: EventSource;
  eventType: string;
  agentId: string;
  roleId: string;
  taskId: string | null;
  conversationId: string | null;
  stepIdx: number | null;
  payload: OfficeEventPayload;
}

export type TaskStatus = "queued" | "running" | "waiting_input" | "completed" | "failed" | "cancelled";

export interface TaskLogEntry {
  ts: string;
  kind: "route" | "info" | "tool" | "stderr" | "error";
  text: string;
}

export interface TaskRun {
  taskId: string;
  groupId?: string | null;
  groupTitle?: string | null;
  stepTitle?: string | null;
  clientRequestId: string;
  roleId: string;
  conversationId: string | null;
  prompt: string;
  routingReason?: string | null;
  extraDirs?: string[];
  model: string;
  effort: EffortLevel;
  status: TaskStatus;
  pid: number | null;
  startedAt: string;
  finishedAt: string | null;
  summary: string | null;
  outputLog?: string | null;
  logs?: TaskLogEntry[];
  pendingQuestion?: string | null;
  quickReplies?: string[];
  pendingNextSteps?: number;
  filesTouched?: string[];
  errorMessage: string | null;
  totalTokens?: number | null;
}

export interface MissionStep {
  roleId: string;
  title: string;
  prompt: string;
  effort?: EffortLevel;
  routingReason?: string;
  extraDirs?: string[];
  groupId?: string;
  groupTitle?: string;
}

export interface AgyHookPayload {
  hookEventName?: string;
  conversationId?: string;
  workspacePaths?: string[];
  transcriptPath?: string;
  artifactDirectoryPath?: string;
  modelName?: string;
  lastUserInput?: string;
  cwd?: string;
  stepIdx?: number;
  error?: string;
  terminationReason?: string;
  fullyIdle?: boolean;
  toolCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
}

export interface ModelOption {
  id: string;
  label: string;
}

export interface OfficeSettings {
  defaultModel: string;
  routerModel: string;
  defaultEffort: EffortLevel;
  routerEffort: EffortLevel;
  useAiRouter: boolean;
  routerTimeoutSec: number;
  taskTimeoutSec?: number;
  executionMode: ExecutionMode;
  useSandbox?: boolean;
  autoApproveCommands?: boolean;
  extraDirs: string[];
  cliBin: string;
}

export const DEFAULT_OFFICE_SETTINGS: OfficeSettings = {
  defaultModel: "default",
  routerModel: "default",
  defaultEffort: "low",
  routerEffort: "low",
  useAiRouter: true,
  routerTimeoutSec: 30,
  taskTimeoutSec: 0,
  executionMode: "auto",
  useSandbox: false,
  autoApproveCommands: false,
  extraDirs: [],
  cliBin: "agy"
};

export interface OfficeSnapshot {
  workspaceName?: string;
  workspaceRoot?: string;
  roles: RoleProfile[];
  agents: AgentRuntimeState[];
  recentEvents: OfficeEvent[];
  tasks: TaskRun[];
  settings?: OfficeSettings;
  serverTime: string;
}

export type WsMessage =
  | { type: "snapshot"; data: OfficeSnapshot }
  | { type: "event"; data: OfficeEvent; agent: AgentRuntimeState }
  | { type: "task_updated"; data: TaskRun }
  | { type: "roles_updated"; data: RoleProfile[] }
  | { type: "settings_updated"; data: OfficeSettings };
