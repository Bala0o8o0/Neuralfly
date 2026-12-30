import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { resolveCustomBaseUrl } from "@/lib/security/ssrf";
import type { ApiKeySlot } from "@/types/neuralfly";

/**
 * Create a Vercel AI SDK LanguageModel instance for any configured NeuralFly slot.
 * Prioritizes OpenAI-compatible routing for OpenRouter, Groq, NVIDIA NIM,
 * Cloudflare Workers AI, xAI Grok, and Custom endpoints.
 */
export function buildLanguageModel(slot: ApiKeySlot): LanguageModel {
  const apiKey = slot.apiKey?.trim() || "";
  const modelId = slot.model?.trim();

  if (!modelId) {
    throw new Error(`${slot.label} is missing a model ID.`);
  }

  switch (slot.provider) {
    case "openrouter": {
      const provider = createOpenAICompatible({
        name: "openrouter",
        baseURL: "https://openrouter.ai/api/v1",
        apiKey,
        headers: {
          "HTTP-Referer": "https://neuralfly.local",
          "X-Title": "NeuralFly",
        },
      });
      return provider.chatModel(modelId);
    }

    case "groq": {
      const provider = createOpenAICompatible({
        name: "groq",
        baseURL: "https://api.groq.com/openai/v1",
        apiKey,
      });
      return provider.chatModel(modelId);
    }

    case "nvidia": {
      const provider = createOpenAICompatible({
        name: "nvidia",
        baseURL: "https://integrate.api.nvidia.com/v1",
        apiKey,
      });
      return provider.chatModel(modelId);
    }

    case "cloudflare": {
      const accountId = slot.accountId?.trim();
      if (!accountId) {
        throw new Error(
          "Cloudflare Workers AI needs an Account ID. Add it in Backup Models."
        );
      }
      const provider = createOpenAICompatible({
        name: "cloudflare",
        baseURL: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
          accountId
        )}/ai/v1`,
        apiKey,
      });
      return provider.chatModel(modelId);
    }

    case "grok": {
      const provider = createOpenAICompatible({
        name: "grok",
        baseURL: "https://api.x.ai/v1",
        apiKey,
      });
      return provider.chatModel(modelId);
    }

    case "custom": {
      const baseURL = resolveCustomBaseUrl(slot.baseUrl ?? "");
      const provider = createOpenAICompatible({
        name: "custom",
        baseURL,
        apiKey: apiKey || "local-no-key",
      });
      return provider.chatModel(modelId);
    }

    case "openai": {
      const provider = createOpenAI({ apiKey });
      return provider.chat(modelId);
    }

    case "gemini": {
      // @ai-sdk/google sends the key via x-goog-api-key header (never in URL query params).
      const provider = createGoogleGenerativeAI({ apiKey });
      return provider(modelId);
    }

    case "anthropic": {
      const provider = createAnthropic({ apiKey });
      return provider(modelId);
    }

    default: {
      throw new Error(`Unsupported provider: ${String(slot.provider)}`);
    }
  }
}

export function isSlotConfigured(slot: ApiKeySlot): boolean {
  if (!slot.enabled || !slot.model?.trim()) return false;
  if (slot.provider === "custom") {
    return Boolean(slot.baseUrl?.trim());
  }
  if (slot.provider === "cloudflare") {
    return Boolean(slot.apiKey?.trim() && slot.accountId?.trim());
  }
  return Boolean(slot.apiKey?.trim());
}
