import type { ProviderId } from "@/types/neuralfly";

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  hint: string;
  defaultModel: string;
  presets: string[];
  /** Brand accent used for the provider tile and logo. */
  accent: string;
  needsBaseUrl?: boolean;
  needsAccountId?: boolean;
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    hint: "One key for many models (GPT, Gemini, Claude, Llama and more).",
    defaultModel: "openai/gpt-4o-mini",
    presets: [
      "openai/gpt-4o-mini",
      "google/gemini-2.5-flash",
      "meta-llama/llama-3.3-70b-instruct",
      "anthropic/claude-3.5-haiku",
    ],
    accent: "#8b87ff",
  },
  {
    id: "groq",
    label: "Groq",
    hint: "Very fast open models like Llama and Mixtral.",
    defaultModel: "llama-3.3-70b-versatile",
    presets: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    accent: "#f55036",
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    hint: "NVIDIA hosted models, OpenAI-compatible.",
    defaultModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
    presets: [
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
      "minimaxai/minimax-m3.1-flash",
    ],
    accent: "#76b900",
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    hint: "Needs your Cloudflare Account ID and an API token.",
    defaultModel: "@cf/meta/llama-3.1-8b-instruct",
    presets: [
      "@cf/meta/llama-3.1-8b-instruct",
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      "@cf/qwen/qwen2.5-7b-instruct",
    ],
    accent: "#f38020",
    needsAccountId: true,
  },
  {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    hint: "Any provider with an OpenAI-style API. Enter its base URL.",
    defaultModel: "",
    presets: [],
    accent: "#9ca3af",
    needsBaseUrl: true,
  },
  {
    id: "gemini",
    label: "Gemini",
    hint: "Google Gemini API key.",
    defaultModel: "gemini-2.5-flash",
    presets: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    accent: "#4f8ff7",
  },
  {
    id: "openai",
    label: "OpenAI",
    hint: "OpenAI API key.",
    defaultModel: "gpt-4o-mini",
    presets: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"],
    accent: "#10a37f",
  },
  {
    id: "anthropic",
    label: "Anthropic (Claude)",
    hint: "Anthropic API key.",
    defaultModel: "claude-3-5-sonnet-latest",
    presets: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest"],
    accent: "#d97757",
  },
  {
    id: "grok",
    label: "xAI Grok",
    hint: "xAI API key.",
    defaultModel: "grok-3-mini",
    presets: ["grok-3-mini", "grok-3"],
    accent: "#9aa0aa",
  },
];

export function getProviderMeta(id: ProviderId): ProviderMeta {
  return (
    PROVIDERS.find((p) => p.id === id) ??
    PROVIDERS[PROVIDERS.length - 1]
  );
}
