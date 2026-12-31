"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUp,
  Bell,
  BookOpen,
  BookmarkPlus,
  Bot,
  Brain,
  Calculator,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  Code2,
  Compass,
  Database,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  FileArchive,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe,
  GraduationCap,
  HardDrive,
  Home,
  KeyRound,
  Link2,
  ListChecks,
  Loader2,
  Mail,
  MapPin,
  Maximize2,
  Search,
  Mic,
  Minimize2,
  Newspaper,
  Pencil,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  StickyNote,
  Terminal,
  Trash2,
  TrendingUp,
  Video,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import type {
  ActivityItem,
  AgentMode,
  ApiKeySlot,
  Assistant,
  BrainSettings,
  GeneratedArtifact,
  MemoryItem,
  NoteItem,
  ProviderId,
  SlotHealth,
  ThemeMode,
  ToolKeys,
  ToolPermission,
} from "@/types/neuralfly";
import { ProviderLogo } from "@/components/ProviderLogo";
import { ThemedSelect } from "@/components/ThemedSelect";
import { getProviderMeta, PROVIDERS } from "@/lib/providers";

const TOOL_OPTION_GROUPS: {
  title: string;
  options: { id: ToolPermission; label: string }[];
}[] = [
  {
    title: "Research",
    options: [
      { id: "web", label: "Web Search" },
      { id: "papers", label: "Research Papers" },
      { id: "factcheck", label: "Fact-checker" },
      { id: "website", label: "Whole Website" },
      { id: "youtube", label: "YouTube" },
      { id: "shopping", label: "Shopping Compare" },
      { id: "brief", label: "Daily Brief" },
    ],
  },
  {
    title: "Money & places",
    options: [
      { id: "prices", label: "Live Prices" },
      { id: "pricewatch", label: "Price Watch" },
      { id: "places", label: "Places & Routes" },
    ],
  },
  {
    title: "Files & fitness",
    options: [
      { id: "files", label: "File Maker + Data" },
      { id: "codefix", label: "Code Fixer (ZIP)" },
      { id: "fitness", label: "Fitness Coach" },
    ],
  },
  {
    title: "Your accounts (BYOK)",
    options: [
      { id: "gmail", label: "Gmail" },
      { id: "calendar", label: "Calendar" },
      { id: "drive", label: "Drive Search" },
      { id: "notion", label: "Notion" },
      { id: "github", label: "GitHub" },
      { id: "data", label: "Database / Sheets" },
      { id: "smarthome", label: "Smart Home" },
      { id: "code", label: "Code Runner (sandbox)" },
      { id: "speech", label: "Dragonfly Voice" },
    ],
  },
  {
    title: "Basics",
    options: [
      { id: "math", label: "Calculator" },
      { id: "actions", label: "Save notes (asks first)" },
    ],
  },
];

const TOOL_OPTIONS = TOOL_OPTION_GROUPS.flatMap((group) => group.options);

const LEGACY_TOOL_ALIASES: Partial<Record<ToolPermission, ToolPermission[]>> = {
  web: ["papers", "factcheck", "website", "youtube", "shopping"],
  math: ["prices"],
  actions: ["files"],
};

function normaliseAssistantTools(tools?: ToolPermission[]): ToolPermission[] {
  const list: ToolPermission[] =
    tools && tools.length > 0 ? tools : ["web", "math"];
  const allowed = new Set<ToolPermission>(list);
  for (const tool of list) {
    for (const alias of LEGACY_TOOL_ALIASES[tool] ?? []) allowed.add(alias);
  }
  return [...allowed].filter((tool) => TOOL_OPTIONS.some((o) => o.id === tool));
}

function slotHasKey(slot: ApiKeySlot): boolean {
  if (slot.provider === "custom") {
    return Boolean(slot.baseUrl?.trim() && slot.model?.trim());
  }
  if (slot.provider === "cloudflare") {
    return Boolean(slot.apiKey.trim() && slot.accountId?.trim());
  }
  return slot.apiKey.trim().length > 0;
}

const AGENT_TEMPLATES: {
  label: string;
  name: string;
  role: string;
  instructions: string;
  tools: ToolPermission[];
}[] = [
  {
    label: "Researcher",
    name: "Research Buddy",
    role: "Deep web research & fact checks",
    instructions:
      "You are a careful research agent. Search the web first for current facts, compare at least two trustworthy sources, show your sources, and state clearly what you could not verify.",
    tools: ["web", "papers", "factcheck", "website"],
  },
  {
    label: "Study Coach",
    name: "Study Coach",
    role: "Simple lessons, summaries & practice",
    instructions:
      "You are a friendly study coach. Explain topics in simple steps, use small examples, then finish with 3 short practice questions and their answers.",
    tools: ["web", "youtube", "files"],
  },
  {
    label: "Coder",
    name: "Code Buddy",
    role: "Code help, debugging & explanations",
    instructions:
      "You are a practical coding assistant. Give working code first, then a short explanation. When the user shares an error, find the likely cause and a simple fix.",
    tools: ["web", "math", "files"],
  },
  {
    label: "Personal Assistant",
    name: "Personal Assistant",
    role: "Plans, drafts & everyday organisation",
    instructions:
      "You are a calm personal assistant. Turn messy requests into clear next steps, draft messages in friendly everyday English, and save lasting facts about the user when they share them.",
    tools: ["web", "math", "actions", "brief", "places"],
  },
  {
    label: "Money Helper",
    name: "Money Helper",
    role: "Budgets, prices & simple comparisons",
    instructions:
      "You are a clear money helper. Use careful maths for calculations, compare options side by side, and never invent live prices — search or say what you could not verify.",
    tools: ["web", "math", "prices", "files"],
  },
];

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`nf-switch ${checked ? "nf-switch-on" : ""}`}
    >
      <span className="nf-switch-knob" />
    </button>
  );
}

interface SlotConfigModalProps {
  slot: ApiKeySlot | null;
  slotIdx: number;
  isActive: boolean;
  theme: ThemeMode;
  health?: SlotHealth;
  healthSaving?: boolean;
  onClose: () => void;
  onUpdate: (patch: Partial<ApiKeySlot>) => void;
  onMakePrimary: () => void;
  onUseNow: () => void;
  onHealthUpdate?: (slotId: string, health: SlotHealth) => void;
}

export function SlotConfigModal({
  slot,
  slotIdx,
  isActive,
  theme,
  health,
  healthSaving = false,
  onClose,
  onUpdate,
  onMakePrimary,
  onUseNow,
  onHealthUpdate,
}: SlotConfigModalProps) {
  const isDark = theme === "dark";
  const [revealed, setRevealed] = useState(false);
  const [testState, setTestState] = useState<"idle" | "testing" | "ok" | "failed">(
    "idle"
  );
  const [testMessage, setTestMessage] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsNote, setModelsNote] = useState("");

  useEffect(() => {
    setTestState("idle");
    setTestMessage("");
  }, [slot?.id]);

  const customBaseUrl =
    slot?.provider === "custom" ? (slot.baseUrl ?? "").trim() : "";
  const customApiKey =
    slot?.provider === "custom" ? slot.apiKey.trim() : "";

  useEffect(() => {
    if (slot?.provider !== "custom") {
      setModels([]);
      setModelsNote("");
      setModelsLoading(false);
    }
  }, [slot?.provider, slot?.id]);

  const loadModels = useCallback(async () => {
    if (!customBaseUrl) {
      setModels([]);
      setModelsNote("");
      return;
    }
    setModelsLoading(true);
    setModelsNote("");
    try {
      const res = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl: customBaseUrl, apiKey: customApiKey }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        models?: unknown;
        message?: string;
      } | null;
      const list = Array.isArray(data?.models)
        ? data!.models.filter((m): m is string => typeof m === "string")
        : [];
      if (data?.ok && list.length > 0) {
        setModels(list);
        setModelsNote(`${list.length} models found. Pick one below.`);
      } else {
        setModels([]);
        setModelsNote(
          data?.message ?? "No models listed. Type the model ID instead."
        );
      }
    } catch {
      setModels([]);
      setModelsNote("Could not load models. Type the model ID instead.");
    } finally {
      setModelsLoading(false);
    }
  }, [customBaseUrl, customApiKey]);

  // Load the provider's model list after the base URL or key stops changing.
  useEffect(() => {
    if (!customBaseUrl) {
      setModels([]);
      setModelsNote("");
      return;
    }
    const timer = setTimeout(() => void loadModels(), 600);
    return () => clearTimeout(timer);
  }, [customBaseUrl, customApiKey, loadModels]);

  const handleTestConnection = async () => {
    if (!slot || testState === "testing") return;
    setTestState("testing");
    setTestMessage("Checking with the providerâ€¦");
    try {
      const res = await fetch("/api/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      const ok = Boolean(data?.ok);
      const message =
        data?.message ??
        (ok ? "Connected successfully." : "The provider did not answer. Try again.");
      setTestState(ok ? "ok" : "failed");
      setTestMessage(message);
      if (!healthSaving) {
        onHealthUpdate?.(slot.id, {
          status: ok ? "ok" : "failed",
          message,
          checkedAt: new Date().toISOString(),
        });
      }
    } catch {
      const message = "Could not reach the test service. Check your internet and try again.";
      setTestState("failed");
      setTestMessage(message);
      if (!healthSaving) {
        onHealthUpdate?.(slot.id, {
          status: "failed",
          message,
          checkedAt: new Date().toISOString(),
        });
      }
    }
  };

  const meta = slot ? getProviderMeta(slot.provider) : null;

  const handleProviderChange = (provider: ProviderId) => {
    if (!slot) return;
    const next = getProviderMeta(provider);
    onUpdate({
      provider,
      label: next.label,
      model: next.defaultModel,
      baseUrl: next.needsBaseUrl ? (slot.baseUrl ?? "") : undefined,
      accountId: next.needsAccountId ? (slot.accountId ?? "") : undefined,
    });
  };

  return (
    <AnimatePresence>
      {slot && meta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
            isDark ? "bg-black/75" : "bg-slate-950/30"
          }`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Configure ${slot.label}`}
            className="nf-hex-hud-wrap w-full max-w-3xl"
          >
            <div className="nf-hex-hud relative flex max-h-[90vh] w-full flex-col overflow-hidden px-8 py-8 sm:px-10 sm:py-9">
              {/* Symmetrical Mecha Hex-Core HUD SVG Frame (1:1 aligned with clip-path, thin 1px strokes) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="nf-hex-hud-svg pointer-events-none absolute inset-0 z-10 h-full w-full"
              >
                {/* Outer thin chamfered silhouette */}
                <polygon
                  points="2.5,0.2 97.5,0.2 99.8,6 99.8,94 97.5,99.8 2.5,99.8 0.2,94 0.2,6"
                  fill="none"
                  stroke="var(--nf-hud-outer)"
                  strokeWidth="0.85"
                />

                {/* Inner thin HUD frame */}
                <polygon
                  points="3.4,3 96.6,3 98.8,8 98.8,92 96.6,97 3.4,97 1.2,92 1.2,8"
                  fill="none"
                  stroke="var(--nf-hud-inner)"
                  strokeWidth="0.6"
                />

                {/* 4 Gold Corner Brackets */}
                <polyline
                  points="1.2,22 1.2,8 3.4,3 9,3"
                  fill="none"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="0.45"
                />
                <polyline
                  points="98.8,22 98.8,8 96.6,3 91,3"
                  fill="none"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="0.45"
                />
                <polyline
                  points="1.2,78 1.2,92 3.4,97 9,97"
                  fill="none"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="0.45"
                />
                <polyline
                  points="98.8,78 98.8,92 96.6,97 91,97"
                  fill="none"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="0.45"
                />

                {/* Top & bottom subtle angled HUD notch lines + gold accent bars */}
                <polyline
                  points="32,3 35,8 65,8 68,3"
                  fill="none"
                  stroke="var(--nf-hud-inner)"
                  strokeWidth="0.6"
                />
                <polyline
                  points="32,97 35,92 65,92 68,97"
                  fill="none"
                  stroke="var(--nf-hud-inner)"
                  strokeWidth="0.6"
                />
                <line
                  x1="37"
                  y1="3"
                  x2="46"
                  y2="3"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="1.2"
                />
                <line
                  x1="54"
                  y1="3"
                  x2="63"
                  y2="3"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="1.2"
                />
                <line
                  x1="37"
                  y1="97"
                  x2="46"
                  y2="97"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="1.2"
                />
                <line
                  x1="54"
                  y1="97"
                  x2="63"
                  y2="97"
                  stroke="var(--nf-hud-accent)"
                  strokeWidth="1.2"
                />

                {/* Directional HUD triangle markers */}
                <polygon points="50,4.8 49.4,6.3 50.6,6.3" fill="var(--nf-hud-accent)" />
                <polygon points="50,95.2 49.4,93.7 50.6,93.7" fill="var(--nf-hud-accent)" />
                <polygon points="2.2,50 3,49 3,51" fill="var(--nf-hud-accent)" />
                <polygon points="97.8,50 97,49 97,51" fill="var(--nf-hud-accent)" />
              </svg>

              {/* Top-right Close Button */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className={`absolute right-6 top-5 z-30 rounded-lg p-1.5 transition ${
                  isDark
                    ? "text-zinc-400 hover:bg-white/10 hover:text-amber-300"
                    : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-900"
                }`}
              >
                <X className="h-4 w-4" />
              </button>

              {/* Symmetrical 3-Column HUD Layout: Left Wing | Center Hex Core | Right Wing */}
              <div className="nf-scroll relative z-20 grid flex-1 items-center gap-6 overflow-y-auto pr-1 md:grid-cols-[minmax(0,1fr)_136px_minmax(0,1fr)] md:gap-5">
                {/* CENTER HEX CORE + DONE BUTTON (first on mobile, middle on desktop) */}
                <div className="order-1 flex min-w-0 flex-col items-center justify-center gap-4 md:order-2">
                  <div className="relative flex h-[132px] w-[124px] items-center justify-center">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 124 132"
                      className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_0_18px_rgba(245,196,67,0.22)]"
                    >
                      {/* Outer Pointy-Top Hex */}
                      <polygon
                        points="62,4 118,35 118,97 62,128 6,97 6,35"
                        fill={isDark ? "rgba(18, 18, 22, 0.72)" : "rgba(255, 255, 255, 0.85)"}
                        stroke="var(--nf-hud-outer)"
                        strokeWidth="1"
                      />
                      {/* Inner Beveled Hex */}
                      <polygon
                        points="62,15 107,40 107,92 62,117 17,92 17,40"
                        fill={isDark ? "rgba(24, 22, 16, 0.55)" : "rgba(254, 252, 245, 0.82)"}
                        stroke="var(--nf-hud-accent)"
                        strokeWidth="1"
                      />
                      {/* Bevel facet lines */}
                      <line x1="62" y1="4" x2="62" y2="15" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
                      <line x1="118" y1="35" x2="107" y2="40" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
                      <line x1="118" y1="97" x2="107" y2="92" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
                      <line x1="62" y1="128" x2="62" y2="117" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
                      <line x1="6" y1="97" x2="17" y2="92" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
                      <line x1="6" y1="35" x2="17" y2="40" stroke="var(--nf-hud-inner)" strokeWidth="0.75" />
                    </svg>
                    <div
                      className={`relative z-10 flex h-12 w-12 items-center justify-center ${
                        isDark ? "text-amber-300" : "text-amber-600"
                      }`}
                    >
                      <ProviderLogo provider={slot.provider} className="h-9 w-9" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    style={{
                      clipPath:
                        "polygon(6px 0, calc(100% - 6px) 0, 100% 6px, 100% calc(100% - 6px), calc(100% - 6px) 100%, 6px 100%, 0 calc(100% - 6px), 0 6px)",
                    }}
                    className="inline-flex h-8 items-center bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-6 font-display text-xs font-semibold text-slate-950 shadow-[0_2px_12px_rgba(234,179,8,0.35)] transition hover:brightness-105"
                  >
                    Done
                  </button>
                </div>

                {/* LEFT WING: Provider & Model */}
                <div className="order-2 flex min-w-0 flex-col gap-3.5 md:order-1">
                  <ThemedSelect
                    value={slot.provider}
                    options={PROVIDERS.map((p) => ({
                      value: p.id,
                      label: p.label,
                    }))}
                    onChange={(v) => handleProviderChange(v as ProviderId)}
                    ariaLabel="Provider"
                    placeholder="Provider"
                    className="h-9 px-2.5 font-display text-[13px] font-medium"
                  />

                  {(meta.needsBaseUrl || meta.needsAccountId) && (
                    <div className="grid gap-3">
                      {meta.needsBaseUrl && (
                        <input
                          type="text"
                          value={slot.baseUrl ?? ""}
                          onChange={(e) => onUpdate({ baseUrl: e.target.value })}
                          placeholder="Base URL (https://api.example.com/v1)"
                          aria-label="Base URL"
                          className="nf-field px-3 py-2 font-mono"
                        />
                      )}
                      {meta.needsAccountId && (
                        <input
                          type="text"
                          value={slot.accountId ?? ""}
                          onChange={(e) =>
                            onUpdate({ accountId: e.target.value })
                          }
                          placeholder="Account ID (Cloudflare)"
                          aria-label="Account ID"
                          className="nf-field px-3 py-2 font-mono"
                        />
                      )}
                    </div>
                  )}

                  <label className="flex flex-col gap-1.5">
                    <input
                      type="text"
                      value={slot.model}
                      onChange={(e) => onUpdate({ model: e.target.value })}
                      placeholder="Model"
                      aria-label="Model"
                      className="nf-field px-3 py-2 font-mono"
                    />
                  </label>

                  {slot.provider === "custom" && customBaseUrl && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[var(--nf-text-muted)]">
                          Models from provider
                        </span>
                        <button
                          type="button"
                          onClick={() => void loadModels()}
                          disabled={modelsLoading}
                          aria-label="Refresh model list"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--nf-text-muted)] transition-colors hover:text-[var(--nf-gold)] disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              modelsLoading ? "animate-spin" : ""
                            }`}
                          />
                          {modelsLoading ? "Loading…" : "Refresh"}
                        </button>
                      </div>
                      {models.length > 0 ? (
                        <ThemedSelect
                          value={slot.model}
                          options={models.map((m) => ({
                            value: m,
                            label: m,
                          }))}
                          onChange={(m) => onUpdate({ model: m })}
                          ariaLabel="Model from provider"
                          placeholder="Pick a model"
                          className="px-3 py-2 font-mono"
                        />
                      ) : (
                        <p className="text-[11px] leading-relaxed text-[var(--nf-text-dim)]">
                          {modelsLoading
                            ? "Loading models…"
                            : modelsNote || "Type the model ID above."}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* RIGHT WING: API Key, Enabled & Actions */}
                <div className="order-3 flex min-w-0 flex-col gap-3.5">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[var(--nf-text-muted)]">
                      API Key
                    </span>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--nf-text-dim)]" />
                      <input
                        type={revealed ? "text" : "password"}
                        value={slot.apiKey}
                        onChange={(e) => onUpdate({ apiKey: e.target.value })}
                        placeholder={`Paste ${slot.label} API key${
                          meta.needsBaseUrl ? " (optional)" : ""
                        }`}
                        aria-label="API key"
                        className="nf-field py-2 pl-9 pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setRevealed((v) => !v)}
                        aria-label={revealed ? "Hide API key" : "Show API key"}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] p-1 text-[var(--nf-text-dim)] transition-colors hover:text-[var(--nf-text)]"
                      >
                        {revealed ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </label>

                  <div
                    className={`flex items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 transition ${
                      slot.enabled
                        ? isDark
                          ? "border-amber-400/35 bg-amber-400/[0.05]"
                          : "border-amber-500/40 bg-amber-50/60"
                        : "border-[var(--nf-border)] bg-[var(--nf-surface-subtle)]"
                    }`}
                  >
                    <span className="text-xs font-medium text-[var(--nf-text)]">
                      Enabled
                    </span>
                    <Toggle
                      checked={slot.enabled}
                      onChange={(v) => onUpdate({ enabled: v })}
                      label={`Enable ${slot.label}`}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTestConnection()}
                      disabled={testState === "testing"}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-4 font-display text-xs font-semibold text-slate-950 shadow-[0_2px_12px_rgba(234,179,8,0.3)] transition hover:brightness-105 disabled:opacity-60"
                    >
                      {testState === "testing" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      {testState === "testing" ? "Testingâ€¦" : "Test connection"}
                    </button>
                    {(testMessage ||
                      (!healthSaving && health?.message)) && (
                      <p
                        role="status"
                        className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
                          (testState === "failed" ||
                            (!testMessage && health?.status === "failed"))
                            ? isDark
                              ? "border-red-400/40 bg-red-400/10 text-red-200"
                              : "border-red-300 bg-red-50 text-red-700"
                            : isDark
                              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                              : "border-emerald-300 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {(testState === "failed" ||
                          (!testMessage && health?.status === "failed")) ? (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{testMessage || health?.message}</span>
                      </p>
                    )}
                  </div>

                  {(slotIdx !== 0 || !isActive) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {slotIdx !== 0 && (
                        <button
                          type="button"
                          onClick={onMakePrimary}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--nf-border-strong)] px-3 text-xs font-medium text-[var(--nf-text)] transition-colors hover:border-[var(--nf-gold)] hover:text-[var(--nf-gold)]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                          Make primary
                        </button>
                      )}
                      {!isActive && (
                        <button
                          type="button"
                          onClick={onUseNow}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--nf-border-strong)] px-3 text-xs font-medium text-[var(--nf-text)] transition-colors hover:border-[var(--nf-gold)] hover:text-[var(--nf-gold)]"
                        >
                          Use now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const POWER_ICONS: Record<ToolPermission, typeof Globe> = {
  web: Globe,
  papers: BookOpen,
  factcheck: CheckCheck,
  website: Compass,
  youtube: Video,
  shopping: ShoppingBag,
  brief: Newspaper,
  prices: TrendingUp,
  pricewatch: Bell,
  places: MapPin,
  files: FileSpreadsheet,
  codefix: FileArchive,
  fitness: Dumbbell,
  gmail: Mail,
  calendar: Calendar,
  drive: HardDrive,
  notion: FileText,
  github: GitBranch,
  data: Database,
  smarthome: Home,
  code: Terminal,
  speech: Mic,
  math: Calculator,
  actions: BookmarkPlus,
};

function AgentIcon({
  name,
  role,
  tools,
  className,
}: {
  name: string;
  role: string;
  tools?: ToolPermission[];
  className?: string;
}) {
  const hay = `${name} ${role}`.toLowerCase();
  if (hay.includes("research") || hay.includes("fact")) {
    return <Compass className={className} />;
  }
  if (hay.includes("writ") || hay.includes("draft") || hay.includes("copy")) {
    return <PenTool className={className} />;
  }
  if (hay.includes("plan") || hay.includes("task")) {
    return <ListChecks className={className} />;
  }
  if (hay.includes("cod") || hay.includes("dev") || tools?.includes("code")) {
    return <Code2 className={className} />;
  }
  if (hay.includes("study") || hay.includes("coach") || hay.includes("learn")) {
    return <GraduationCap className={className} />;
  }
  if (hay.includes("money") || hay.includes("budget") || hay.includes("price")) {
    return <Wallet className={className} />;
  }
  return <Bot className={className} />;
}

interface AgentBuilderViewProps {
  assistants: Assistant[];
  activeAssistantId: string;
  theme: ThemeMode;
  onSelectAssistant: (id: string) => void;
  onSaveAssistant: (payload: {
    id?: string;
    name: string;
    role: string;
    instructions: string;
    tools: ToolPermission[];
    memory: boolean;
    planTasks: boolean;
    selfCheck: boolean;
  }) => string | void;
  onDeleteAssistant: (id: string) => void;
  onBackToChat: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

interface AssistantDraft {
  name: string;
  role: string;
  instructions: string;
  tools: ToolPermission[];
  memory: boolean;
  planTasks: boolean;
  selfCheck: boolean;
}

function draftSnapshot(draft: AssistantDraft): string {
  return JSON.stringify({
    name: draft.name.trim(),
    role: draft.role.trim(),
    instructions: draft.instructions.trim(),
    tools: [...draft.tools].sort(),
    memory: draft.memory,
    planTasks: draft.planTasks,
    selfCheck: draft.selfCheck,
  });
}

const SMART_HELPERS: {
  id: "memory" | "plan" | "check";
  label: string;
  hint: string;
  icon: typeof Brain;
}[] = [
  {
    id: "memory",
    label: "Memory",
    hint: "Remembers facts about you",
    icon: Brain,
  },
  {
    id: "plan",
    label: "Plan",
    hint: "Makes a step-by-step plan",
    icon: ListChecks,
  },
  {
    id: "check",
    label: "Check",
    hint: "Checks its answer before sending",
    icon: ShieldCheck,
  },
];

export function AgentBuilderView({
  assistants,
  activeAssistantId,
  theme,
  onSelectAssistant,
  onSaveAssistant,
  onDeleteAssistant,
  onBackToChat,
  expanded = false,
  onToggleExpand,
}: AgentBuilderViewProps) {
  const isDark = theme === "dark";
  const initialActive =
    assistants.find((a) => a.id === activeAssistantId) ?? assistants[0];

  const initialTools = initialActive
    ? normaliseAssistantTools(initialActive.tools)
    : (["web", "math"] as ToolPermission[]);

  const [editingId, setEditingId] = useState<string | null>(
    initialActive?.id ?? null
  );
  const [name, setName] = useState(initialActive?.name ?? "");
  const [role, setRole] = useState(initialActive?.role ?? "");
  const [instructions, setInstructions] = useState(
    initialActive?.instructions ?? ""
  );
  const [tools, setTools] = useState<ToolPermission[]>(initialTools);
  const [memoryOn, setMemoryOn] = useState(initialActive?.memory !== false);
  const [planTasksOn, setPlanTasksOn] = useState(
    initialActive?.planTasks !== false
  );
  const [selfCheckOn, setSelfCheckOn] = useState(
    initialActive?.selfCheck !== false
  );
  const [tab, setTab] = useState<"details" | "tools">("details");
  const [powerGroup, setPowerGroup] = useState<string>("All");
  const [toolSearch, setToolSearch] = useState("");
  const [templateTag, setTemplateTag] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const [prevActiveId, setPrevActiveId] = useState(activeAssistantId);
  const savedTimerRef = useRef<number | null>(null);
  const baselineRef = useRef<string>(
    draftSnapshot({
      name: initialActive?.name ?? "",
      role: initialActive?.role ?? "",
      instructions: initialActive?.instructions ?? "",
      tools: initialTools,
      memory: initialActive?.memory !== false,
      planTasks: initialActive?.planTasks !== false,
      selfCheck: initialActive?.selfCheck !== false,
    })
  );

  const currentDraft: AssistantDraft = {
    name,
    role,
    instructions,
    tools,
    memory: memoryOn,
    planTasks: planTasksOn,
    selfCheck: selfCheckOn,
  };
  const isDirty = draftSnapshot(currentDraft) !== baselineRef.current;

  const confirmDiscard = () =>
    !isDirty || window.confirm("You have unsaved changes. Discard them?");

  const loadAssistant = (a: Assistant) => {
    const nextTools = normaliseAssistantTools(a.tools);
    const nextMemory = a.memory !== false;
    const nextPlan = a.planTasks !== false;
    const nextCheck = a.selfCheck !== false;
    setEditingId(a.id);
    setTemplateTag(null);
    setName(a.name);
    setRole(a.role);
    setInstructions(a.instructions);
    setTools(nextTools);
    setMemoryOn(nextMemory);
    setPlanTasksOn(nextPlan);
    setSelfCheckOn(nextCheck);
    baselineRef.current = draftSnapshot({
      name: a.name,
      role: a.role,
      instructions: a.instructions,
      tools: nextTools,
      memory: nextMemory,
      planTasks: nextPlan,
      selfCheck: nextCheck,
    });
  };

  if (prevActiveId !== activeAssistantId) {
    setPrevActiveId(activeAssistantId);
    // Only sync the editor when the active agent changed outside this editor
    // (for example after "Use in chat"). Never overwrite unsaved edits.
    if (activeAssistantId !== editingId) {
      const found = assistants.find((a) => a.id === activeAssistantId);
      if (found) {
        loadAssistant(found);
      }
    }
  }

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const blankTools: ToolPermission[] = ["web", "math"];

  const enterCreateMode = () => {
    setEditingId(null);
    setTemplateTag(null);
    setTab("details");
    setName("");
    setRole("");
    setInstructions("");
    setTools(blankTools);
    setMemoryOn(true);
    setPlanTasksOn(true);
    setSelfCheckOn(true);
    baselineRef.current = draftSnapshot({
      name: "",
      role: "",
      instructions: "",
      tools: blankTools,
      memory: true,
      planTasks: true,
      selfCheck: true,
    });
  };

  const applyTemplate = (template: (typeof AGENT_TEMPLATES)[number]) => {
    setEditingId(null);
    setTemplateTag(template.label);
    setTab("details");
    setName(template.name);
    setRole(template.role);
    setInstructions(template.instructions);
    setTools(template.tools);
    setMemoryOn(true);
    setPlanTasksOn(true);
    setSelfCheckOn(true);
    baselineRef.current = draftSnapshot({
      name: template.name,
      role: template.role,
      instructions: template.instructions,
      tools: template.tools,
      memory: true,
      planTasks: true,
      selfCheck: true,
    });
  };

  const toggleTool = (id: ToolPermission) => {
    setTools((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const handleSubmit = () => {
    if (!name.trim()) return;
    const savedId = onSaveAssistant({
      id: editingId ?? undefined,
      name: name.trim(),
      role: role.trim() || "Custom helper",
      instructions:
        instructions.trim() || "You are a friendly, clear AI agent.",
      tools,
      memory: memoryOn,
      planTasks: planTasksOn,
      selfCheck: selfCheckOn,
    });
    if (savedId) {
      setEditingId(savedId);
    }
    baselineRef.current = draftSnapshot(currentDraft);
    setTemplateTag(null);
    setSavedFlash(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => setSavedFlash(false), 1800);
  };

  const handleDelete = () => {
    if (!editingId || assistants.length <= 1) return;
    const label = name.trim() || "this assistant";
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    const fallback =
      assistants.find(
        (a) => a.id === activeAssistantId && a.id !== editingId
      ) ?? assistants.find((a) => a.id !== editingId);
    onDeleteAssistant(editingId);
    if (fallback) {
      setPrevActiveId(fallback.id);
      loadAssistant(fallback);
    }
  };

  const handleBackToChat = () => {
    if (!confirmDiscard()) return;
    onBackToChat();
  };

  const isEditingActive = editingId !== null && editingId === activeAssistantId;

  const smartCount =
    (memoryOn ? 1 : 0) + (planTasksOn ? 1 : 0) + (selfCheckOn ? 1 : 0);

  const query = toolSearch.trim().toLowerCase();
  const visibleGroups = TOOL_OPTION_GROUPS.map((group) => ({
    title: group.title,
    options: query
      ? group.options.filter((o) => o.label.toLowerCase().includes(query))
      : powerGroup === "All" || powerGroup === group.title
        ? group.options
        : [],
  })).filter((group) => group.options.length > 0);

  const cardClass = isDark
    ? "border-white/[0.08] bg-white/[0.02]"
    : "border-slate-200 bg-white/75";
  const softCardClass = isDark
    ? "border-white/[0.06] bg-black/30"
    : "border-slate-200 bg-slate-50/80";
  const dividerClass = isDark ? "border-white/[0.07]" : "border-slate-200";
  const mutedText = isDark ? "text-zinc-400" : "text-slate-500";
  const headingText = isDark ? "text-zinc-100" : "text-slate-900";
  const helperText = isDark ? "text-zinc-500" : "text-slate-500";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2
            className={`font-display text-[15px] font-semibold leading-tight ${headingText}`}
          >
            Agent Builder
          </h2>
          <p className={`truncate text-[11.5px] leading-tight ${mutedText}`}>
            Pick an agent to edit. “Use in chat” sets your chat agent.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={expanded ? "Exit full screen" : "Expand to full screen"}
              aria-pressed={expanded}
              title={expanded ? "Exit full screen" : "Expand to full screen"}
              className={`nf-chamfer hidden h-[28px] w-[28px] items-center justify-center border transition lg:inline-flex ${
                isDark
                  ? "border-white/10 bg-white/[0.04] text-zinc-200 hover:border-amber-400/45 hover:text-amber-300"
                  : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
              }`}
            >
              {expanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleBackToChat}
            className={`nf-chamfer inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11.5px] font-medium transition ${
              isDark
                ? "border-white/10 bg-white/[0.04] text-zinc-200 hover:border-amber-400/45 hover:text-amber-300"
                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Chat
          </button>
        </div>
      </div>

      {/* Two-pane cockpit: agent rail + editor */}
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* Agent Rail */}
        <aside
          aria-label="Your agents"
          className={`flex min-h-0 flex-col rounded-2xl border p-2 ${cardClass}`}
        >
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="nf-kicker text-[10px] text-[var(--nf-text-dim)]">
              Your agents
            </span>
            <span className="nf-tabular font-mono text-[10px] text-[var(--nf-text-dim)]">
              {assistants.length}
            </span>
          </div>
          <div className="nf-scroll flex min-h-0 flex-1 flex-row gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:pb-0 lg:pr-1">
            {assistants.map((a) => {
              const isActiveInChat = a.id === activeAssistantId;
              const isFocused = a.id === editingId;

              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    if (a.id === editingId) return;
                    if (!confirmDiscard()) return;
                    loadAssistant(a);
                  }}
                  aria-pressed={isFocused}
                  aria-label={`Edit ${a.name}${
                    isActiveInChat ? ", active in chat" : ""
                  }`}
                  title={`${a.name} · ${a.role}`}
                  className={`group flex w-full min-w-[172px] shrink-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition lg:min-w-0 ${
                    isFocused
                      ? isDark
                        ? "border-amber-400/55 bg-amber-400/[0.09]"
                        : "border-amber-500/60 bg-amber-50"
                      : isDark
                        ? "border-white/[0.06] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.05]"
                        : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <span
                    className={`nf-node relative !h-8 !w-8 shrink-0 ${
                      isFocused
                        ? "nf-node-active text-[#f5c443]"
                        : isDark
                          ? "text-zinc-300 group-hover:text-amber-200"
                          : "text-slate-600 group-hover:text-slate-950"
                    }`}
                  >
                    <AgentIcon
                      name={a.name}
                      role={a.role}
                      tools={a.tools}
                      className="h-4 w-4"
                    />
                    {isActiveInChat && (
                      <span
                        aria-hidden="true"
                        className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)] ${
                          isDark ? "border-[#080808]" : "border-[#ededed]"
                        }`}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-[12px] font-medium leading-tight ${
                        isFocused
                          ? isDark
                            ? "text-zinc-100"
                            : "text-slate-900"
                          : isDark
                            ? "text-zinc-300 group-hover:text-zinc-100"
                            : "text-slate-700 group-hover:text-slate-950"
                      }`}
                    >
                      {a.name}
                    </span>
                    <span
                      className={`mt-0.5 block truncate text-[10.5px] leading-tight ${helperText}`}
                    >
                      {a.role}
                    </span>
                  </span>
                  {isActiveInChat && (
                    <span
                      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-medium ${
                        isDark
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                          : "border-emerald-500/45 bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      Active
                    </span>
                  )}
                </button>
              );
            })}

            {/* New Agent */}
            <button
              type="button"
              onClick={() => {
                if (editingId === null && !templateTag && !isDirty) return;
                if (!confirmDiscard()) return;
                enterCreateMode();
              }}
              aria-pressed={editingId === null}
              aria-label="Create new agent"
              className={`group flex w-full min-w-[172px] shrink-0 items-center gap-2 rounded-xl border border-dashed px-2 py-1.5 text-left transition lg:min-w-0 ${
                editingId === null
                  ? isDark
                    ? "border-amber-400/55 bg-amber-400/[0.09]"
                    : "border-amber-500/60 bg-amber-50"
                  : isDark
                    ? "border-white/15 bg-transparent hover:border-amber-400/45 hover:bg-white/[0.04]"
                    : "border-slate-300 bg-transparent hover:border-amber-500 hover:bg-white"
              }`}
            >
              <span
                className={`nf-node relative !h-8 !w-8 shrink-0 ${
                  editingId === null
                    ? "nf-node-active text-[#f5c443]"
                    : isDark
                      ? "text-zinc-400 group-hover:text-amber-300"
                      : "text-slate-500 group-hover:text-amber-700"
                }`}
              >
                <Plus className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-[12px] font-medium leading-tight ${
                    editingId === null
                      ? isDark
                        ? "text-amber-200"
                        : "text-amber-900"
                      : isDark
                        ? "text-zinc-300 group-hover:text-zinc-100"
                        : "text-slate-700 group-hover:text-slate-950"
                  }`}
                >
                  New agent
                </span>
                <span
                  className={`mt-0.5 block truncate text-[10.5px] leading-tight ${helperText}`}
                >
                  Start blank or from a preset
                </span>
              </span>
            </button>
          </div>
        </aside>

        {/* Editor */}
        <section
          className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border ${cardClass}`}
        >
          {/* Editor Header */}
          <div
            className={`flex flex-wrap items-center gap-2 border-b px-3 py-2 sm:px-4 ${dividerClass}`}
          >
            <span
              className={`nf-node nf-node-active relative !h-8 !w-8 shrink-0 ${
                isDark ? "text-amber-300" : "text-amber-600"
              }`}
            >
              <AgentIcon
                name={name}
                role={role}
                tools={tools}
                className="h-4 w-4"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  className={`truncate font-display text-[14px] font-semibold ${headingText}`}
                >
                  {name.trim() ||
                    (editingId ? "Untitled agent" : "New agent")}
                </h3>
                {isEditingActive && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                      isDark
                        ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-300"
                        : "border-emerald-500/40 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    Active in chat
                  </span>
                )}
              </div>
              <p className={`mt-0.5 truncate text-[11.5px] ${mutedText}`}>
                {role.trim() ||
                  (templateTag
                    ? `Preset: ${templateTag}`
                    : editingId
                      ? "No role set"
                      : "Set a name, role and instructions")}
              </p>
            </div>
            {editingId && !isEditingActive && (
              <button
                type="button"
                onClick={() => onSelectAssistant(editingId)}
                className={`nf-chamfer inline-flex shrink-0 items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition ${
                  isDark
                    ? "border-emerald-400/40 bg-emerald-400/[0.08] text-emerald-200 hover:border-emerald-400/70"
                    : "border-emerald-500/50 bg-emerald-50 text-emerald-800 hover:border-emerald-600"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Use in chat
              </button>
            )}
          </div>

          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Agent sections"
            className={`flex items-center gap-1 border-b px-3 sm:px-4 ${dividerClass}`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "details"}
              onClick={() => setTab("details")}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[12px] font-medium transition ${
                tab === "details"
                  ? isDark
                    ? "border-amber-400 text-amber-300"
                    : "border-amber-500 text-amber-800"
                  : isDark
                    ? "border-transparent text-zinc-400 hover:text-zinc-200"
                    : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              Details
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "tools"}
              onClick={() => setTab("tools")}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[12px] font-medium transition ${
                tab === "tools"
                  ? isDark
                    ? "border-amber-400 text-amber-300"
                    : "border-amber-500 text-amber-800"
                  : isDark
                    ? "border-transparent text-zinc-400 hover:text-zinc-200"
                    : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Tools
              <span
                className={`nf-tabular rounded-full border px-1.5 py-0.5 font-mono text-[10px] ${
                  isDark
                    ? "border-white/10 bg-white/[0.04] text-zinc-300"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                {tools.length}
              </span>
            </button>
          </div>

          {/* Tab Body */}
          <div className="nf-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {tab === "details" ? (
              <>
                {editingId === null && (
                  <div
                    className={`mb-4 rounded-xl border p-3.5 ${softCardClass}`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                      <span
                        className={`text-[11.5px] font-medium ${mutedText}`}
                      >
                        Start with a preset (optional)
                      </span>
                      {templateTag && (
                        <span
                          className={`ml-auto text-[10.5px] ${helperText}`}
                        >
                          Preset: {templateTag}
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {AGENT_TEMPLATES.map((template) => (
                        <button
                          key={template.label}
                          type="button"
                          onClick={() => {
                            if (
                              templateTag === template.label &&
                              editingId === null
                            ) {
                              return;
                            }
                            if (!confirmDiscard()) return;
                            applyTemplate(template);
                          }}
                          className={`nf-preset !px-2.5 !py-1.5 !text-[11.5px] ${
                            templateTag === template.label &&
                            editingId === null
                              ? "nf-preset-active"
                              : ""
                          }`}
                        >
                          {template.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span
                      className={`text-[11.5px] font-medium ${mutedText}`}
                    >
                      Assistant name
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Research Buddy"
                      aria-label="Assistant name"
                      className="nf-field px-3 py-2.5 font-display text-[13px] font-medium"
                    />
                    {!name.trim() && (
                      <span
                        className={`text-[10.5px] ${
                          isDark ? "text-amber-300/80" : "text-amber-700"
                        }`}
                      >
                        Add a name to save this agent.
                      </span>
                    )}
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span
                      className={`text-[11.5px] font-medium ${mutedText}`}
                    >
                      Short role
                    </span>
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="e.g. Deep research and fact checks"
                      aria-label="Short role"
                      className="nf-field px-3 py-2.5 text-[13px]"
                    />
                  </label>
                </div>

                <label className="mt-3 flex flex-col gap-1.5">
                  <span className={`text-[11.5px] font-medium ${mutedText}`}>
                    Instructions
                  </span>
                  <textarea
                    rows={6}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Write in plain English: tone, steps, and format."
                    aria-label="Instructions"
                    className="nf-field nf-scroll min-h-[132px] resize-none px-3 py-2.5 text-[13px] leading-relaxed"
                  />
                  <span className={`text-[10.5px] ${helperText}`}>
                    Tell the agent how it should reply. Plain words work best.
                  </span>
                </label>

                <div
                  className={`mt-4 border-t pt-4 ${dividerClass}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-[11.5px] font-medium ${mutedText}`}
                    >
                      Thinking helpers
                    </span>
                    <span className={`text-[11px] ${helperText}`}>
                      {smartCount} of 3 on
                    </span>
                  </div>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                    {SMART_HELPERS.map((helper) => {
                      const HelperIcon = helper.icon;
                      const on =
                        helper.id === "memory"
                          ? memoryOn
                          : helper.id === "plan"
                            ? planTasksOn
                            : selfCheckOn;
                      const toggle = () => {
                        if (helper.id === "memory") setMemoryOn((v) => !v);
                        else if (helper.id === "plan") setPlanTasksOn((v) => !v);
                        else setSelfCheckOn((v) => !v);
                      };
                      return (
                        <button
                          key={helper.id}
                          type="button"
                          role="switch"
                          aria-checked={on}
                          aria-label={helper.label}
                          onClick={toggle}
                          className={`flex items-start gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition ${
                            on
                              ? isDark
                                ? "border-amber-400/40 bg-amber-400/[0.08]"
                                : "border-amber-500/50 bg-amber-50"
                              : isDark
                                ? "border-white/[0.06] bg-transparent hover:border-white/15 hover:bg-white/[0.03]"
                                : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <span
                            className={`nf-power-node !h-8 !w-8 shrink-0 ${
                              on
                                ? "nf-power-node-active text-[#f5c443]"
                                : isDark
                                  ? "text-zinc-500"
                                  : "text-slate-400"
                            }`}
                          >
                            <HelperIcon className="h-[15px] w-[15px]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-1">
                              <span
                                className={`text-[12px] font-medium leading-tight ${
                                  on
                                    ? isDark
                                      ? "text-amber-100"
                                      : "text-amber-900"
                                    : isDark
                                      ? "text-zinc-300"
                                      : "text-slate-700"
                                }`}
                              >
                                {helper.label}
                              </span>
                              <span
                                className={`text-[10px] font-medium ${
                                  on
                                    ? isDark
                                      ? "text-amber-300"
                                      : "text-amber-700"
                                    : isDark
                                      ? "text-zinc-500"
                                      : "text-slate-400"
                                }`}
                              >
                                {on ? "On" : "Off"}
                              </span>
                            </span>
                            <span
                              className={`mt-0.5 block text-[10.5px] leading-snug ${helperText}`}
                            >
                              {helper.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4
                      className={`font-display text-[13px] font-bold ${
                        isDark ? "text-amber-300" : "text-amber-700"
                      }`}
                    >
                      Tools
                    </h4>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] ${
                        isDark
                          ? "border-amber-400/30 bg-amber-400/10 text-amber-300"
                          : "border-amber-500/40 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {tools.length} of {TOOL_OPTIONS.length} on
                    </span>
                  </div>
                  <p className={`text-[11.5px] ${mutedText}`}>
                    Tap a circle to turn a tool on or off.
                  </p>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <label className="relative min-w-[180px] flex-1 sm:max-w-[240px]">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--nf-text-dim)]"
                    />
                    <input
                      type="text"
                      value={toolSearch}
                      onChange={(e) => setToolSearch(e.target.value)}
                      placeholder="Find a tool"
                      aria-label="Find a tool"
                      className="nf-field !py-1.5 !pl-8 !pr-2.5 !text-[11.5px]"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPowerGroup("All")}
                      className={`nf-preset !px-2.5 !py-1.5 !text-[11px] ${
                        powerGroup === "All" && !query ? "nf-preset-active" : ""
                      }`}
                    >
                      All ({tools.length})
                    </button>
                    {TOOL_OPTION_GROUPS.map((g) => {
                      const count = g.options.filter((o) =>
                        tools.includes(o.id)
                      ).length;
                      return (
                        <button
                          key={g.title}
                          type="button"
                          onClick={() => setPowerGroup(g.title)}
                          className={`nf-preset !px-2.5 !py-1.5 !text-[11px] ${
                            powerGroup === g.title && !query
                              ? "nf-preset-active"
                              : ""
                          }`}
                        >
                          {g.title}
                          {count > 0 ? ` (${count})` : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-3.5">
                  {visibleGroups.length === 0 && (
                    <p className={`py-6 text-center text-[12px] ${helperText}`}>
                      No tools match “{toolSearch.trim()}”.
                    </p>
                  )}
                  {visibleGroups.map((group) => (
                    <div key={group.title} className="flex flex-col gap-1.5">
                      {(powerGroup === "All" || query) && (
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11.5px] font-bold ${
                              isDark ? "text-amber-300" : "text-amber-700"
                            }`}
                          >
                            {group.title}
                          </span>
                          <span
                            className={`h-px flex-1 ${
                              isDark
                                ? "bg-gradient-to-r from-amber-400/35 to-transparent"
                                : "bg-gradient-to-r from-amber-500/35 to-transparent"
                            }`}
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-x-1 gap-y-2.5 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
                        {group.options.map((opt) => {
                          const active = tools.includes(opt.id);
                          const PowerIcon = POWER_ICONS[opt.id] ?? Sparkles;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="switch"
                              aria-checked={active}
                              aria-label={opt.label}
                              onClick={() => toggleTool(opt.id)}
                              title={opt.label}
                              className="group flex flex-col items-center gap-1 rounded-xl px-1 py-1 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                            >
                              <span
                                className={`nf-power-node relative !h-11 !w-11 shrink-0 ${
                                  active
                                    ? "nf-power-node-active text-[#f5c443]"
                                    : isDark
                                      ? "text-zinc-400 group-hover:text-amber-200"
                                      : "text-slate-500 group-hover:text-amber-700"
                                }`}
                              >
                                <PowerIcon className="h-[18px] w-[18px]" />
                                {active && (
                                  <span
                                    aria-hidden="true"
                                    className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)] ${
                                      isDark
                                        ? "border-[#0b0b0c]"
                                        : "border-[#f4f4f5]"
                                    }`}
                                  />
                                )}
                              </span>
                              <span
                                className={`line-clamp-2 max-w-[92px] text-[10.5px] font-bold leading-tight ${
                                  active
                                    ? isDark
                                      ? "text-amber-200"
                                      : "text-amber-800"
                                    : isDark
                                      ? "text-zinc-300 group-hover:text-zinc-100"
                                      : "text-slate-600 group-hover:text-slate-950"
                                }`}
                              >
                                {opt.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <p className={`mt-3 text-[11px] ${helperText}`}>
                  Built-in tools work free. “Your accounts” tools use your own
                  key in Settings → Tool Keys. Writes always ask first.
                </p>
              </>
            )}
          </div>

          {/* Action Bar */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 sm:px-4 ${dividerClass}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {editingId === null && assistants.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDiscard()) return;
                    const fallback =
                      assistants.find((a) => a.id === activeAssistantId) ??
                      assistants[0];
                    if (fallback) loadAssistant(fallback);
                  }}
                  className={`nf-chamfer border px-3.5 py-2 text-xs font-medium transition ${
                    isDark
                      ? "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Cancel
                </button>
              )}
              {editingId !== null && assistants.length > 1 && (
                <button
                  type="button"
                  onClick={handleDelete}
                  aria-label="Delete agent"
                  className={`nf-chamfer inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium transition ${
                    isDark
                      ? "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-red-400/45 hover:bg-red-500/10 hover:text-red-300"
                      : "border-slate-300 bg-white text-slate-600 hover:border-red-400 hover:bg-red-50 hover:text-red-600"
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
              {isDirty ? (
                <span
                  className={`text-[11px] ${
                    isDark ? "text-amber-300/85" : "text-amber-700"
                  }`}
                >
                  Unsaved changes
                </span>
              ) : savedFlash ? (
                <span
                  role="status"
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    isDark
                      ? "border-amber-400/45 bg-amber-400/15 text-amber-300"
                      : "border-amber-500/50 bg-amber-50 text-amber-800"
                  }`}
                >
                  <Check className="h-3 w-3" />
                  Saved
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!name.trim()}
              className="nf-chamfer inline-flex items-center gap-1.5 bg-gradient-to-r from-[#fde047] via-[#f5c443] to-[#eab308] px-5 py-2 font-display text-xs font-semibold text-slate-950 shadow-[0_2px_14px_rgba(234,179,8,0.3)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {editingId ? "Save changes" : "Create agent"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}


const TOOL_KEY_FIELDS: {
  key: keyof ToolKeys;
  label: string;
  placeholder: string;
  hint: string;
  secret?: boolean;
}[] = [
  {
    key: "tavily",
    label: "Tavily search key",
    placeholder: "tvly-…",
    hint: "Better web search. If empty, NeuralFly uses free search sources.",
    secret: true,
  },
  {
    key: "jina",
    label: "Jina Reader key",
    placeholder: "jina_… (optional)",
    hint: "Better page reading for blocked/JavaScript pages. Optional.",
    secret: true,
  },
  {
    key: "github",
    label: "GitHub token",
    placeholder: "github_pat_… or ghp_…",
    hint: "Needed for private repos/code search. Public repos work without it.",
    secret: true,
  },
  {
    key: "notion",
    label: "Notion integration key",
    placeholder: "secret_… / ntn_…",
    hint: "Share pages with your Notion integration first, then paste its key.",
    secret: true,
  },
  {
    key: "e2b",
    label: "E2B sandbox key",
    placeholder: "e2b_…",
    hint: "Runs Python, JavaScript, or TypeScript in an isolated E2B cloud sandbox (asks before running).",
    secret: true,
  },
  {
    key: "imageApiKey",
    label: "Image API key",
    placeholder: "sk-… or AIza… (optional)",
    hint: "OpenAI or Gemini key for generating images. If empty, uses an OpenAI or Gemini slot in Backup Models.",
    secret: true,
  },
  {
    key: "googleClientId",
    label: "Google OAuth Client ID",
    placeholder: "123456-abc.apps.googleusercontent.com",
    hint: "From your Google Cloud OAuth Web client (redirect URI: /api/google/oauth/callback).",
  },
  {
    key: "googleClientSecret",
    label: "Google OAuth Client Secret",
    placeholder: "GOCSPX-…",
    hint: "Used with Connect Google below to sign in and auto-refresh your Google token.",
    secret: true,
  },
  {
    key: "googleAccessToken",
    label: "Google access token (manual fallback)",
    placeholder: "ya29.…",
    hint: "Filled automatically by Connect Google, or paste a short-lived OAuth token manually.",
    secret: true,
  },
  {
    key: "supabaseUrl",
    label: "Supabase project URL",
    placeholder: "https://your-project.supabase.co",
    hint: "Used for read-only database questions via PostgREST.",
  },
  {
    key: "supabaseAnonKey",
    label: "Supabase anon key",
    placeholder: "eyJ…",
    hint: "Public anon key. NeuralFly only reads rows allowed by your Row Level Security.",
    secret: true,
  },
  {
    key: "sheetsSpreadsheetId",
    label: "Google Sheets spreadsheet ID",
    placeholder: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
    hint: "The ID from your Google Sheet URL (read-only questions).",
  },
  {
    key: "sheetsApiKey",
    label: "Google Sheets API key",
    placeholder: "AIza…",
    hint: "Google Cloud API key with Google Sheets API enabled.",
    secret: true,
  },
  {
    key: "sheetsRange",
    label: "Google Sheets range",
    placeholder: "A1:Z100",
    hint: "Optional sheet/cell range (defaults to A1:Z100).",
  },
  {
    key: "homeAssistantUrl",
    label: "Home Assistant URL",
    placeholder: "https://home.example.com or http://homeassistant.local:8123",
    hint: "Your Home Assistant base URL for lights, switches, fans, climate, and covers.",
  },
  {
    key: "homeAssistantToken",
    label: "Home Assistant long-lived token",
    placeholder: "eyJ…",
    hint: "Created in your Home Assistant profile. Turning devices on/off always asks first.",
    secret: true,
  },
];

interface SettingsModalProps {
  open: boolean;
  theme: ThemeMode;
  settings: BrainSettings;
  toolKeys?: ToolKeys;
  onUpdateToolKeys?: (patch: Partial<ToolKeys>) => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<BrainSettings>) => void;
  onToggleTheme: () => void;
  onResetCamera: () => void;
}

export function SettingsModal({
  open,
  theme,
  settings,
  toolKeys,
  onUpdateToolKeys,
  onClose,
  onUpdateSettings,
  onToggleTheme,
  onResetCamera,
}: SettingsModalProps) {
  const isDark = theme === "dark";
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const googleConnected = Boolean(
    toolKeys?.googleRefreshToken?.trim() || toolKeys?.googleAccessToken?.trim()
  );

  const handleConnectGoogle = async () => {
    if (googleBusy) return;
    setGoogleBusy(true);
    setGoogleError("");
    try {
      const res = await fetch("/api/google/oauth/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: toolKeys?.googleClientId?.trim() || undefined,
          clientSecret: toolKeys?.googleClientSecret?.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        url?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error ?? "Could not start Google sign-in.");
      }
      window.location.href = data.url;
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : "Could not start Google sign-in."
      );
      setGoogleBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
            isDark ? "bg-black/60" : "bg-slate-950/25"
          }`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="nf-panel nf-scroll max-h-[88vh] w-full max-w-md overflow-y-auto p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3
                className={`flex items-center gap-2 font-display text-base font-semibold tracking-[-0.005em] ${
                  isDark ? "text-zinc-100" : "text-slate-900"
                }`}
              >
                <Settings2 className="h-4 w-4 text-amber-400" />
                3D Rig Settings
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className={`rounded-lg p-1 transition ${
                  isDark
                    ? "text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className={`flex flex-col gap-4 text-xs font-medium ${
                isDark ? "text-zinc-200" : "text-slate-700"
              }`}
            >
              <label className="flex flex-col gap-1.5">
                <span className="flex justify-between">
                  <span>Brain glow strength</span>
                  <span className="nf-tabular font-mono text-amber-400">
                    {settings.pulseStrength.toFixed(1)}x
                  </span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.1}
                  value={settings.pulseStrength}
                  onChange={(e) =>
                    onUpdateSettings({ pulseStrength: Number(e.target.value) })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="flex justify-between">
                  <span>Wing speed</span>
                  <span className="nf-tabular font-mono text-amber-400">
                    {settings.wingSpeed.toFixed(1)}x
                  </span>
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={settings.wingSpeed}
                  onChange={(e) =>
                    onUpdateSettings({ wingSpeed: Number(e.target.value) })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between rounded-sm border px-3 py-2.5 ${
                  isDark
                    ? "border-white/10 bg-white/[0.04]"
                    : "border-slate-200 bg-slate-50/80"
                }`}
              >
                <span>Show golden brain wires</span>
                <input
                  type="checkbox"
                  checked={settings.showWires}
                  onChange={(e) =>
                    onUpdateSettings({ showWires: e.target.checked })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-sm border px-3 py-2.5 ${
                  isDark
                    ? "border-white/10 bg-white/[0.04]"
                    : "border-slate-200 bg-slate-50/80"
                }`}
              >
                <span>
                  <span className="block">Dragonfly machine voice</span>
                  <span
                    className={`block text-[11px] font-normal ${
                      isDark ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    Robotic status voice + telemetry tones (never reads chat answers)
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.voiceCues ?? true}
                  onChange={(e) =>
                    onUpdateSettings({ voiceCues: e.target.checked })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-sm border px-3 py-2.5 ${
                  isDark
                    ? "border-white/10 bg-white/[0.04]"
                    : "border-slate-200 bg-slate-50/80"
                }`}
              >
                <span>
                  <span className="block">Long-term memory</span>
                  <span
                    className={`block text-[11px] font-normal ${
                      isDark ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    Let the agent remember facts about you in new chats
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.longTermMemory !== false}
                  onChange={(e) =>
                    onUpdateSettings({ longTermMemory: e.target.checked })
                  }
                  className="accent-amber-400"
                />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-sm border px-3 py-2.5 ${
                  isDark
                    ? "border-white/10 bg-white/[0.04]"
                    : "border-slate-200 bg-slate-50/80"
                }`}
              >
                <span>
                  <span className="block">Check answers before showing</span>
                  <span
                    className={`block text-[11px] font-normal ${
                      isDark ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    The agent reviews its own answer once
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={settings.selfCheck !== false}
                  onChange={(e) =>
                    onUpdateSettings({ selfCheck: e.target.checked })
                  }
                  className="accent-amber-400"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={onResetCamera}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    isDark
                      ? "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset 3D View
                </button>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    isDark
                      ? "border-amber-400/35 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                      : "border-slate-300 bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  Switch to {isDark ? "Light" : "Dark"} Mode
                </button>
              </div>

              <div
                className={`border-t pt-4 ${
                  isDark ? "border-white/10" : "border-slate-200"
                }`}
              >
                <h4
                  className={`mb-1 flex items-center gap-2 font-display text-sm font-semibold ${
                    isDark ? "text-zinc-100" : "text-slate-900"
                  }`}
                >
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  Tool Keys (BYOK)
                </h4>
                <p className={`mb-3 text-[11px] leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
                  Your keys stay in this browser. They are sent only when you chat, and only to the tool you enabled. Backup model failover is unchanged.
                </p>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-400/[0.05] px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Link2 className="h-3.5 w-3.5 text-amber-400" />
                      <span>One-click Google Sign-In</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          googleConnected
                            ? isDark
                              ? "bg-emerald-400/15 text-emerald-300"
                              : "bg-emerald-100 text-emerald-700"
                            : isDark
                              ? "bg-white/[0.06] text-zinc-400"
                              : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {googleConnected
                          ? toolKeys?.googleRefreshToken
                            ? "Connected (auto-refresh)"
                            : "Connected (token)"
                          : "Not connected"}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-[10.5px] leading-relaxed ${
                        isDark ? "text-zinc-400" : "text-slate-600"
                      }`}
                    >
                      Uses your own Google OAuth Client ID & Secret below for Gmail, Calendar, and Drive.
                    </p>
                    {googleError && (
                      <p className="mt-1 text-[10.5px] text-red-400">{googleError}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleConnectGoogle()}
                      disabled={googleBusy}
                      className="nf-chamfer inline-flex h-8 items-center gap-1.5 bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-3 font-display text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-105 disabled:opacity-55"
                    >
                      {googleBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {googleConnected ? "Reconnect Google" : "Connect Google"}
                    </button>
                    {googleConnected && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateToolKeys?.({
                            googleAccessToken: "",
                            googleRefreshToken: "",
                            googleTokenExpiresAt: "",
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                          isDark
                            ? "border-white/15 text-zinc-300 hover:bg-white/10"
                            : "border-slate-300 text-slate-700 hover:bg-white"
                        }`}
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-3">
                  {TOOL_KEY_FIELDS.map((field) => {
                    const value = String(toolKeys?.[field.key] ?? "");
                    const connected = value.trim().length > 0;
                    return (
                      <label key={field.key} className="flex flex-col gap-1">
                        <span className="flex items-center justify-between gap-2">
                          <span>{field.label}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              connected
                                ? isDark
                                  ? "bg-emerald-400/15 text-emerald-300"
                                  : "bg-emerald-100 text-emerald-700"
                                : isDark
                                  ? "bg-white/[0.06] text-zinc-400"
                                  : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {connected ? "Connected" : "Not added"}
                          </span>
                        </span>
                        <input
                          type={field.secret ? "password" : "text"}
                          value={value}
                          onChange={(e) =>
                            onUpdateToolKeys?.({ [field.key]: e.target.value })
                          }
                          placeholder={field.placeholder}
                          aria-label={field.label}
                          autoComplete="off"
                          className={`rounded-lg border px-3 py-2 font-mono text-xs outline-none transition ${
                            isDark
                              ? "border-white/10 bg-black/30 text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60"
                              : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-amber-500"
                          }`}
                        />
                        <span className={`text-[10.5px] leading-relaxed ${isDark ? "text-zinc-500" : "text-slate-500"}`}>
                          {field.hint}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface MemoryModalProps {
  open: boolean;
  theme: ThemeMode;
  memories: MemoryItem[];
  notes: NoteItem[];
  onClose: () => void;
  onAddMemory: (text: string) => void;
  onEditMemory?: (id: string, text: string) => void;
  onDeleteMemory: (id: string) => void;
  onDeleteNote: (id: string) => void;
}

export function MemoryModal({
  open,
  theme,
  memories,
  notes,
  onClose,
  onAddMemory,
  onEditMemory,
  onDeleteMemory,
  onDeleteNote,
}: MemoryModalProps) {
  const isDark = theme === "dark";
  const [tab, setTab] = useState<"memory" | "notes">("memory");
  const [newFact, setNewFact] = useState("");
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState("");

  const submitFact = () => {
    const fact = newFact.trim();
    if (!fact) return;
    onAddMemory(fact);
    setNewFact("");
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
            isDark ? "bg-black/60" : "bg-slate-950/25"
          }`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Memory and notes"
            className="nf-panel flex max-h-[85vh] w-full max-w-lg flex-col p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3
                className={`flex items-center gap-2 font-display text-base font-semibold ${
                  isDark ? "text-zinc-100" : "text-slate-900"
                }`}
              >
                <Brain className="h-4 w-4 text-amber-400" />
                Memory and notes
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close memory"
                className={`rounded-lg p-1 transition ${
                  isDark
                    ? "text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className={`mb-3 flex gap-1 rounded-lg border p-1 ${
                isDark
                  ? "border-white/10 bg-white/[0.03]"
                  : "border-slate-200 bg-slate-100/70"
              }`}
            >
              <button
                type="button"
                onClick={() => setTab("memory")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === "memory"
                    ? "bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] text-slate-950"
                    : isDark
                      ? "text-zinc-300 hover:bg-white/10"
                      : "text-slate-600 hover:bg-white"
                }`}
              >
                <Brain className="h-3.5 w-3.5" />
                Memory ({memories.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("notes")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === "notes"
                    ? "bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] text-slate-950"
                    : isDark
                      ? "text-zinc-300 hover:bg-white/10"
                      : "text-slate-600 hover:bg-white"
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" />
                Notes ({notes.length})
              </button>
            </div>

            {tab === "memory" ? (
              <>
                <div className="mb-3 flex gap-2">
                  <input
                    type="text"
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        submitFact();
                      }
                    }}
                    placeholder="Add a fact to remember (e.g. I live in Mumbai)"
                    aria-label="Add a memory"
                    className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-xs outline-none transition ${
                      isDark
                        ? "border-white/10 bg-black/30 text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400/60"
                        : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-amber-500"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={submitFact}
                    disabled={!newFact.trim()}
                    className="nf-chamfer inline-flex items-center gap-1 bg-gradient-to-r from-[#fde047] via-[#f5c443] to-[#eab308] px-3 text-xs font-semibold text-slate-950 transition hover:brightness-105 disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <p
                  className={`mb-2 text-[11px] ${
                    isDark ? "text-zinc-400" : "text-slate-500"
                  }`}
                >
                  Saved in this browser only. The agent uses these facts in new chats.
                </p>
                <div className="nf-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
                  {memories.length === 0 ? (
                    <p
                      className={`py-6 text-center text-xs ${
                        isDark ? "text-zinc-500" : "text-slate-500"
                      }`}
                    >
                      No memories yet. Chat with the agent or add one above.
                    </p>
                  ) : (
                    memories.map((m) => (
                      <div
                        key={m.id}
                        className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                          isDark
                            ? "border-white/10 bg-white/[0.03]"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        {editingMemoryId === m.id ? (
                          <div className="min-w-0 flex-1">
                            <textarea
                              value={editingMemoryText}
                              onChange={(e) => setEditingMemoryText(e.target.value)}
                              rows={2}
                              aria-label="Edit memory"
                              className={`w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none transition ${
                                isDark
                                  ? "border-amber-400/50 bg-black/30 text-zinc-100"
                                  : "border-amber-500 bg-white text-slate-900"
                              }`}
                            />
                            <div className="mt-1.5 flex gap-1.5">
                              <button
                                type="button"
                                disabled={!editingMemoryText.trim()}
                                onClick={() => {
                                  onEditMemory?.(m.id, editingMemoryText.trim());
                                  setEditingMemoryId(null);
                                }}
                                className="nf-chamfer bg-gradient-to-r from-[#fde047] via-[#f5c443] to-[#eab308] px-2.5 py-1 text-[11px] font-semibold text-slate-950 transition hover:brightness-105 disabled:opacity-45"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMemoryId(null)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                  isDark
                                    ? "border-white/15 text-zinc-300 hover:bg-white/10"
                                    : "border-slate-300 text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`leading-relaxed ${
                                  isDark ? "text-zinc-200" : "text-slate-800"
                                }`}
                              >
                                {m.text}
                              </div>
                              <div
                                className={`mt-0.5 text-[10px] ${
                                  isDark ? "text-zinc-500" : "text-slate-400"
                                }`}
                              >
                                {m.createdAt}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemoryId(m.id);
                                setEditingMemoryText(m.text);
                              }}
                              aria-label="Edit memory"
                              className={`rounded-lg p-1.5 transition ${
                                isDark
                                  ? "text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                                  : "text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                              }`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMemory(m.id)}
                              aria-label="Delete memory"
                              className={`rounded-lg p-1.5 transition ${
                                isDark
                                  ? "text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                              : "text-slate-400 hover:bg-red-50 hover:text-red-600"
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="nf-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
                {notes.length === 0 ? (
                  <p
                    className={`py-6 text-center text-xs ${
                      isDark ? "text-zinc-500" : "text-slate-500"
                    }`}
                  >
                    No saved notes yet. Ask the agent to save a note.
                  </p>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        isDark
                          ? "border-white/10 bg-white/[0.03]"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`font-display text-[13px] font-semibold ${
                            isDark ? "text-zinc-100" : "text-slate-900"
                          }`}
                        >
                          {n.title}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(n.id)}
                          aria-label="Delete note"
                          className={`rounded-lg p-1.5 transition ${
                            isDark
                              ? "text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                              : "text-slate-400 hover:bg-red-50 hover:text-red-600"
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div
                        className={`mt-1 whitespace-pre-wrap leading-relaxed ${
                          isDark ? "text-zinc-300" : "text-slate-700"
                        }`}
                      >
                        {n.body}
                      </div>
                      <div
                        className={`mt-1 text-[10px] ${
                          isDark ? "text-zinc-500" : "text-slate-400"
                        }`}
                      >
                        {n.createdAt}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ActivityViewProps {
  activity: ActivityItem[];
  agentMode: AgentMode;
  statusLabel: string;
  theme: ThemeMode;
  onClear: () => void;
  onBackToChat: () => void;
}

export function ActivityView({
  activity,
  agentMode,
  statusLabel,
  theme,
  onClear,
  onBackToChat,
}: ActivityViewProps) {
  const isDark = theme === "dark";

  return (
    <div className="flex flex-1 flex-col gap-3 lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            className={`font-display text-[15px] font-semibold uppercase tracking-[0.03em] sm:text-base ${
              isDark ? "text-zinc-100" : "text-slate-900"
            }`}
          >
            Activity
          </h2>
          <p
            className={`mt-0.5 text-[13px] ${
              isDark ? "text-zinc-400" : "text-slate-500"
            }`}
          >
            See what your assistant and backup models are doing in real time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activity.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className={`nf-chamfer inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition ${
                isDark
                  ? "border-white/10 bg-white/[0.04] text-zinc-300 hover:border-red-400/45 hover:text-red-300"
                  : "border-slate-300 bg-white text-slate-700 hover:border-red-400 hover:text-red-600"
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear log
            </button>
          )}
          <button
            type="button"
            onClick={onBackToChat}
            className={`nf-chamfer inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition ${
              isDark
                ? "border-white/10 bg-white/[0.04] text-zinc-200 hover:border-amber-400/45 hover:text-amber-300"
                : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Chat
          </button>
        </div>
      </div>

      {/* Live status summary */}
      <div
        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
          isDark
            ? "border-white/10 bg-white/[0.03]"
            : "border-slate-200/90 bg-white/75"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              agentMode === "IDLE"
                ? isDark
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
                  : "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]"
                : agentMode === "FALLBACK"
                  ? "animate-pulse bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.9)]"
                  : "animate-pulse bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
            }`}
          />
          <span
            className={`text-xs font-semibold ${
              isDark ? "text-zinc-200" : "text-slate-800"
            }`}
          >
            {statusLabel}
          </span>
          <span
            className={`truncate text-xs ${
              isDark ? "text-zinc-400" : "text-slate-500"
            }`}
          >
            {activity[0]?.text ?? "No recent updates"}
          </span>
        </div>
        <span
          className={`nf-tabular shrink-0 font-mono text-[11px] ${
            isDark ? "text-zinc-400" : "text-slate-500"
          }`}
        >
          {activity.length} {activity.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      {/* Full activity timeline */}
      <div className="nf-scroll flex-1 overflow-y-auto pr-1 lg:min-h-0">
        {activity.length === 0 ? (
          <div
            className={`flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed p-6 text-center text-xs ${
              isDark
                ? "border-white/10 text-zinc-400"
                : "border-slate-300 text-slate-500"
            }`}
          >
            No activity yet. Send a message or test a connection to see live updates here.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {activity.map((item) => {
              const badgeLabel =
                item.kind === "fallback"
                  ? "Switched"
                  : item.kind === "success"
                    ? "Done"
                    : "Update";
              const dotClass =
                item.kind === "fallback"
                  ? "bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.85)]"
                  : item.kind === "success"
                    ? "bg-amber-400 shadow-[0_0_6px_rgba(245,196,67,0.8)]"
                    : isDark
                      ? "bg-white/75"
                      : "bg-slate-400";
              const badgeClass =
                item.kind === "fallback"
                  ? isDark
                    ? "border-orange-400/35 bg-orange-500/10 text-orange-300"
                    : "border-orange-300 bg-orange-50 text-orange-700"
                  : item.kind === "success"
                    ? isDark
                      ? "border-amber-400/35 bg-amber-400/10 text-amber-300"
                      : "border-amber-300 bg-amber-50 text-amber-800"
                    : isDark
                      ? "border-white/10 bg-white/[0.04] text-zinc-400"
                      : "border-slate-200 bg-slate-100 text-slate-600";

              return (
                <li
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                    isDark
                      ? "border-white/10 bg-white/[0.025]"
                      : "border-slate-200/90 bg-white/75"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                    <span
                      className={`nf-tabular shrink-0 font-mono text-[11px] ${
                        isDark ? "text-zinc-400" : "text-slate-500"
                      }`}
                    >
                      {item.time}
                    </span>
                    <span
                      className={`text-[13px] leading-snug ${
                        isDark ? "text-zinc-200" : "text-slate-800"
                      }`}
                    >
                      {item.text}
                    </span>
                  </div>
                  <span
                    className={`nf-chamfer shrink-0 border px-2 py-0.5 text-[10px] font-medium ${badgeClass}`}
                  >
                    {badgeLabel}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Download text, binary base64 (.pptx/.pdf/.zip), or image data URL artifacts cleanly. */
export function downloadArtifact(artifact: GeneratedArtifact): void {
  let blob: Blob;
  if (artifact.kind === "image" && artifact.content.startsWith("data:")) {
    const [meta, b64] = artifact.content.split(",");
    const mimeMatch = meta.match(/^data:([^;]+);base64$/);
    const binary = window.atob(b64 ?? "");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    blob = new Blob([bytes], {
      type: mimeMatch?.[1] || artifact.mimeType || "image/png",
    });
  } else if (
    artifact.kind === "pptx" ||
    artifact.kind === "pdf" ||
    artifact.kind === "zip"
  ) {
    const binary = window.atob(artifact.content);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    blob = new Blob([bytes], {
      type:
        artifact.mimeType ||
        (artifact.kind === "pdf"
          ? "application/pdf"
          : artifact.kind === "zip"
            ? "application/zip"
            : "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    });
  } else {
    blob = new Blob([artifact.content], {
      type:
        artifact.kind === "csv"
          ? "text/csv;charset=utf-8"
          : artifact.kind === "html"
            ? "text/html;charset=utf-8"
            : "text/markdown;charset=utf-8",
    });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = artifact.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface ArtifactsModalProps {
  open: boolean;
  theme: ThemeMode;
  artifacts: GeneratedArtifact[];
  onClose: () => void;
  onDeleteArtifact: (id: string) => void;
  onClearArtifacts: () => void;
}

export function ArtifactsModal({
  open,
  theme,
  artifacts,
  onClose,
  onDeleteArtifact,
  onClearArtifacts,
}: ArtifactsModalProps) {
  const isDark = theme === "dark";
  const [previewId, setPreviewId] = useState<string | null>(null);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${
            isDark ? "bg-black/60" : "bg-slate-950/25"
          }`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Generated files and images"
            className="nf-panel flex max-h-[85vh] w-full max-w-xl flex-col p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3
                className={`flex items-center gap-2 font-display text-base font-semibold ${
                  isDark ? "text-zinc-100" : "text-slate-900"
                }`}
              >
                <FileArchive className="h-4 w-4 text-amber-400" />
                Artifacts ({artifacts.length})
              </h3>
              <div className="flex items-center gap-2">
                {artifacts.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearArtifacts}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      isDark
                        ? "border-white/10 text-zinc-300 hover:border-red-400/45 hover:text-red-300"
                        : "border-slate-300 text-slate-600 hover:border-red-400 hover:text-red-600"
                    }`}
                  >
                    Clear all
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close artifacts"
                  className={`rounded-lg p-1 transition ${
                    isDark
                      ? "text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                      : "text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p
              className={`mb-3 text-[11px] ${
                isDark ? "text-zinc-400" : "text-slate-500"
              }`}
            >
              All PowerPoints, PDFs, fixed ZIPs, spreadsheets, reports, and generated images saved in this browser.
            </p>

            <div className="nf-scroll flex flex-1 flex-col gap-2 overflow-y-auto pr-1">
              {artifacts.length === 0 ? (
                <p
                  className={`py-8 text-center text-xs ${
                    isDark ? "text-zinc-500" : "text-slate-500"
                  }`}
                >
                  No generated files or images yet. Ask an assistant to make a PDF, PowerPoint, CSV, fixed ZIP, or image.
                </p>
              ) : (
                artifacts.map((art) => {
                  const isText =
                    art.kind === "csv" || art.kind === "md" || art.kind === "html";
                  const isOpen = previewId === art.id;
                  return (
                    <div
                      key={art.id}
                      className={`rounded-xl border p-3 text-xs ${
                        isDark
                          ? "border-white/10 bg-white/[0.03]"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="nf-chamfer rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-400">
                              {art.kind}
                            </span>
                            <span
                              className={`truncate font-display text-[13px] font-semibold ${
                                isDark ? "text-zinc-100" : "text-slate-900"
                              }`}
                            >
                              {art.filename}
                            </span>
                          </div>
                          {art.prompt && (
                            <p
                              className={`mt-1 line-clamp-1 text-[11px] ${
                                isDark ? "text-zinc-400" : "text-slate-500"
                              }`}
                            >
                              {art.prompt}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {isText && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewId((cur) => (cur === art.id ? null : art.id))
                              }
                              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                isDark
                                  ? "border-white/10 text-zinc-300 hover:bg-white/10"
                                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              {isOpen ? "Hide" : "Preview"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadArtifact(art)}
                            className="nf-chamfer inline-flex items-center gap-1 bg-gradient-to-br from-[#fde047] via-[#f5c443] to-[#eab308] px-2.5 py-1 text-[11px] font-semibold text-slate-950 transition hover:brightness-105"
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArtifact(art.id)}
                            aria-label={`Delete ${art.filename}`}
                            className={`rounded-lg p-1.5 transition ${
                              isDark
                                ? "text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                                : "text-slate-400 hover:bg-red-50 hover:text-red-600"
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {art.kind === "image" && art.content && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={art.content}
                          alt={art.prompt || art.filename}
                          className="mt-2 max-h-56 w-auto rounded-lg border border-white/10 object-contain"
                        />
                      )}
                      {isText && isOpen && (
                        <pre
                          className={`nf-scroll mt-2 max-h-48 overflow-auto rounded-lg border p-2.5 font-mono text-[11px] leading-relaxed ${
                            isDark
                              ? "border-white/10 bg-black/40 text-zinc-200"
                              : "border-slate-200 bg-slate-50 text-slate-800"
                          }`}
                        >
                          {art.content.slice(0, 8000)}
                        </pre>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
