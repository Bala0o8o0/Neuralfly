<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# NEURALFLY — Project Context & Rules

## 1. What NeuralFly Is
**NeuralFly** is a **Bring-Your-Own-Key (BYOK) AI Assistant Workspace** centered around a living **3D robotic dragonfly** with a glowing golden neural brain.
- **No bloated code editor / IDE.** Keep it focused, clean, and usable by both developers and non-tech users.
- **Core features (2 pillars):**
  1. **Chat (AI Agent Harness):** Natural-language chat powered by up to **5 BYOK backup AI model API keys** (`Gemini`, `OpenAI`, `Anthropic`, `Grok` / `Groq`, `OpenRouter`). If Model 1 fails, times out, or hits a limit, the harness automatically switches through the remaining slots in a loop.
  2. **Agent Builder (Assistants):** Create, switch, edit, and delete custom assistants (name, short role, system instructions).
- **Local-First for v1:** All API keys, assistants, theme preference, and settings stay in browser `localStorage`. Real AI calls route cleanly through Next.js API routes (`/api/chat`).

## 2. Locked-In Theme & Design System (see `DESIGN.md`)
- **Dual Mode (Dark & Light) with Rightmost Navbar Toggle:**
  - **Dark Mode (Default):** Pure neutral **black** (`#000000`) canvas — **never navy or blue-gray** — with neutral obsidian frosted glass panels (`rgba(10, 10, 12, 0.86)`), neutral charcoal bubbles (`#111113`), warm gold accents (`#f5c443` / `#eab308` / `#fde047`), and emerald live indicators (`#10b981`).
  - **Light Mode:** Soft studio alabaster (`#e5eaf1` / `#eff3f8 -> #dbe2ec`), frosted white glass panels (`rgba(255, 255, 255, 0.76)`), slate ink typography (`#0f172a` / `#64748b`), dark charcoal user bubbles (`#2b3037`), and warm gold accents (`#eab308`).
  - **Navbar Theme Toggle:** Placed as the **rightmost** button on the top navbar (`Light` / `Dark` with Sun/Moon icon), persisted via `neuralfly_theme_v1` and `data-theme="dark" | "light"`.
- **Layout Architecture:**
  - **Top Navbar:** Left brand badge (`NEURALFLY` + `Personal AI Workspace`), center frosted pill nav (`Chat`, `Backup Models`, `Agent Builder`), right `Ready` status pill + Settings button + rightmost Theme Toggle.
  - **Left Stage (`~40%`):** Small `BrainVisualizer` dots model at top (no box, no border, no text), interactive 3D dragonfly hovering over a 3D tiered metallic illuminated pedestal in the center, and the round robot logo nodes at bottom (no heading, no count label).
  - **Right Workspace (`~60%`):** Main card (chat feed with no failover header inside, unified composer with chat `...` menu, or active tab view) + compact bottom status strip with `Activity` (expandable log).
- **Wording:** Always use **simple, friendly everyday English** so non-tech users can understand every button and status (avoid hacker/sci-fi jargon like `HNSW`, `vector_db`, `nf-shell$`, `cognitive_state`, `EXP_BACKOFF`).
- **3D Dragonfly, Pedestal & Energy Wires:**
  - **No antennae** on the dragonfly.
  - **3 chrome socket nozzles** mounted on the **upper-front glass dome** (clear of the wings so wires never slice through the wings).
  - **3 glowing golden energy cables** (`WireOverlay`) flowing cleanly from the 3 dome sockets into a 3-port machined connector mounted flush on the upper-left edge of the main workspace card.
  - **3D Tiered Pedestal:** Integrated inside the Three.js scene beneath the dragonfly with concentric metallic rings and a glowing golden core.
  - **Neutral Studio 3D Lighting:** Neutral black/silver reflections and warm gold core glow (no blue/navy rim tint).
  - **Loading Screen:** Pure black (`#000000`) screen with **only `/neuralfly-logo.png`** (glitch/pulse animation) and **zero text**.

## 3. Architecture Rules
- **NO HTML iframe!** Build everything directly in **native Next.js App Router + React + TypeScript + Tailwind CSS**.
- **Keep components modular** (separate 3D scene, wire overlay, brain visualizer, backdrop, workspace shell, sub-views, and backend routes).
- **Connect animations to real events** — never fake real AI execution as real responses.

## 4. Tech Stack
- **Framework:** Next.js (App Router), React, TypeScript
- **Styling:** Tailwind CSS v4 + CSS custom properties (`data-theme`)
- **Fonts:** `Inter` (`--font-sans`), `JetBrains Mono` (`--font-mono`)
- **3D / Motion:** Three.js, Framer Motion, Lucide Icons
- **Persistence (v1):** Browser `localStorage` (BYOK — keys stay client-side except when sent per-request to `/api/chat`)

## 5. Current Project Structure
- `src/app/page.tsx` — Pure black logo-only loading screen (`/neuralfly-logo.png`, zero text, glitch/pulse animation) -> renders `NeuralFlyWorkspace`.
- `src/app/layout.tsx` — Root layout with `Inter` / `JetBrains Mono`, `data-theme="dark"`, and `bg-black`.
- `src/app/globals.css` — Dark/Light CSS tokens, `.nf-glass-card`, wire animations, custom scrollbars, and loading screen keyframes.
- `src/app/api/chat/route.ts` — Multi-provider BYOK failover endpoint (`gemini`, `openai`, `anthropic`, `grok`, `groq`, `openrouter`).
- `src/components/NeuralFlyWorkspace.tsx` — Main dual-mode workspace shell, navbar, chat, failover strip, and bottom cards.
- `src/components/WorkspaceSubViews.tsx` — `BackupModelsView`, `AgentBuilderView`, and `SettingsModal`.
- `src/components/DragonflyModel.tsx` — 3D robotic dragonfly + 3D tiered illuminated pedestal + dome socket screen projection.
- `src/components/WireOverlay.tsx` — 3 glowing golden energy conduits + card edge machined connector.
- `src/components/BrainVisualizer.tsx` — Animated 3D wireframe neural node sphere.
- `src/components/CircuitBackground.tsx` — Dual-mode pure-black / studio-alabaster ambient backdrop.
- `src/lib/storage.ts` & `src/types/neuralfly.ts` — `localStorage` persistence, defaults, and TypeScript models.
- `DESIGN.md` — Full visual design system & token specification.
