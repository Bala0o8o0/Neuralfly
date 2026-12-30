import type { ToolKeys } from "@/types/neuralfly";
import { assertSafePublicUrl } from "@/lib/security/ssrf";
import { resolveGoogleAccessToken } from "@/lib/ai/phase5";

export interface ByokToolContext {
  toolKeys?: ToolKeys;
  requestApproval?: (req: {
    toolName: string;
    label: string;
    detail: string;
  }) => Promise<boolean>;
}

const MAX_TEXT = 12000;
const MAX_ITEMS = 12;

function requireKey(value: string | undefined, label: string): string {
  const key = value?.trim();
  if (!key) {
    throw new Error(
      `${label} is not connected yet. Open Settings → Tool Keys, paste your own ${label} key/token, enable the power in Agent Builder, then try again.`
    );
  }
  return key;
}

function requireApproval(
  ctx: ByokToolContext,
  toolName: string,
  label: string,
  detail: string
) {
  return async () => {
    const approved = ctx.requestApproval
      ? await ctx.requestApproval({ toolName, label, detail })
      : false;
    if (!approved) {
      return {
        approved: false,
        message:
          "The user skipped this action. Do not retry it automatically. Tell the user it was skipped.",
      };
    }
    return null;
  };
}

function clip(text: unknown, limit = MAX_TEXT): string {
  const value = typeof text === "string" ? text : JSON.stringify(text ?? "");
  return value.slice(0, limit);
}

async function googleFetch(
  tokenOrKeys: string | ToolKeys | undefined,
  pathAndQuery: string,
  init?: RequestInit
): Promise<unknown> {
  const token =
    typeof tokenOrKeys === "string"
      ? tokenOrKeys
      : (await resolveGoogleAccessToken(tokenOrKeys)).accessToken;
  const url = `https://www.googleapis.com${pathAndQuery}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Google request failed (${res.status}). Check that your access token is valid and has the Gmail/Calendar/Drive scopes for this action.`
        + (body ? ` ${body.slice(0, 180)}` : "")
    );
  }
  return res.json().catch(async () => ({ text: (await res.text()).slice(0, MAX_TEXT) }));
}

/* ---------------- Gmail ---------------- */

export async function gmailSearch(
  ctx: ByokToolContext,
  query: string
): Promise<{ query: string; messages: unknown[]; note: string }> {
  const token = ctx.toolKeys;
  const list = (await googleFetch(
    token,
    `/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=${MAX_ITEMS}`
  )) as { messages?: Array<{ id: string }> };
  const ids = (list.messages ?? []).slice(0, MAX_ITEMS).map((m) => m.id);
  const messages = await Promise.allSettled(
    ids.map(async (id) => {
      const detail = (await googleFetch(
        token,
        `/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`
      )) as {
        snippet?: string;
        payload?: { headers?: Array<{ name: string; value: string }> };
      };
      const headers = Object.fromEntries(
        (detail.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value])
      );
      return {
        id,
        subject: headers.subject ?? "(no subject)",
        from: headers.from ?? "",
        date: headers.date ?? "",
        snippet: clip(detail.snippet ?? "", 600),
      };
    })
  );
  return {
    query,
    messages: messages
      .filter(
        (m): m is PromiseFulfilledResult<{
          id: string;
          subject: string;
          from: string;
          date: string;
          snippet: string;
        }> => m.status === "fulfilled"
      )
      .map((m) => m.value)
      .slice(0, MAX_ITEMS),
    note: "Metadata/snippets only. Open Gmail for full message bodies or attachments.",
  };
}

export async function gmailDraftReply(
  ctx: ByokToolContext,
  input: { to: string; subject: string; body: string }
) {
  const token = ctx.toolKeys;
  const skipped = await requireApproval(
    ctx,
    "gmail_draft_reply",
    "Create a Gmail draft",
    `Draft to ${input.to}: ${input.subject}`
  )();
  if (skipped) return skipped;
  const rawMessage = [
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    "",
    input.body,
  ].join("\r\n");
  const raw = Buffer.from(rawMessage, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const draft = await googleFetch(token, "/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw } }),
  });
  return { created: true, draft, note: "Draft created in Gmail. Review and send it there." };
}

/* ---------------- Calendar ---------------- */

export async function calendarListEvents(
  ctx: ByokToolContext,
  input: { timeMin?: string; timeMax?: string; maxResults?: number }
) {
  const token = ctx.toolKeys;
  const now = new Date();
  const timeMin = input.timeMin ?? now.toISOString();
  const timeMax =
    input.timeMax ??
    new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(Math.min(input.maxResults ?? 10, 25)),
  });
  const data = (await googleFetch(
    token,
    `/calendar/v3/calendars/primary/events?${params.toString()}`
  )) as { items?: unknown[] };
  return {
    timeMin,
    timeMax,
    events: (data.items ?? []).slice(0, 25),
    note: "Primary calendar only. Times are returned exactly as Google provides them.",
  };
}

export async function calendarCreateEvent(
  ctx: ByokToolContext,
  input: {
    summary: string;
    start: string;
    end: string;
    description?: string;
    attendees?: string[];
  }
) {
  const token = ctx.toolKeys;
  const skipped = await requireApproval(
    ctx,
    "calendar_create_event",
    "Create calendar event",
    `${input.summary} · ${input.start} to ${input.end}`
  )();
  if (skipped) return skipped;
  const event = await googleFetch(token, "/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: input.summary,
      description: input.description ?? "",
      start: { dateTime: input.start },
      end: { dateTime: input.end },
      attendees: (input.attendees ?? []).map((email) => ({ email })),
    }),
  });
  return { created: true, event, note: "Event created on the primary calendar." };
}

/* ---------------- Drive ---------------- */

export async function driveSearchFiles(
  ctx: ByokToolContext,
  query: string
): Promise<{ query: string; files: unknown[]; note: string }> {
  const token = ctx.toolKeys;
  const escaped = query.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `name contains '${escaped}' and trashed = false`,
    fields: "files(id,name,mimeType,modifiedTime,size,webViewLink)",
    pageSize: String(MAX_ITEMS),
    orderBy: "modifiedTime desc",
  });
  const data = (await googleFetch(token, `/drive/v3/files?${params.toString()}`)) as {
    files?: unknown[];
  };
  return {
    query,
    files: (data.files ?? []).slice(0, MAX_ITEMS),
    note: "File names/metadata only. NeuralFly does not download Drive file bodies in Phase 4.",
  };
}

/* ---------------- Notion ---------------- */

async function notionFetch(
  token: string,
  path: string,
  init?: RequestInit
): Promise<unknown> {
  const res = await fetch(`https://api.notion.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Notion request failed (${res.status}). Check your integration key and that the pages are shared with the integration.`
        + (body ? ` ${body.slice(0, 180)}` : "")
    );
  }
  return res.json();
}

function notionPlainText(blocks: { results?: unknown[] } | unknown[] | null): string {
  const list = Array.isArray(blocks) ? blocks : (blocks as { results?: unknown[] } | null)?.results ?? [];
  const lines: string[] = [];
  for (const raw of list.slice(0, 80)) {
    const block = raw as {
      type?: string;
      paragraph?: { rich_text?: Array<{ plain_text?: string }> };
      heading_1?: { rich_text?: Array<{ plain_text?: string }> };
      heading_2?: { rich_text?: Array<{ plain_text?: string }> };
      heading_3?: { rich_text?: Array<{ plain_text?: string }> };
      bulleted_list_item?: { rich_text?: Array<{ plain_text?: string }> };
      numbered_list_item?: { rich_text?: Array<{ plain_text?: string }> };
    };
    const spans =
      block.paragraph?.rich_text ??
      block.heading_1?.rich_text ??
      block.heading_2?.rich_text ??
      block.heading_3?.rich_text ??
      block.bulleted_list_item?.rich_text ??
      block.numbered_list_item?.rich_text ??
      [];
    const text = spans.map((s) => s.plain_text ?? "").join("").trim();
    if (text) lines.push(text);
  }
  return lines.join("\n").slice(0, MAX_TEXT);
}

export async function notionSearchPages(
  ctx: ByokToolContext,
  query: string
): Promise<{ query: string; pages: unknown[]; note: string }> {
  const token = requireKey(ctx.toolKeys?.notion, "Notion");
  const data = (await notionFetch(token, "/search", {
    method: "POST",
    body: JSON.stringify({ query, page_size: MAX_ITEMS }),
  })) as { results?: Array<{ id: string; object?: string; properties?: Record<string, unknown> }> };
  return {
    query,
    pages: (data.results ?? []).slice(0, MAX_ITEMS).map((p) => ({
      id: p.id,
      object: p.object,
      title: clip(JSON.stringify(p.properties ?? {}), 800),
    })),
    note: "Use notion_read_page with a page id for readable text. Only pages shared with your integration are visible.",
  };
}

export async function notionReadPage(ctx: ByokToolContext, pageId: string) {
  const token = requireKey(ctx.toolKeys?.notion, "Notion");
  const blocks = await notionFetch(token, `/blocks/${encodeURIComponent(pageId)}/children?page_size=100`);
  const text = notionPlainText(blocks as { results?: unknown[] });
  if (!text.trim()) throw new Error("No readable text was found on that Notion page.");
  return { pageId, text, note: "Text extracted from Notion blocks; rich formatting/images are omitted." };
}

/* ---------------- GitHub ---------------- */

async function githubFetch(
  token: string | undefined,
  path: string
): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "NeuralFlyAgent/1.0",
  };
  if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;
  const res = await fetch(`https://api.github.com${path}`, {
    headers,
    signal: AbortSignal.timeout(12_000),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      "GitHub rejected the request (401/403). Paste a valid GitHub token in Settings → Tool Keys, or use a public repository."
    );
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GitHub request failed (${res.status}). ${body.slice(0, 180)}`);
  }
  return res.json();
}

export async function githubSearchCode(
  ctx: ByokToolContext,
  query: string
): Promise<{ query: string; results: unknown[]; note: string }> {
  const token = ctx.toolKeys?.github?.trim() || undefined;
  const data = (await githubFetch(
    token,
    `/search/code?q=${encodeURIComponent(query)}&per_page=${MAX_ITEMS}`
  )) as { items?: unknown[] };
  return {
    query,
    results: (data.items ?? []).slice(0, MAX_ITEMS),
    note: token
      ? "Private code search works only for repositories your token can access."
      : "Public code search only. Add a GitHub token in Tool Keys for private repositories.",
  };
}

export async function githubReadRepo(
  ctx: ByokToolContext,
  input: { owner: string; repo: string; path?: string }
) {
  const token = ctx.toolKeys?.github?.trim() || undefined;
  const safeOwner = input.owner.trim();
  const safeRepo = input.repo.trim();
  if (!safeOwner || !safeRepo) throw new Error("GitHub owner and repository are required.");
  const path = input.path?.trim();
  const contentPath = path
    ? `/repos/${encodeURIComponent(safeOwner)}/${encodeURIComponent(safeRepo)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`
    : `/repos/${encodeURIComponent(safeOwner)}/${encodeURIComponent(safeRepo)}/readme`;
  const data = (await githubFetch(token, contentPath)) as {
    name?: string;
    path?: string;
    type?: string;
    size?: number;
    content?: string;
    encoding?: string;
    html_url?: string;
  };

  if (Array.isArray(data)) {
    return {
      owner: safeOwner,
      repo: safeRepo,
      kind: "directory",
      entries: (data as Array<{ name?: string; path?: string; type?: string }>).slice(0, 60),
      note: "Directory listing only. Read a specific file path for content.",
    };
  }

  let text = "";
  if (data.content && data.encoding === "base64") {
    text = Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf8");
  } else if (typeof data.content === "string") {
    text = data.content;
  }
  return {
    owner: safeOwner,
    repo: safeRepo,
    name: data.name,
    path: data.path,
    type: data.type,
    htmlUrl: data.html_url,
    text: clip(text, MAX_TEXT),
    note: text
      ? "File text is capped for safety. Use a specific path for large files."
      : "No readable text returned for this path. Try the repository README or a specific file path.",
  };
}

/* ---------------- Tavily / Jina priority + E2B ---------------- */

export async function tavilySearchWithKeys(
  ctx: ByokToolContext,
  query: string,
  maxResults = 8
) {
  const key = ctx.toolKeys?.tavily?.trim();
  if (!key) {
    throw new Error(
      "Tavily is not connected. Add your Tavily key in Settings → Tool Keys, or use the free Web Search power."
    );
  }
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: key,
      query,
      max_results: Math.min(maxResults, 10),
      search_depth: "advanced",
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Tavily request failed (${res.status}). Check your Tavily key. ${body.slice(0, 160)}`);
  }
  const data = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };
  return {
    query,
    source: "tavily (your key)",
    results: (data.results ?? []).map((r) => ({
      title: r.title ?? "Result",
      url: r.url ?? "",
      snippet: clip(r.content ?? "", 700),
    })),
  };
}

export async function runCodeWithE2b(
  ctx: ByokToolContext,
  input: { language: "python" | "javascript" | "typescript"; code: string }
) {
  const { runCodeWithE2bReal } = await import("@/lib/ai/phase5");
  return runCodeWithE2bReal(ctx, input);
}

export async function fetchJinaWithKeys(
  ctx: ByokToolContext,
  rawUrl: string,
  maxChars = 12000
) {
  const safe = await assertSafePublicUrl(rawUrl);
  const key = ctx.toolKeys?.jina?.trim() || process.env.JINA_API_KEY?.trim();
  const res = await fetch(`https://r.jina.ai/${safe.toString()}`, {
    headers: {
      Accept: "text/plain",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Reader request failed (${res.status}).`);
  const body = await res.text();
  return {
    url: safe.toString(),
    source: key ? "jina (your/server key)" : "jina (no key)",
    content: clip(body, maxChars),
  };
}
