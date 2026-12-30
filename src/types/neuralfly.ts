export type ProviderId =
  | "openai"
  | "gemini"
  | "anthropic"
  | "grok"
  | "groq"
  | "openrouter"
  | "nvidia"
  | "cloudflare"
  | "custom";

export type ThemeMode = "dark" | "light";

export interface ApiKeySlot {
  id: string;
  slotNumber: number;
  provider: ProviderId;
  label: string;
  model: string;
  apiKey: string;
  enabled: boolean;
  /** Custom OpenAI-compatible base URL (used when provider is "custom"). */
  baseUrl?: string;
  /** Cloudflare account ID (used when provider is "cloudflare"). */
  accountId?: string;
}

export type ToolPermission =
  | "web"
  | "math"
  | "actions"
  | "papers"
  | "factcheck"
  | "website"
  | "youtube"
  | "shopping"
  | "brief"
  | "prices"
  | "places"
  | "files"
  | "fitness"
  | "pricewatch"
  | "gmail"
  | "calendar"
  | "drive"
  | "notion"
  | "github"
  | "code"
  | "speech"
  | "data"
  | "smarthome"
  | "codefix";

export interface ToolKeys {
  tavily?: string;
  jina?: string;
  github?: string;
  notion?: string;
  e2b?: string;
  /** Optional custom OAuth2 access token for Gmail/Calendar/Drive (user-created server-side token). */
  googleAccessToken?: string;
  /** Optional Gemini5/OpenAI-compatible image key for the image tool (falls back to a backup model slot). */
  imageApiKey?: string;
  /** Your Google OAuth client id/secret for Connect Google (confidential web client). */
  googleClientId?: string;
  googleClientSecret?: string;
  /** OAuth tokens returned by Connect Google; refresh token is stored only in this browser. */
  googleRefreshToken?: string;
  googleTokenExpiresAt?: string;
  /** Supabase project URL and anon key for read-only PostgREST data questions. */
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  /** Google Sheets spreadsheet id + personal API key/table range for read-only questions. */
  sheetsSpreadsheetId?: string;
  sheetsApiKey?: string;
  sheetsRange?: string;
  /** Home Assistant base URL and long-lived token for approved light/switch control. */
  homeAssistantUrl?: string;
  homeAssistantToken?: string;
}

export interface AttachmentPart {
  kind: "file" | "image" | "zip";
  name: string;
  mimeType: string;
  /** Extracted text for documents, or a data URL for images. */
  text?: string;
  dataUrl?: string;
  /** ZIP project text bundle for Code Fixer uploads. */
  zipText?: string;
  zipFiles?: string[];
}

export type ArtifactKind = "csv" | "md" | "html" | "pptx" | "pdf" | "zip" | "image";

export interface GeneratedArtifact {
  id: string;
  /** Safe download file name, e.g. "budget-analysis.csv". */
  filename: string;
  kind: ArtifactKind;
  /** Text body for csv/md/html, or base64/data URL for binary/image artifacts. */
  content: string;
  createdAt: string;
  mimeType?: string;
  prompt?: string;
}

export interface Assistant {
  id: string;
  name: string;
  role: string;
  instructions: string;
  tools?: ToolPermission[];
  /** Remember lasting facts about the user. Default: true. */
  memory?: boolean;
  /** Make a task list before multi-step work. Default: true. */
  planTasks?: boolean;
  /** Review its own answer before showing it. Default: true. */
  selfCheck?: boolean;
}

export interface AgentTask {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "done";
}

export interface MemoryItem {
  id: string;
  text: string;
  createdAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface PendingApproval {
  approvalId: string;
  toolName: string;
  label: string;
  detail: string;
}

export interface ToolExecutionStep {
  id: string;
  toolName: string;
  label: string;
  status: "running" | "done" | "error";
  summary?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  modelUsed?: string;
  usedFallback?: boolean;
  toolSteps?: ToolExecutionStep[];
  tasks?: AgentTask[];
  streaming?: boolean;
  paused?: boolean;
  attachments?: AttachmentPart[];
  artifacts?: GeneratedArtifact[];
  images?: string[];
}

export interface ChatThreadSummary {
  id: string;
  title: string;
  updatedAt: string;
  assistantId?: string;
}

export interface LocalChatThread extends ChatThreadSummary {
  messages: ChatMessage[];
}

export interface ActivityItem {
  id: string;
  text: string;
  time: string;
  kind: "info" | "success" | "fallback";
}

export type WorkspaceTab = "chat" | "assistants" | "keys" | "settings";

export type AgentMode = "IDLE" | "THINKING" | "TOOL" | "REPLYING" | "FALLBACK";

export interface BrainSettings {
  pulseStrength: number;
  wingSpeed: number;
  showWires: boolean;
  voiceCues: boolean;
  /** Use saved memories in new chats. Default: true. */
  longTermMemory?: boolean;
  /** Review the answer before showing it. Default: true. */
  selfCheck?: boolean;
}

export interface SocketPoint {
  x: number;
  y: number;
}

export interface HeadCalloutPoints {
  /** Upper-left helmet brow/temple near the dragonfly's head (container-local px). */
  upperLeft: SocketPoint;
  /** Lower-right jaw/cheek edge below the right compound eye (container-local px). */
  lowerRight: SocketPoint;
  width: number;
  height: number;
}

export type SlotHealthStatus = "ok" | "failed";

export interface SlotHealth {
  status: SlotHealthStatus;
  /** Short friendly result from the last connection test or chat. */
  message?: string;
  checkedAt?: string;
}
