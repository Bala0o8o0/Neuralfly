# NeuralFly Design System (`DESIGN.md`)

> Canonical visual, color, typography, layout, and 3D stage specification for **NeuralFly — Personal AI Workspace**.

---

## 1. Visual Direction & Dual-Mode Philosophy

NeuralFly pairs a **3D robotic dragonfly** (with a glowing golden neural core and tiered metallic launch pad) with a **minimal, high-clarity glassmorphic workspace**.

- **Dark Mode (Default):** **Pure neutral obsidian black (`#000000`)** — never navy or blue-slate. Surfaces use neutral carbon/zinc glass with subtle white hairline borders and warm golden highlights.
- **Light Mode:** **Cool studio alabaster (`#e5eaf1`)** with luminous frosted white glass cards, crisp slate ink typography, and dark charcoal user message bubbles.
- **Theme Switching:** Controlled by the **rightmost toggle button on the top navbar** (`Light` / `Dark`), synced to `data-theme="dark" | "light"` on `<html>` and persisted in `localStorage` (`neuralfly_theme_v1`).

---

## 2. Color Tokens (`src/app/globals.css`)

### Dark Mode (`[data-theme="dark"]`)
| Token | Value | Usage |
|---|---|---|
| `--nf-bg` | `#000000` | Root canvas & studio backdrop |
| `--nf-surface` | `rgba(10, 10, 12, 0.86)` | Primary frosted glass cards (`.nf-glass-card`) |
| `--nf-surface-strong` | `rgba(14, 14, 16, 0.94)` | Elevated popovers & active surfaces |
| `--nf-surface-subtle` | `rgba(255, 255, 255, 0.04)` | Inactive pills & subtle wells |
| `--nf-border` | `rgba(255, 255, 255, 0.09)` | Default hairline card borders |
| `--nf-border-strong` | `rgba(255, 255, 255, 0.16)` | Hover & emphasized borders |
| `--nf-text` | `#f4f4f5` | Primary ink |
| `--nf-text-muted` | `#a1a1aa` | Secondary labels & metadata |
| `--nf-text-dim` | `#71717a` | Timestamps & subtle hints |
| `--nf-gold` | `#f5c443` | Primary brand/energy accent |
| `--nf-gold-strong` | `#eab308` | Active gradients & focus accents |

### Light Mode (`[data-theme="light"]`)
| Token | Value | Usage |
|---|---|---|
| `--nf-bg` | `#e5eaf1` | Root studio canvas |
| `--nf-surface` | `rgba(255, 255, 255, 0.76)` | Primary frosted glass cards |
| `--nf-surface-strong` | `rgba(255, 255, 255, 0.94)` | Elevated cards & dropdowns |
| `--nf-surface-subtle` | `rgba(15, 23, 42, 0.04)` | Inactive pills & recessed wells |
| `--nf-border` | `rgba(255, 255, 255, 0.85)` | Luminous card edge highlight |
| `--nf-border-strong` | `rgba(15, 23, 42, 0.12)` | Input & secondary borders |
| `--nf-text` | `#0f172a` | Primary ink |
| `--nf-text-muted` | `#64748b` | Secondary labels & metadata |
| `--nf-text-dim` | `#94a3b8` | Timestamps & subtle hints |
| `--nf-gold` | `#eab308` | Primary brand/energy accent |
| `--nf-gold-strong` | `#ca8a04` | High-contrast gold accent |

### Semantic & Message Surfaces
- **Status Live / Ready / Connected:** `#10b981` (`emerald-500`)
- **Status Thinking / Failover / Surge:** `#fbbf24` (`amber-400`)
- **User Message Bubble:**
  - Dark: `border-amber-500/35 bg-[#1b1710]/90 text-zinc-100`
  - Light: `border-slate-800 bg-[#2b3037] text-white`
- **Assistant Message Bubble:**
  - Dark: `border-white/10 bg-[#111113]/95 text-zinc-100`
  - Light: `border-slate-200/90 bg-white/90 text-slate-800`
  - Paired with a `36×36px` rounded-xl golden logo avatar (`from-[#fde047] via-[#f5c443] to-[#d97706]`).

---

## 3. Typography

- **Sans (`--font-sans`):** `Inter` (weights `400`, `500`, `600`, `700`)
- **Mono (`--font-mono`):** `JetBrains Mono` (weights `400`, `500`, `600`)
- **Tabular Numerals (`.nf-tabular`):** Applied to `Brain Activity %`, `0/5 Active`, and all timestamps (`12:14 PM`) to prevent layout jitter.
- **Copy Tone:** Plain, everyday English — no sci-fi or hacker jargon.

---

## 4. Layout & Component Architecture

### Top Navbar (`header`)
1. **Left:** Golden rounded-xl logo tile (`/neuralfly-logo.png` in black) + `NEURALFLY` + `Personal AI Workspace`.
2. **Center:** Frosted pill navigation (`Chat`, `Backup Models`, `Agent Builder`).
3. **Right:** `Ready` status pill → `Settings` icon button → **Dark/Light Theme Toggle** (rightmost control).

### Two-Column Desktop Grid (`lg:grid-cols-[40%_1fr]`)
- **Left Column (3D Stage):**
  - Top small `BrainVisualizer` dots model with no box, no border, and no text.
  - Center interactive `DragonflyModel` + 3D tiered metallic pedestal.
  - Bottom failover chain: 5 small round robot nodes (no card boxes, no heading, no count label). Each node shows a provider logo (NeuralFly logo when there is no brand mark), a status light, its number badge, and the model name. Click a node to pick the active model.
- **Right Column (Workspace):**
  - Main card: conversation feed (no failover header inside, so small chat windows keep their space) + unified composer (plain textarea, bottom row with `Tools` dropdown, active model name, chat `...` menu with `Clear chat`, golden `Send`), or active view (`BackupModelsView`, `AgentBuilderView`).
  - Bottom compact row: `Activity` (one line + expandable log).

---

## 5. 3D Stage, Wires & Loading Screen

- **Dragonfly (`DragonflyModel.tsx`):**
  - No antennae.
  - 3 machined chrome dome sockets on the upper-front glass dome.
  - Neutral black/silver studio reflections and warm amber-gold core/eyes (`0xf59e0b` / `0xfacc15`), never navy-tinted ambient/rim lights.
  - 3D tiered metallic pedestal directly beneath the dragonfly with concentric rings and golden plasma core.
- **Energy Conduits (`WireOverlay.tsx`):**
  - 3 golden Bezier cables connecting the dragonfly's 3 projected dome sockets to a 3-port machined connector mounted on the upper-left edge of the main workspace card.
  - Gentle idle flow (`nf-wire-flow`); surges bright (`nf-wire-surge`) during `THINKING`, `REPLYING`, or `FALLBACK`.
- **Loading Screen (`src/app/page.tsx`):**
  - Pure black (`#000000`) screen with only `/neuralfly-logo.png` (glitch/pulse animation) and zero text.

---

## 6. Mecha UI Layer

- **Main workspace frame (`.nf-frame` + `PanelFrame.tsx`):** The main chat/workspace card uses a chamfered machined frame drawn by a stretched SVG overlay (`.nf-frame-svg`): outer and inner chamfered lines, gold corner brackets, edge accent bars, and circuit traces with terminal dots. Lines use non-scaling strokes so they stay crisp at any size. Colors come from `--nf-frame-line`, `--nf-frame-dim`, and `--nf-frame-accent` in both themes. The outer glow sits on the `.nf-frame-wrap` wrapper (`drop-shadow`), because `clip-path` cuts shadows on the card itself. Card padding leaves a clear band for the frame (`pt-6` / `sm:pt-7`, `pb-5`, `px-3.5` / `sm:px-4`).
- **Panels (`.nf-panel`):** Machined metal plates with hard square corners, a full neutral border, and thick gold corner brackets fitted to the top-left and bottom-right. Dark mode uses neutral blacks (`#101010` → `#060606`, no blue tint). Light mode uses a neutral white-alloy variant.
- **Controls (`.nf-chamfer`):** Tabs, buttons, chat bubbles, and the input tray use hard corners (2px radius) so borders stay intact.
- **Labels (`.nf-kicker`):** Small mono uppercase machine labels (`BAY 01`, `CORE`, `P1`–`P5`).
- **Menus (`.nf-menu` / `.nf-menu-item`):** Quiet floating menus with a soft radius for the `Tools` dropdown and the chat `...` menu. No corner brackets on menus.
- **Failover Strip:** 5 round robot nodes (`.nf-node`) below the 3D model (left stage), not inside the chat card, with no card boxes and no heading or count label. Each node holds a brand logo (`ProviderLogo.tsx`; NeuralFly logo fallback), a status light, a number badge, and the model name. The active node has a gold ring.
- **Layout:** Navbar status module + machine view tabs with a gold underline. Empty chat shows the assistant mark, name, one line of help text, and quick start chips. Message bubbles use plain 1px borders (`13.5px` text, 32px assistant avatar). The composer holds a plain textarea over one action row: `Tools` dropdown (attach file, code block, voice), active model name, the `...` menu (Clear chat), and a gold `Send` button. The bottom row is one compact status strip: expandable Activity line. A `3D Rig` button on the stage opens the 3D settings.
