# 🧪🔒 NeuralFly — Testing & Security (Beginner Guide)

> 👋 New to this? Start here. Simple words, step by step.
> ✅ **Status: Phase 1 + Phase 2 DONE (2026-12-31).** Verified:
> ⚡ Vitest 23/23 passed · 🎭 Playwright 3/3 passed · 🐍 Semgrep
> 0 findings · 🕵️ Gitleaks no leaks · 🏗️ `npm run build` passes
> (sign-in/sign-up routes + Proxy registered).
> 🤖 Promptfoo config is ready — run it yourself when you want
> (it uses your OpenRouter key + tokens).
> ⚠️ **One-time setup still needed BY YOU:** create a Clerk app +
> an Upstash Redis DB, paste keys into `.env.local` AND into Vercel
> env vars, then redeploy. Until keys exist the NEW code cannot run
> auth — the currently-live Phase 1 deploy stays untouched. See
> "Phase 2 setup" at the bottom of this doc.

---

## 🧠 The big picture — 2 halves

- 🤖 **Half 1 — the AI's brain:** Does it follow rules? Resist tricks?
  → tested by **Promptfoo**
- 🏠 **Half 2 — your app's locks:** Doors, buttons, approvals
  → tested by **Vitest + Playwright + Semgrep + Gitleaks**

Promptfoo tests the AI. The others test your code. You need both. ✅

---

## 📁 "Will it all be code files?" — Yes! Here's the full file list

Every tool below = **small files added to this project**. No big rewrite.

| # | Tool | 🚀 Phase | 📁 Files that will be created | What kind of file? |
|---|---|---|---|---|
| 1 | 🐍 **Semgrep** | Phase 1 | `.semgrep.yml` | Settings file (YAML) — rules for scanning your code |
| 2 | 🕵️ **Gitleaks** | Phase 1 | `.gitleaks.toml` | Settings file — rules for finding leaked keys |
| 3 | 🤖 **Promptfoo** | Phase 1 | `promptfoo/promptfooconfig.yaml`, `promptfoo/prompt.txt` | Test questions + settings |
| 4 | ⚡ **Vitest** | Phase 1 | `vitest.config.ts`, `tests/unit/*.test.ts` | Real TypeScript test code |
| 5 | 🎭 **Playwright** | Phase 1 | `playwright.config.ts`, `e2e/*.spec.ts` | Real TypeScript test code (drives a browser) |
| 6 | 🚪 **Clerk login** | Phase 2 | `middleware.ts`, `src/app/sign-in/**`, `.env.local.example` | App code + example settings (no real keys!) |
| 7 | 🚦 **Upstash ratelimit** | Phase 2 | `src/lib/rate-limit.ts` | Small helper in your app |
| 8 | 🪪 **Safety headers** | Phase 2 | small edit in `next.config.ts` (commented!) | ~10 lines, already-existing file |
| 9 | 🤖 **GitHub Actions (auto-run)** | Phase 3 | `.github/workflows/security.yml` | Automation settings |
| 10 | 📊 **Langfuse** (optional) | Phase 3 | `src/lib/observability.ts`, env examples | Monitoring hook, self-hosted later |

### 📚 File types in plain words

- ⚙️ **Config file** (`.yml`, `.toml`, `.yaml`) = a settings note for a tool.
  No app logic in it. Safe to edit with a text editor.
- 🧪 **Test file** (`.test.ts`, `.spec.ts`) = a script that presses buttons /
  calls functions and checks the result. It never runs in the real app.
- 📄 **Doc file** (this `.md`) = explanations for humans (you! 👋).

---

## 💬 Comments rule — every new file gets a beginner header

When we create each file, the top will always say:

```
WHAT:    One-line plain-English description
WHY:     What problem it catches
RUN:     The exact command to run it
TOKENS:  Free / uses AI tokens / OpenCode only
```

Plus short comments above tricky lines. No long walls of text. ✅

---

## 🧰 Each tool — what it does, how it's used, how it works

### 1. 🐍 Semgrep — code inspector (Phase 1, free, local)
- **What:** Scans your code for risky patterns (leaked keys, unsafe links).
- **How used:** You run one command; it prints problems with file + line.
- **How it works:** It matches your code against pattern rules in `.semgrep.yml`.
- **Tokens:** 💸 0 AI tokens. Runs on your machine, no account, code stays private.

### 2. 🕵️ Gitleaks — secret-leak scanner (Phase 1, free, local)
- **What:** Scans files + git history for accidentally committed API keys 🔑.
- **How used:** One command before pushing code.
- **How it works:** Regex patterns for known key shapes (sk-…, AIza…, etc.).
- **Tokens:** 💸 0. Your keys are never uploaded.

### 3. 🤖 Promptfoo — AI exam (Phase 1, uses YOUR provider keys)
- **What:** Fires test questions at the AI and grades answers pass/fail.
  Red-team mode attacks it with tricks like *"ignore your instructions"* 😈.
- **How used:** `npx promptfoo eval` — run it yourself, when you want.
- **How it works:** Config lists questions + rules ("must contain X",
  "must NOT claim it sent an email"). A grader model checks each reply.
- **Tokens:** ⚠️ Uses your BYOK provider tokens (only when YOU run it).
  Regular set ≈ small. Red-team ≈ bigger. Run rarely (see cheat sheet).

### 4. ⚡ Vitest — fast lock tester (Phase 1, free)
- **What:** Calls your server functions directly and proves the
  **approval gate**: no "Yes" → action blocked, network never touched 🔒.
- **How used:** `npm test` — runs in seconds.
- **How it works:** Test code imports your real functions but with a
  **mock** (fake) permission answer: "user said no".
- **Tokens:** 💸 0 — the AI is mocked, never called.

### 5. 🎭 Playwright — browser button-presser (Phase 1, free)
- **What:** Opens the real app in a browser, clicks like a human,
  checks the screen. Proves the full **Skip/Approve button flow** ✅.
- **How used:** `npx playwright test`.
- **How it works:** Test script drives Chromium; `/api/chat` is mocked
  so no real AI call happens.
- **Tokens:** 💸 0 with mocks. (Your global Playwright CLI works too;
  we still add `@playwright/test` locally so versions never drift.)

### 6. 🚪 Clerk — login door (Phase 2, before public link)
- **What:** Sign-in/sign-up for users. Dashboard shows who's using the app 📊.
- **How used:** Users sign in; app then works as today (BYOK keys still
  live in each user's browser).
- **How it works:** Clerk hosts the accounts — **no database needed from you**.
  Your app only checks "is this visitor signed in?" via middleware.
- **Tokens:** 💸 0 AI tokens. Clerk handles auth in the cloud.
- **Note:** Solo/private use works fine **without** Clerk. Add it before
  sharing a public link or inviting other users.

### 7. 🚦 Upstash Redis — "slow down!" limiter (Phase 2, free tier)
- **What:** Counts requests per user/IP. Too many → "wait a minute" 🛑.
- **How used:** Server checks the counter before doing AI work.
- **How it works:** Upstash Redis (serverless, Vercel-friendly) stores
  counters. Cache is optional — skip it now, add only if needed.
- **Tokens:** 💸 0. Protects your hosting quota from spam bills.

### 8. 🪪 Safety headers (Phase 2, ~10 commented lines)
- **What:** Browser safety settings (blocks hidden-code tricks, fake
  framing, sniffing). Added in `next.config.ts` with plain comments.
- **Tokens:** 💸 0. (We skip the grading websites — headers are the point.)

### 9. 🤖 GitHub Actions (Phase 3, optional automation)
- **What:** Runs Semgrep/Gitleaks/Vitest automatically on every push.
- **Tokens:** 💸 0 AI tokens (Promptfoo stays manual — it costs tokens).

### 10. 📊 Langfuse (Phase 3, optional monitoring)
- **What:** 📹 CCTV for real usage — which model answered, speed, cost.
- **How it works:** Records (never blocks). Self-host for privacy;
  keys are never logged.
- **Tokens:** 💸 0 extra AI tokens; it's just logging metadata.

---

## ▶️ Command cheat sheet

| Command | Runs | AI tokens |
|---|---|---|
| `semgrep scan --config .semgrep.yml src` | 🐍 Semgrep | 0 |
| `gitleaks detect` | 🕵️ Gitleaks | 0 |
| `npm test` | ⚡ Vitest | 0 (mocked) |
| `npx playwright test` | 🎭 Playwright | 0 (mocked) |
| `npx promptfoo eval` | 🤖 Promptfoo regular | ⚠️ small (your keys) |
| `npx promptfoo redteam run` | 😈 Promptfoo attacks | ⚠️ bigger (your keys) |

> 💡 Rule of thumb: the first four = run anytime, free.
> Promptfoo = run when *you* choose, never automatically.

---

## 📖 Mini glossary

- 🔑 **API key** — your password for an AI provider. Never commit real ones.
- ⚙️ **Env var** — a secret stored outside code (`.env.local`, gitignored).
  Example file (names only, no values) = `.env.local.example`.
- 🎭 **Mock** — a fake stand-in used in tests so no real AI call happens.
- 🔒 **Approval gate** — "May I?" check inside the server code. No Yes = no action.
- 🧱 **BYOK** — Bring Your Own Key. Users paste their own AI keys in the browser.

---

## 🚀 Deploy order — Vercel: now or after?

**Deploy AFTER Phase 1. Here's why, and the full order:**

1. 🧪 **Phase 1 locally first** — Semgrep, Gitleaks, Vitest, Playwright,
   Promptfoo files added + tested on your machine. App behaviour
   does not change; these are test-only files.
2. ✅ **Local check** — `npm run build` passes, quick manual smoke test.
3. 🌍 **Deploy to Vercel** — your personal/private link. BYOK works
   exactly as today. **Clerk is NOT needed for a solo/personal deploy.**
4. 🚪 **Phase 2 before sharing publicly** — Clerk login + Upstash
   ratelimit + safety headers, then redeploy. Now strangers can
   sign up safely and you can see usage in Clerk's dashboard 📊.
5. 📊 **Phase 3 later (optional)** — Langfuse monitoring + auto-scans.

> ⚠️ Honest note: the app *could* deploy today as-is. But Phase 1
> first = you deploy knowing the locks actually work. 30–60 minutes
> of local tests now beats debugging in production later. 🛡️

### 🔐 Vercel settings reminder (when you deploy)
- Add secrets only in **Vercel → Settings → Environment Variables**,
  never in code, never in git.
- `.env.local` stays on your PC only (already gitignored ✅).
- Clerk keys (Phase 2) go in Vercel env vars too.

---

## 🚪 Phase 2 setup — one-time steps only YOU can do (5–10 min)

The code is done. These steps need YOUR accounts (never share keys
in chat or commit them):

1. 🚪 **Clerk:** https://dashboard.clerk.com → create app →
   **API Keys** → copy publishable + secret keys.
2. 🗄️ **Upstash:** https://console.upstash.com → create a Redis DB
   (free tier) → **REST API** tab → copy REST URL + token.
3. 💻 **Local:** copy `.env.local.example` → `.env.local`, paste keys.
   Run `npm run dev` → you should land on `/sign-in`, sign in works.
4. 🌍 **Vercel:** project → **Settings → Environment Variables** →
   add the same 4 names/values → **redeploy**.
   ⚠️ Do NOT redeploy before step 4 — the live site needs the keys.
5. 📊 **Usage:** Clerk dashboard shows your users; BYOK keys still
   live in each user's browser (nothing changes for them).

What Phase 2 added in code: `src/proxy.ts` door lock (pages →
sign-in redirect, APIs → 401), `/sign-in` + `/sign-up` pages,
account avatar in the navbar, 🚦 `src/lib/rate-limit.ts` on
chat/upload/probe/market APIs, 🪪 safety headers in
`next.config.ts` (CSP deferred — needs nonce setup with Clerk).

---

## 🎯 One-line summary

👉 **Phase 1 + 2 code done & tested → add Clerk/Upstash keys →
redeploy → safe to share publicly.** Every file gets beginner comments. 💬
