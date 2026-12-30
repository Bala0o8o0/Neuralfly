import { assertSafePublicUrl } from "@/lib/security/ssrf";
import { buildArtifactContent, safeArtifactFilename } from "@/lib/ai/files";
import type { GeneratedArtifact } from "@/types/neuralfly";

export interface MarketQuote {
  symbol: string;
  name?: string;
  price: number | null;
  changePercent: number | null;
  currency: string;
  source: string;
  fetchedAt: string;
}

const SYMBOL_ALIASES: Record<string, string> = {
  gold: "GC=F",
  silver: "SI=F",
  bitcoin: "BTC-USD",
  btc: "BTC-USD",
  ethereum: "ETH-USD",
  eth: "ETH-USD",
  "usd enum": "USDINR=X",
  usdinr: "USDINR=X",
  "dollar inr": "USDINR=X",
  "usd/inr": "USDINR=X",
  "eur/usd": "EURUSD=X",
  crude: "CL=F",
  crudeoil: "CL=F",
  nifty: "^NSEI",
  "nifty 50": "^NSEI",
  sensex: "^BSESN",
  nasdaq: "^IXIC",
  sp500: "^GSPC",
  "s&p 500": "^GSPC",
};

function normaliseSymbol(raw: string): string {
  const trimmed = raw.trim();
  const key = trimmed.toLowerCase().replace(/\s+/g, " ");
  if (SYMBOL_ALIASES[key]) return SYMBOL_ALIASES[key];
  if (SYMBOL_ALIASES[key.replace(/[^a-z0-9/&]/g, "")]) {
    return SYMBOL_ALIASES[key.replace(/[^a-z0-9/&]/g, "")];
  }
  return trimmed.toUpperCase().replace(/[^A-Z0-9.\-^=]/g, "").slice(0, 16);
}

/** Delayed public market quotes from Yahoo Finance chart endpoint (no key). Prices are indicative/delayed. */
export async function getMarketQuotes(
  symbols: string[]
): Promise<{ quotes: MarketQuote[]; note: string }> {
  const requested = symbols.map(normaliseSymbol).filter(Boolean).slice(0, 8);
  const unique = [...new Set(requested)];
  if (unique.length === 0) throw new Error("Please give at least one stock, crypto, commodity, or currency symbol.");

  const quotes = await Promise.allSettled(
    unique.map(async (symbol): Promise<MarketQuote> => {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?interval=1d&range=1d&includePrePost=false`;
      const res = await fetch(url, {
        headers: { "User-Agent": "NeuralFlyAgent/1.0" },
        signal: AbortSignal.timeout(9_000),
      });
      if (!res.ok) throw new Error(`Market data unavailable for ${symbol}.`);
      const data = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              regularMarketPrice?: number;
              previousClose?: number;
              chartPreviousClose?: number;
              currency?: string;
              longName?: string;
              shortName?: string;
              symbol?: string;
            };
          }>;
          error?: { description?: string } | null;
        };
      };
      const meta = data.chart?.result?.[0]?.meta;
      if (!meta || typeof meta.regularMarketPrice !== "number") {
        throw new Error(data.chart?.error?.description ?? `No quote returned for ${symbol}.`);
      }
      const previous = meta.previousClose ?? meta.chartPreviousClose;
      return {
        symbol: meta.symbol ?? symbol,
        name: meta.longName ?? meta.shortName,
        price: meta.regularMarketPrice,
        changePercent:
          typeof previous === "number" && previous !== 0
            ? ((meta.regularMarketPrice - previous) / previous) * 100
            : null,
        currency: meta.currency ?? "USD",
        source: "Yahoo Finance (delayed/indicative)",
        fetchedAt: new Date().toISOString(),
      };
    })
  );

  const fulfilled = quotes
    .filter((q): q is PromiseFulfilledResult<MarketQuote> => q.status === "fulfilled")
    .map((q) => q.value);
  if (fulfilled.length === 0) {
    throw new Error("Live prices could not be loaded right now. Try a symbol like BTC-USD, GC=F, or RELIANCE.NS.");
  }
  return {
    quotes: fulfilled,
    note: "Prices are delayed/indicative public quotes, not real-time tradable prices or financial advice.",
  };
}

interface GeoPlace {
  name: string;
  latitude: number;
  longitude: number;
  osmId?: number;
  osmType?: string;
  type?: string;
  distanceKm?: number;
}

async function nominatimSearch(
  query: string,
  limit = 5,
  viewbox?: string
): Promise<GeoPlace[]> {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: String(limit),
    addressdetails: "1",
    extTags: "1",
  });
  if (viewbox) params.set("viewbox", viewbox);
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: { "User-Agent": "NeuralFlyAgent/1.0 (https://neuralfly.local)" },
    signal: AbortSignal.timeout(9_000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{
    display_name?: string;
    lat?: string;
    lon?: string;
    osm_id?: number;
    osm_type?: string;
    type?: string;
    class?: string;
  }>;
  return data
    .map((item) => ({
      name: (item.display_name ?? query).split(",").slice(0, 3).join(", "),
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      osmId: item.osm_id,
      osmType: item.osm_type,
      type: item.type ?? item.class,
    }))
    .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
}

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Nearby places from OpenStreetMap (no key). Coordinates are only used server-side. */
export async function searchPlaces(
  query: string,
  near?: string,
  limit = 6
): Promise<{
  query: string;
  near?: string;
  places: Array<GeoPlace & { mapsUrl: string }>;
  note: string;
}> {
  const trimmed = query.trim();
  if (trimmed.length < 2) throw new Error("Tell me what place to find, for example hotels, cafes, or hospitals near MG Road.");

  let centre: GeoPlace | undefined;
  if (near?.trim()) {
    centre = (await nominatimSearch(near.trim(), 1))[0];
  }

  let places: GeoPlace[] = [];
  if (centre) {
    const delta = 0.08;
    const viewbox = `${centre.longitude - delta},${centre.latitude + delta},${centre.longitude + delta},${centre.latitude - delta}`;
    places = await nominatimSearch(`${trimmed} in ${near}`, limit, viewbox);
    if (places.length === 0) places = await nominatimSearch(`${trimmed} ${near}`, limit);
    places = places.map((p) => ({
      ...p,
      distanceKm: Number(distanceKm(centre.latitude, centre.longitude, p.latitude, p.longitude).toFixed(1)),
    }));
  } else {
    places = await nominatimSearch(trimmed, limit);
  }

  if (places.length === 0) {
    throw new Error("No matching places were found. Try a clearer area name or different words.");
  }
  return {
    query: trimmed,
    near,
    places: places.slice(0, limit).map((p) => ({
      ...p,
      mapsUrl: `https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=16/${p.latitude}/${p.longitude}`,
    })),
    note: "Opening hours, ratings, and availability are not included. Check the map/link before travelling.",
  };
}

/** Driving/cycling/walking route summary from OSRM public router (no key). */
export async function getRoute(
  from: string,
  to: string,
  mode: "driving" | "cycling" | "walking" = "driving"
): Promise<{
  from: string;
  to: string;
  mode: string;
  distanceKm: number;
  durationMinutes: number;
  summary: string;
  note: string;
}> {
  const [a, b] = await Promise.all([
    nominatimSearch(from, 1),
    nominatimSearch(to, 1),
  ]);
  const origin = a[0];
  const destination = b[0];
  if (!origin || !destination) {
    throw new Error("Could not find one of those places. Use full place names with city.");
  }
  const profile = mode === "driving" ? "driving" : mode === "cycling" ? "cycling" : "walking";
  const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=false&steps=false`;
  const res = await fetch(url, {
    headers: { "User-Agent": "NeuralFlyAgent/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error("Route service is not reachable right now.");
  const data = (await res.json()) as {
    routes?: Array<{ distance?: number; duration?: number }>;
    message?: string;
  };
  const route = data.routes?.[0];
  if (!route) throw new Error(data.message ?? "No route was returned for those places.");
  return {
    from: origin.name,
    to: destination.name,
    mode,
    distanceKm: Number(((route.distance ?? 0) / 1000).toFixed(1)),
    durationMinutes: Math.round((route.duration ?? 0) / 60),
    summary: `${((route.distance ?? 0) / 1000).toFixed(1)} km · about ${Math.round(
      (route.duration ?? 0) / 60
    )} minutes by ${mode}`,
    note: "Traffic can change travel time. Check a maps app for live traffic before leaving.",
  };
}

export interface FitnessInput {
  goal: string;
  daysPerWeek?: number;
  equipment?: string;
  limitations?: string;
}

/** A simple, safe starter plan based on user input. This is general wellness guidance, not medical advice. */
export function buildFitnessPlan(input: FitnessInput): {
  goal: string;
  weeklyPlan: Array<{ day: string; focus: string; exercises: string[] }>;
  tips: string[];
  disclaimer: string;
} {
  const days = Math.max(1, Math.min(6, input.daysPerWeek ?? 3));
  const goal = input.goal.trim() || "general fitness";
  const equipment = input.equipment?.trim() || "bodyweight";
  const baseByGoal: Record<string, string[]> = {
    strength: ["Squats", "Push-ups (knees if needed)", "Glute bridges", "Bird-dogs"],
    weightloss: ["Brisk walk intervals", "Bodyweight circuits", "Step-ups", "Core holds"],
    muscle: ["Squats", "Push-ups", "Rows with a bag/backpack", "Calf raises"],
    flexibility: ["Cat-cow", "Hip openers", "Hamstring stretch", "Chest opener"],
  };
  const key = goal.toLowerCase().includes("strength")
    ? "strength"
    : goal.toLowerCase().includes("weight")
      ? "weightloss"
      : goal.toLowerCase().includes("muscle")
        ? "muscle"
        : goal.toLowerCase().includes("flex")
          ? "flexibility"
          : "strength";
  const exercises = baseByGoal[key];
  const weeklyPlan = Array.from({ length: days }, (_, index) => ({
    day: `Day ${index + 1}`,
    focus: index % 2 === 0 ? "Main workout" : "Lighter mobility + core",
    exercises:
      index % 2 === 0
        ? exercises
        : ["Easy walk", "Gentle mobility", "Dead bug core hold"],
  }));
  return {
    goal,
    weeklyPlan,
    tips: [
      `Equipment/context: ${equipment}. Start easier than you think and progress slowly.`,
      "Warm up for 3–5 minutes and stop if pain feels sharp, dizzy, or unsafe.",
      "Keep a simple log: date, exercises, reps/time, and how it felt.",
      ...(input.limitations?.trim()
        ? [`Respect your limitation: ${input.limitations.trim()}. Swap painful moves for comfortable alternatives.`]
        : []),
    ],
    disclaimer:
      "General fitness information only, not medical advice. Check with a qualified professional for pain, injury, medication, or medical conditions.",
  };
}

function csvRows(text: string): string[][] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 500);
  if (lines.length === 0) return [];
  const split = (line: string) => {
    const cells: string[] = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          current += '"';
          i++;
        } else quoted = !quoted;
      } else if (ch === "," && !quoted) {
        cells.push(current.trim());
        current = "";
      } else current += ch;
    }
    cells.push(current.trim());
    return cells;
  };
  return lines.map(split);
}

/** Lightweight CSV/TSV analysis for attached data pasted by the client: totals, averages, and top rows for numeric columns. */
export function analyseTabularText(text: string): {
  rows: number;
  columns: string[];
  numericSummaries: Array<{ column: string; count: number; sum: number; average: number; min: number; max: number }>;
  topRows: string[][];
  note: string;
} {
  const rows = csvRows(text.slice(0, 120_000));
  if (rows.length < 2) {
    throw new Error("I need at least a header row and one data row to analyse a spreadsheet/CSV.");
  }
  const [header, ...data] = rows;
  const summaries = header
    .map((column, colIndex) => {
      const values = data
        .map((row) => Number(String(row[colIndex] ?? "").replace(/[^0-9.\-]/g, "")))
        .filter((v) => Number.isFinite(v));
      if (values.length < 1) return null;
      const sum = values.reduce((a, b) => a + b, 0);
      return {
        column,
        count: values.length,
        sum: Math.round(sum * 100) / 100,
        average: Math.round((sum / values.length) * 100) / 100,
        min: Math.min(...values),
        max: Math.max(...values),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  return {
    rows: data.length,
    columns: header,
    numericSummaries: summaries,
    topRows: data.slice(0, 5),
    note: "This is a quick server-side summary of the attached text. Use the downloaded CSV to verify totals in your spreadsheet app.",
  };
}

/** Make a finished downloadable report from the agent's structured content. */
export function createDownloadableArtifact(input: {
  title: string;
  filename: string;
  kind: "csv" | "md" | "html";
  rows?: string[][];
  bodyText?: string;
}): GeneratedArtifact {
  const rows = (input.rows ?? []).slice(0, 200).map((row) => row.slice(0, 20).map((c) => String(c).slice(0, 500)));
  const bodyText = (input.bodyText ?? "").slice(0, 12000);
  if (input.kind === "csv" && rows.length === 0) {
    throw new Error("A CSV file needs at least one row of data.");
  }
  if (input.kind !== "csv" && !bodyText.trim() && rows.length === 0) {
    throw new Error("The file needs some written content or table rows.");
  }
  return {
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    filename: safeArtifactFilename(input.filename, input.kind),
    kind: input.kind,
    content: buildArtifactContent(input.kind, input.title, rows, bodyText),
    createdAt: new Date().toISOString(),
  };
}

export async function fetchPublicText(url: string, maxChars = 12000): Promise<string> {
  const safe = await assertSafePublicUrl(url);
  const res = await fetch(safe.toString(), {
    headers: { "User-Agent": "NeuralFlyAgent/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Could not load that page (HTTP ${res.status}).`);
  const text = await res.text();
  return text.slice(0, maxChars);
}
