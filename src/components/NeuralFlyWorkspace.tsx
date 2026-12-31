"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { UserButton } from "@clerk/nextjs";
import {
  Activity,
  Bot,
  Brain,
  CheckCircle2,
  ChevronUp,
  Circle,
  Code2,
  Download,
  FileText,
  History,
  Layers,
  ListTodo,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  Minimize2,
  Moon,
  MoreHorizontal,
  Paperclip,
  Play,
  Plus,
  Send,
  Square,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import { CircuitBackground } from "@/components/CircuitBackground";
import { DragonflyModel } from "@/components/DragonflyModel";
import { HeadCallouts } from "@/components/HeadCallouts";
import { PanelFrame } from "@/components/PanelFrame";
import { looksLikeOpenUI, OpenUIReply } from "@/components/OpenUIReply";
import { hasBrandLogo, ProviderLogo } from "@/components/ProviderLogo";
import { WireOverlay } from "@/components/WireOverlay";
import {
  ActivityView,
  AgentBuilderView,
  MemoryModal,
  SettingsModal,
  SlotConfigModal,
} from "@/components/WorkspaceSubViews";
import {
  playInsectResponsePulse,
  playInsectThinkingPulse,
  playMachineCue,
  stopMachineAudio,
} from "@/lib/voice-cues";
import {
  DEFAULT_ACTIVITY,
  DEFAULT_API_KEYS,
  DEFAULT_ASSISTANTS,
  DEFAULT_SETTINGS,
  DEFAULT_TOOL_KEYS,
  loadApiKeys,
  loadFromStorage,
  saveToStorage,
  STORAGE_KEYS,
} from "@/lib/storage";
import type {
  ActivityItem,
  AgentMode,
  AgentTask,
  ApiKeySlot,
  Assistant,
  AttachmentPart,
  BrainSettings,
  ChatMessage,
  GeneratedArtifact,
  LocalChatThread,
  MemoryItem,
  NoteItem,
  PendingApproval,
  SlotHealth,
  SocketPoint,
  HeadCalloutPoints,
  ThemeMode,
  ToolExecutionStep,
  ToolKeys,
  ToolPermission,
} from "@/types/neuralfly";

const ALL_PERMISSIONS: ToolPermission[] = [
  "web",
  "math",
  "actions",
  "papers",
  "factcheck",
  "website",
  "youtube",
  "shopping",
  "brief",
  "prices",
  "places",
  "files",
  "fitness",
  "pricewatch",
  "gmail",
  "calendar",
  "drive",
  "notion",
  "github",
  "code",
  "speech",
];

function normaliseEnabledTools(tools?: ToolPermission[]): ToolPermission[] {
  const wanted = new Set(tools && tools.length > 0 ? tools : ["web", "math"]);
  if (wanted.has("web")) {
    wanted.add("papers");
    wanted.add("factcheck");
    wanted.add("website");
    wanted.add("youtube");
    wanted.add("shopping");
  }
  if (wanted.has("math")) wanted.add("prices");
  if (wanted.has("actions")) wanted.add("files");
  return ALL_PERMISSIONS.filter((t) => wanted.has(t));
}

interface PriceWatchItem {
  id: string;
  symbol: string;
  target: number;
  direction: "below" | "above";
  label?: string;
  lastChecked?: string;
  lastPrice?: number;
}

type MainTab = "chat" | "agents" | "activity";

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

const QUICK_STARTS: { label: string; prompt: string }[] = [
  {
    label: "Today's news",
    prompt:
      "What are the top news stories today? Give me a short summary with sources.",
  },
  {
    label: "Plan my day",
    prompt: "Help me plan my day with clear priorities and next steps.",
  },
  {
    label: "Draft an email",
    prompt:
      "Draft a short, friendly email. Ask me who it is for and what it should say.",
  },
];

/** Pulsing status ring: warm white/gold ready, gold working, orange failover. */
function StatusOrb({ mode }: { mode: AgentMode }) {
  const isIdle = mode === "IDLE";
  const isFail = mode === "FALLBACK";
  const core = isIdle
    ? "bg-amber-300 shadow-[0_0_8px_rgba(253,224,71,0.85)]"
    : isFail
      ? "bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.95)]"
      : "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.95)]";
  const ring = isIdle
    ? "border-amber-200/70"
    : isFail
      ? "border-orange-400/80"
      : "border-amber-300/80";

  return (
    <span className="relative inline-flex h-3 w-3 shrink-0 items-center justify-center">
      <span
        className={`nf-orb-ring absolute inset-0 rounded-full border ${ring}`}
      />
      <span className={`nf-orb-core relative h-2 w-2 rounded-full ${core}`} />
    </span>
  );
}

/** Render a streaming reply with a soft gold glow on its newest word. */
function renderStreamingContent(content: string): ReactNode {
  const match = content.match(/(\S+)$/);
  if (!match) return content;
  const head = content.slice(0, content.length - match[0].length);
  return (
    <>
      {head}
      <span className="nf-new-token">{match[0]}</span>
    </>
  );
}

type DragonFx = {
  replyStart: number;
  replyChunk: number;
  replyDone: number;
  replyError: number;
  failover: number;
  assistantSwitch: number;
  newChat: number;
  tool: number;
};

/** Keep uploads safe for Vercel's ~4.5 MB request limit (base64 adds ~33%). */
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

type ApprovalResumeInfo = {
  approvalId: string;
  approved: boolean;
  toolName?: string;
  label?: string;
  detail?: string;
  decisions: Record<string, boolean>;
};

export function NeuralFlyWorkspace() {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [mainTab, setMainTab] = useState<MainTab>("chat");
  const [expanded, setExpanded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingSlotIdx, setEditingSlotIdx] = useState<number | null>(null);
  const [agentMode, setAgentMode] = useState<AgentMode>("IDLE");
  const [dragonThought, setDragonThought] = useState<string>("CORE ONLINE");
  const [resetSignal, setResetSignal] = useState(0);
  const [dragonFx, setDragonFx] = useState<DragonFx>({
    replyStart: 0,
    replyChunk: 0,
    replyDone: 0,
    replyError: 0,
    failover: 0,
    assistantSwitch: 0,
    newChat: 0,
    tool: 0,
  });
  const lastChunkFxRef = useRef(0);

  const [apiKeys, setApiKeys] = useState<ApiKeySlot[]>(DEFAULT_API_KEYS);
  const [slotHealth, setSlotHealth] = useState<Record<string, SlotHealth>>({});
  const [healthSaving, setHealthSaving] = useState(false);
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(0);
  const [assistants, setAssistants] = useState<Assistant[]>(DEFAULT_ASSISTANTS);
  const [activeAssistantId, setActiveAssistantId] = useState<string>(
    DEFAULT_ASSISTANTS[0].id,
  );
  const [settings, setSettings] = useState<BrainSettings>(DEFAULT_SETTINGS);
  const [toolKeys, setToolKeys] = useState<ToolKeys>(DEFAULT_TOOL_KEYS);
  const [activity, setActivity] = useState<ActivityItem[]>(DEFAULT_ACTIVITY);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>(
    [],
  );
  const [hydrated, setHydrated] = useState(false);

  const [threads, setThreads] = useState<LocalChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | undefined>(
    undefined,
  );
  const [threadsMenuOpen, setThreadsMenuOpen] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<
    AttachmentPart[]
  >([]);
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachError, setAttachError] = useState("");
  const [priceWatch, setPriceWatch] = useState<PriceWatchItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [liveToolSteps, setLiveToolSteps] = useState<ToolExecutionStep[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);

  // Chat menus
  const [toolsOpen, setToolsOpen] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);

  // 3D dome socket -> Main card left edge connector + 3D head pointer callouts
  const [domeSocket, setDomeSocket] = useState<SocketPoint | null>(null);
  const [headCallouts, setHeadCallouts] = useState<HeadCalloutPoints | null>(
    null,
  );
  const [chatCardTarget, setChatCardTarget] = useState<SocketPoint | null>(
    null,
  );

  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatCardRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const threadsMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pendingResumeRef = useRef<{
    approvalId: string;
    toolName: string;
    label: string;
    detail: string;
  } | null>(null);

  const isDark = theme === "dark";

  const measureChatTarget = useCallback(() => {
    const el = chatCardRef.current;
    if (!el) {
      setChatCardTarget((prev) => (prev ? null : prev));
    } else {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setChatCardTarget((prev) => (prev ? null : prev));
      } else {
        const feedEl = el.querySelector(
          "[data-chat-feed='true']",
        ) as HTMLElement | null;
        const feedRect = feedEl?.getBoundingClientRect();
        const targetY =
          feedRect && feedRect.height > 0 ? feedRect.top - 16 : rect.top + 38;

        const nextTarget: SocketPoint = {
          x: rect.left,
          y: Math.max(rect.top + 34, Math.min(rect.bottom - 60, targetY)),
        };
        setChatCardTarget((prev) =>
          prev &&
          Math.abs(prev.x - nextTarget.x) < 0.5 &&
          Math.abs(prev.y - nextTarget.y) < 0.5
            ? prev
            : nextTarget,
        );
      }
    }
  }, []);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(measureChatTarget);
    window.addEventListener("resize", measureChatTarget);
    window.addEventListener("scroll", measureChatTarget, true);
    const el = chatCardRef.current;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measureChatTarget)
        : null;
    if (ro && el) ro.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measureChatTarget);
      window.removeEventListener("scroll", measureChatTarget, true);
      ro?.disconnect();
    };
  }, [measureChatTarget, mainTab]);

  // Hydrate persisted state from localStorage
  useEffect(() => {
    const id = window.setTimeout(() => {
      const savedTheme = loadFromStorage<ThemeMode>(STORAGE_KEYS.theme, "dark");
      setTheme(savedTheme === "light" ? "light" : "dark");
      const loadedKeys = loadApiKeys();
      setApiKeys(loadedKeys);
      setSlotHealth(
        loadFromStorage<Record<string, SlotHealth>>(
          STORAGE_KEYS.slotHealth,
          {},
        ),
      );
      setToolKeys({
        ...DEFAULT_TOOL_KEYS,
        ...loadFromStorage<ToolKeys>(STORAGE_KEYS.toolKeys, DEFAULT_TOOL_KEYS),
      });
      setPriceWatch(
        loadFromStorage<PriceWatchItem[]>(STORAGE_KEYS.priceWatch, []),
      );
      const savedAssts = loadFromStorage(
        STORAGE_KEYS.assistants,
        DEFAULT_ASSISTANTS,
      );
      setAssistants(savedAssts.length ? savedAssts : DEFAULT_ASSISTANTS);
      setActiveAssistantId(
        loadFromStorage(
          STORAGE_KEYS.activeAssistant,
          savedAssts[0]?.id ?? DEFAULT_ASSISTANTS[0].id,
        ),
      );
      setSettings({
        ...DEFAULT_SETTINGS,
        ...loadFromStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS),
      });
      setActivity(loadFromStorage(STORAGE_KEYS.activity, DEFAULT_ACTIVITY));
      setMemories(loadFromStorage<MemoryItem[]>(STORAGE_KEYS.memories, []));
      setNotes(loadFromStorage<NoteItem[]>(STORAGE_KEYS.notes, []));
      const savedThreads = loadFromStorage<LocalChatThread[]>(
        STORAGE_KEYS.threads,
        [],
      );
      setThreads(savedThreads);
      const savedThreadId = loadFromStorage<string | undefined>(
        STORAGE_KEYS.activeThread,
        undefined,
      );
      if (savedThreadId) {
        const match = savedThreads.find((t) => t.id === savedThreadId);
        if (match) {
          setActiveThreadId(match.id);
          setMessages(match.messages);
        }
      }
      setHydrated(true);
      measureChatTarget();
    }, 0);
    return () => window.clearTimeout(id);
  }, [measureChatTarget]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    if (hydrated) {
      saveToStorage(STORAGE_KEYS.theme, theme);
    }
  }, [theme, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.apiKeys, apiKeys);
  }, [apiKeys, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.assistants, assistants);
  }, [assistants, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.slotHealth, slotHealth);
  }, [slotHealth, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.priceWatch, priceWatch);
  }, [priceWatch, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.toolKeys, toolKeys);
  }, [toolKeys, hydrated]);

  const markSlotHealth = useCallback((slotId: string, health: SlotHealth) => {
    setSlotHealth((prev) => ({ ...prev, [slotId]: health }));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.activeAssistant, activeAssistantId);
  }, [activeAssistantId, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.threads, threads);
  }, [threads, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.settings, settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.activity, activity);
  }, [activity, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.memories, memories);
  }, [memories, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.notes, notes);
  }, [notes, hydrated]);

  useEffect(() => {
    if (messages.length > 0 || sending) {
      chatEndRef.current?.scrollIntoView({
        behavior: sending ? "auto" : "smooth",
      });
    }
  }, [messages, sending]);

  // Price Watch: while this tab is open, gently re-check watched symbols via the free market endpoint.
  useEffect(() => {
    if (!hydrated || priceWatch.length === 0) return;
    let cancelled = false;
    const check = async () => {
      const symbols = [...new Set(priceWatch.map((w) => w.symbol))];
      try {
        const res = await fetch("/api/market", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symbols }),
        });
        const data = (await res.json().catch(() => null)) as {
          quotes?: Array<{ symbol: string; price: number | null }>;
        } | null;
        if (cancelled || !data?.quotes) return;
        const bySymbol = new Map(
          data.quotes.map((q) => [q.symbol.toUpperCase(), q.price]),
        );
        setPriceWatch((prev) =>
          prev.map((item) => {
            const price =
              bySymbol.get(item.symbol.toUpperCase()) ?? item.lastPrice;
            const hit =
              typeof price === "number" &&
              (item.direction === "below"
                ? price <= item.target
                : price >= item.target);
            if (hit) {
              pushLog(
                `${item.label || item.symbol} reached ${price} (target ${item.target})`,
                "success",
              );
              playMachineCue("done", settings.voiceCues ?? true, "Price alert");
            }
            return {
              ...item,
              lastPrice: typeof price === "number" ? price : item.lastPrice,
              lastChecked: new Date().toISOString(),
            };
          }),
        );
      } catch {
        // Price watch is best-effort while the tab stays open.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, priceWatch.length]);

  // Let the agent arm a price watch from chat text like "watch BTC-USD below 60000".
  useEffect(() => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const text = lastUser?.content ?? "";
    const match = text.match(
      /watch\s+([A-Za-z0-9.\-^/=]+)\s+(below|above|under|over)\s+([0-9]+(?:\.[0-9]+)?)/i,
    );
    if (!match) return;
    const symbol = match[1].toUpperCase();
    const direction = /below|under/i.test(match[2]) ? "below" : "above";
    const target = Number(match[3]);
    if (!Number.isFinite(target) || target <= 0) return;
    setPriceWatch((prev) => {
      if (
        prev.some(
          (w) =>
            w.symbol.toUpperCase() === symbol &&
            w.direction === direction &&
            w.target === target,
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          id: `pw-${Date.now()}`,
          symbol,
          target,
          direction,
          label: symbol,
        },
      ];
    });
  }, [messages]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (toolsRef.current && !toolsRef.current.contains(target)) {
        setToolsOpen(false);
      }
      if (chatMenuRef.current && !chatMenuRef.current.contains(target)) {
        setChatMenuOpen(false);
      }
      if (threadsMenuRef.current && !threadsMenuRef.current.contains(target)) {
        setThreadsMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const activeAssistant = useMemo(
    () =>
      assistants.find((a) => a.id === activeAssistantId) ??
      assistants[0] ??
      DEFAULT_ASSISTANTS[0],
    [assistants, activeAssistantId],
  );

  const activeSlot =
    apiKeys[activeSlotIdx] ?? apiKeys[0] ?? DEFAULT_API_KEYS[0];

  const hasAnyConnectedKey = apiKeys.some(
    (slot) =>
      slot.enabled &&
      (slot.provider === "custom"
        ? Boolean(slot.baseUrl?.trim() && slot.model?.trim())
        : slot.provider === "cloudflare"
          ? Boolean(slot.apiKey.trim() && slot.accountId?.trim())
          : slot.apiKey.trim().length > 0),
  );

  const pushLog = useCallback(
    (text: string, kind: ActivityItem["kind"] = "info") => {
      setActivity((prev) => [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text,
          time: formatTimeNow(),
          kind,
        },
        ...prev.slice(0, 7),
      ]);
    },
    [],
  );

  const bumpFx = useCallback((key: keyof DragonFx) => {
    setDragonFx((prev) => ({ ...prev, [key]: prev[key] + 1 }));
  }, []);

  useEffect(() => {
    if (!hydrated || !activeThreadId || messages.length === 0) return;
    const firstUser = messages.find((m) => m.role === "user")?.content ?? "";
    const title =
      firstUser.replace(/\s+/g, " ").trim().slice(0, 48) || "New conversation";
    setThreads((prev) => {
      const existing = prev.find((t) => t.id === activeThreadId);
      const updatedThread: LocalChatThread = {
        id: activeThreadId,
        title: existing?.title || title,
        updatedAt: formatTimeNow(),
        assistantId: activeAssistantId,
        messages,
      };
      if (existing) {
        return [updatedThread, ...prev.filter((t) => t.id !== activeThreadId)];
      }
      return [updatedThread, ...prev.slice(0, 29)];
    });
  }, [messages, activeThreadId, activeAssistantId, hydrated]);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      pushLog(`Switched to ${next} mode`, "info");
      return next;
    });
  };

  const handleNewChat = useCallback(() => {
    setActiveThreadId(undefined);
    saveToStorage(STORAGE_KEYS.activeThread, "");
    setMessages([]);
    setLiveToolSteps([]);
    setAgentMode("IDLE");
    setDragonThought("NEW SESSION READY");
    bumpFx("newChat");
    pushLog("Started new chat", "info");
    setThreadsMenuOpen(false);
    setChatMenuOpen(false);
  }, [bumpFx, pushLog]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      setThreadsMenuOpen(false);
      const match = threads.find((t) => t.id === threadId);
      setActiveThreadId(threadId);
      saveToStorage(STORAGE_KEYS.activeThread, threadId);
      setMessages(match?.messages ?? []);
      setMainTab("chat");
      pushLog("Loaded saved chat", "info");
    },
    [pushLog, threads],
  );

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(undefined);
        saveToStorage(STORAGE_KEYS.activeThread, "");
        setMessages([]);
      }
      pushLog("Deleted chat", "info");
    },
    [activeThreadId, pushLog],
  );

  const handleSend = async (
    overrideText?: string,
    resume?: ApprovalResumeInfo,
  ) => {
    const text = (overrideText ?? input).trim();
    if ((!text && pendingAttachments.length === 0) || sending) return;
    pendingResumeRef.current = null;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text || "Please read the attached file.",
      timestamp: formatTimeNow(),
      attachments:
        pendingAttachments.length > 0 ? pendingAttachments : undefined,
    };
    const sentAttachments = pendingAttachments;

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setLiveToolSteps([]);
    setPendingApprovals([]);
    setPendingAttachments([]);
    setAttachError("");
    if (!overrideText) {
      setInput("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }
    setSending(true);
    setAgentMode("THINKING");
    setDragonThought("ANALYZING REQUEST");
    playMachineCue("thinking", settings.voiceCues ?? true, "Analyzing");

    const controller = new AbortController();
    abortRef.current = controller;

    // Start failover chain from the currently selected slot, wrapping around remaining slots
    const orderedKeys = [
      ...apiKeys.slice(activeSlotIdx),
      ...apiKeys.slice(0, activeSlotIdx),
    ];

    const assistantId = `a-${Date.now()}`;
    const streamState: {
      started: boolean;
      error: string | null;
      usedTools: boolean;
    } = {
      started: false,
      error: null,
      usedTools: false,
    };
    let accumulatedTools: ToolExecutionStep[] = [];
    let accumulatedTasks: AgentTask[] = [];
    let accumulatedArtifacts: GeneratedArtifact[] = [];

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: nextMessages
            .filter((m) => m.content.trim().length > 0)
            .map((m) => ({
              role: m.role,
              content: m.content,
            })),
          threadId: activeThreadId,
          assistantId: activeAssistant.id,
          systemPrompt: activeAssistant.instructions,
          apiKeys: orderedKeys,
          enabledTools: normaliseEnabledTools(activeAssistant.tools),
          attachments: sentAttachments,
          toolKeys: {
            tavily: toolKeys.tavily?.trim() || undefined,
            jina: toolKeys.jina?.trim() || undefined,
            github: toolKeys.github?.trim() || undefined,
            notion: toolKeys.notion?.trim() || undefined,
            e2b: toolKeys.e2b?.trim() || undefined,
            googleAccessToken: toolKeys.googleAccessToken?.trim() || undefined,
            imageApiKey: toolKeys.imageApiKey?.trim() || undefined,
          },
          memories:
            settings.longTermMemory === false
              ? []
              : memories.map((m) => m.text),
          agentOptions: {
            useMemory:
              activeAssistant.memory !== false &&
              settings.longTermMemory !== false,
            usePlan: activeAssistant.planTasks !== false,
            selfCheck:
              activeAssistant.selfCheck !== false &&
              settings.selfCheck !== false,
          },
          stream: true,
          ...(resume
            ? {
                approvalDecisions: resume.decisions,
                approvalResume: {
                  approvalId: resume.approvalId,
                  approved: resume.approved,
                  toolName: resume.toolName,
                  label: resume.label,
                  detail: resume.detail,
                },
              }
            : {}),
        }),
      });

      const contentType = res.headers.get("content-type") ?? "";
      if (
        !res.ok ||
        !res.body ||
        !contentType.includes("application/x-ndjson")
      ) {
        const data = (await res.json().catch(() => ({ error: "" }))) as {
          error?: string;
          attempts?: string[];
        };
        const attemptDetails =
          Array.isArray(data.attempts) && data.attempts.length > 0
            ? `\n\n**What happened:**\n${data.attempts.map((a) => `- ${a}`).join("\n")}`
            : "";
        bumpFx("replyError");
        setAgentMode("IDLE");
        setDragonThought("KEY REQUIRED");
        playMachineCue("error", settings.voiceCues ?? true, "Check API keys");
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content:
              (data.error ||
                "No API keys saved yet. Open Backup Models to add a key.") +
              attemptDetails,
            timestamp: formatTimeNow(),
          },
        ]);
        if (Array.isArray(data.attempts) && data.attempts.length > 0) {
          for (const a of data.attempts) {
            pushLog(a, "fallback");
            const slotNumber = Number(a.match(/^Slot\s+(\d+)/i)?.[1] ?? NaN);
            const failedSlot = apiKeys.find((s) => s.slotNumber === slotNumber);
            if (failedSlot) {
              markSlotHealth(failedSlot.id, {
                status: "failed",
                message: a.slice(0, 180),
                checkedAt: new Date().toISOString(),
              });
            }
          }
        } else {
          pushLog("Check API keys", "fallback");
        }
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const handleEvent = (raw: string) => {
        const line = raw.trim();
        if (!line) return;
        let ev: {
          type?: string;
          text?: string;
          modelUsed?: string;
          slotNumber?: number;
          usedFallback?: boolean;
          threadId?: string;
          toolCallId?: string;
          toolName?: string;
          label?: string;
          status?: "done" | "error";
          summary?: string;
          voiceCue?: string;
          memoryUpdated?: boolean;
          message?: string;
          tasks?: AgentTask[];
          data?: unknown;
          artifact?: GeneratedArtifact;
          approvalId?: string;
          detail?: string;
          approved?: boolean;
          reason?: string;
        };
        try {
          ev = JSON.parse(line);
        } catch {
          return;
        }

        if (ev.type === "start") {
          streamState.started = true;
          streamState.error = null;
          if (ev.threadId) {
            setActiveThreadId(ev.threadId);
            saveToStorage(STORAGE_KEYS.activeThread, ev.threadId);
          }
          const respondedIdx = apiKeys.findIndex(
            (s) => s.slotNumber === ev.slotNumber,
          );
          if (respondedIdx >= 0) {
            setActiveSlotIdx(respondedIdx);
            const respondedSlot = apiKeys[respondedIdx];
            if (respondedSlot) {
              markSlotHealth(respondedSlot.id, {
                status: "ok",
                message: `Working (${respondedSlot.model})`,
                checkedAt: new Date().toISOString(),
              });
            }
          }
          const name = (ev.modelUsed ?? "").split(" · ")[0];
          setAgentMode(ev.usedFallback ? "FALLBACK" : "REPLYING");
          setDragonThought(
            ev.usedFallback ? `REROUTED :: ${name}` : `LINKED :: ${name}`,
          );
          bumpFx("replyStart");
          if (ev.usedFallback) {
            bumpFx("failover");
            playMachineCue(
              "failover",
              settings.voiceCues ?? true,
              `Switching to ${name}`,
            );
          }
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              content: "",
              timestamp: formatTimeNow(),
              modelUsed: ev.modelUsed,
              usedFallback: ev.usedFallback,
              toolSteps: [],
              streaming: true,
            },
          ]);
          pushLog(
            ev.usedFallback ? `Switched to ${name}` : `Replied via ${name}`,
            ev.usedFallback ? "fallback" : "success",
          );
        } else if (ev.type === "tool-call" && ev.toolName) {
          streamState.usedTools = true;
          const step: ToolExecutionStep = {
            id: ev.toolCallId || `tc-${Date.now()}`,
            toolName: ev.toolName,
            label: ev.label || "Working...",
            status: "running",
          };
          accumulatedTools = [...accumulatedTools, step];
          setLiveToolSteps(accumulatedTools);
          setAgentMode("TOOL");
          setDragonThought(step.label.replace(/\.\.\.$/, ""));
          bumpFx("tool");
          playMachineCue(
            "tool",
            settings.voiceCues ?? true,
            ev.voiceCue || step.label.replace(/\.\.\.$/, ""),
          );
          pushLog(step.label.replace(/\.\.\.$/, ""), "info");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, toolSteps: accumulatedTools } : m,
            ),
          );
        } else if (ev.type === "tool-result" && ev.toolName) {
          accumulatedTools = accumulatedTools.map((t) =>
            t.id === ev.toolCallId
              ? {
                  ...t,
                  label: ev.label || t.label,
                  status: ev.status === "error" ? "error" : "done",
                  summary: ev.summary,
                }
              : t,
          );
          setLiveToolSteps(accumulatedTools);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, toolSteps: accumulatedTools } : m,
            ),
          );
          const resultData = ev.data as Record<string, unknown> | undefined;
          if (
            ev.toolName === "save_memory" &&
            resultData?.saved &&
            typeof resultData.text === "string"
          ) {
            const fact = resultData.text.trim();
            if (fact) {
              const norm = (s: string) =>
                s
                  .toLowerCase()
                  .replace(/[^a-z0-9 ]/g, " ")
                  .replace(/\s+/g, " ")
                  .trim();
              setMemories((prev) =>
                prev.some((m) => norm(m.text) === norm(fact))
                  ? prev
                  : [
                      {
                        id: `mem-${Date.now()}`,
                        text: fact,
                        createdAt: formatTimeNow(),
                      },
                      ...prev,
                    ].slice(0, 40),
              );
              pushLog("Saved to memory", "success");
            }
          }
          if (
            ev.toolName === "save_note" &&
            resultData?.saved &&
            typeof resultData.title === "string" &&
            typeof resultData.body === "string"
          ) {
            const noteTitle = resultData.title;
            const noteBody = resultData.body;
            setNotes((prev) =>
              [
                {
                  id: `note-${Date.now()}`,
                  title: noteTitle,
                  body: noteBody,
                  createdAt: formatTimeNow(),
                },
                ...prev,
              ].slice(0, 50),
            );
            pushLog("Saved a note", "success");
          }
          if (
            ev.toolName === "speak_status" &&
            resultData &&
            typeof resultData.text === "string" &&
            "speechSynthesis" in window
          ) {
            try {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(resultData.text);
              utterance.rate = 1;
              window.speechSynthesis.speak(utterance);
            } catch {
              // Browser speech is best-effort.
            }
          }
        } else if (ev.type === "artifact" && ev.artifact) {
          const artifact = ev.artifact as GeneratedArtifact;
          if (
            artifact &&
            typeof artifact.filename === "string" &&
            typeof artifact.content === "string" &&
            !accumulatedArtifacts.some((a) => a.id === artifact.id)
          ) {
            accumulatedArtifacts = [...accumulatedArtifacts, artifact];
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, artifacts: accumulatedArtifacts }
                  : m,
              ),
            );
            pushLog(`File ready: ${artifact.filename}`, "success");
          }
        } else if (ev.type === "tasks" && Array.isArray(ev.tasks)) {
          accumulatedTasks = ev.tasks;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, tasks: accumulatedTasks } : m,
            ),
          );
          const doneCount = accumulatedTasks.filter(
            (t) => t.status === "done",
          ).length;
          setDragonThought(`TASK ${doneCount}/${accumulatedTasks.length}`);
          pushLog(
            `Task list updated (${doneCount}/${accumulatedTasks.length} done)`,
            "info",
          );
        } else if (ev.type === "approval-request" && ev.approvalId) {
          setPendingApprovals((prev) => [
            ...prev.filter((a) => a.approvalId !== ev.approvalId),
            {
              approvalId: ev.approvalId as string,
              toolName: ev.toolName || "action",
              label: ev.label || "Needs your approval",
              detail: ev.detail || "",
            },
          ]);
          setDragonThought("WAITING FOR APPROVAL");
          pushLog("Waiting for your approval", "info");
        } else if (ev.type === "approval-resolved" && ev.approvalId) {
          setPendingApprovals((prev) =>
            prev.filter((a) => a.approvalId !== ev.approvalId),
          );
        } else if (ev.type === "paused") {
          if (ev.approvalId) {
            const pending = {
              approvalId: ev.approvalId as string,
              toolName: ev.toolName || "action",
              label: ev.label || "Needs your approval",
              detail: ev.detail || "",
            };
            pendingResumeRef.current = pending;
            setPendingApprovals((prev) => [
              ...prev.filter((a) => a.approvalId !== pending.approvalId),
              pending,
            ]);
          }
          setAgentMode("IDLE");
          setDragonThought("WAITING FOR APPROVAL");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    streaming: false,
                    content:
                      m.content ||
                      "I need your permission before I continue.",
                  }
                : m,
            ),
          );
        } else if (ev.type === "checking") {
          setAgentMode("THINKING");
          setDragonThought("CHECKING ANSWER");
        } else if (ev.type === "verification") {
          setAgentMode("THINKING");
          setDragonThought("VERIFYING PLAN");
        } else if (ev.type === "replace" && ev.text) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: ev.text as string, streaming: false }
                : m,
            ),
          );
        } else if (ev.type === "delta" && ev.text) {
          const chunk = ev.text;
          const now = performance.now();
          if (now - lastChunkFxRef.current > 90) {
            lastChunkFxRef.current = now;
            bumpFx("replyChunk");
          }
          playInsectResponsePulse(settings.voiceCues ?? true, chunk);
          setAgentMode("REPLYING");
          setDragonThought("TRANSMITTING");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: m.content + chunk, streaming: true }
                : m,
            ),
          );
        } else if (ev.type === "done") {
          bumpFx("replyDone");
          setLiveToolSteps([]);
          setPendingApprovals([]);
          setDragonThought("TASK COMPLETE");
          playMachineCue("done", settings.voiceCues ?? true, "Complete");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    streaming: false,
                    toolSteps: m.toolSteps?.map((s) =>
                      s.status === "running" ? { ...s, status: "done" } : s,
                    ),
                  }
                : m,
            ),
          );
          window.setTimeout(() => {
            setAgentMode("IDLE");
            setDragonThought("CORE ONLINE");
          }, 1400);
        } else if (ev.type === "error") {
          streamState.error = ev.message ?? "The reply was interrupted.";
          bumpFx("replyError");
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl = buffer.indexOf("\n");
        while (nl >= 0) {
          handleEvent(buffer.slice(0, nl));
          buffer = buffer.slice(nl + 1);
          nl = buffer.indexOf("\n");
        }
      }
      handleEvent(buffer);

      if (!streamState.started) {
        bumpFx("replyError");
        setAgentMode("IDLE");
        setDragonThought("FAILOVER EXHAUSTED");
        playMachineCue(
          "error",
          settings.voiceCues ?? true,
          "All models failed",
        );
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: "All configured API keys failed to respond.",
            timestamp: formatTimeNow(),
          },
        ]);
        pushLog("Check API keys", "fallback");
      } else if (streamState.error) {
        bumpFx("replyError");
        setLiveToolSteps([]);
        setDragonThought("Interrupted");
        const detail =
          streamState.error &&
          streamState.error !== "The reply was interrupted."
            ? `The reply was interrupted: ${streamState.error}`
            : "The reply was interrupted. Please try again.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  streaming: false,
                  toolSteps: m.toolSteps?.map((s) =>
                    s.status === "running" ? { ...s, status: "error" } : s,
                  ),
                  content: m.content || detail,
                }
              : m,
          ),
        );
        setAgentMode("IDLE");
        pushLog(streamState.error || "Reply interrupted", "fallback");
      }
    } catch (err) {
      const aborted =
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError");
      if (aborted) {
        setLiveToolSteps([]);
        setPendingApprovals([]);
        setAgentMode("IDLE");
        setDragonThought("PAUSED");
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  streaming: false,
                  paused: Boolean(m.tasks?.some((t) => t.status !== "done")),
                  toolSteps: m.toolSteps?.map((s) =>
                    s.status === "running" ? { ...s, status: "error" } : s,
                  ),
                }
              : m,
          ),
        );
        pushLog("Stopped by you", "info");
      } else {
        bumpFx("replyError");
        setAgentMode("IDLE");
        setDragonThought("Network error");
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: "Network error while sending message. Please try again.",
            timestamp: formatTimeNow(),
          },
        ]);
        pushLog("Network error", "fallback");
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  };

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const respondApproval = (approvalId: string, approved: boolean) => {
    const pending = pendingResumeRef.current;
    pendingResumeRef.current = null;
    setPendingApprovals((prev) =>
      prev.filter((a) => a.approvalId !== approvalId),
    );
    pushLog(approved ? "Approved action" : "Skipped action", "info");
    void handleSend(
      approved
        ? "Approved — please continue."
        : "Skipped — please continue without that action.",
      {
        approvalId,
        approved,
        toolName: pending?.toolName,
        label: pending?.label,
        detail: pending?.detail,
        decisions: { [approvalId]: approved },
      },
    );
  };

  const handleAddMemory = useCallback(
    (text: string) => {
      const fact = text.trim();
      if (!fact) return;
      const norm = (s: string) =>
        s
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      setMemories((prev) =>
        prev.some((m) => norm(m.text) === norm(fact))
          ? prev
          : [
              {
                id: `mem-${Date.now()}`,
                text: fact,
                createdAt: formatTimeNow(),
              },
              ...prev,
            ].slice(0, 40),
      );
      pushLog("Added a memory", "success");
    },
    [pushLog],
  );

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (pendingAttachments.length >= 4) {
      setAttachError("You can attach up to 4 files at a time.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setAttachError(
        `${file.name} is too large. Please use a file under 3 MB.`,
      );
      return;
    }
    setAttachBusy(true);
    setAttachError("");
    try {
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < buffer.length; i += chunk) {
        binary += String.fromCharCode(...buffer.subarray(i, i + chunk));
      }
      const base64 = window.btoa(binary);
      const res = await fetch("/api/extract-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          base64,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        attachment?: AttachmentPart;
        error?: string;
      } | null;
      if (!res.ok || !data?.attachment) {
        throw new Error(data?.error ?? "We could not read that file.");
      }
      setPendingAttachments((prev) => [
        ...prev,
        data.attachment as AttachmentPart,
      ]);
      pushLog(`Attached ${file.name}`, "success");
    } catch (err) {
      setAttachError(
        err instanceof Error ? err.message : "We could not read that file.",
      );
    } finally {
      setAttachBusy(false);
    }
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (ev: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (ev: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            onresult: (ev: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (!SpeechRec) {
      pushLog("Voice input unavailable in this browser", "info");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    setListening(true);
    setDragonThought("AUDIO SCAN ACTIVE");
    playMachineCue("listening", settings.voiceCues ?? true, "Listening");
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setDragonThought("CORE ONLINE");
    };
    rec.onend = () => {
      setListening(false);
      setDragonThought("CORE ONLINE");
    };
    rec.start();
  };

  const handleMakePrimary = (idx: number) => {
    if (idx <= 0 || idx >= apiKeys.length) return;
    setApiKeys((prev) => {
      const picked = prev[idx];
      const rest = prev.filter((_, i) => i !== idx);
      return [picked, ...rest].map((s, i) => ({ ...s, slotNumber: i + 1 }));
    });
    setActiveSlotIdx(0);
    pushLog(`${apiKeys[idx].label} set as primary`, "success");
  };

  const statusLabel =
    agentMode === "TOOL"
      ? "Working"
      : agentMode === "THINKING"
        ? "Thinking"
        : agentMode === "FALLBACK"
          ? "Failover"
          : agentMode === "REPLYING"
            ? "Replying"
            : listening
              ? "Listening"
              : "Ready";

  const wireActive =
    agentMode === "THINKING" ||
    agentMode === "TOOL" ||
    agentMode === "REPLYING" ||
    agentMode === "FALLBACK";

  // Full-width mode is only for Chat and Agent Builder.
  const isExpanded = expanded && mainTab !== "activity";

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (settingsOpen || memoryOpen || editingSlotIdx !== null) return;
      setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded, settingsOpen, memoryOpen, editingSlotIdx]);

  useEffect(() => {
    const voiceEnabled = settings.voiceCues ?? true;
    if (!voiceEnabled) return;
    if (
      agentMode !== "THINKING" &&
      agentMode !== "TOOL" &&
      agentMode !== "FALLBACK"
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      playInsectThinkingPulse(true);
    }, 680);
    return () => window.clearInterval(timer);
  }, [agentMode, settings.voiceCues]);

  const activeToolStep =
    liveToolSteps.find((step) => step.status === "running") ??
    liveToolSteps[liveToolSteps.length - 1];
  const activeToolLabel = activeToolStep
    ? activeToolStep.label.replace(/\.+$/, "")
    : undefined;
  const calloutActionText =
    agentMode !== "IDLE" ? dragonThought : listening ? "Listening" : "Ready";

  const navItems: {
    id: MainTab;
    label: string;
    icon: typeof MessageSquare;
  }[] = [
    { id: "chat", label: "Chat", icon: MessageSquare },
    { id: "agents", label: "Agent Builder", icon: Bot },
    { id: "activity", label: "Activity", icon: Activity },
  ];

  return (
    <div
      data-theme={theme}
      className={`relative flex min-h-screen w-full flex-col overflow-x-hidden transition-colors duration-300 lg:h-screen lg:overflow-hidden ${
        isDark ? "text-zinc-100" : "text-slate-900"
      }`}
    >
      <CircuitBackground theme={theme} />

      <WireOverlay
        visible={settings.showWires && mainTab === "chat" && !isExpanded}
        source={domeSocket}
        target={chatCardTarget}
        mode={agentMode}
        theme={theme}
        replyStartTick={dragonFx.replyStart}
        replyDoneTick={dragonFx.replyDone}
      />

      {/* TOP NAVIGATION BAR */}
      <header
        className={`relative z-30 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 sm:px-6 ${
          isDark
            ? "border-amber-400/20 bg-[#050505]/92 backdrop-blur-md"
            : "border-neutral-300/80 bg-[#f2f2f2]/88 backdrop-blur-md"
        }`}
      >
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="nf-chamfer flex h-9 w-9 shrink-0 items-center justify-center bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#d97706] p-1.5 shadow-[0_4px_16px_rgba(234,179,8,0.35)]">
            <img
              src="/neuralfly-logo.png"
              alt="NeuralFly"
              className="h-full w-full object-contain brightness-0"
              draggable={false}
            />
          </div>
          <div className="flex flex-col gap-1 leading-none">
            <span
              className={`font-display text-base font-bold uppercase tracking-[0.09em] sm:text-[18px] ${
                isDark ? "text-white" : "text-slate-950"
              }`}
            >
              NeuralFly
            </span>
            {/*<span
              className={`nf-kicker ${
                isDark ? "text-zinc-500" : "text-slate-500"
              }`}
            >
              Personal AI Workspace
            </span>*/}
          </div>
        </div>

        {/* Center: Machine View Tabs */}
        <nav
          aria-label="Workspace views"
          className={`order-3 flex w-full items-center justify-center gap-1 border p-1 md:order-2 md:w-auto ${
            isDark
              ? "border-white/10 bg-[#0a0a0a]"
              : "border-slate-300 bg-white"
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = mainTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMainTab(item.id)}
                className={`nf-chamfer inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium transition ${
                  active
                    ? isDark
                      ? "bg-gradient-to-b from-[#2a2110] to-[#151109] text-[#f6d265] shadow-[inset_0_-2px_0_#f5c443]"
                      : "bg-[#1f1f1f] text-white shadow-[inset_0_-2px_0_#eab308]"
                    : isDark
                      ? "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? (isDark ? "text-[#f6d265]" : "text-[#facc15]") : ""
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Status Module + Settings + Theme Toggle (rightmost last) */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          <div
            className={`inline-flex items-center gap-2 border px-3 py-1.5 ${
              isDark
                ? "border-white/10 bg-[#0a0a0a]"
                : "border-slate-300 bg-white"
            }`}
          >
            <StatusOrb mode={agentMode} />
            <span
              className={`nf-kicker ${
                isDark ? "text-zinc-200" : "text-slate-700"
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !(settings.voiceCues ?? true);
              if (!next) stopMachineAudio();
              else playMachineCue("wake", true, "Machine audio online");
              setSettings((prev) => ({ ...prev, voiceCues: next }));
            }}
            title={
              (settings.voiceCues ?? true)
                ? "Mute machine audio"
                : "Enable machine audio"
            }
            aria-label={
              (settings.voiceCues ?? true)
                ? "Mute machine audio"
                : "Enable machine audio"
            }
            className={`nf-chamfer flex h-8 w-8 items-center justify-center border transition ${
              isDark
                ? "border-white/10 bg-[#0a0a0a] text-zinc-300 hover:border-amber-400/45 hover:text-[#f5c443]"
                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:text-amber-700"
            }`}
          >
            {(settings.voiceCues ?? true) ? (
              <Volume2 className="h-3.5 w-3.5 text-[#f5c443]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Account avatar (Phase 2 Clerk): profile + sign-out menu.
              Sits left of Settings so the theme toggle stays rightmost. */}
          <div className="flex h-8 items-center">
            <UserButton />
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="3D Rig Settings"
            title="3D Rig Settings"
            className={`nf-chamfer inline-flex h-8 items-center gap-1.5 border px-2.5 transition ${
              isDark
                ? "border-white/10 bg-[#0a0a0a] text-zinc-300 hover:border-amber-400/45 hover:text-amber-300"
                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:text-slate-950"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="nf-kicker hidden sm:inline">3D Rig</span>
          </button>

          {/* Dark / Light Mode Toggle — rightmost item on navbar */}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className={`nf-chamfer inline-flex h-8 items-center gap-1.5 border px-2.5 text-xs font-medium transition ${
              isDark
                ? "border-amber-400/40 bg-[#12100a] text-amber-300 hover:border-amber-400/70 hover:bg-[#1c180e]"
                : "border-slate-400/80 bg-white text-slate-800 hover:border-slate-600 hover:bg-white"
            }`}
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <main
        className={`relative z-20 mx-auto grid w-full max-w-[1720px] flex-1 grid-cols-1 gap-4 px-4 py-4 transition-[grid-template-columns,gap] duration-500 ease-out sm:px-6 lg:min-h-0 lg:gap-5 lg:py-5 ${
          isExpanded
            ? "lg:gap-0 lg:grid-cols-[0%_minmax(0,1fr)]"
            : mainTab === "agents"
              ? "lg:grid-cols-[28%_minmax(0,1fr)]"
              : "lg:grid-cols-[40%_minmax(0,1fr)]"
        }`}
      >
        {/* LEFT COLUMN: 3D Dragonfly & Illuminated Pedestal + Bottom Selectors */}
        <section
          aria-hidden={isExpanded || undefined}
          className={`relative flex min-h-[380px] min-w-0 flex-col items-center justify-between py-1 transition-opacity duration-300 lg:min-h-0 ${
            isExpanded ? "pointer-events-none overflow-hidden opacity-0" : ""
          }`}
        >
          {/* Center 3D Dragonfly & Illuminated Launch Pad Pedestal */}
          <div className="relative z-10 my-1 h-[310px] w-full flex-1 sm:h-[360px] lg:my-0 lg:h-full">
            <HeadCallouts
              points={headCallouts}
              mode={agentMode}
              theme={theme}
              actionText={calloutActionText}
              slotNumber={activeSlotIdx + 1}
              modelLabel={activeSlot?.label || "AI Core"}
              toolLabel={activeToolLabel}
            />

            <DragonflyModel
              agentMode={agentMode}
              pulseStrength={settings.pulseStrength}
              wingSpeed={settings.wingSpeed}
              theme={theme}
              resetSignal={resetSignal}
              isListening={listening || input.trim().length > 0}
              onSocketsUpdate={setDomeSocket}
              onHeadCalloutsUpdate={setHeadCallouts}
              onDragonflyClick={() => {
                setMainTab("chat");
                textareaRef.current?.focus();
                setDragonThought("UNIT READY");
                playMachineCue(
                  "wake",
                  settings.voiceCues ?? true,
                  "System online",
                );
              }}
              replyStartTick={dragonFx.replyStart}
              replyChunkTick={dragonFx.replyChunk}
              replyDoneTick={dragonFx.replyDone}
              replyErrorTick={dragonFx.replyError}
              failoverTick={dragonFx.failover}
              assistantSwitchTick={dragonFx.assistantSwitch}
              newChatTick={dragonFx.newChat}
              toolTick={dragonFx.tool}
            />
          </div>

          {/* Bottom Failover Chain — round robot nodes, no cards, no labels */}
          <div className="relative z-30 flex w-full items-center justify-center py-1">
            <div className="flex items-start justify-center gap-2 sm:gap-3">
              {apiKeys.map((slot, idx) => {
                const isActive = idx === activeSlotIdx;
                const hasKey =
                  slot.enabled &&
                  (slot.provider === "custom"
                    ? Boolean(slot.baseUrl?.trim() && slot.model?.trim())
                    : slot.provider === "cloudflare"
                      ? Boolean(slot.apiKey.trim() && slot.accountId?.trim())
                      : slot.apiKey.trim().length > 0);
                const roleText = idx === 0 ? "starts chat" : `backup ${idx}`;
                const health = slotHealth[slot.id];

                return (
                  <button
                    key={slot.id}
                    type="button"
                    data-slot-index={idx}
                    onClick={() => setEditingSlotIdx(idx)}
                    aria-pressed={isActive}
                    aria-label={`${slot.label}, ${roleText}. Click to set up.`}
                    aria-haspopup="dialog"
                    title={`${slot.label} · ${roleText} · Click to set up`}
                    className="group flex w-[68px] flex-col items-center gap-2"
                  >
                    <span
                      className={`nf-node ${
                        isActive
                          ? "nf-node-active text-[#f5c443]"
                          : isDark
                            ? "text-zinc-200 group-hover:text-amber-200"
                            : "text-zinc-700 group-hover:text-slate-950"
                      }`}
                    >
                      <ProviderLogo
                        provider={slot.provider}
                        className={
                          hasBrandLogo(slot.provider)
                            ? "h-[18px] w-[18px]"
                            : "h-5 w-5"
                        }
                      />
                      <span
                        title={
                          hasKey
                            ? health?.status === "failed"
                              ? `Needs attention: ${health.message ?? "last test failed"}`
                              : health?.status === "ok"
                                ? "Working"
                                : "Key connected — click robot to test"
                            : isActive
                              ? "Selected node — click robot to add your free key"
                              : "No key added yet — click robot to add one"
                        }
                        className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 ${
                          isDark ? "border-[#080808]" : "border-[#ededed]"
                        } ${
                          hasKey && health?.status === "failed"
                            ? "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]"
                            : hasKey
                              ? "bg-amber-400 shadow-[0_0_6px_rgba(245,196,67,0.85)]"
                              : isActive
                                ? isDark
                                  ? "bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)]"
                                  : "bg-amber-300 shadow-[0_0_6px_rgba(234,179,8,0.65)]"
                                : isDark
                                  ? "bg-zinc-600"
                                  : "bg-slate-400"
                        }`}
                      />
                      <span
                        className={`nf-tabular absolute -bottom-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full border px-1 font-mono text-[9px] leading-none ${
                          isActive
                            ? isDark
                              ? "border-amber-400/70 bg-[#17130a] text-amber-300"
                              : "border-amber-600/70 bg-[#fdf8e7] text-amber-800"
                            : isDark
                              ? "border-zinc-700 bg-[#0c0c0c] text-zinc-400"
                              : "border-zinc-400 bg-[#f5f5f5] text-zinc-600"
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </span>
                    <span
                      className={`w-full truncate text-center text-[11px] leading-none ${
                        isActive
                          ? isDark
                            ? "font-semibold text-zinc-100"
                            : "font-semibold text-slate-900"
                          : isDark
                            ? "text-zinc-400"
                            : "text-slate-600"
                      }`}
                    >
                      {slot.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Main Sci-Fi Workspace Box */}
        <section className="flex min-w-0 flex-col lg:min-h-0">
          {/* MAIN WORKSPACE CARD */}
          <div
            className={`nf-frame-wrap min-h-[580px] lg:min-h-0 ${
              wireActive ? "nf-frame-wrap-active" : ""
            }`}
          >
            <div
              ref={chatCardRef}
              className={`nf-panel nf-frame relative flex min-h-[580px] flex-1 flex-col overflow-hidden px-5 pb-7 pt-8 sm:px-6 lg:min-h-0 ${
                wireActive ? "nf-panel-active" : ""
              }`}
            >
              <PanelFrame />
              {wireActive && (
                <div className="nf-card-sweep" aria-hidden="true" />
              )}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mainTab}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="relative z-10 flex flex-1 flex-col lg:min-h-0"
                >
                  {mainTab === "chat" && (
                    <>
                      {/* Compact Saved Chats & Assistant Header */}
                      <div
                        className={`mb-2 flex items-center justify-between gap-2 border-b pb-2 ${
                          isDark ? "border-white/10" : "border-slate-200"
                        }`}
                      >
                        <div
                          ref={threadsMenuRef}
                          className="relative flex min-w-0 items-center gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setThreadsMenuOpen((v) => !v)}
                            aria-expanded={threadsMenuOpen}
                            className={`nf-chamfer inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition ${
                              isDark
                                ? "border-white/10 bg-white/[0.03] text-zinc-200 hover:border-amber-400/45 hover:text-amber-200"
                                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                            }`}
                          >
                            <History className="h-3.5 w-3.5 text-amber-400" />
                            <span className="max-w-[160px] truncate">
                              {threads.find((t) => t.id === activeThreadId)
                                ?.title ?? "Current chat"}
                            </span>
                            <span
                              className={`nf-tabular font-mono text-[10px] ${
                                isDark ? "text-zinc-500" : "text-slate-400"
                              }`}
                            >
                              ({threads.length})
                            </span>
                          </button>

                          {threadsMenuOpen && (
                            <div
                              className={`nf-menu absolute left-0 top-full z-40 mt-1.5 w-72 p-1.5 ${
                                isDark ? "bg-[#0d0d10]" : "bg-white"
                              }`}
                            >
                              <div className="mb-1 flex items-center justify-between px-2 py-1">
                                <span className="nf-kicker text-[10px] text-[var(--nf-text-dim)]">
                                  Saved Chats
                                </span>
                                <button
                                  type="button"
                                  onClick={handleNewChat}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:underline"
                                >
                                  <Plus className="h-3 w-3" />
                                  New chat
                                </button>
                              </div>
                              <div className="nf-scroll flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                                {threads.length === 0 ? (
                                  <p className="px-2 py-3 text-center text-xs text-[var(--nf-text-dim)]">
                                    No saved chats yet.
                                  </p>
                                ) : (
                                  threads.map((t) => {
                                    const selected = t.id === activeThreadId;
                                    return (
                                      <div
                                        key={t.id}
                                        className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 text-xs transition ${
                                          selected
                                            ? isDark
                                              ? "bg-amber-400/15 text-amber-200"
                                              : "bg-amber-50 text-amber-900"
                                            : isDark
                                              ? "text-zinc-300 hover:bg-white/[0.05]"
                                              : "text-slate-700 hover:bg-slate-100"
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleSelectThread(t.id)
                                          }
                                          className="min-w-0 flex-1 text-left"
                                        >
                                          <div className="truncate font-medium">
                                            {t.title}
                                          </div>
                                          <div className="truncate text-[10px] opacity-65">
                                            {t.updatedAt}
                                          </div>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleDeleteThread(t.id)
                                          }
                                          aria-label="Delete saved chat"
                                          className="rounded p-1 opacity-60 transition hover:bg-red-500/15 hover:text-red-400 hover:opacity-100"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={handleNewChat}
                            title="Start a new chat"
                            className={`nf-chamfer inline-flex items-center gap-1 border px-2 py-1 text-xs font-medium transition ${
                              isDark
                                ? "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-amber-400/45 hover:text-amber-300"
                                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">New Chat</span>
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setMemoryOpen(true)}
                            className={`nf-chamfer inline-flex items-center gap-1.5 border px-2 py-1 text-xs font-medium transition ${
                              isDark
                                ? "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-amber-400/45 hover:text-amber-200"
                                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                            }`}
                            title="View memory and saved notes"
                          >
                            <Brain className="h-3.5 w-3.5 text-amber-400" />
                            <span className="hidden sm:inline">Memory</span>
                            <span
                              className={`nf-tabular font-mono text-[10px] ${
                                isDark ? "text-zinc-500" : "text-slate-400"
                              }`}
                            >
                              ({memories.length})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setMainTab("agents")}
                            className={`truncate text-xs font-medium transition ${
                              isDark
                                ? "text-zinc-400 hover:text-amber-300"
                                : "text-slate-600 hover:text-amber-700"
                            }`}
                            title="Change assistant or tool powers"
                          >
                            {activeAssistant.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpanded((v) => !v)}
                            aria-label={
                              isExpanded
                                ? "Exit full screen"
                                : "Expand to full screen"
                            }
                            aria-pressed={isExpanded}
                            title={
                              isExpanded
                                ? "Exit full screen"
                                : "Expand to full screen"
                            }
                            className={`nf-chamfer hidden h-[30px] w-[30px] shrink-0 items-center justify-center border transition lg:inline-flex ${
                              isDark
                                ? "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-amber-400/45 hover:text-amber-200"
                                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                            }`}
                          >
                            {isExpanded ? (
                              <Minimize2 className="h-3.5 w-3.5" />
                            ) : (
                              <Maximize2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Conversation Feed */}
                      <div
                        data-chat-feed="true"
                        className="nf-scroll flex flex-1 flex-col gap-3.5 overflow-y-auto px-0.5 py-1 lg:min-h-0"
                      >
                        {messages.length === 0 && !sending && (
                          <div className="flex flex-1 flex-col items-center justify-center gap-5 py-10 text-center">
                            <div className="nf-chamfer flex h-10 w-10 items-center justify-center bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#d97706] p-2 shadow-sm">
                              <img
                                src="/neuralfly-logo.png"
                                alt=""
                                aria-hidden="true"
                                className="h-full w-full object-contain brightness-0"
                                draggable={false}
                              />
                            </div>
                            <div className="space-y-1.5">
                              <h2
                                className={`text-[15px] font-semibold tracking-tight ${
                                  isDark ? "text-zinc-100" : "text-slate-900"
                                }`}
                              >
                                {activeAssistant.name}
                              </h2>
                              <p
                                className={`mx-auto max-w-sm text-[13px] leading-relaxed ${
                                  isDark ? "text-zinc-400" : "text-slate-600"
                                }`}
                              >
                                {activeAssistant.role}. Pick a quick start or
                                type a message below.
                              </p>
                              {!hasAnyConnectedKey && (
                                <div
                                  className={`mx-auto mt-3 max-w-sm rounded-lg border px-3 py-2 text-[12px] leading-relaxed ${
                                    isDark
                                      ? "border-amber-400/35 bg-amber-400/[0.06] text-amber-100"
                                      : "border-amber-500/40 bg-amber-50 text-amber-900"
                                  }`}
                                >
                                  <p className="font-semibold">
                                    First time here? Add your free API key in 10
                                    seconds:
                                  </p>
                                  <p className="mt-1">
                                    1. Click a robot below the dragonfly
                                    <br />
                                    2. Paste a free key (Groq or Gemini)
                                    <br />
                                    3. Click <strong>Test connection</strong>,
                                    then chat
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingSlotIdx(activeSlotIdx)
                                    }
                                    className="mt-2 inline-flex h-8 items-center rounded-md bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-3 font-display text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-105"
                                  >
                                    Add my free key
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              {QUICK_STARTS.map((q) => (
                                <button
                                  key={q.label}
                                  type="button"
                                  onClick={() => {
                                    setInput(q.prompt);
                                    textareaRef.current?.focus();
                                  }}
                                  className={`nf-chamfer border px-3 py-1.5 text-xs font-medium transition ${
                                    isDark
                                      ? "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-amber-400/45 hover:bg-amber-400/10 hover:text-amber-200"
                                      : "border-slate-300 bg-white text-slate-700 hover:border-amber-500 hover:bg-amber-50 hover:text-amber-900"
                                  }`}
                                >
                                  {q.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {messages.map((msg) =>
                          msg.role === "user" ? (
                            <div key={msg.id} className="flex justify-end">
                              <div
                                className={`nf-chamfer max-w-[78%] border px-4 py-2.5 text-[13.5px] leading-[1.6] ${
                                  isDark
                                    ? "border-amber-500/25 bg-[#17140d] text-zinc-100"
                                    : "border-slate-800 bg-[#262626] text-white shadow-sm"
                                }`}
                              >
                                {msg.attachments &&
                                  msg.attachments.length > 0 && (
                                    <div className="mb-2 flex flex-wrap gap-1.5">
                                      {msg.attachments.map((att, index) => (
                                        <span
                                          key={`${att.name}-${index}`}
                                          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-white/20 bg-black/25 px-2 py-1 text-[11px]"
                                        >
                                          {att.kind === "image" &&
                                          att.dataUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                              src={att.dataUrl}
                                              alt=""
                                              className="h-6 w-6 rounded object-cover"
                                            />
                                          ) : (
                                            <FileText className="h-3.5 w-3.5 shrink-0" />
                                          )}
                                          <span className="truncate">
                                            {att.name}
                                          </span>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                <p className="whitespace-pre-wrap">
                                  {msg.content}
                                </p>
                                <div
                                  className={`nf-tabular mt-1.5 text-right font-mono text-xs ${
                                    isDark ? "text-zinc-400" : "text-slate-400"
                                  }`}
                                >
                                  {msg.timestamp}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div
                              key={msg.id}
                              className="flex items-start gap-3"
                            >
                              <div
                                className={`nf-chamfer max-w-[82%] border px-4 py-2.5 text-[13.5px] leading-[1.6] ${
                                  isDark
                                    ? "border-white/[0.08] bg-[#101010] text-zinc-100"
                                    : "border-slate-200 bg-white text-slate-800 shadow-sm"
                                }`}
                              >
                                {msg.tasks && msg.tasks.length > 0 && (
                                  <div
                                    className={`mb-2 rounded-lg border p-2 ${
                                      isDark
                                        ? "border-white/10 bg-white/[0.03]"
                                        : "border-slate-200 bg-slate-50"
                                    }`}
                                  >
                                    <div
                                      className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${
                                        isDark
                                          ? "text-zinc-400"
                                          : "text-slate-500"
                                      }`}
                                    >
                                      <ListTodo className="h-3.5 w-3.5 text-amber-400" />
                                      Task list
                                    </div>
                                    <ul className="space-y-1">
                                      {msg.tasks.map((task) => (
                                        <li
                                          key={task.id}
                                          className="flex items-start gap-2 text-xs"
                                        >
                                          {task.status === "done" ? (
                                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                          ) : task.status === "in_progress" ? (
                                            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-amber-400" />
                                          ) : (
                                            <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                                          )}
                                          <span
                                            className={
                                              task.status === "done"
                                                ? "line-through opacity-60"
                                                : ""
                                            }
                                          >
                                            {task.title}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {msg.toolSteps && msg.toolSteps.length > 0 && (
                                  <div className="mb-2 flex flex-wrap gap-1.5">
                                    {msg.toolSteps.map((step) => (
                                      <span
                                        key={step.id}
                                        className={`nf-chamfer inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.05em] ${
                                          step.status === "running"
                                            ? isDark
                                              ? "border-amber-400/50 bg-amber-400/12 text-amber-200"
                                              : "border-amber-500 bg-amber-100 text-amber-900"
                                            : isDark
                                              ? "border-amber-400/25 bg-white/[0.03] text-amber-300/90"
                                              : "border-amber-600/35 bg-amber-50 text-amber-900"
                                        }`}
                                      >
                                        {step.status === "running" ? (
                                          <Loader2 className="h-3 w-3 animate-spin text-[#f5c443]" />
                                        ) : (
                                          <CheckCircle2 className="h-3 w-3 text-[#f5c443]" />
                                        )}
                                        <span>{step.label}</span>
                                        {step.summary && (
                                          <span className="opacity-70">
                                            [{step.summary}]
                                          </span>
                                        )}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {looksLikeOpenUI(msg.content) ? (
                                  <div>
                                    <OpenUIReply
                                      content={msg.content}
                                      streaming={!!msg.streaming}
                                      onAsk={(text) => {
                                        if (!sending) void handleSend(text);
                                      }}
                                    />
                                    {msg.streaming && (
                                      <span
                                        className="nf-stream-cursor inline-block"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </div>
                                ) : (
                                  <p className="whitespace-pre-wrap">
                                    {msg.streaming ? (
                                      <>
                                        {renderStreamingContent(msg.content)}
                                        <span
                                          className="nf-stream-cursor"
                                          aria-hidden="true"
                                        />
                                      </>
                                    ) : (
                                      msg.content
                                    )}
                                  </p>
                                )}
                                {msg.artifacts && msg.artifacts.length > 0 && (
                                  <div className="mb-2 flex flex-col gap-1.5">
                                    {msg.artifacts.map((artifact) => (
                                      <button
                                        key={artifact.id}
                                        type="button"
                                        onClick={() => {
                                          const blob = new Blob(
                                            [artifact.content],
                                            {
                                              type:
                                                artifact.kind === "csv"
                                                  ? "text/csv;charset=utf-8"
                                                  : artifact.kind === "html"
                                                    ? "text/html;charset=utf-8"
                                                    : "text/markdown;charset=utf-8",
                                            },
                                          );
                                          const url = URL.createObjectURL(blob);
                                          const a = document.createElement("a");
                                          a.href = url;
                                          a.download = artifact.filename;
                                          document.body.appendChild(a);
                                          a.click();
                                          a.remove();
                                          window.setTimeout(
                                            () => URL.revokeObjectURL(url),
                                            1000,
                                          );
                                        }}
                                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                                          isDark
                                            ? "border-amber-400/40 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20"
                                            : "border-amber-500/50 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                        }`}
                                      >
                                        <Download className="h-4 w-4 shrink-0" />
                                        <span className="min-w-0 flex-1 truncate">
                                          Download {artifact.filename}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                                <div
                                  className={`nf-tabular mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs ${
                                    isDark ? "text-zinc-400" : "text-slate-400"
                                  }`}
                                >
                                  <span>{msg.timestamp}</span>
                                  {msg.modelUsed && (
                                    <span>
                                      · {msg.modelUsed.split(" · ")[0]}
                                    </span>
                                  )}
                                </div>
                                {msg.paused && !sending && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleSend(
                                        "Continue the task from where you stopped. Check the task list, update it, and keep going until every task is done.",
                                      )
                                    }
                                    className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-3 font-display text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-105"
                                  >
                                    <Play className="h-3 w-3" />
                                    Continue task
                                  </button>
                                )}
                              </div>
                            </div>
                          ),
                        )}

                        {sending && !messages.some((m) => m.streaming) && (
                          <div className="flex items-start gap-3">
                            <div
                              className={`nf-chamfer inline-flex items-center gap-2 border px-4 py-2.5 text-[13px] ${
                                isDark
                                  ? "border-white/[0.08] bg-[#101010] text-zinc-400"
                                  : "border-slate-200 bg-white text-slate-500 shadow-sm"
                              }`}
                            >
                              <span
                                className="flex items-center gap-1"
                                aria-hidden="true"
                              >
                                {[0, 1, 2].map((i) => (
                                  <span
                                    key={i}
                                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400"
                                    style={{ animationDelay: `${i * 150}ms` }}
                                  />
                                ))}
                              </span>
                              <span>
                                {liveToolSteps.length > 0
                                  ? liveToolSteps[liveToolSteps.length - 1]
                                      .label
                                  : `Thinking with ${activeSlot.label}`}
                              </span>
                            </div>
                          </div>
                        )}
                        <div ref={chatEndRef} />
                      </div>

                      {pendingApprovals.length > 0 && (
                        <div className="mt-3 flex flex-col gap-2">
                          {pendingApprovals.map((approval) => (
                            <div
                              key={approval.approvalId}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                                isDark
                                  ? "border-amber-400/40 bg-amber-400/[0.08] text-amber-100"
                                  : "border-amber-500 bg-amber-50 text-amber-900"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-semibold">
                                  {approval.label} — can I do this?
                                </div>
                                {approval.detail && (
                                  <div className="opacity-80">
                                    {approval.detail}
                                  </div>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void respondApproval(
                                      approval.approvalId,
                                      true,
                                    )
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-3 font-semibold text-slate-950 shadow-sm transition hover:brightness-105"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void respondApproval(
                                      approval.approvalId,
                                      false,
                                    )
                                  }
                                  className={`inline-flex h-7 items-center rounded-md border px-3 font-medium transition ${
                                    isDark
                                      ? "border-white/15 text-zinc-200 hover:bg-white/10"
                                      : "border-slate-300 text-slate-700 hover:bg-white"
                                  }`}
                                >
                                  Skip
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Chat Composer */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSend();
                        }}
                        className="nf-composer mt-3"
                      >
                        <div className="px-3.5 pb-2.5 pt-3">
                          <textarea
                            ref={textareaRef}
                            rows={2}
                            value={input}
                            onChange={(e) => {
                              setInput(e.target.value);
                              const el = e.currentTarget;
                              el.style.height = "auto";
                              el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void handleSend();
                              }
                            }}
                            placeholder={`Message ${activeAssistant.name}...`}
                            aria-label={`Message ${activeAssistant.name}`}
                            className={`max-h-40 min-h-[44px] w-full resize-none bg-transparent text-[13.5px] leading-relaxed outline-none ${
                              isDark
                                ? "text-zinc-100 placeholder:text-zinc-500"
                                : "text-slate-900 placeholder:text-slate-400"
                            }`}
                          />

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".txt,.md,.json,.csv,.pdf,.docx,image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleAttachFile}
                            className="hidden"
                          />
                          {(pendingAttachments.length > 0 ||
                            attachBusy ||
                            attachError) && (
                            <div className="mb-2 flex flex-col gap-1.5">
                              {pendingAttachments.map((att, index) => (
                                <div
                                  key={`${att.name}-${index}`}
                                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                                    isDark
                                      ? "border-white/10 bg-white/[0.04] text-zinc-200"
                                      : "border-slate-200 bg-white text-slate-700"
                                  }`}
                                >
                                  {att.kind === "image" && att.dataUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={att.dataUrl}
                                      alt=""
                                      className="h-7 w-7 rounded object-cover"
                                    />
                                  ) : (
                                    <FileText className="h-4 w-4 shrink-0 text-amber-400" />
                                  )}
                                  <span className="min-w-0 flex-1 truncate">
                                    {att.name}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${att.name}`}
                                    onClick={() =>
                                      setPendingAttachments((prev) =>
                                        prev.filter((_, i) => i !== index),
                                      )
                                    }
                                    className="rounded p-1 opacity-70 transition hover:opacity-100"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                              {attachBusy && (
                                <p
                                  className={`flex items-center gap-1.5 text-[11px] ${isDark ? "text-zinc-400" : "text-slate-500"}`}
                                >
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                                  Reading your file…
                                </p>
                              )}
                              {attachError && (
                                <p className="text-[11px] text-red-500">
                                  {attachError}
                                </p>
                              )}
                            </div>
                          )}

                          <div
                            className={`mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-2 ${
                              isDark
                                ? "border-white/[0.06]"
                                : "border-slate-200/75"
                            }`}
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <div ref={toolsRef} className="relative">
                                <button
                                  type="button"
                                  onClick={() => setToolsOpen((v) => !v)}
                                  aria-expanded={toolsOpen}
                                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
                                    isDark
                                      ? "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-amber-400/45 hover:bg-white/[0.07] hover:text-amber-300"
                                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-500 hover:bg-white"
                                  }`}
                                >
                                  <Wrench className="h-3.5 w-3.5" />
                                  Tools
                                  <ChevronUp
                                    className={`h-3 w-3 transition-transform ${
                                      toolsOpen ? "rotate-180" : ""
                                    }`}
                                  />
                                </button>

                                {toolsOpen && (
                                  <div className="nf-menu absolute bottom-full left-0 z-40 mb-2 w-48">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        fileInputRef.current?.click();
                                        setToolsOpen(false);
                                      }}
                                      className="nf-menu-item"
                                    >
                                      <Paperclip className="h-3.5 w-3.5" />
                                      Attach PDF, Word, image or data file
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInput(
                                          (prev) => `${prev}\n\`\`\`\n\n\`\`\``,
                                        );
                                        setToolsOpen(false);
                                        textareaRef.current?.focus();
                                      }}
                                      className="nf-menu-item"
                                    >
                                      <Code2 className="h-3.5 w-3.5" />
                                      Insert code block
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleVoiceInput();
                                        setToolsOpen(false);
                                      }}
                                      className={`nf-menu-item ${
                                        listening ? "text-amber-400" : ""
                                      }`}
                                    >
                                      <Mic className="h-3.5 w-3.5" />
                                      {listening
                                        ? "Listening..."
                                        : "Voice input"}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`hidden max-w-[150px] truncate text-[11px] sm:inline ${
                                  isDark ? "text-zinc-500" : "text-slate-500"
                                }`}
                              >
                                {activeSlot.label}
                              </span>
                              <div ref={chatMenuRef} className="relative">
                                <button
                                  type="button"
                                  onClick={() => setChatMenuOpen((v) => !v)}
                                  aria-label="Chat options"
                                  aria-expanded={chatMenuOpen}
                                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                    isDark
                                      ? "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-amber-400/45 hover:bg-white/[0.07] hover:text-amber-300"
                                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-500 hover:bg-white"
                                  }`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                                {chatMenuOpen && (
                                  <div className="nf-menu absolute bottom-full right-0 z-40 mb-2 w-44">
                                    <button
                                      type="button"
                                      onClick={handleNewChat}
                                      className="nf-menu-item"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      New chat
                                    </button>
                                  </div>
                                )}
                              </div>
                              {sending && (
                                <button
                                  type="button"
                                  onClick={handleStop}
                                  aria-label="Stop"
                                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 font-display text-xs font-semibold transition ${
                                    isDark
                                      ? "border-white/15 bg-white/[0.05] text-zinc-200 hover:border-amber-400/50 hover:text-amber-200"
                                      : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                                  }`}
                                >
                                  <Square className="h-3 w-3" />
                                  Stop
                                </button>
                              )}
                              <button
                                type="submit"
                                disabled={sending || !input.trim()}
                                aria-label="Send message"
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 font-display text-xs font-semibold transition ${
                                  !sending && input.trim()
                                    ? "bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] text-slate-950 shadow-[0_2px_12px_rgba(234,179,8,0.35)] hover:brightness-105"
                                    : isDark
                                      ? "cursor-not-allowed border border-white/[0.08] bg-white/[0.05] text-zinc-500"
                                      : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                                }`}
                              >
                                <Send className="h-3.5 w-3.5" />
                                Send
                              </button>
                            </div>
                          </div>
                        </div>
                      </form>
                    </>
                  )}

                  {mainTab === "agents" && (
                    <AgentBuilderView
                      assistants={assistants}
                      activeAssistantId={activeAssistant.id}
                      theme={theme}
                      onSelectAssistant={(id) => {
                        setActiveAssistantId(id);
                        bumpFx("assistantSwitch");
                        const found = assistants.find((a) => a.id === id);
                        if (found) pushLog(`Switched to ${found.name}`, "info");
                      }}
                      onSaveAssistant={({
                        id,
                        name,
                        role,
                        instructions,
                        tools,
                        memory,
                        planTasks,
                        selfCheck,
                      }) => {
                        if (id) {
                          setAssistants((prev) =>
                            prev.map((a) =>
                              a.id === id
                                ? {
                                    ...a,
                                    name,
                                    role,
                                    instructions,
                                    tools,
                                    memory,
                                    planTasks,
                                    selfCheck,
                                  }
                                : a,
                            ),
                          );
                          pushLog(`Updated ${name}`, "success");
                          return id;
                        } else {
                          const created: Assistant = {
                            id: `a-${Date.now()}`,
                            name,
                            role,
                            instructions,
                            tools,
                            memory,
                            planTasks,
                            selfCheck,
                          };
                          setAssistants((prev) => [...prev, created]);
                          setActiveAssistantId(created.id);
                          pushLog(`Created ${name}`, "success");
                          return created.id;
                        }
                      }}
                      onDeleteAssistant={(id) => {
                        const target = assistants.find((a) => a.id === id);
                        setAssistants((prev) =>
                          prev.filter((a) => a.id !== id),
                        );
                        if (activeAssistantId === id) {
                          const next = assistants.find((a) => a.id !== id);
                          if (next) setActiveAssistantId(next.id);
                        }
                        if (target) pushLog(`Deleted ${target.name}`, "info");
                      }}
                      onBackToChat={() => setMainTab("chat")}
                      expanded={isExpanded}
                      onToggleExpand={() => setExpanded((v) => !v)}
                    />
                  )}

                  {mainTab === "activity" && (
                    <ActivityView
                      activity={activity}
                      agentMode={agentMode}
                      statusLabel={statusLabel}
                      theme={theme}
                      onClear={() => setActivity([])}
                      onBackToChat={() => setMainTab("chat")}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </section>
      </main>

      <SettingsModal
        open={settingsOpen}
        theme={theme}
        settings={settings}
        toolKeys={toolKeys}
        onUpdateToolKeys={(patch) =>
          setToolKeys((prev) => ({ ...prev, ...patch }))
        }
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={(patch) =>
          setSettings((prev) => ({ ...prev, ...patch }))
        }
        onToggleTheme={handleToggleTheme}
        onResetCamera={() => {
          setResetSignal((n) => n + 1);
          pushLog("3D camera reset", "info");
        }}
      />

      <MemoryModal
        open={memoryOpen}
        theme={theme}
        memories={memories}
        notes={notes}
        onClose={() => setMemoryOpen(false)}
        onAddMemory={handleAddMemory}
        onEditMemory={(id, text) => {
          const fact = text.trim();
          if (!fact) return;
          setMemories((prev) =>
            prev.map((m) => (m.id === id ? { ...m, text: fact } : m)),
          );
          pushLog("Edited a memory", "success");
        }}
        onDeleteMemory={(id) => {
          setMemories((prev) => prev.filter((m) => m.id !== id));
          pushLog("Deleted a memory", "info");
        }}
        onDeleteNote={(id) => {
          setNotes((prev) => prev.filter((n) => n.id !== id));
          pushLog("Deleted a note", "info");
        }}
      />

      <SlotConfigModal
        slot={
          editingSlotIdx !== null ? (apiKeys[editingSlotIdx] ?? null) : null
        }
        slotIdx={editingSlotIdx ?? 0}
        isActive={editingSlotIdx === activeSlotIdx}
        theme={theme}
        health={
          editingSlotIdx !== null
            ? slotHealth[apiKeys[editingSlotIdx]?.id ?? ""]
            : undefined
        }
        healthSaving={healthSaving}
        onClose={() => setEditingSlotIdx(null)}
        onHealthUpdate={(slotId, health) => {
          markSlotHealth(slotId, health);
          pushLog(
            health.status === "ok"
              ? "Connection test passed"
              : "Connection test failed",
            health.status === "ok" ? "success" : "info",
          );
        }}
        onUpdate={(patch) => {
          if (editingSlotIdx === null) return;
          const target = apiKeys[editingSlotIdx];
          if (!target) return;
          setApiKeys((prev) =>
            prev.map((k) => (k.id === target.id ? { ...k, ...patch } : k)),
          );
          setHealthSaving(true);
          setSlotHealth((prev) => {
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
          window.setTimeout(() => setHealthSaving(false), 250);
        }}
        onMakePrimary={() => {
          if (editingSlotIdx === null) return;
          handleMakePrimary(editingSlotIdx);
          setEditingSlotIdx(null);
        }}
        onUseNow={() => {
          if (editingSlotIdx === null) return;
          setActiveSlotIdx(editingSlotIdx);
        }}
      />
    </div>
  );
}
