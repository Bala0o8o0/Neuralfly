import { assertSafePublicUrl } from "@/lib/security/ssrf";

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  source: string;
  /** Live excerpt read from the page itself (when readable). */
  excerpt?: string;
}

export interface ExtractedPage {
  url: string;
  title: string;
  description?: string;
  content: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 65535 ? String.fromCharCode(n) : " ";
    });
}

function stripInlineTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .trim()
  );
}

/**
 * Extract clean main article / documentation text as structured markdown-like text,
 * stripping navigation, sidebars, footers, ads, scripts, and cookie banners.
 */
export function extractReadableContent(
  rawHtml: string,
  fallbackTitle: string
): { title: string; description?: string; content: string } {
  const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? stripInlineTags(titleMatch[1]).slice(0, 160)
    : fallbackTitle;

  const descMatch =
    rawHtml.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
    ) ||
    rawHtml.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i
    );
  const description = descMatch
    ? decodeHtmlEntities(descMatch[1]).trim().slice(0, 300)
    : undefined;

  // Prefer <article> or <main> if it contains meaningful body text
  const articleMatch = rawHtml.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = rawHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const bodyMatch = rawHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);

  const candidates = [
    articleMatch?.[1],
    mainMatch?.[1],
    bodyMatch?.[1],
    rawHtml,
  ].filter((c): c is string => Boolean(c));

  let targetHtml = candidates[0] ?? rawHtml;
  for (const cand of candidates) {
    const plainLen = cand.replace(/<[^>]+>/g, "").trim().length;
    if (plainLen >= 350) {
      targetHtml = cand;
      break;
    }
  }

  // Remove non-content structural blocks
  const cleaned = targetHtml
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header\b[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer\b[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside\b[\s\S]*?<\/aside>/gi, " ")
    .replace(/<form\b[\s\S]*?<\/form>/gi, " ")
    .replace(
      /<(div|section)[^>]*(?:id|class)=["'][^"']*(?:cookie|consent|banner|sidebar|navbar|menu-bar|breadcrumb|promo|newsletter|popup|modal)[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi,
      " "
    )
    // Preserve semantic structure
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, "\n#### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/(p|div|section|tr|blockquote|pre)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const lines = decodeHtmlEntities(cleaned)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, idx, arr) => {
      if (!line) return idx > 0 && arr[idx - 1] !== "";
      // Drop tiny single-word UI chrome noise unless it's a heading/list item
      if (line.length < 4 && !line.startsWith("#") && !line.startsWith("-")) {
        return false;
      }
      return true;
    });

  const text = lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    title,
    description,
    content: text.slice(0, 7500) || "No readable article text found on page.",
  };
}

function extractXmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? stripInlineTags(m[1]) : "";
}

function parseRssItems(xml: string, source: string, maxResults: number): SearchHit[] {
  const hits: SearchHit[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && hits.length < maxResults) {
    const item = match[1];
    const title = extractXmlTag(item, "title");
    const link = extractXmlTag(item, "link");
    const desc = extractXmlTag(item, "description");
    if (title && link.startsWith("http")) {
      hits.push({
        title: title.slice(0, 160),
        url: link,
        snippet: desc.slice(0, 420),
        source,
      });
    }
  }
  return hits;
}

async function fetchViaJinaReader(
  rawUrl: string,
  maxChars: number,
  toolKeys?: { jina?: string }
): Promise<ExtractedPage> {
  const jinaKey = toolKeys?.jina?.trim() || process.env.JINA_API_KEY?.trim();
  const res = await fetch(`https://r.jina.ai/${rawUrl}`, {
    headers: {
      Accept: "text/plain",
      ...(jinaKey ? { Authorization: `Bearer ${jinaKey}` } : {}),
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Reader HTTP ${res.status}`);
  const body = await res.text();
  if (body.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(body) as { code?: number; message?: string };
      if (parsed.code && parsed.code !== 200) {
        throw new Error(parsed.message || `Reader error ${parsed.code}`);
      }
    } catch (err) {
      if (err instanceof SyntaxError) {
        // Not JSON after all — treat as plain text below
      } else {
        throw err;
      }
    }
  }
  const titleMatch = body.match(/^Title:\s*(.+)$/m);
  const contentStart = body.search(/^Markdown Content:/m);
  const content =
    contentStart >= 0
      ? body.slice(contentStart).replace(/^Markdown Content:\s*/m, "")
      : body;
  const clean = content.replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length < 80) throw new Error("Reader returned no readable content");
  return {
    url: rawUrl,
    title: titleMatch ? titleMatch[1].trim().slice(0, 160) : rawUrl,
    content: clean.slice(0, maxChars),
  };
}

/** Run general-purpose multi-source web search (server-side Tavily if configured, else Bing RSS + Google News + Wikipedia). Reads the top results to include live page excerpts. */
export async function runWebSearch(
  query: string,
  maxResults = 7,
  toolKeys?: { tavily?: string }
): Promise<SearchHit[]> {
  const tavilyKey = toolKeys?.tavily?.trim() || process.env.TAVILY_API_KEY?.trim();
  if (tavilyKey) {
    try {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          api_key: tavilyKey,
          query,
          max_results: maxResults,
          search_depth: "advanced",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; content?: string }>;
        };
        if (Array.isArray(data.results) && data.results.length > 0) {
          return data.results.slice(0, maxResults).map((r) => ({
            title: r.title ?? "Result",
            url: r.url ?? "",
            snippet: (r.content ?? "").slice(0, 450),
            source: "tavily",
          }));
        }
      }
    } catch {
      // Fall through to zero-key search sources
    }
  }

  const [bingHits, newsHits, wikiHits] = await Promise.all([
    fetchBingRss(query, maxResults),
    fetchGoogleNewsRss(query, 5),
    fetchWikipediaSearch(query, 2),
  ]);

  const seen = new Set<string>();
  const merged: SearchHit[] = [];

  // News and time-sensitive queries get fresh headlines first; other queries keep web results first.
  const isNewsQuery =
    /\b(news|latest|today|today's|breaking|headlines?|updates?|current)\b/i.test(query);
  const orderedHits = isNewsQuery
    ? [...newsHits, ...bingHits, ...wikiHits]
    : [...bingHits, ...newsHits, ...wikiHits];

  for (const hit of orderedHits) {
    const normalized = hit.url.replace(/\/+$/, "").toLowerCase();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      merged.push(hit);
    }
    if (merged.length >= maxResults) break;
  }

  // Read the top results so the agent gets real page content, not only snippets.
  const toRead = merged
    .filter((h) => !h.url.includes("news.google.com/rss/articles"))
    .slice(0, 2);
  const excerpts = await Promise.allSettled(
    toRead.map((h) => fetchReadableWebpage(h.url, 1400))
  );
  excerpts.forEach((res, idx) => {
    if (res.status === "fulfilled" && res.value.content.length > 120) {
      toRead[idx].excerpt = res.value.content;
    }
  });

  return merged;
}

async function fetchBingRss(query: string, limit: number): Promise<SearchHit[]> {
  try {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "NeuralFly-Agent/1.0",
        Accept: "application/rss+xml, application/xml, text/xml",
      },
      signal: AbortSignal.timeout(9_000),
    });
    if (!res.ok) return [];
    return parseRssItems(await res.text(), "web", limit);
  } catch {
    return [];
  }
}

async function fetchGoogleNewsRss(
  query: string,
  limit: number
): Promise<SearchHit[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
      query
    )}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: { "User-Agent": "NeuralFly-Agent/1.0" },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return [];
    return parseRssItems(await res.text(), "news", limit);
  } catch {
    return [];
  }
}

async function fetchWikipediaSearch(
  query: string,
  limit: number
): Promise<SearchHit[]> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&format=json&srlimit=${limit}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "NeuralFly-Agent/1.0" },
      signal: AbortSignal.timeout(7_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    return (data.query?.search ?? [])
      .filter((s) => Boolean(s.title))
      .map((s) => ({
        title: `${s.title} — Wikipedia`,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(
          (s.title ?? "").replace(/\s+/g, "_")
        )}`,
        snippet: stripInlineTags(s.snippet ?? "").slice(0, 380),
        source: "wikipedia",
      }));
  } catch {
    return [];
  }
}

const WMO_WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

function describeWeatherCode(code: number | undefined): string {
  if (typeof code !== "number") return "Unknown";
  return WMO_WEATHER_CODES[code] ?? `Weather code ${code}`;
}

/** Resolve a place name to coordinates (OpenStreetMap Nominatim first, Open-Meteo geocoder as fallback). */
async function geocodePlace(
  location: string
): Promise<{ name: string; latitude: number; longitude: number }> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      location
    )}&format=jsonv2&limit=1&addressdetails=1`;
    const res = await fetch(url, {
      headers: { "User-Agent": "NeuralFlyAgent/1.0 (https://neuralfly.local)" },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      const data = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      const top = data[0];
      const latitude = Number(top?.lat);
      const longitude = Number(top?.lon);
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        return {
          name: (top?.display_name ?? location).split(",").slice(0, 3).join(", "),
          latitude,
          longitude,
        };
      }
    }
  } catch {
    // Fall through to Open-Meteo geocoder
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    location
  )}&count=1&language=en`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error("Could not find that location.");
  const data = (await res.json()) as {
    results?: Array<{
      name?: string;
      admin1?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
    }>;
  };
  const top = data.results?.[0];
  if (!top || typeof top.latitude !== "number" || typeof top.longitude !== "number") {
    throw new Error(`Could not find a location named "${location}".`);
  }
  return {
    name: [top.name, top.admin1, top.country].filter(Boolean).join(", "),
    latitude: top.latitude,
    longitude: top.longitude,
  };
}

/** Live current weather and short forecast for any place (Open-Meteo, no API key). */
export async function getWeather(location: string): Promise<{
  location: string;
  current: {
    temperatureC: number;
    feelsLikeC: number;
    humidityPercent: number;
    windKph: number;
    condition: string;
  };
  daily: Array<{
    date: string;
    condition: string;
    maxC: number;
    minC: number;
    rainChancePercent: number;
  }>;
  source: string;
}> {
  const place = await geocodePlace(location);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`;
  const res = await fetch(url, { signal: AbortSignal.timeout(9_000) });
  if (!res.ok) throw new Error("Weather service is not reachable right now.");
  const data = (await res.json()) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      wind_speed_10m?: number;
      weather_code?: number;
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };
  const cur = data.current ?? {};
  const daily = data.daily;
  return {
    location: place.name,
    current: {
      temperatureC: cur.temperature_2m ?? 0,
      feelsLikeC: cur.apparent_temperature ?? 0,
      humidityPercent: cur.relative_humidity_2m ?? 0,
      windKph: cur.wind_speed_10m ?? 0,
      condition: describeWeatherCode(cur.weather_code),
    },
    daily: (daily?.time ?? []).map((date, idx) => ({
      date,
      condition: describeWeatherCode(daily?.weather_code?.[idx]),
      maxC: daily?.temperature_2m_max?.[idx] ?? 0,
      minC: daily?.temperature_2m_min?.[idx] ?? 0,
      rainChancePercent: daily?.precipitation_probability_max?.[idx] ?? 0,
    })),
    source: "Open-Meteo",
  };
}

async function fetchReadableDirect(
  rawUrl: string,
  maxChars: number
): Promise<ExtractedPage> {
  let currentUrl = await assertSafePublicUrl(rawUrl);

  let res: Response | null = null;
  for (let hop = 0; hop < 3; hop++) {
    res = await fetch(currentUrl.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; NeuralFlyAgent/1.0; +https://neuralfly.local)",
        Accept: "text/html, text/plain, application/json, application/xhtml+xml",
      },
      signal: AbortSignal.timeout(9_000),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      const nextRaw = new URL(loc, currentUrl).toString();
      currentUrl = await assertSafePublicUrl(nextRaw);
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    throw new Error(`HTTP ${res?.status ?? "error"}`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (
    !contentType.includes("text/") &&
    !contentType.includes("application/json") &&
    !contentType.includes("application/xhtml")
  ) {
    throw new Error(`Unsupported content type: ${contentType || "binary"}`);
  }

  const reader = res.body?.getReader();
  let rawText = "";
  if (reader) {
    const decoder = new TextDecoder();
    let total = 0;
    while (total < 320_000) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      rawText += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => undefined);
  } else {
    rawText = (await res.text()).slice(0, 320_000);
  }

  if (contentType.includes("application/json") || contentType.includes("text/plain")) {
    return {
      url: currentUrl.toString(),
      title: currentUrl.hostname,
      content: rawText.trim().slice(0, maxChars),
    };
  }

  const extracted = extractReadableContent(rawText, currentUrl.hostname);
  return {
    url: currentUrl.toString(),
    title: extracted.title,
    description: extracted.description,
    content: extracted.content.slice(0, maxChars),
  };
}

const FOCUS_STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "about",
  "what", "when", "where", "which", "this", "that", "is", "are", "was", "were",
  "how", "why", "can", "should", "from", "into", "than", "then", "will", "would",
]);

/** Pull the passages of a page that actually match the user's question, instead of only the first characters. */
export function extractFocusedPassages(
  content: string,
  focus: string,
  maxChars = 7000
): string {
  const terms = Array.from(
    new Set(
      focus
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !FOCUS_STOP_WORDS.has(w))
    )
  );
  const paragraphs = content
    .split(/\n{2,}|\n(?=[•\-\d]+\s)/)
    .map((p) => p.trim())
    .filter((p) => p.length > 40);
  if (terms.length === 0 || paragraphs.length === 0) {
    return content.slice(0, maxChars);
  }
  const scored = paragraphs
    .map((paragraph, index) => {
      const lower = paragraph.toLowerCase();
      const score = terms.reduce(
        (sum, term) => sum + (lower.includes(term) ? 1 : 0),
        0
      );
      return { paragraph, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const picked = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => a.index - b.index)
    .map((s) => s.paragraph);
  const source = picked.length > 0 ? picked : paragraphs.slice(0, 3);
  return source.join("\n\n").slice(0, maxChars);
}

function arxivTitle(xmlItem: string): string {
  const match = xmlItem.match(/<title>([\s\S]*?)<\/title>/i);
  return match ? decodeHtmlEntities(match[1].replace(/\s+/g, " ").trim()) : "";
}

/** Search free scholarly sources: arXiv (preprints) + PubMed/Europe PMC (biomedical). No API key needed. */
export async function searchResearchPapers(
  query: string,
  maxResults = 6
): Promise<{
  query: string;
  papers: Array<{
    title: string;
    url: string;
    snippet: string;
    source: string;
    published?: string;
  }>;
}> {
  const papers: Array<{
    title: string;
    url: string;
    snippet: string;
    source: string;
    published?: string;
  }> = [];

  try {
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(
      query
    )}&start=0&max_results=${Math.min(maxResults, 5)}&sortBy=relevance`;
    const res = await fetch(arxivUrl, {
      headers: { "User-Agent": "NeuralFlyAgent/1.0" },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) {
      const xml = await res.text();
      const entries = xml.split(/<entry>/i).slice(1);
      for (const entry of entries) {
        const idMatch = entry.match(/<id>(https?:\/\/arxiv\.org\/abs\/[^<]+)<\/id>/i);
        const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/i);
        const publishedMatch = entry.match(/<published>([^<]+)<\/published>/i);
        const title = arxivTitle(entry);
        if (title && idMatch?.[1]) {
          papers.push({
            title,
            url: idMatch[1].trim(),
            snippet: summaryMatch
              ? decodeHtmlEntities(summaryMatch[1].replace(/\s+/g, " ").trim()).slice(0, 420)
              : "",
            source: "arXiv",
            published: publishedMatch?.[1]?.slice(0, 10),
          });
        }
      }
    }
  } catch {
    // Fall through to PubMed
  }

  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${Math.min(
      maxResults,
      5
    )}&term=${encodeURIComponent(query)}`;
    const searchRes = await fetch(searchUrl, {
      headers: { "User-Agent": "NeuralFlyAgent/1.0" },
      signal: AbortSignal.timeout(10_000),
    });
    if (searchRes.ok) {
      const searchData = (await searchRes.json()) as {
        esearchresult?: { idlist?: string[] };
      };
      const ids = searchData.esearchresult?.idlist ?? [];
      if (ids.length > 0) {
        const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`;
        const summaryRes = await fetch(summaryUrl, {
          headers: { "User-Agent": "NeuralFlyAgent/1.0" },
          signal: AbortSignal.timeout(10_000),
        });
        if (summaryRes.ok) {
          const data = (await summaryRes.json()) as {
            result?: Record<
              string,
              { title?: string; pubdate?: string; source?: string } | undefined
            >;
          };
          for (const id of ids) {
            const item = data.result?.[id];
            if (item?.title) {
              papers.push({
                title: item.title,
                url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
                snippet: item.source ? `Journal: ${item.source}` : "PubMed record",
                source: "PubMed",
                published: item.pubdate?.slice(0, 10),
              });
            }
          }
        }
      }
    }
  } catch {
    // Return whatever arXiv gave us
  }

  if (papers.length === 0) {
    throw new Error(
      "No research papers found for that topic. Try different words, or use Web Search instead."
    );
  }
  return { query, papers: papers.slice(0, maxResults) };
}

/** Gather evidence for a claim and return a transparent verdict the model can explain. Never invents a verdict without sources. */
export async function factCheckClaim(claim: string): Promise<{
  claim: string;
  verdict: "supported" | "contradicted" | "mixed-or-unclear";
  confidence: "low" | "medium" | "high";
  evidence: Array<{ title: string; url: string; snippet: string; source: string }>;
  note: string;
}> {
  const [hits, research] = await Promise.all([
    runWebSearch(claim, 7).catch(() => [] as SearchHit[]),
    runDeepResearch(claim).catch(() => ({
      topic: claim,
      searchHits: [] as SearchHit[],
      sourcesRead: [] as Array<{ url: string; title: string; excerpt: string }>,
    })),
  ]);
  const evidence = (research.sourcesRead.length > 0
    ? research.sourcesRead.map((s) => ({
        title: s.title,
        url: s.url,
        snippet: s.excerpt.slice(0, 420),
        source: new URL(s.url).hostname.replace(/^www\./, ""),
      }))
    : hits.map((h) => ({
        title: h.title,
        url: h.url,
        snippet: (h.excerpt ?? h.snippet).slice(0, 420),
        source: h.source,
      }))
  ).slice(0, 6);

  if (evidence.length < 2) {
    return {
      claim,
      verdict: "mixed-or-unclear",
      confidence: "low",
      evidence,
      note: "Not enough readable evidence was found. Do not present this claim as proven; show what is missing and suggest a better source.",
    };
  }
  const distinctHosts = new Set(
    evidence.map((e) => {
      try {
        return new URL(e.url).hostname.replace(/^www\./, "");
      } catch {
        return e.source;
      }
    })
  ).size;
  return {
    claim,
    verdict: "mixed-or-unclear",
    confidence: distinctHosts >= 3 ? "medium" : "low",
    evidence,
    note: "Judge the claim ONLY from these evidence passages. If they disagree or do not directly answer the claim, say the result is unclear. The server intentionally does not auto-decide true/false from snippets.",
  };
}

function extractPageLinks(html: string, baseUrl: URL): string[] {
  const links = new Set<string>();
  const re = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) && links.size < 40) {
    try {
      const absolute = new URL(match[1], baseUrl);
      const label = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (
        absolute.origin === baseUrl.origin &&
        !/\.(png|jpe?g|gif|svg|css|js|ico|pdf|zip)(\?|#|$)/i.test(absolute.pathname) &&
        !/#$/.test(absolute.href) &&
        label.length >= 3
      ) {
        links.add(absolute.toString());
      }
    } catch {
      // Ignore malformed links
    }
  }
  return [...links];
}

/** Read a small documentation/help site section-by-section (homepage + linked pages on the same site, sequentially). */
export async function crawlWebsite(
  startUrl: string,
  topic?: string,
  maxPages = 5
): Promise<{
  startUrl: string;
  pagesRead: number;
  pages: Array<{ url: string; title: string; content: string }>;
  note: string;
}> {
  const safeStart = await assertSafePublicUrl(startUrl);
  const queue: string[] = [safeStart.toString()];
  const visited = new Set<string>();
  const pages: Array<{ url: string; title: string; content: string }> = [];
  let discovered: string[] = [];

  while (queue.length > 0 && pages.length < Math.max(1, Math.min(maxPages, 6))) {
    const current = queue.shift() as string;
    if (visited.has(current)) continue;
    visited.add(current);
    try {
      const page = await fetchReadableWebpage(current, 8000);
      const focused = topic
        ? extractFocusedPassages(page.content, topic, 6000)
        : page.content;
      pages.push({ url: page.url, title: page.title, content: focused });

      if (pages.length === 1) {
        try {
          const res = await fetch(current, {
            headers: { "User-Agent": "NeuralFlyAgent/1.0" },
            signal: AbortSignal.timeout(9_000),
          });
          if (res.ok) {
            const html = await res.text();
            discovered = extractPageLinks(html, safeStart);
          }
        } catch {
          // Content reading above is enough if link discovery fails
        }
      }
    } catch {
      // Skip unreadable pages silently
    }
    if (pages.length === 1 && discovered.length > 0) {
      queue.push(...discovered);
    }
  }

  if (pages.length === 0) {
    throw new Error("No readable pages were found at that website address.");
  }
  return {
    startUrl: safeStart.toString(),
    pagesRead: pages.length,
    pages,
    note: topic
      ? "Pages were selected for passages matching the topic. Say clearly if the answer was not found."
      : "Only the homepage and same-site linked pages were read (limited for speed and safety).",
  };
}

function decodeXmlText(value: string): string {
  return decodeHtmlEntities(value.replace(/<!\[CDATA\[|\]\]>/g, "")).trim();
}

function parseCaptionTrackUrl(baseUrl: string): { lang: string; url: string }[] {
  const tracks: { lang: string; url: string }[] = [];
  const re =
    /<track[^>]*langCode="([^"]+)"[^>]*url="([^"]+)"/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(baseUrl))) {
    tracks.push({ lang: match[1], url: decodeXmlText(match[2]) });
  }
  return tracks;
}

function parseTimedText(xml: string): string {
  const segments: string[] = [];
  const re = /<text[^>]*start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml))) {
    const start = Number(match[1]);
    const text = decodeXmlText(match[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (!text) continue;
    const minutes = Math.floor(start / 60);
    const seconds = Math.floor(start % 60)
      .toString()
      .padStart(2, "0");
    segments.push(`[${minutes}:${seconds}] ${text}`);
  }
  return segments.join("\n");
}

/** Read a YouTube video's timed captions through the public timedtext endpoint. No transcript service or key needed. */
export async function getYouTubeTranscript(videoUrlOrId: string): Promise<{
  videoId: string;
  url: string;
  language: string;
  transcript: string;
  charCount: number;
}> {
  const idMatch = videoUrlOrId.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/
  );
  const videoId = idMatch?.[1] ?? videoUrlOrId.trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    throw new Error("Please give a valid YouTube video link or video ID.");
  }

  const playerUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${videoId}`
  )}&format=json`;
  await fetch(playerUrl, {
    headers: { "User-Agent": "NeuralFlyAgent/1.0" },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);

  const listUrl = `https://www.youtube.com/api/timedtext?v=${videoId}&type=list`;
  const listRes = await fetch(listUrl, {
    headers: { "User-Agent": "NeuralFlyAgent/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!listRes.ok) {
    throw new Error("YouTube captions are not available for this video.");
  }
  const listXml = await listRes.text();
  const tracks = parseCaptionTrackUrl(listXml);
  if (tracks.length === 0) {
    throw new Error(
      "This video has no readable captions. Some videos block captions or have none."
    );
  }
  const preferred =
    tracks.find((t) => t.lang.toLowerCase().startsWith("en")) ?? tracks[0];
  const captionRes = await fetch(preferred.url, {
    headers: { "User-Agent": "NeuralFlyAgent/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!captionRes.ok) throw new Error("Could not load the video captions.");
  const transcript = parseTimedText(await captionRes.text());
  if (transcript.trim().length < 80) {
    throw new Error("The captions were too short to summarise reliably.");
  }
  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    language: preferred.lang,
    transcript: transcript.slice(0, 24000),
    charCount: transcript.length,
  };
}

/** Compare the same product/topic across several web sources, favouring product and price pages. */
export async function compareShopping(topic: string): Promise<{
  topic: string;
  comparisons: Array<{
    title: string;
    url: string;
    snippet: string;
    source: string;
    excerpt?: string;
  }>;
  note: string;
}> {
  const queries = [topic, `${topic} price specifications`, `${topic} pros cons review`];
  const batches = await Promise.all(
    queries.map((q) => runWebSearch(q, 5).catch(() => [] as SearchHit[]))
  );
  const seen = new Set<string>();
  const comparisons: SearchHit[] = [];
  for (const batch of batches) {
    for (const hit of batch) {
      const key = hit.url.replace(/\/+$/, "").toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        comparisons.push(hit);
      }
    }
  }
  const productLike = comparisons
    .map((hit, index) => {
      const haystack = `${hit.title} ${hit.url} ${hit.snippet}`.toLowerCase();
      const score =
        (/(price|buy|shop|₹|\$|rs\.|inr|usd)/.test(haystack) ? 2 : 0) +
        (/(amazon|flipkart|ebay|walmart|bestbuy|newegg|official|spec)/.test(haystack)
          ? 2
          : 0) -
        index * 0.01;
      return { hit, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.hit);

  const toRead = productLike
    .filter((h) => !h.url.includes("news.google.com/rss/articles"))
    .slice(0, 3);
  const excerpts = await Promise.allSettled(
    toRead.map((h) => fetchReadableWebpage(h.url, 2200))
  );
  excerpts.forEach((res, idx) => {
    if (res.status === "fulfilled" && res.value.content.length > 120) {
      toRead[idx].excerpt = extractFocusedPassages(res.value.content, topic, 2200);
    }
  });

  if (productLike.length === 0) {
    throw new Error("No comparable product pages were found. Try adding the brand or exact product name.");
  }
  return {
    topic,
    comparisons: productLike,
    note: "Prices and offers change quickly. Present page prices as 'shown on the page', never as guaranteed current deals.",
  };
}

/** A compact today-in-minutes brief from fresh news sources. */
export async function getDailyBrief(topics: string[]): Promise<{
  topics: string[];
  stories: Array<{ topic: string; title: string; url: string; snippet: string; source: string }>;
  generatedAt: string;
}> {
  const cleanTopics = topics.map((t) => t.trim()).filter(Boolean).slice(0, 3);
  const effective = cleanTopics.length > 0 ? cleanTopics : ["top world news today"];
  const batches = await Promise.all(
    effective.map((topic) =>
      fetchGoogleNewsRss(`${topic} latest`, 4).catch(() => [] as SearchHit[])
    )
  );
  const stories = batches.flatMap((batch, index) =>
    batch.map((hit) => ({ topic: effective[index], ...hit }))
  );
  if (stories.length === 0) {
    const fallback = await runWebSearch("latest important news today", 6).catch(
      () => [] as SearchHit[]
    );
    return {
      topics: effective,
      stories: fallback.map((hit) => ({
        topic: "Today's highlights",
        title: hit.title,
        url: hit.url,
        snippet: hit.snippet,
        source: hit.source,
      })),
      generatedAt: new Date().toISOString(),
    };
  }
  return { topics: effective, stories, generatedAt: new Date().toISOString() };
}

/** SSRF-safe webpage fetcher + clean main-content article extractor, with a reader-service fallback for blocked or JavaScript-only pages. */
export async function fetchReadableWebpage(
  rawUrl: string,
  maxChars = 7000,
  toolKeys?: { jina?: string }
): Promise<ExtractedPage> {
  // Always validate the URL first, so the fallback reader can never be used for private addresses.
  const safeUrl = (await assertSafePublicUrl(rawUrl)).toString();

  try {
    const page = await fetchReadableDirect(safeUrl, maxChars);
    if (page.content.trim().length >= 200 && !isBlockedPageText(page.content)) {
      return page;
    }
    // Page loaded but looks empty or blocked (login wall, bot check, JavaScript-only).
    try {
      return await fetchViaJinaReader(safeUrl, maxChars, toolKeys);
    } catch {
      return page;
    }
  } catch (directErr) {
    try {
      return await fetchViaJinaReader(safeUrl, maxChars, toolKeys);
    } catch {
      throw directErr;
    }
  }
}

/**
 * Lightweight "does this URL exist?" probe used to catch invented citations.
 * Returns true only for a reachable public http(s) page (2xx/3xx/401/403
 * page-wall responses still count as existing). Never throws.
 */
export async function verifyPublicUrl(rawUrl: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  try {
    await assertSafePublicUrl(rawUrl);
  } catch {
    return false;
  }
  try {
    const res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": "NeuralFlyAgent/1.0" },
      signal: AbortSignal.timeout(8_000),
    });
    // Drain/cancel so the socket is released promptly.
    await res.body?.cancel().catch(() => undefined);
    return res.status < 500;
  } catch {
    return false;
  }
}

function isBlockedPageText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("enable javascript") ||
    lower.includes("captcha") ||
    lower.includes("access denied") ||
    lower.includes("just a moment") ||
    lower.includes("checking your browser") ||
    lower.includes("are you a robot")
  );
}

/**
 * Multi-source deep research: runs targeted searches in parallel, deduplicates URLs,
 * reads the top readable pages concurrently, and returns a cited research dossier.
 */
export async function runDeepResearch(
  topic: string,
  focusAngles?: string[],
  toolKeys?: { tavily?: string; jina?: string }
): Promise<{
  topic: string;
  searchHits: SearchHit[];
  sourcesRead: Array<{ url: string; title: string; excerpt: string }>;
}> {
  const queries = [
    topic,
    ...(focusAngles && focusAngles.length > 0
      ? focusAngles.slice(0, 2).map((a) => `${topic} ${a}`)
      : [
          `${topic} analysis overview`,
          `${topic} latest news and updates`,
        ]),
  ];

  const searchBatches = await Promise.all(
    queries.map((q) => runWebSearch(q, 6, toolKeys))
  );

  const seen = new Set<string>();
  const searchHits: SearchHit[] = [];
  for (const batch of searchBatches) {
    for (const hit of batch) {
      const key = hit.url.replace(/\/+$/, "").toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        searchHits.push(hit);
      }
    }
  }

  // Skip Google News redirect wrapper URLs when selecting pages to read directly
  const readableCandidates = searchHits
    .filter((h) => !h.url.includes("news.google.com/rss/articles"))
    .slice(0, 5);

  const pageResults = await Promise.allSettled(
    readableCandidates.map((hit) => fetchReadableWebpage(hit.url, 4500, toolKeys))
  );

  const sourcesRead: Array<{ url: string; title: string; excerpt: string }> = [];
  for (const res of pageResults) {
    if (res.status === "fulfilled" && res.value.content.length > 120) {
      sourcesRead.push({
        url: res.value.url,
        title: res.value.title,
        excerpt: res.value.content,
      });
    }
  }

  return {
    topic,
    searchHits: searchHits.slice(0, 10),
    sourcesRead,
  };
}
