import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import librarySpecJson from "./library.spec.json";

const librarySpec = librarySpecJson as unknown as LibrarySpec;

export const OPENUI_RENDERER_RULES = [
  "FORMAT: You must reply ONLY in OpenUI Lang. Output plain statements, one per line: name = Component(args). Never use markdown, code fences, JSON, or any text before or after the statements.",
  "ENTRY: Always start with the root statement: root = Stack([name1, name2, ...]). Then define each named statement on its own line (you may use forward references).",
  "CONTENT: The full answer for the user must be inside the components. Put the main explanation in one or more Text parts. Do not hide the answer in your own thoughts.",
  "CHOICE: Pick the parts that best fit the request. Use cards, tables, charts, metrics, steps, code, callouts, and sources when they make the answer clearer. Keep simple replies simple: root = Stack([answer]) with one Text is fine for a short answer.",
  "RICH: For comparisons, data, research, explanations, plans, products, people, places, code, or multi-step tasks, build a richer layout: heading Text + key parts (MetricRow, Table, BarChart, LineChart, DonutChart, Steps, Callout, CodeBlock) + Sources + FollowUps when useful.",
  "TRUTH: Never invent data or links. Use only facts from the chat, your knowledge, or tool results. Chart labels and values must have equal length. Numbers in values are plain numbers without units (put the unit in the unit prop).",
  "LINKS: Write links as real https URLs. Prefer Sources for a list of source links, and only write [label](https://url) links inside Text when you need them inline.",
  "AGENT: If you used tools (web_search, deep_research, read_webpage, get_weather, calculate, manage_tasks, save_memory, save_note), show their useful results in the UI parts. Include Sources for pages you used.",
  "LANGUAGE: Write all text in the same language the user used.",
  "LIMITS: Use at most 18 statements. Do not define unused statements. Use only components from this library.",
];

export const OPENUI_EXAMPLES = [
  `root = Stack([answer])
answer = Text("The capital of France is **Paris**. It sits on the Seine river and has about 2.1 million people in the city.", "body")`,
  `root = Stack([heading, metrics, chart, table, warning, sources, next])
heading = Text("Cloud GPU price check", "heading")
metrics = MetricRow([m1, m2])
m1 = Metric("Cheapest on-demand", "$1.99/hr")
m2 = Metric("Average price", "$2.74/hr", "-8% vs last month")
chart = BarChart("Price per hour by provider", ["A", "B", "C", "D"], [1.99, 2.45, 2.74, 3.6], "USD")
table = Table(["Provider", "GPU", "Price", "Note"], [["A", "L4", "$1.99/hr", "Best value"], ["B", "A10", "$2.45/hr", "Good support"], ["D", "H100", "$3.60/hr", "Fastest"]])
warning = Callout("warning", "Prices change often. Check the provider page before you buy.", "Heads up")
sources = Sources([s1, s2])
s1 = Source("Provider price page", "https://example.com/prices")
s2 = Source("Cloud price index", "https://example.org/index")
next = FollowUps(["Compare these providers", "Show 6-month price trend"])`,
];

/** Build the full system prompt: app instructions + OpenUI Lang rules + library signatures. */
export function buildOpenUIPrompt(systemPrompt: string): string {
  return generateSystemPrompt({
    library: librarySpec,
    promptOptions: {
      preamble: systemPrompt,
      additionalRules: OPENUI_RENDERER_RULES,
      examples: OPENUI_EXAMPLES,
    },
  });
}
