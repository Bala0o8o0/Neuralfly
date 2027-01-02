<div align="center">

  <img src="public/neuralfly-logo.png" alt="NeuralFly logo" width="180" />

  # NeuralFly

  **Your personal AI workspace — bring your own keys.**

  Chat with a living 3D dragonfly, switch to a backup model automatically, and build helpers for everyday tasks. Your keys stay on your device.

  [![Next.js 16](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org)
  [![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
  [![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
  [![Three.js](https://img.shields.io/badge/Three.js-3D-black?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org)
  [![Vercel AI SDK](https://img.shields.io/badge/AI_SDK-7-black?style=flat-square&logo=vercel&logoColor=white)](https://ai-sdk.dev)
  [![Clerk](https://img.shields.io/badge/Clerk-Auth-6C47FF?style=flat-square)](https://clerk.com)
  [![MIT License](https://img.shields.io/badge/License-MIT-eab308?style=flat-square)](LICENSE)

  [Overview](#-overview) · [Features](#-features) · [Backup Models](#-automatic-backup-models) · [Agent Builder](#-agent-builder) · [How It Works](#-how-it-works) · [Getting Started](#-getting-started) · [Security](#-security--testing)

  <img src="docs/assets/hero-hub.svg" alt="Animated NeuralFly: a robotic dragonfly with a glowing neural brain hovering over a metallic pedestal, connected by three golden energy conduits to a friendly chat workspace" width="100%" />

</div>

> [!NOTE]
> Every illustration in this README is a live animated SVG — open it on GitHub to see the dragonfly, flowing energy lines, and model hub in motion.

## ✨ Overview

- 🪰 **A living assistant** — your AI has a 3D dragonfly body with a glowing golden brain, hovering over a metallic pedestal and wired to your chat by three golden lines.
- 🔁 **Never stuck on one model** — add up to 3 model slots from 9 providers. If one fails or is busy, the next one takes over automatically.
- 🧩 **Helpers for every job** — create custom assistants with their own instructions, tools, and smart habits in the Agent Builder.
- 🔒 **Private by design** — your keys, chats, and settings stay in your browser and are sent only with your message.

## 🚀 Features

| Feature | What it does |
| --- | --- |
| **Living 3D Dragonfly** | Event-driven wing motion, bobbing flight, and a pulsing neural brain tied to real chat activity. Click the dragonfly to focus the chat. |
| **Backup Models** | Up to 3 slots (1 main + 2 backups) across 9 providers, with automatic handoff on errors, timeouts, or limits. |
| **Agent Builder** | Ready-made presets or assistants built from scratch, with tool choices and instant switching. |
| **Rich Chat** | Streaming replies, file and image attachments (PDF, documents, images, ZIP), visible task lists, and downloadable files (PDF, PPTX, CSV, Markdown, HTML, ZIP, image). |
| **Helpful Tools** | Web search, research papers, fact-checking, website reader, YouTube transcripts, weather, daily brief, safe math, prices, places and routes. |
| **Your Accounts (Optional)** | Connect Gmail, Calendar, Drive, Notion, GitHub, Supabase or Google Sheets, Home Assistant, Tavily, Jina, and an E2B code sandbox with your own keys. |
| **Ask First** | Drafts, calendar events, saved notes, code runs, and smart-home actions wait for your approval. |
| **Dark & Light Mode** | Pure-black dark mode and soft studio light mode, switched from the rightmost button in the top bar. |

<img src="docs/assets/conduit-divider.svg" alt="Animated golden energy conduit divider" width="100%" />

## 🔁 Automatic Backup Models

<img src="docs/assets/failover-hub.svg" alt="Animated backup model flow: three friendly model cards connected by glowing golden lines that pass the conversation to the next available model" width="100%" />

- ✅ **Starts with your main model** — your message goes first to Model 1.
- 🔄 **Switches by itself** — if Model 1 fails, times out, or is busy, Model 2 and then Model 3 take over.
- 🪰 **You can see it happen** — the dragonfly changes while the golden lines brighten and the Activity log notes the switch.
- 🎯 **Mix and match** — each slot can use a different provider and model, so one outage never stops the chat.

> [!TIP]
> **No key yet? No problem.** The app opens fine without keys. Add one anytime under **Backup Models** and test it before you start chatting.

## 🧩 Agent Builder

<img src="docs/assets/agent-assembly.svg" alt="Animated Agent Builder: a glowing core connected to Memory, Plan, and Self-check helpers and the tools you choose" width="100%" />

- ⚡ **Start in seconds** — pick *General Helper*, *Writing Coach*, or *Planner*, or create your own assistant with a name, short role, and plain-English instructions.
- 🧠 **Smart habits you can turn on** — *Memory* remembers lasting facts about you, *Plan* makes a step-by-step list, and *Self-check* reviews an answer before showing it.
- 🛠️ **Only the tools you choose** — grant each assistant just the powers it needs, from web research to your connected accounts.
- 🔀 **Instant switch** — changing the active assistant updates the dragonfly right away, and unsaved edits are protected.

<img src="docs/assets/conduit-divider.svg" alt="Animated golden energy conduit divider" width="100%" />

## 🧭 How It Works

<img src="docs/assets/architecture-flow.svg" alt="Animated simple flow: your message passes sign-in, goes to chat, tries backup models, and returns a reply" width="100%" />

1. 👤 You sign in and send a message.
2. 🔐 `src/proxy.ts` checks your sign-in before any page or API request runs.
3. 💬 `src/app/api/chat/route.ts` loads your active assistant, saved memories, and tool choices.
4. 🔁 `src/lib/ai/providers-server.ts` tries your main model and walks down the backup list if needed.
5. ✨ The reply streams back to your workspace and drives the dragonfly's live animation.

## 🤖 Supported AI Providers

Bring a key for any provider you like — use one, or add backups:

| Provider | Notes |
| --- | --- |
| **OpenAI** | GPT models |
| **Gemini** | Google Gemini models |
| **Anthropic** | Claude models |
| **xAI Grok** | Grok models |
| **Groq** | Fast open models such as Llama |
| **OpenRouter** | One key for many models |
| **NVIDIA NIM** | NVIDIA-hosted models |
| **Cloudflare Workers AI** | Needs your account ID and API token |
| **Custom** | Any OpenAI-compatible service and base URL |

## 🛠️ Getting Started

**You need:** Node.js 20.9 or newer, and a free [Clerk](https://clerk.com) account for sign-in. Upstash Redis is optional for rate limiting.

```bash
npm install
```

Create `.env.local` in the project root with your Clerk keys:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Optional — rate limiting stays off without these
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

```bash
npm run dev
```

Open **http://localhost:3000**, create your account, then go to **Backup Models**, add an API key, and start chatting.

> [!TIP]
> Optional server-side fallbacks: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TAVILY_API_KEY`, and `JINA_API_KEY`. Tool-specific keys can also be added in the app under **Settings → Tool Keys** and stay in your browser.

### Handy commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run start` | Run the production build |
| `npm run lint` | Check code quality |
| `npm test` | Run Vitest safety tests |
| `npm run test:e2e` | Run Playwright browser tests |
| `npm run generate:openui` | Regenerate the OpenUI library spec |

## ☁️ Deploy on Vercel

1. Push this repo to GitHub and import it at [vercel.com](https://vercel.com) — Next.js is detected automatically.
2. Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` under **Settings → Environment Variables** (plus the optional `UPSTASH_REDIS_*` pair).
3. Add your Vercel domain to Clerk's allowed origins, then click **Deploy**.

> [!IMPORTANT]
> Never commit `.env.local`. Each user still brings their own AI keys in the app; Clerk only handles sign-in.

## 🔒 Security & Testing

NeuralFly ships with guardrails and tests to prove they work. Beginner-friendly guide: [`docs/TESTING-AND-SECURITY.md`](docs/TESTING-AND-SECURITY.md).

| Guardrail | Protection |
| --- | --- |
| 🛡️ **Ask first** | Notes, Gmail drafts, calendar events, code runs, and smart-home actions need your approval server-side. |
| 🚪 **Sign-in door** | `src/proxy.ts` redirects signed-out visitors to `/sign-in` and returns `401` for anonymous API calls. |
| 🚦 **Rate limiting** | Upstash Redis counters per user (IP fallback) prevent spam and surprise bills. |
| 🌐 **Safe links** | Web tools refuse localhost, private-network, and cloud-metadata addresses and re-check every redirect. |
| 🧮 **Safe math** | Hand-written expression parser — no `eval()` anywhere. |
| 🔑 **Key hygiene** | Keys stay in the browser, error messages hide them, and Gitleaks scans git history. |
| 📎 **Upload checks** | 3 MB cap, ZIP path-traversal blocked, only text/code entries read. |

| Tool | Command |
| --- | --- |
| ⚡ Vitest | `npm test` |
| 🎭 Playwright | `npm run test:e2e` |
| 🔍 Semgrep | `semgrep scan --config .semgrep.yml src` |
| 🕵️ Gitleaks | `gitleaks detect` |
| 🤖 Promptfoo (optional, uses your tokens) | `npx promptfoo eval` in `promptfoo/` |

## 📁 Project Structure

```text
NeuralFly/
├── docs/
│   ├── assets/                 Animated SVG illustrations
│   └── TESTING-AND-SECURITY.md Beginner security and testing guide
├── e2e/                        Playwright browser tests
├── promptfoo/                  Optional AI behaviour test suite
├── public/                     Logo asset
├── src/
│   ├── app/                    Pages, sign-in routes, API handlers
│   ├── components/             3D dragonfly, energy lines, workspace panels
│   ├── lib/
│   │   ├── ai/                 Models, tools, research, memory, files
│   │   └── security/           Safe math and link checks
│   ├── types/                  Shared TypeScript models
│   └── proxy.ts                Sign-in door for pages and API routes
├── tests/unit/                 Vitest safety tests
└── package.json                Scripts and dependencies
```

<img src="docs/assets/conduit-divider.svg" alt="Animated golden energy conduit divider" width="100%" />

<p align="center">
  <strong>🪰 Fly Smart, Fly Free.</strong> · Built by <a href="https://balaxeth.online">Balaxeth</a>
</p>
