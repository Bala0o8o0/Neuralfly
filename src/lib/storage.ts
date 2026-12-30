import type {
  ActivityItem,
  ApiKeySlot,
  Assistant,
  BrainSettings,
  ToolKeys,
} from "@/types/neuralfly";

export const STORAGE_KEYS = {
  apiKeys: "neuralfly_api_keys_v2",
  assistants: "neuralfly_assistants_v1",
  activeAssistant: "neuralfly_active_assistant_v1",
  threads: "neuralfly_threads_v1",
  settings: "neuralfly_settings_v1",
  activity: "neuralfly_activity_v1",
  theme: "neuralfly_theme_v1",
  activeThread: "neuralfly_active_thread_v1",
  memories: "neuralfly_memory_v1",
  notes: "neuralfly_notes_v1",
  slotHealth: "neuralfly_slot_health_v1",
  priceWatch: "neuralfly_price_watch_v1",
  toolKeys: "neuralfly_tool_keys_v1",
  artifacts: "neuralfly_artifacts_v1",
} as const;

/** Free-plan friendly: up to 3 model providers (1 primary + 2 backups). */
export const MAX_API_KEY_SLOTS = 3;

function clampApiKeys(slots: ApiKeySlot[]): ApiKeySlot[] {
  return slots.slice(0, MAX_API_KEY_SLOTS).map((slot, index) => ({
    ...slot,
    slotNumber: index + 1,
  }));
}

export const DEFAULT_API_KEYS: ApiKeySlot[] = [
  {
    id: "slot-1",
    slotNumber: 1,
    provider: "openrouter",
    label: "OpenRouter",
    model: "google/gemini-2.5-flash",
    apiKey: "",
    enabled: true,
  },
  {
    id: "slot-2",
    slotNumber: 2,
    provider: "groq",
    label: "Groq",
    model: "llama-3.3-70b-versatile",
    apiKey: "",
    enabled: true,
  },
  {
    id: "slot-3",
    slotNumber: 3,
    provider: "nvidia",
    label: "NVIDIA NIM",
    model: "meta/llama-3.3-70b-instruct",
    apiKey: "",
    enabled: true,
  },
];

export const DEFAULT_ASSISTANTS: Assistant[] = [
  {
    id: "asst-general",
    name: "General Helper",
    role: "Everyday questions & planning",
    instructions:
      "You are a friendly, clear, and practical AI agent. Use your tools when helpful to search the web, read webpages, and do exact math. When the user asks to save something, use the note tool; ask before doing it.",
    tools: ["web", "math", "actions"],
  },
  {
    id: "asst-writer",
    name: "Writing Coach",
    role: "Emails, drafts & clear copy",
    instructions:
      "You help users write clearly in natural, everyday English. Offer concise edits and strong structure.",
    tools: ["web"],
  },
  {
    id: "asst-planner",
    name: "Planner",
    role: "Checklists, goals & next steps",
    instructions:
      "You turn messy ideas into simple, actionable step-by-step plans and checklists.",
    tools: ["math", "web"],
  },
];

export const DEFAULT_TOOL_KEYS: ToolKeys = {
  tavily: "",
  jina: "",
  github: "",
  notion: "",
  e2b: "",
  googleAccessToken: "",
  imageApiKey: "",
  googleClientId: "",
  googleClientSecret: "",
  googleRefreshToken: "",
  googleTokenExpiresAt: "",
  supabaseUrl: "",
  supabaseAnonKey: "",
  sheetsSpreadsheetId: "",
  sheetsApiKey: "",
  sheetsRange: "",
  homeAssistantUrl: "",
  homeAssistantToken: "",
};

export const DEFAULT_SETTINGS: BrainSettings = {
  pulseStrength: 1.0,
  wingSpeed: 1.0,
  showWires: true,
  voiceCues: true,
  longTermMemory: true,
  selfCheck: true,
};

export const DEFAULT_ACTIVITY: ActivityItem[] = [
  { id: "act-1", text: "Workspace ready", time: "12:14 PM", kind: "success" },
  { id: "act-2", text: "Failover standby ready", time: "12:15 PM", kind: "info" },
];

export function loadApiKeys(): ApiKeySlot[] {
  if (typeof window === "undefined") return DEFAULT_API_KEYS;
  try {
    const v2 = window.localStorage.getItem(STORAGE_KEYS.apiKeys);
    if (v2) {
      const parsed = JSON.parse(v2) as ApiKeySlot[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return clampApiKeys(parsed);
      }
    }
    const v1 = window.localStorage.getItem("neuralfly_api_keys_v1");
    if (v1) {
      const oldSlots = JSON.parse(v1) as ApiKeySlot[];
      if (oldSlots.some((s) => s.apiKey.trim().length > 0)) {
        return DEFAULT_API_KEYS.map((slot) => {
          const match = oldSlots.find((o) => o.provider === slot.provider);
          return match
            ? { ...slot, apiKey: match.apiKey, enabled: match.enabled, model: match.model || slot.model }
            : slot;
        });
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_API_KEYS;
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}
