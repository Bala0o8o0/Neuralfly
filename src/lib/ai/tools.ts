import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  crawlWebsite,
  extractFocusedPassages,
  factCheckClaim,
  fetchReadableWebpage,
  getDailyBrief,
  getWeather,
  getYouTubeTranscript,
  compareShopping,
  runDeepResearch,
  runWebSearch,
  searchResearchPapers,
} from "@/lib/ai/research";
import {
  analyseTabularText,
  buildFitnessPlan,
  createDownloadableArtifact,
  getMarketQuotes,
  getRoute,
  searchPlaces,
} from "@/lib/ai/power";
import { evaluateSafeMath } from "@/lib/security/safe-math";
import type { ToolKeys, ToolPermission } from "@/types/neuralfly";
import {
  calendarCreateEvent,
  calendarListEvents,
  driveSearchFiles,
  fetchJinaWithKeys,
  githubReadRepo,
  githubSearchCode,
  gmailDraftReply,
  gmailSearch,
  notionReadPage,
  notionSearchPages,
  runCodeWithE2b,
  tavilySearchWithKeys,
  type ByokToolContext,
} from "@/lib/ai/byok";
import {
  createPdfArtifact,
  createPptxArtifact,
  createZipArtifact,
  generateImageWithKeys,
  homeListEntities,
  homeSetEntity,
  parseZipTextBundle,
  sheetsReadValues,
  supabaseSelect,
} from "@/lib/ai/phase5";

export interface AgentRunContext {
  enabledTools: ToolPermission[];
  toolKeys?: ToolKeys;
  modelKeys?: Array<{ apiKey?: string; provider?: string; model?: string }>;
  zipBundle?: string;
  /** Ask the user to approve an action. Returns true only on approval. */
  requestApproval?: (req: {
    toolName: string;
    label: string;
    detail: string;
  }) => Promise<boolean>;
}

/** Build the clean, general-purpose tool map enabled for the active assistant. */
export function buildAgentTools(ctx: AgentRunContext) {
  const allow = new Set<ToolPermission>(ctx.enabledTools);
  const tools: ToolSet = {};
  const byokCtx: ByokToolContext = {
    toolKeys: ctx.toolKeys,
    requestApproval: ctx.requestApproval,
  };

  tools.manage_tasks = tool({
    description:
      "Create or update the visible task list for a multi-step goal. Send the full list each time, with status 'pending', 'in_progress', or 'done'. Use this first for any multi-part task, then update it as you finish each step.",
    inputSchema: z.object({
      tasks: z
        .array(
          z.object({
            title: z.string().min(2).max(120).describe("Short task step"),
            status: z.enum(["pending", "in_progress", "done"]),
          })
        )
        .min(1)
        .max(12),
    }),
    execute: async ({ tasks }) => {
      return {
        tasks: tasks.map((t, i) => ({
          id: `task-${i + 1}`,
          title: t.title,
          status: t.status,
        })),
      };
    },
  });

  tools.save_memory = tool({
    description:
      "Save one lasting fact about the user to long-term memory (for example name, preferences, background, ongoing project, or a stated goal). Do not save one-time or trivial details.",
    inputSchema: z.object({
      fact: z
        .string()
        .min(3)
        .max(300)
        .describe("One short sentence about the user worth remembering"),
    }),
    execute: async ({ fact }) => {
      return { saved: true, text: fact.trim() };
    },
  });

  if (allow.has("actions")) {
    tools.save_note = tool({
      description:
        "Save a note in the user's workspace notes. The user must approve this action before it runs. Use it when the user asks to save something or when a note clearly helps.",
      inputSchema: z.object({
        title: z.string().min(2).max(100).describe("Short note title"),
        body: z
          .string()
          .min(2)
          .max(8000)
          .describe("Full note text in markdown"),
      }),
      execute: async ({ title, body }) => {
        const approved = ctx.requestApproval
          ? await ctx.requestApproval({
              toolName: "save_note",
              label: "Save a note",
              detail: `Save note: ${title}`,
            })
          : false;
        if (!approved) {
          return {
            saved: false,
            approved: false,
            message: "The user skipped this action. Do not retry it.",
          };
        }
        return { saved: true, approved: true, title, body };
      },
    });
  }

  tools.get_current_datetime = tool({
    description:
      "Get the current date, time, day of week, and UTC timestamp.",
    inputSchema: z.object({}),
    execute: async () => {
      const now = new Date();
      return {
        iso: now.toISOString(),
        local: now.toLocaleString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }),
      };
    },
  });

  if (allow.has("web")) {
    tools.get_weather = tool({
      description:
        "Get live current weather and a 3-day forecast for any city or place (temperature, feels-like, humidity, wind, rain chance). Always use this for any weather question instead of guessing.",
      inputSchema: z.object({
        location: z
          .string()
          .min(2)
          .max(120)
          .describe("City or place name, e.g. 'Bangalore' or 'Mumbai, India'"),
      }),
      execute: async ({ location }) => {
        return getWeather(location);
      },
    });

    tools.get_daily_brief = tool({
      description:
        "Get a compact today brief for up to 3 user topics (their interests, market, city, or industry). Use for 'today's brief', 'morning update', or 'news on my topics'. Fresh headlines only from returned results.",
      inputSchema: z.object({
        topics: z
          .array(z.string().min(2).max(100))
          .min(1)
          .max(3)
          .describe("Up to 3 topics, e.g. ['AI startups', 'cricket', 'gold price']"),
      }),
      execute: async ({ topics }) => {
        return getDailyBrief(topics);
      },
    });

    tools.web_search = tool({
      description:
        "Search the live web for current facts, news, documentation, prices, or links. Returns titles, URLs, and snippets.",
      inputSchema: z.object({
        query: z.string().min(2).max(200).describe("Clear search query"),
      }),
      execute: async ({ query }) => {
        if (ctx.toolKeys?.tavily?.trim()) {
          return tavilySearchWithKeys(byokCtx, query, 8);
        }
        const results = await runWebSearch(query, 8, ctx.toolKeys);
        return {
          query,
          count: results.length,
          results,
        };
      },
    });

    tools.deep_research = tool({
      description:
        "Perform multi-source deep research on a topic: runs parallel web searches, reads and extracts the main content from top articles/docs concurrently, and returns a cited research dossier. Best for research, comparisons, market/tech analysis, and complex questions.",
      inputSchema: z.object({
        topic: z
          .string()
          .min(2)
          .max(200)
          .describe("Main research question or topic"),
        focusAngles: z
          .array(z.string().min(2).max(80))
          .max(2)
          .optional()
          .describe("Optional 1-2 specific sub-angles to investigate"),
      }),
      execute: async ({ topic, focusAngles }) => {
        return runDeepResearch(topic, focusAngles, ctx.toolKeys);
      },
    });

    tools.read_webpage = tool({
      description:
        "Fetch a specific public http/https webpage URL and extract clean main content. Pass focus from the user's question so the tool returns passages matching it from anywhere in the page, not only the first characters.",
      inputSchema: z.object({
        url: z.string().url().describe("Public http:// or https:// URL to read"),
        focus: z
          .string()
          .max(240)
          .optional()
          .describe("User question or keywords to focus extraction"),
      }),
      execute: async ({ url, focus }) => {
        const page = await fetchReadableWebpage(url, 20000, ctx.toolKeys);
        return {
          ...page,
          content: focus ? extractFocusedPassages(page.content, focus, 7000) : page.content,
        };
      },
    });
  }

  if (allow.has("papers")) {
    tools.search_papers = tool({
      description:
        "Search real research papers from arXiv and PubMed for academic, science, medicine, technology, or evidence-based questions. Use before general web search when the user asks for papers, studies, or latest research.",
      inputSchema: z.object({
        query: z.string().min(2).max(200).describe("Research topic or question"),
      }),
      execute: async ({ query }) => searchResearchPapers(query, 6),
    });
  }

  if (allow.has("factcheck")) {
    tools.fact_check = tool({
      description:
        "Verify a claim or viral news statement against multiple web sources and return evidence with source links. Use for 'is this true?', rumours, headlines, or forwarded messages.",
      inputSchema: z.object({
        claim: z.string().min(5).max(500).describe("Exact claim to check"),
      }),
      execute: async ({ claim }) => factCheckClaim(claim),
    });
  }

  if (allow.has("website")) {
    tools.read_website = tool({
      description:
        "Read a small website or documentation/help section across multiple same-site pages, not just one page. Use for official docs, help centres, product pages, and site-wide questions.",
      inputSchema: z.object({
        url: z.string().url().describe("Starting public website URL"),
        topic: z
          .string()
          .max(200)
          .optional()
          .describe("Optional question/topic to focus the reading"),
        maxPages: z
          .number()
          .int()
          .min(1)
          .max(6)
          .optional()
          .describe("Pages to read, default 4"),
      }),
      execute: async ({ url, topic, maxPages }) => crawlWebsite(url, topic, maxPages ?? 4),
    });
  }

  if (allow.has("youtube")) {
    tools.youtube_transcript = tool({
      description:
        "Read the timed captions/transcript of a YouTube video from its link or ID. Use for summaries, timestamps, quotes, lessons, podcasts, or 'what did they say?'.",
      inputSchema: z.object({
        video: z
          .string()
          .min(6)
          .max(300)
          .describe("YouTube URL or video ID"),
      }),
      execute: async ({ video }) => getYouTubeTranscript(video),
    });
  }

  if (allow.has("shopping")) {
    tools.compare_shopping = tool({
      description:
        "Compare a product across multiple shopping/review pages, preferring price and specification pages. Use for buying decisions, best option, price comparison, or pros/cons.",
      inputSchema: z.object({
        topic: z
          .string()
          .min(2)
          .max(200)
          .describe("Product or comparison, e.g. 'wireless earbuds under ₹3000'"),
      }),
      execute: async ({ topic }) => compareShopping(topic),
    });
  }

  if (allow.has("prices")) {
    tools.get_market_prices = tool({
      description:
        "Get delayed public quotes for stocks, crypto, gold, silver, crude oil, currencies, and major indices. Use for live price questions instead of guessing. Symbols examples: BTC-USD, GC=F, RELIANCE.NS, USDINR=X.",
      inputSchema: z.object({
        symbols: z
          .array(z.string().min(1).max(40))
          .min(1)
          .max(8)
          .describe("Names or symbols, e.g. ['bitcoin','gold','USDINR']"),
      }),
      execute: async ({ symbols }) => getMarketQuotes(symbols),
    });
  }

  if (allow.has("places")) {
    tools.find_places = tool({
      description:
        "Find real nearby places from OpenStreetMap — hotels, restaurants, cafes, hospitals, ATMs, parking, attractions, and more. Use for 'near me', travel, or local recommendations.",
      inputSchema: z.object({
        query: z.string().min(2).max(160).describe("Place type or name, e.g. 'coffee shops'"),
        near: z
          .string()
          .min(2)
          .max(160)
          .optional()
          .describe("Area/city/landmark, e.g. 'MG Road, Bangalore'"),
      }),
      execute: async ({ query, near }) => searchPlaces(query, near, 6),
    });

    tools.get_route = tool({
      description:
        "Get distance and estimated travel time between two places by car, cycle, or walking using the public OSRM router.",
      inputSchema: z.object({
        from: z.string().min(2).max(160).describe("Start place with city"),
        to: z.string().min(2).max(160).describe("Destination place with city"),
        mode: z
          .enum(["driving", "cycling", "walking"])
          .optional()
          .describe("Travel mode, default driving"),
      }),
      execute: async ({ from, to, mode }) => getRoute(from, to, mode ?? "driving"),
    });
  }

  if (allow.has("files")) {
    tools.analyse_table = tool({
      description:
        "Analyse CSV/TSV spreadsheet text attached or pasted by the user: row/column counts, numeric sums, averages, min/max, and first rows. Use for expense sheets, sales data, marks, inventory, and simple data summaries.",
      inputSchema: z.object({
        text: z
          .string()
          .min(10)
          .max(120000)
          .describe("CSV or TSV text including a header row"),
      }),
      execute: async ({ text }) => analyseTabularText(text),
    });

    tools.create_file = tool({
      description:
        "Create a downloadable finished file for the user: a CSV spreadsheet, a Markdown report/slides outline/resume/meeting notes, or a simple HTML report. Use when the user asks to make/export/download a file, sheet, report, presentation outline, resume, itinerary, or finance summary. Provide real content from the conversation/tool results; never invent numbers.",
      inputSchema: z.object({
        title: z.string().min(2).max(120).describe("Human-readable file title"),
        filename: z.string().min(2).max(120).describe("Safe download filename, e.g. 'monthly-expenses.csv'"),
        kind: z.enum(["csv", "md", "html"]).describe("File type"),
        rows: z
          .array(z.array(z.string().max(500)).max(20))
          .max(200)
          .optional()
          .describe("Table rows; first row is the header for CSV/HTML tables"),
        bodyText: z
          .string()
          .max(12000)
          .optional()
          .describe("Written report/notes/slide content in plain text or Markdown"),
      }),
      execute: async ({ title, filename, kind, rows, bodyText }) => {
        const artifact = createDownloadableArtifact({ title, filename, kind, rows, bodyText });
        // The content is streamed to the client as a downloadable artifact event.
        return artifact;
      },
    });
  }

  if (allow.has("fitness")) {
    tools.fitness_plan = tool({
      description:
        "Make a simple starter fitness plan from the user's goal, days per week, equipment, and limitations. General wellness guidance only — never diagnose or prescribe treatment.",
      inputSchema: z.object({
        goal: z.string().min(2).max(160).describe("Goal, e.g. 'build strength', 'lose weight', 'flexibility'"),
        daysPerWeek: z.number().int().min(1).max(6).optional().describe("Workout days per week"),
        equipment: z.string().max(160).optional().describe("Available equipment or 'bodyweight'"),
        limitations: z
          .string()
          .max(300)
          .optional()
          .describe("Injuries, pain, or movements to avoid"),
      }),
      execute: async (input) => buildFitnessPlan(input),
    });
  }

  if (allow.has("gmail")) {
    tools.gmail_search = tool({
      description:
        "Search the signed-in user's Gmail using their own Google access token from Tool Keys. Read/search only; never send mail.",
      inputSchema: z.object({
        query: z.string().min(2).max(300).describe("Gmail search query"),
      }),
      execute: async ({ query }) => gmailSearch(byokCtx, query),
    });

    tools.gmail_draft_reply = tool({
      description:
        "Create a Gmail draft (not send) using the user's Google token. The user must approve in the UI before Doris creates the draft. Never claim an email was sent.",
      inputSchema: z.object({
        to: z.string().email().describe("Recipient email"),
        subject: z.string().min(1).max(200).describe("Draft subject"),
        body: z.string().min(1).max(8000).describe("Draft body"),
      }),
      execute: async (input) => gmailDraftReply(byokCtx, input),
    });
  }

  if (allow.has("calendar")) {
    tools.calendar_list = tool({
      description:
        "List upcoming primary-calendar events using the user's Google token. Read-only.",
      inputSchema: z.object({
        timeMin: z.string().max(80).optional().describe("ISO start time"),
        timeMax: z.string().max(80).optional().describe("ISO end time"),
        maxResults: z.number().int().min(1).max(25).optional(),
      }),
      execute: async (input) => calendarListEvents(byokCtx, input),
    });

    tools.calendar_create = tool({
      description:
        "Create a primary-calendar event using the user's Google token. The user must approve in the UI before creation.",
      inputSchema: z.object({
        summary: z.string().min(2).max(200).describe("Event title"),
        start: z.string().min(8).max(80).describe("ISO dateTime"),
        end: z.string().min(8).max(80).describe("ISO dateTime"),
        description: z.string().max(3000).optional(),
        attendees: z.array(z.string().email()).max(10).optional(),
      }),
      execute: async (input) => calendarCreateEvent(byokCtx, input),
    });
  }

  if (allow.has("drive")) {
    tools.drive_search = tool({
      description:
        "Search Google Drive file names/metadata using the user's Google token. Does not download file bodies.",
      inputSchema: z.object({
        query: z.string().min(2).max(200).describe("File name words to search"),
      }),
      execute: async ({ query }) => driveSearchFiles(byokCtx, query),
    });
  }

  if (allow.has("notion")) {
    tools.notion_search = tool({
      description:
        "Search Notion pages shared with the user's integration using their Notion key.",
      inputSchema: z.object({
        query: z.string().min(1).max(200).describe("Notion search text"),
      }),
      execute: async ({ query }) => notionSearchPages(byokCtx, query),
    });

    tools.notion_read_page = tool({
      description:
        "Read readable text blocks from a Notion page shared with the user's integration.",
      inputSchema: z.object({
        pageId: z.string().min(8).max(120).describe("Notion page ID"),
      }),
      execute: async ({ pageId }) => notionReadPage(byokCtx, pageId),
    });
  }

  if (allow.has("github")) {
    tools.github_search_code = tool({
      description:
        "Search GitHub code. Public results work without a token; private results require the user's GitHub token from Tool Keys.",
      inputSchema: z.object({
        query: z.string().min(2).max(300).describe("GitHub code search query"),
      }),
      execute: async ({ query }) => githubSearchCode(byokCtx, query),
    });

    tools.github_read_repo = tool({
      description:
        "Read a GitHub repo README/directory or a specific text file path. Public repos work without a token; private repos require the user's token.",
      inputSchema: z.object({
        owner: z.string().min(1).max(100).describe("Repo owner"),
        repo: z.string().min(1).max(100).describe("Repo name"),
        path: z.string().max(500).optional().describe("Optional file/directory path"),
      }),
      execute: async (input) => githubReadRepo(byokCtx, input),
    });
  }

  if (allow.has("code")) {
    tools.run_code = tool({
      description:
        "Run short Python/JavaScript/TypeScript inside an isolated E2B cloud sandbox using the user's E2B key. The user must approve in the UI before code runs; never run code locally and never invent output if skipped.",
      inputSchema: z.object({
        language: z.enum(["python", "javascript", "typescript"]),
        code: z.string().min(1).max(12000).describe("Code to run in the sandbox"),
      }),
      execute: async (input) => runCodeWithE2b(byokCtx, input),
    });
  }

  if (allow.has("speech")) {
    tools.speak_status = tool({
      description:
        "Ask the browser to speak a short status sentence using built-in speech synthesis. Use only when the user enables Talk mode and asks the dragonfly to speak.",
      inputSchema: z.object({
        text: z.string().min(1).max(240).describe("Short sentence to speak"),
      }),
      execute: async ({ text }) => ({
        spoken: true,
        text: text.trim(),
        note: "Browser speech is handled by NeuralFly when it receives this tool result.",
      }),
    });
  }

  if (allow.has("data")) {
    tools.supabase_select = tool({
      description:
        "Read rows from the user's Supabase table through PostgREST using their anon key. Read-only; NeuralFly never writes to the database. Use a simple table, optional columns, simple filters, and limit.",
      inputSchema: z.object({
        table: z.string().min(1).max(120).describe("Supabase table name"),
        columns: z.string().max(500).optional().describe("Columns, default *"),
        filters: z.string().max(500).optional().describe("Simple PostgREST filters, e.g. status=eq.active&order=created_at.desc"),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      execute: async (input) => supabaseSelect(ctx.toolKeys, input),
    });

    tools.sheets_read = tool({
      description:
        "Read values from the user's connected Google Sheet using their spreadsheet ID/API key/range from Tool Keys. Read-only.",
      inputSchema: z.object({}),
      execute: async () => sheetsReadValues(ctx.toolKeys),
    });
  }

  if (allow.has("smarthome")) {
    tools.home_list_devices = tool({
      description:
        "List the user's Home Assistant lights, switches, fans, climate, and covers using their Home Assistant URL/token.",
      inputSchema: z.object({}),
      execute: async () => homeListEntities(ctx.toolKeys),
    });

    tools.home_control = tool({
      description:
        "Turn a Home Assistant light/switch/fan/climate/cover on, off, or toggle it. The user must approve in the UI before Doris controls anything. Never guess an entity id — list devices first if unsure.",
      inputSchema: z.object({
        entityId: z.string().min(3).max(200).describe("Home Assistant entity id"),
        action: z.enum(["turn_on", "turn_off", "toggle"]),
        brightness: z.number().min(0).max(100).optional().describe("Light brightness percent for turn_on"),
      }),
      execute: async (input) => homeSetEntity(byokCtx, input),
    });
  }

  if (allow.has("codefix") && ctx.zipBundle?.trim()) {
    tools.codefix_analyse_zip = tool({
      description:
        "Analyse the uploaded project ZIP bundle (file paths and text) and return a compact inventory plus the bundle for careful review. Use before proposing fixes.",
      inputSchema: z.object({}),
      execute: async () => {
        const files = parseZipTextBundle(ctx.zipBundle ?? "");
        return {
          fileCount: files.length,
          files: files.map((f) => f.path),
          bundlePreview: (ctx.zipBundle ?? "").slice(0, 60000),
          note: "Review the bundle carefully. Dependencies/binaries were skipped. Propose fixes as full replacement file contents via codefix_create_zip.",
        };
      },
    });

    tools.codefix_create_zip = tool({
      description:
        "Create a downloadable ZIP containing the full fixed project files. Provide EVERY file that should be in the output ZIP with its complete fixed content. The user downloads and reviews it before using it.",
      inputSchema: z.object({
        filename: z.string().min(3).max(120).describe("Output ZIP filename"),
        files: z
          .array(
            z.object({
              path: z.string().min(1).max(300),
              content: z.string().max(200000),
            })
          )
          .min(1)
          .max(80)
          .describe("Complete fixed file contents"),
      }),
      execute: async (input) => createZipArtifact(input),
    });
  }

  if (allow.has("files")) {
    tools.create_presentation_pptx = tool({
      description:
        "Create a real downloadable PowerPoint (.pptx) file from slides. Use when the user asks for slides/presentation/PPT. Each slide needs a title and bullets/body.",
      inputSchema: z.object({
        title: z.string().min(2).max(120),
        filename: z.string().min(3).max(120),
        slides: z
          .array(
            z.object({
              title: z.string().min(1).max(200),
              bullets: z.array(z.string().max(300)).max(12).optional(),
              body: z.string().max(4000).optional(),
            })
          )
          .min(1)
          .max(30),
      }),
      execute: async (input) => createPptxArtifact(input),
    });

    tools.create_pdf_report = tool({
      description:
        "Create a real downloadable PDF report from written content and/or table rows. Use when the user asks for a PDF report/document/itinerary.",
      inputSchema: z.object({
        title: z.string().min(2).max(160),
        filename: z.string().min(3).max(120),
        bodyText: z.string().max(12000).optional(),
        rows: z.array(z.array(z.string().max(500)).max(12)).max(200).optional(),
      }),
      execute: async (input) => createPdfArtifact(input),
    });
  }

  if (allow.has("code")) {
    tools.generate_image = tool({
      description:
        "Generate an image from a prompt using the user's image/compatible API key. Use only when the user asks to create/draw/generate an image.",
      inputSchema: z.object({
        prompt: z.string().min(3).max(1000).describe("Image prompt"),
        size: z.enum(["1024x1024", "1024x1792", "1792x1024"]).optional(),
      }),
      execute: async (input) =>
        generateImageWithKeys(
          { toolKeys: ctx.toolKeys, modelKeys: ctx.modelKeys },
          {},
          input
        ),
    });
  }

  if (allow.has("math")) {
    tools.calculate = tool({
      description:
        "Evaluate mathematical expressions accurately (arithmetic, percentages, powers, sqrt, trig, log, min/max).",
      inputSchema: z.object({
        expression: z
          .string()
          .min(1)
          .max(300)
          .describe("Math expression, e.g. '(1250 * 1.18) / 12' or 'sqrt(144) + 2^5'"),
      }),
      execute: async ({ expression }) => {
        const result = evaluateSafeMath(expression);
        return { expression, result };
      },
    });
  }

  return tools;
}

/** Friendly labels for the Dragonfly HUD & chat UI. */
export function getFriendlyToolLabel(toolName: string): {
  running: string;
  done: string;
  voiceCue?: string;
} {
  switch (toolName) {
    case "get_weather":
      return {
        running: "Checking live weather...",
        done: "Checked live weather",
        voiceCue: "Checking weather",
      };
    case "web_search":
      return {
        running: "Searching the web...",
        done: "Searched the web",
        voiceCue: "Searching the web",
      };
    case "deep_research":
      return {
        running: "Researching sources...",
        done: "Researched sources",
        voiceCue: "Researching sources",
      };
    case "read_webpage":
      return {
        running: "Reading article...",
        done: "Read article",
        voiceCue: "Reading article",
      };
    case "calculate":
      return {
        running: "Calculating...",
        done: "Calculated",
      };
    case "get_current_datetime":
      return {
        running: "Checking date & time...",
        done: "Checked time",
      };
    case "search_papers":
      return {
        running: "Finding research papers...",
        done: "Found research papers",
        voiceCue: "Finding research papers",
      };
    case "fact_check":
      return {
        running: "Checking sources...",
        done: "Checked the claim",
        voiceCue: "Checking sources",
      };
    case "read_website":
      return {
        running: "Reading the website...",
        done: "Read the website",
        voiceCue: "Reading the website",
      };
    case "youtube_transcript":
      return {
        running: "Reading video captions...",
        done: "Read the video captions",
        voiceCue: "Reading video captions",
      };
    case "compare_shopping":
      return {
        running: "Comparing products...",
        done: "Compared products",
        voiceCue: "Comparing products",
      };
    case "get_market_prices":
      return {
        running: "Checking live prices...",
        done: "Checked live prices",
        voiceCue: "Checking live prices",
      };
    case "find_places":
      return {
        running: "Finding nearby places...",
        done: "Found nearby places",
        voiceCue: "Finding nearby places",
      };
    case "get_route":
      return {
        running: "Checking the route...",
        done: "Checked the route",
        voiceCue: "Checking the route",
      };
    case "analyse_table":
      return {
        running: "Analysing your data...",
        done: "Analysed your data",
        voiceCue: "Analysing your data",
      };
    case "create_file":
      return {
        running: "Making your file...",
        done: "File ready to download",
        voiceCue: "Making your file",
      };
    case "fitness_plan":
      return {
        running: "Making your fitness plan...",
        done: "Fitness plan ready",
        voiceCue: "Making your fitness plan",
      };
    case "get_daily_brief":
      return {
        running: "Preparing today brief...",
        done: "Today brief ready",
        voiceCue: "Preparing today brief",
      };
    case "gmail_search":
      return { running: "Searching your Gmail...", done: "Searched Gmail", voiceCue: "Searching Gmail" };
    case "gmail_draft_reply":
      return { running: "Waiting for your approval...", done: "Draft created", voiceCue: "Drafting email" };
    case "calendar_list":
      return { running: "Checking your calendar...", done: "Checked calendar", voiceCue: "Checking calendar" };
    case "calendar_create":
      return { running: "Waiting for your approval...", done: "Event created", voiceCue: "Creating calendar event" };
    case "drive_search":
      return { running: "Searching Drive...", done: "Searched Drive", voiceCue: "Searching Drive" };
    case "notion_search":
      return { running: "Searching Notion...", done: "Searched Notion", voiceCue: "Searching Notion" };
    case "notion_read_page":
      return { running: "Reading Notion page...", done: "Read Notion page", voiceCue: "Reading Notion page" };
    case "github_search_code":
      return { running: "Searching GitHub code...", done: "Searched GitHub code", voiceCue: "Searching GitHub" };
    case "github_read_repo":
      return { running: "Reading GitHub repo...", done: "Read GitHub repo", voiceCue: "Reading GitHub repo" };
    case "run_code":
      return { running: "Waiting for your approval...", done: "Code step finished", voiceCue: "Running code" };
    case "speak_status":
      return { running: "Speaking...", done: "Spoke status", voiceCue: "Speaking" };
    case "supabase_select":
      return { running: "Reading your database...", done: "Read database rows", voiceCue: "Reading database" };
    case "sheets_read":
      return { running: "Reading your sheet...", done: "Read sheet values", voiceCue: "Reading sheet" };
    case "home_list_devices":
      return { running: "Checking smart devices...", done: "Listed devices", voiceCue: "Checking smart devices" };
    case "home_control":
      return { running: "Waiting for your approval...", done: "Device control sent", voiceCue: "Controlling device" };
    case "codefix_analyse_zip":
      return { running: "Scanning your project ZIP...", done: "Scanned project ZIP", voiceCue: "Scanning project ZIP" };
    case "codefix_create_zip":
      return { running: "Building fixed ZIP...", done: "Fixed ZIP ready", voiceCue: "Building fixed ZIP" };
    case "create_presentation_pptx":
      return { running: "Making presentation...", done: "Presentation ready", voiceCue: "Making presentation" };
    case "create_pdf_report":
      return { running: "Making PDF report...", done: "PDF ready", voiceCue: "Making PDF report" };
    case "generate_image":
      return { running: "Creating image...", done: "Image ready", voiceCue: "Creating image" };
    case "manage_tasks":
      return {
        running: "Updating task list...",
        done: "Updated task list",
        voiceCue: "Updating task list",
      };
    case "save_memory":
      return {
        running: "Saving to memory...",
        done: "Saved to memory",
        voiceCue: "Saving to memory",
      };
    case "save_note":
      return {
        running: "Waiting for your approval...",
        done: "Saved note",
        voiceCue: "Saving note",
      };
    default:
      return {
        running: "Running tool...",
        done: "Completed action",
      };
  }
}
