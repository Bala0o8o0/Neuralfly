import { Sandbox } from "e2b";
import PptxGenJS from "pptxgenjs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { GeneratedArtifact, ToolKeys } from "@/types/neuralfly";
import { assertSafePublicUrl } from "@/lib/security/ssrf";

const MAX_TEXT = 12000;
const MAX_ROWS = 100;

function clip(value: unknown, limit = MAX_TEXT): string {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return text.slice(0, limit);
}

function requireValue(value: string | undefined, label: string, setting: string): string {
  const clean = value?.trim();
  if (!clean) {
    throw new Error(
      `${label} is not connected yet. Open Settings → ${setting}, add it there, enable the power in Agent Builder, then try again.`
    );
  }
  return clean;
}

async function requireApproval(
  ctx: { requestApproval?: (req: { toolName: string; label: string; detail: string }) => Promise<boolean> },
  toolName: string,
  label: string,
  detail: string
): Promise<null | { approved: false; message: string }> {
  const approved = ctx.requestApproval
    ? await ctx.requestApproval({ toolName, label, detail })
    : false;
  return approved
    ? null
    : {
        approved: false,
        message:
          "The user skipped this action. Do not retry it automatically. Tell the user it was skipped.",
      };
}

function safeBinaryFilename(
  filename: string | undefined,
  ext: "pptx" | "pdf" | "zip" | "png",
  fallbackBase: string
): string {
  const raw = (filename || fallbackBase)
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);
  const withoutExt =
    raw.replace(/\.(pptx|pdf|zip|png|csv|md|html|txt)$/i, "") || fallbackBase;
  return `${withoutExt}.${ext}`;
}

/** pdf-lib standard Helvetica uses WinAnsi encoding; replace unsupported glyphs cleanly. */
function toWinAnsiSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u20B9/g, "Rs. ")
    .replace(/\u20AC/g, "EUR ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, " ");
}

/* ---------------- Google OAuth refresh ---------------- */

export interface GoogleTokenBundle {
  accessToken: string;
  expiresAt?: string;
  refreshToken?: string;
  source: "manual-token" | "oauth-refresh" | "oauth-client-secret-env";
}

export async function resolveGoogleAccessToken(toolKeys?: ToolKeys): Promise<GoogleTokenBundle> {
  const manual = toolKeys?.googleAccessToken?.trim();
  if (manual) return { accessToken: manual, source: "manual-token" };

  const clientId = toolKeys?.googleClientId?.trim() || process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret =
    toolKeys?.googleClientSecret?.trim() || process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = toolKeys?.googleRefreshToken?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Google is not connected. Either paste a Google access token in Settings → Tool Keys, or use Connect Google with your own OAuth client id/secret."
    );
  }
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(12_000),
  });
  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  } | null;
  if (!res.ok || !data?.access_token) {
    throw new Error(
      `Google token refresh failed (${res.status}). Reconnect Google or paste a fresh access token. ${data?.error_description ?? data?.error ?? ""}`.trim()
    );
  }
  return {
    accessToken: data.access_token,
    expiresAt: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000).toISOString()
      : undefined,
    refreshToken,
    source: "oauth-refresh",
  };
}

export async function googleFetchWithKeys(
  toolKeys: ToolKeys | undefined,
  pathAndQuery: string,
  init?: RequestInit
): Promise<unknown> {
  const bundle = await resolveGoogleAccessToken(toolKeys);
  const res = await fetch(`https://www.googleapis.com${pathAndQuery}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${bundle.accessToken}`,
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Google request failed (${res.status}). Check the connected Google token/scopes. ${body.slice(0, 180)}`
    );
  }
  return res.json().catch(async () => ({ text: (await res.text()).slice(0, MAX_TEXT) }));
}

/* ---------------- Supabase / Sheets read-only data ---------------- */

function normalizeSupabaseUrl(raw: string): string {
  const url = new URL(raw.trim());
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Supabase URL must start with https://");
  }
  return url.toString().replace(/\/+$/, "");
}

export async function supabaseSelect(
  toolKeys: ToolKeys | undefined,
  input: { table: string; columns?: string; filters?: string; limit?: number }
) {
  const base = normalizeSupabaseUrl(requireValue(toolKeys?.supabaseUrl, "Supabase URL", "Tool Keys"));
  const anon = requireValue(toolKeys?.supabaseAnonKey, "Supabase anon key", "Tool Keys");
  const table = input.table.trim().replace(/[^A-Za-z0-9_]/g, "");
  if (!table) throw new Error("Please give a Supabase table name using letters, numbers, or underscore.");
  const params = new URLSearchParams({
    select: input.columns?.trim() || "*",
    limit: String(Math.max(1, Math.min(input.limit ?? 50, MAX_ROWS))),
  });
  const filters = input.filters?.trim();
  if (filters) {
    if (!/^[A-Za-z0-9_.=<>!%+\-:,()'"*\s]+$/.test(filters) || filters.length > 500) {
      throw new Error("That Supabase filter is not allowed. Use simple PostgREST filters, for example status=eq.active&order=created_at.desc.");
    }
    for (const part of filters.split("&")) {
      const eq = part.indexOf("=");
      if (eq > 0) params.set(part.slice(0, eq), part.slice(eq + 1));
    }
  }
  const res = await fetch(`${base}/rest/v1/${encodeURIComponent(table)}?${params.toString()}`, {
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Supabase read failed (${res.status}). Check the URL, anon key, table name, and Row Level Security. ${body.slice(0, 180)}`);
  }
  const rows = (await res.json()) as unknown[];
  return {
    table,
    rowCount: rows.length,
    rows: rows.slice(0, MAX_ROWS),
    note: "Read-only Supabase rows. NeuralFly never writes to your database from chat.",
  };
}

export async function sheetsReadValues(toolKeys: ToolKeys | undefined) {
  const spreadsheetId = requireValue(toolKeys?.sheetsSpreadsheetId, "Google Sheets spreadsheet ID", "Tool Keys");
  const apiKey = requireValue(toolKeys?.sheetsApiKey, "Google Sheets API key", "Tool Keys");
  const range = (toolKeys?.sheetsRange?.trim() || "A1:Z100").slice(0, 200);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?key=${encodeURIComponent(apiKey)}`;
  const safe = await assertSafePublicUrl(url);
  const res = await fetch(safe.toString(), { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google Sheets read failed (${res.status}). Check the spreadsheet id, API key, sharing, and range. ${body.slice(0, 180)}`);
  }
  const data = (await res.json()) as { values?: string[][]; range?: string };
  return {
    spreadsheetId,
    range: data.range ?? range,
    rows: (data.values ?? []).slice(0, MAX_ROWS),
    note: "Read-only sheet values. NeuralFly never edits your spreadsheet from chat.",
  };
}

/* ---------------- Home Assistant ---------------- */

function normalizeHomeUrl(raw: string): string {
  const url = new URL(raw.trim());
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Home Assistant URL must start with http:// or https://");
  }
  return url.toString().replace(/\/+$/, "");
}

async function homeFetch(toolKeys: ToolKeys | undefined, path: string, init?: RequestInit) {
  const base = normalizeHomeUrl(requireValue(toolKeys?.homeAssistantUrl, "Home Assistant URL", "Tool Keys"));
  const token = requireValue(toolKeys?.homeAssistantToken, "Home Assistant token", "Tool Keys");
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Home Assistant request failed (${res.status}). Check the URL/token. ${body.slice(0, 180)}`);
  }
  return res.json().catch(async () => ({ text: (await res.text()).slice(0, MAX_TEXT) }));
}

export async function homeListEntities(toolKeys: ToolKeys | undefined) {
  const states = (await homeFetch(toolKeys, "/api/states")) as Array<{
    entity_id?: string;
    state?: string;
    attributes?: { friendly_name?: string };
  }>;
  const devices = states
    .filter((s) =>
      /^(light|switch|fan|climate|cover)\./.test(s.entity_id ?? "")
    )
    .slice(0, 80)
    .map((s) => ({
      entityId: s.entity_id,
      state: s.state,
      name: s.attributes?.friendly_name ?? s.entity_id,
    }));
  return {
    devices,
    count: devices.length,
    note: "Only lights, switches, fans, climate, and covers are listed.",
  };
}

export async function homeSetEntity(
  ctx: {
    toolKeys?: ToolKeys;
    requestApproval?: (req: { toolName: string; label: string; detail: string }) => Promise<boolean>;
  },
  input: { entityId: string; action: "turn_on" | "turn_off" | "toggle"; brightness?: number }
) {
  const entityId = input.entityId.trim();
  if (!/^(light|switch|fan|climate|cover)\.[a-z0-9_]+$/i.test(entityId)) {
    throw new Error("Only light/switch/fan/climate/cover entities can be controlled from NeuralFly chat.");
  }
  const domain = entityId.split(".")[0].toLowerCase();
  const service =
    input.action === "turn_on"
      ? "turn_on"
      : input.action === "turn_off"
        ? "turn_off"
        : "toggle";
  const skipped = await requireApproval(
    ctx,
    "home_control",
    `Control ${entityId}`,
    `${service} ${entityId}${input.brightness !== undefined ? ` · brightness ${input.brightness}%` : ""}`
  );
  if (skipped) return skipped;

  const data: Record<string, unknown> = { entity_id: entityId };
  if (domain === "light" && service === "turn_on" && input.brightness !== undefined) {
    data.brightness_pct = Math.max(0, Math.min(100, Math.round(input.brightness)));
  }
  const result = await homeFetch(ctx.toolKeys, `/api/services/${domain}/${service}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
  return {
    controlled: true,
    entityId,
    service,
    result: clip(result, 1200),
    note: "Home Assistant accepted the service call. Check the device/HA history to confirm the physical result.",
  };
}

/* ---------------- E2B real execution ---------------- */

export async function runCodeWithE2bReal(
  ctx: {
    toolKeys?: ToolKeys;
    requestApproval?: (req: { toolName: string; label: string; detail: string }) => Promise<boolean>;
  },
  input: { language: "python" | "javascript" | "typescript"; code: string }
) {
  const apiKey = requireValue(ctx.toolKeys?.e2b, "E2B API key", "Tool Keys");
  const skipped = await requireApproval(
    ctx,
    "run_code",
    "Run code in E2B sandbox",
    `${input.language} · ${input.code.slice(0, 120).replace(/\s+/g, " ")}`
  );
  if (skipped) return skipped;

  const sandbox = await Sandbox.create({ apiKey, timeoutMs: 120_000 });
  try {
    let command = "";
    if (input.language === "python") {
      await sandbox.files.write("/tmp/neuralfly_main.py", input.code);
      command = "python3 /tmp/neuralfly_main.py";
    } else if (input.language === "javascript") {
      await sandbox.files.write("/tmp/neuralfly_main.js", input.code);
      command = "node /tmp/neuralfly_main.js";
    } else {
      await sandbox.files.write("/tmp/neuralfly_main.ts", input.code);
      command =
        "npx --yes tsx /tmp/neuralfly_main.ts 2>/dev/null || npx --yes ts-node /tmp/neuralfly_main.ts";
    }
    const result = await sandbox.commands.run(command, {
      timeoutMs: 30_000,
    });
    return {
      executed: true,
      language: input.language,
      exitCode: result.exitCode,
      stdout: clip(result.stdout ?? "", 12000),
      stderr: clip(result.stderr ?? result.error ?? "", 12000),
      note: "Executed in an isolated E2B sandbox. The sandbox is killed after this run.",
    };
  } catch (err) {
    const maybe = err as { stdout?: string; stderr?: string; exitCode?: number; message?: string };
    if (typeof maybe.exitCode === "number") {
      return {
        executed: true,
        language: input.language,
        exitCode: maybe.exitCode,
        stdout: clip(maybe.stdout ?? "", 12000),
        stderr: clip(maybe.stderr ?? maybe.message ?? "", 12000),
        note: "The sandbox command finished with an error. Output is shown exactly as returned.",
      };
    }
    throw err;
  } finally {
    await sandbox.kill().catch(() => undefined);
  }
}

/* ---------------- Native PPTX / PDF / ZIP artifacts ---------------- */

function safeBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

export async function createPptxArtifact(input: {
  title: string;
  filename: string;
  slides: Array<{ title: string; bullets?: string[]; body?: string }>;
}): Promise<GeneratedArtifact> {
  if (!input.slides?.length) throw new Error("A presentation needs at least one slide.");
  const pptx = new PptxGenJS();
  pptx.author = "NeuralFly";
  pptx.title = input.title;
  for (const slideInput of input.slides.slice(0, 30)) {
    const slide = pptx.addSlide();
    slide.background = { color: "0B0B0D" };
    slide.addText(slideInput.title || "Untitled", {
      x: 0.6,
      y: 0.45,
      w: 8.8,
      h: 0.7,
      fontFace: "Calibri",
      fontSize: 28,
      bold: true,
      color: "F5C443",
    });
    const bullets = (slideInput.bullets ?? []).slice(0, 12).map((b) => String(b).slice(0, 300));
    const body = `${slideInput.body ?? ""}${bullets.length ? `\n${bullets.map((b) => `• ${b}`).join("\n")}` : ""}`.trim();
    if (body) {
      slide.addText(body, {
        x: 0.7,
        y: 1.35,
        w: 8.6,
        h: 4.8,
        fontFace: "Calibri",
        fontSize: 16,
        color: "FFFFFF",
        valign: "top",
        lineSpacingMultiple: 1.15,
      });
    }
  }
  const output = await pptx.write({ outputType: "base64" });
  const base64 = typeof output === "string" ? output : safeBase64(new Uint8Array(output as ArrayBuffer));
  return {
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    filename: safeBinaryFilename(input.filename, "pptx", input.title || "presentation"),
    kind: "pptx",
    content: base64,
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    createdAt: new Date().toISOString(),
  };
}

export async function createPdfArtifact(input: {
  title: string;
  filename: string;
  bodyText?: string;
  rows?: string[][];
}): Promise<GeneratedArtifact> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 595;
  const margin = 48;
  let page = pdf.addPage([595, 842]);
  let y = 790;
  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdf.addPage([595, 842]);
      y = 790;
    }
  };
  const drawWrapped = (text: string, size: number, useBold = false, color = rgb(0.08, 0.08, 0.08)) => {
    const activeFont = useBold ? bold : font;
    const maxWidth = pageWidth - margin * 2;
    const safeText = toWinAnsiSafe(text);
    for (const rawLine of safeText.split("\n")) {
      const words = rawLine.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        y -= size * 0.7;
        continue;
      }
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (activeFont.widthOfTextAtSize(candidate, size) > maxWidth && line) {
          ensureSpace(size * 1.5);
          page.drawText(line, { x: margin, y, size, font: activeFont, color });
          y -= size * 1.45;
          line = word;
        } else line = candidate;
      }
      if (line) {
        ensureSpace(size * 1.5);
        page.drawText(line, { x: margin, y, size, font: activeFont, color });
        y -= size * 1.45;
      }
    }
  };

  drawWrapped(input.title || "NeuralFly report", 20, true, rgb(0.72, 0.5, 0.04));
  y -= 10;
  if (input.bodyText?.trim()) drawWrapped(input.bodyText, 11);
  if (input.rows?.length) {
    y -= 8;
    for (const row of input.rows.slice(0, 200)) {
      drawWrapped(row.map((c) => String(c)).join("  |  "), 10);
    }
  }
  const bytes = await pdf.save();
  return {
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    filename: safeBinaryFilename(input.filename, "pdf", input.title || "report"),
    kind: "pdf",
    content: safeBase64(bytes),
    mimeType: "application/pdf",
    createdAt: new Date().toISOString(),
  };
}

/* Minimal ZIP writer/reader helpers (store method, no compression) for Code Fixer bundles. */
function crc32(bytes: Uint8Array): number {
  let table = (crc32 as unknown as { table?: number[] }).table;
  if (!table) {
    table = Array.from({ length: 256 }, (_, n) => {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      return c >>> 0;
    });
    (crc32 as unknown as { table?: number[] }).table = table;
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function createZipBytes(files: Array<{ path: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  let writtenCount = 0;
  for (const file of files.slice(0, 200)) {
    const name = file.path.replace(/\\/g, "/").replace(/^\/+/, "").slice(0, 300);
    if (!name || name.includes("..")) continue;
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(file.content.slice(0, 200_000));
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, 0, true);
    local.setUint16(12, 0, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    const localBytes = new Uint8Array(local.buffer);
    chunks.push(localBytes, nameBytes, data);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, 0, true);
    header.setUint16(12, 0, true);
    header.setUint16(14, 0, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, data.length, true);
    header.setUint32(24, data.length, true);
    header.setUint16(28, nameBytes.length, true);
    header.setUint32(42, offset, true);
    central.push(new Uint8Array(header.buffer), nameBytes);
    offset += localBytes.length + nameBytes.length + data.length;
    writtenCount += 1;
  }
  const centralBytes = central.reduce<Uint8Array[]>((acc, item) => [...acc, item], []);
  const centralSize = centralBytes.reduce((sum, item) => sum + item.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, writtenCount, true);
  end.setUint16(10, writtenCount, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...centralBytes, new Uint8Array(end.buffer)];
  const total = all.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const item of all) {
    out.set(item, pos);
    pos += item.length;
  }
  return out;
}

export async function createZipArtifact(input: {
  filename: string;
  files: Array<{ path: string; content: string }>;
}): Promise<GeneratedArtifact> {
  const bytes = createZipBytes(input.files);
  return {
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    filename: safeBinaryFilename(input.filename, "zip", "neuralfly-fixed"),
    kind: "zip",
    content: safeBase64(bytes),
    mimeType: "application/zip",
    createdAt: new Date().toISOString(),
  };
}

export function parseZipTextBundle(bundle: string): Array<{ path: string; content: string }> {
  const files: Array<{ path: string; content: string }> = [];
  for (const rawLine of bundle.split("\n")) {
    const line = rawLine.slice(0, 4000);
    const marker = line.match(/^---FILE:\s*(.+?)\s*---$/);
    if (marker) files.push({ path: marker[1].trim(), content: "" });
    else if (files.length > 0 && files[files.length - 1]) {
      files[files.length - 1].content += `${rawLine}\n`;
    }
    if (files.length >= 80) break;
  }
  return files
    .map((f) => ({ path: f.path.slice(0, 300), content: f.content.slice(0, 120_000).trimEnd() }))
    .filter((f) => f.path && !f.path.includes(".."));
}

/* ---------------- Image generation ---------------- */

function buildImageArtifact(prompt: string, dataUrl: string, note: string) {
  const artifact: GeneratedArtifact = {
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    filename: safeBinaryFilename(prompt.slice(0, 40), "png", "neuralfly-image"),
    kind: "image",
    content: dataUrl,
    mimeType: "image/png",
    prompt,
    createdAt: new Date().toISOString(),
  };
  return {
    created: true,
    prompt,
    imageDataUrl: dataUrl,
    artifact,
    note,
  };
}

export async function generateImageWithKeys(
  ctx: {
    toolKeys?: ToolKeys;
    modelKeys?: Array<{ apiKey?: string; provider?: string; model?: string; enabled?: boolean }>;
  },
  providers: {
    buildModel?: (slot: { apiKey: string }) => unknown;
  },
  input: { prompt: string; size?: string }
) {
  void providers;
  const prompt = input.prompt.trim();
  if (!prompt) throw new Error("Please describe the image to create.");

  const explicitKey = ctx.toolKeys?.imageApiKey?.trim();
  const openaiSlot = ctx.modelKeys?.find(
    (s) => s.enabled !== false && s.provider === "openai" && s.apiKey?.trim()
  );
  const geminiSlot = ctx.modelKeys?.find(
    (s) => s.enabled !== false && s.provider === "gemini" && s.apiKey?.trim()
  );

  const useGemini =
    Boolean(explicitKey?.startsWith("AIza")) ||
    (!explicitKey && !openaiSlot?.apiKey?.trim() && Boolean(geminiSlot?.apiKey?.trim()));

  if (useGemini) {
    const geminiKey = explicitKey || geminiSlot?.apiKey?.trim();
    if (!geminiKey) {
      throw new Error(
        "Image generation needs an OpenAI or Gemini key. Add one in Settings -> Tool Keys -> Image API key, or add an OpenAI/Gemini slot in Backup Models."
      );
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1 },
        }),
        signal: AbortSignal.timeout(60_000),
      }
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `Gemini image generation failed (${res.status}). Check your Gemini key/billing access. ${body.slice(0, 180)}`
      );
    }
    const data = (await res.json()) as {
      predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
    };
    const pred = data.predictions?.[0];
    if (pred?.bytesBase64Encoded) {
      const mime = pred.mimeType || "image/png";
      return buildImageArtifact(
        prompt,
        `data:${mime};base64,${pred.bytesBase64Encoded}`,
        "Image generated with your Gemini key."
      );
    }
    throw new Error("Gemini did not return an image.");
  }

  const openaiKey = explicitKey || openaiSlot?.apiKey?.trim();
  if (!openaiKey) {
    throw new Error(
      "Image generation needs an OpenAI or Gemini key. Add one in Settings -> Tool Keys -> Image API key, or add an OpenAI/Gemini slot in Backup Models."
    );
  }
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openaiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-image-1",
      prompt,
      size: input.size || "1024x1024",
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Image generation failed (${res.status}). Check the image key/model access. ${body.slice(0, 180)}`);
  }
  const data = (await res.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  };
  const first = data.data?.[0];
  if (first?.b64_json) {
    return buildImageArtifact(
      prompt,
      `data:image/png;base64,${first.b64_json}`,
      "Image generated with your key."
    );
  }
  if (first?.url) {
    const safe = await assertSafePublicUrl(first.url);
    const imageRes = await fetch(safe.toString(), { signal: AbortSignal.timeout(20_000) });
    if (!imageRes.ok) throw new Error("The image provider returned a link, but the image could not be downloaded.");
    const bytes = new Uint8Array(await imageRes.arrayBuffer());
    return buildImageArtifact(
      prompt,
      `data:image/png;base64,${safeBase64(bytes)}`,
      "Image generated with your key."
    );
  }
  throw new Error("The image provider did not return an image.");
}

export { clip as phase5Clip };
