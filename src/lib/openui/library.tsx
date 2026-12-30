"use client";

import React, { createContext, useContext, useState, type ReactNode } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Info,
  Lightbulb,
  Link2,
  XCircle,
} from "lucide-react";

/**
 * Small React context so OpenUI parts can call back into the chat
 * (for example: suggestion chips that send a new message).
 */
export const OpenUIActionContext = createContext<{
  ask?: (text: string) => void;
}>({});

const GOLD = "var(--nf-gold)";
const TEXT = "var(--nf-text)";
const MUTED = "var(--nf-text-muted)";
const DIM = "var(--nf-text-dim)";
const BORDER = "var(--nf-border)";
const SUBTLE = "var(--nf-surface-subtle)";

const CARD_BASE =
  "rounded-xl border border-[var(--nf-border)] bg-[var(--nf-surface-subtle)]";

/* ------------------------------------------------------------------ */
/* Inline text formatting: **bold**, `code`, [label](url), new lines    */
/* ------------------------------------------------------------------ */

function renderLine(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g;
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line))) {
    if (match.index > last) out.push(line.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("**")) {
      out.push(
        <strong key={key++} className="font-semibold" style={{ color: TEXT }}>
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`")) {
      out.push(
        <code
          key={key++}
          className="rounded px-1 py-0.5 font-mono text-[11.5px]"
          style={{ background: SUBTLE, color: GOLD }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token);
      if (link) {
        out.push(
          <a
            key={key++}
            href={link[2]}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
            style={{ color: GOLD }}
          >
            {link[1]}
          </a>
        );
      }
    }
    last = match.index + token.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

function renderInline(text: string): ReactNode {
  const lines = String(text ?? "").split("\n");
  return lines.map((line, i) => (
    <React.Fragment key={i}>
      {i > 0 && <br />}
      {renderLine(line)}
    </React.Fragment>
  ));
}

/* ------------------------------------------------------------------ */
/* Leaf parts                                                          */
/* ------------------------------------------------------------------ */

const TextBlock = defineComponent({
  name: "Text",
  description:
    "A written paragraph. Use style 'heading' for a page title, 'subheading' for a sub title, 'muted' or 'caption' for small notes.",
  props: z.object({
    content: z.string().describe("The text to show. Supports **bold**, `code` and [label](url) links, and new lines."),
    style: z
      .enum(["body", "heading", "subheading", "muted", "caption"])
      .optional()
      .describe("Visual style. Default 'body'."),
  }),
  component: ({ props }) => {
    const style = props.style ?? "body";
    if (style === "heading") {
      return (
        <div className="text-[16px] font-semibold leading-snug" style={{ color: TEXT }}>
          {renderInline(props.content)}
        </div>
      );
    }
    if (style === "subheading") {
      return (
        <div className="text-[14px] font-semibold leading-snug" style={{ color: TEXT }}>
          {renderInline(props.content)}
        </div>
      );
    }
    if (style === "muted") {
      return (
        <div className="text-[12px] leading-relaxed" style={{ color: MUTED }}>
          {renderInline(props.content)}
        </div>
      );
    }
    if (style === "caption") {
      return (
        <div className="font-mono text-[10.5px] uppercase tracking-[0.06em]" style={{ color: DIM }}>
          {renderInline(props.content)}
        </div>
      );
    }
    return (
      <div className="text-[13px] leading-[1.65]" style={{ color: TEXT }}>
        {renderInline(props.content)}
      </div>
    );
  },
});

const Callout = defineComponent({
  name: "Callout",
  description:
    "A highlighted note box. kind is one of: info, success, warning, danger, tip. Use it for warnings, important notes, mistakes, or tips.",
  props: z.object({
    kind: z.enum(["info", "success", "warning", "danger", "tip"]).describe("Type of note box."),
    content: z.string().describe("The note text."),
    title: z.string().optional().describe("Optional short title."),
  }),
  component: ({ props }) => {
    const map = {
      info: { icon: Info, color: "#60a5fa", bg: "rgba(96,165,250,0.10)", border: "rgba(96,165,250,0.35)" },
      success: { icon: CheckCircle2, color: "#10b981", bg: "rgba(16,185,129,0.10)", border: "rgba(16,185,129,0.35)" },
      warning: { icon: AlertTriangle, color: "#f59e0b", bg: "rgba(245,158,11,0.10)", border: "rgba(245,158,11,0.35)" },
      danger: { icon: XCircle, color: "#ef4444", bg: "rgba(239,68,68,0.10)", border: "rgba(239,68,68,0.35)" },
      tip: { icon: Lightbulb, color: "#f5c443", bg: "rgba(245,196,67,0.10)", border: "rgba(245,196,67,0.35)" },
    }[props.kind];
    const Icon = map.icon;
    return (
      <div
        className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5"
        style={{ background: map.bg, borderColor: map.border }}
      >
        <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: map.color }} />
        <div className="min-w-0">
          {props.title && (
            <div className="mb-0.5 text-[12.5px] font-semibold" style={{ color: TEXT }}>
              {renderInline(props.title)}
            </div>
          )}
          <div className="text-[12.5px] leading-relaxed" style={{ color: TEXT }}>
            {renderInline(props.content)}
          </div>
        </div>
      </div>
    );
  },
});

const Metric = defineComponent({
  name: "Metric",
  description: "One metric tile: a label and a big value. Used only inside MetricRow.",
  props: z.object({
    label: z.string().describe("Short metric name, e.g. 'Revenue'."),
    value: z.string().describe("Main value, e.g. '$4.2M' or '24°C'."),
    change: z.string().optional().describe("Short change note, e.g. '+12% vs last month'."),
    hint: z.string().optional().describe("Small hint under the value."),
  }),
  component: ({ props }) => (
    <div className="min-w-[108px] flex-1 rounded-lg border px-3 py-2" style={{ borderColor: BORDER, background: SUBTLE }}>
      <div className="text-[10.5px] font-medium uppercase tracking-[0.06em]" style={{ color: MUTED }}>
        {props.label}
      </div>
      <div className="mt-0.5 text-[19px] font-semibold leading-tight" style={{ color: GOLD }}>
        {props.value}
      </div>
      {props.change && (
        <div className="mt-0.5 text-[11px]" style={{ color: MUTED }}>
          {props.change}
        </div>
      )}
      {props.hint && (
        <div className="mt-0.5 text-[10.5px]" style={{ color: DIM }}>
          {props.hint}
        </div>
      )}
    </div>
  ),
});

const MetricRow = defineComponent({
  name: "MetricRow",
  description: "A row of 1 to 4 Metric tiles to show key numbers from an answer.",
  props: z.object({
    items: z.array(Metric.ref).describe("Metrics to show side by side."),
  }),
  component: ({ props, renderNode }) => (
    <div className="flex flex-wrap gap-2">{renderNode(props.items)}</div>
  ),
});

const CHART_COLORS = ["#f5c443", "#10b981", "#60a5fa", "#f472b6", "#a78bfa", "#fb923c", "#22d3ee", "#f87171"];

const BarChart = defineComponent({
  name: "BarChart",
  description:
    "Vertical bar chart comparing numbers across categories. labels and values must have the same length. Use for comparisons between items.",
  props: z.object({
    title: z.string().describe("Chart title."),
    labels: z.array(z.string()).describe("Category labels on the bottom axis."),
    values: z.array(z.number()).describe("Numbers for each label, same count as labels."),
    unit: z.string().optional().describe("Unit shown after values, e.g. '%', 'ms', 'USD'."),
    caption: z.string().optional().describe("Short note under the chart."),
  }),
  component: ({ props }) => {
    const max = Math.max(...props.values, 1);
    const unit = props.unit ?? "";
    return (
      <div className={`${CARD_BASE} px-3 py-2.5`}>
        <div className="mb-2 text-[12.5px] font-semibold" style={{ color: TEXT }}>
          {props.title}
        </div>
        <div className="flex items-end gap-2" style={{ height: 120 }}>
          {props.labels.map((label, i) => {
            const value = props.values[i] ?? 0;
            const h = Math.max(5, Math.round((Math.max(value, 0) / max) * 100));
            return (
              <div key={`${label}-${i}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <div className="text-[10px] font-medium" style={{ color: MUTED }}>
                  {value}
                  {unit}
                </div>
                <div
                  className="w-full max-w-[42px] rounded-t-md"
                  style={{
                    height: `${h}%`,
                    background: `linear-gradient(180deg, ${GOLD}, rgba(245,196,67,0.35))`,
                  }}
                />
                <div className="w-full truncate text-center text-[10px]" style={{ color: DIM }} title={label}>
                  {label}
                </div>
              </div>
            );
          })}
        </div>
        {props.caption && (
          <div className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
            {props.caption}
          </div>
        )}
      </div>
    );
  },
});

function buildLinePoints(values: number[], width = 100, height = 40): string {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const n = Math.max(values.length - 1, 1);
  return values
    .map((v, i) => {
      const x = (i / n) * width;
      const y = height - ((v - min) / span) * (height - 6) - 3;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

const LineChart = defineComponent({
  name: "LineChart",
  description:
    "Line chart that shows a trend over time. labels and values must have the same length. Use for changes across dates, months, or steps.",
  props: z.object({
    title: z.string().describe("Chart title."),
    labels: z.array(z.string()).describe("Labels for each point, e.g. dates or months."),
    values: z.array(z.number()).describe("Numbers for each label, same count as labels."),
    unit: z.string().optional().describe("Unit shown in the summary, e.g. '%', 'ms'."),
    caption: z.string().optional().describe("Short note under the chart."),
  }),
  component: ({ props }) => {
    const points = buildLinePoints(props.values);
    const first = props.values[0] ?? 0;
    const last = props.values[props.values.length - 1] ?? 0;
    const diff = last - first;
    const up = diff >= 0;
    const unit = props.unit ?? "";
    return (
      <div className={`${CARD_BASE} px-3 py-2.5`}>
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="text-[12.5px] font-semibold" style={{ color: TEXT }}>
            {props.title}
          </div>
          <div className="text-[11px] font-medium" style={{ color: up ? "#10b981" : "#ef4444" }}>
            {up ? "▲" : "▼"} {up ? "+" : ""}
            {Math.round(diff * 100) / 100}
            {unit}
          </div>
        </div>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-[104px] w-full overflow-visible">
          <polyline
            points={`0,40 ${points} 100,40`}
            fill="rgba(245,196,67,0.12)"
            stroke="none"
          />
          <polyline points={points} fill="none" stroke={GOLD} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <div className="mt-1 flex justify-between gap-1 text-[10px]" style={{ color: DIM }}>
          {props.labels.map((label, i) => (
            <span key={`${label}-${i}`} className="min-w-0 flex-1 truncate text-center">
              {label}
            </span>
          ))}
        </div>
        {props.caption && (
          <div className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
            {props.caption}
          </div>
        )}
      </div>
    );
  },
});

const DonutChart = defineComponent({
  name: "DonutChart",
  description:
    "Donut chart that shows parts of a whole, like shares or breakdowns. labels and values must have the same length. Use for proportions.",
  props: z.object({
    title: z.string().describe("Chart title."),
    labels: z.array(z.string()).describe("Names of the parts."),
    values: z.array(z.number()).describe("Positive numbers for each part, same count as labels."),
    unit: z.string().optional().describe("Unit shown in the legend, e.g. '%'."),
    caption: z.string().optional().describe("Short note under the chart."),
  }),
  component: ({ props }) => {
    const total = props.values.reduce((sum, v) => sum + Math.max(v, 0), 0) || 1;
    const r = 15.9155;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    return (
      <div className={`${CARD_BASE} px-3 py-2.5`}>
        <div className="mb-2 text-[12.5px] font-semibold" style={{ color: TEXT }}>
          {props.title}
        </div>
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 42 42" className="h-[92px] w-[92px] shrink-0 -rotate-90">
            <circle cx="21" cy="21" r={r} fill="none" stroke="rgba(127,127,127,0.16)" strokeWidth="6" />
            {props.values.map((value, i) => {
              const share = (Math.max(value, 0) / total) * circumference;
              const seg = (
                <circle
                  key={i}
                  cx="21"
                  cy="21"
                  r={r}
                  fill="none"
                  stroke={CHART_COLORS[i % CHART_COLORS.length]}
                  strokeWidth="6"
                  strokeDasharray={`${share} ${circumference - share}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += share;
              return seg;
            })}
          </svg>
          <div className="min-w-0 flex-1 space-y-1">
            {props.labels.map((label, i) => {
              const value = props.values[i] ?? 0;
              const pct = Math.round((Math.max(value, 0) / total) * 1000) / 10;
              return (
                <div key={`${label}-${i}`} className="flex items-center gap-2 text-[11.5px]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                  />
                  <span className="min-w-0 flex-1 truncate" style={{ color: TEXT }}>
                    {label}
                  </span>
                  <span className="font-medium" style={{ color: MUTED }}>
                    {props.unit ? `${value}${props.unit}` : value} · {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        {props.caption && (
          <div className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
            {props.caption}
          </div>
        )}
      </div>
    );
  },
});

const Table = defineComponent({
  name: "Table",
  description:
    "Data table with columns and rows. rows is an array of rows; each row has one string per column. Good for comparisons, lists of facts, schedules, or key/value details.",
  props: z.object({
    columns: z.array(z.string()).describe("Column headers."),
    rows: z.array(z.array(z.string())).describe("Rows of cells; each row has the same length as columns."),
    caption: z.string().optional().describe("Short note under the table."),
  }),
  component: ({ props }) => (
    <div className={`${CARD_BASE} px-3 py-2.5`}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr>
              {props.columns.map((col, i) => (
                <th
                  key={i}
                  className="whitespace-nowrap border-b px-2 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em]"
                  style={{ borderColor: BORDER, color: MUTED }}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td
                    key={ci}
                    className="border-b px-2 py-1.5 align-top leading-snug"
                    style={{ borderColor: BORDER, color: TEXT, fontWeight: ci === 0 ? 500 : 400 }}
                  >
                    {renderInline(String(cell ?? ""))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {props.caption && (
        <div className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
          {props.caption}
        </div>
      )}
    </div>
  ),
});

const ListBlock = defineComponent({
  name: "List",
  description:
    "A bullet or numbered list of short points. Use ordered=true for steps that must happen in order.",
  props: z.object({
    items: z.array(z.string()).describe("List items."),
    ordered: z.boolean().optional().describe("Use numbers instead of bullets."),
  }),
  component: ({ props }) => (
    <ul className="space-y-1.5">
      {props.items.map((item, i) => (
        <li key={i} className="flex items-start gap-2 text-[13px] leading-[1.6]" style={{ color: TEXT }}>
          {props.ordered ? (
            <span
              className="mt-[1px] inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold"
              style={{ background: "rgba(245,196,67,0.16)", color: GOLD }}
            >
              {i + 1}
            </span>
          ) : (
            <span className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: GOLD }} />
          )}
          <span className="min-w-0">{renderInline(item)}</span>
        </li>
      ))}
    </ul>
  ),
});

const Step = defineComponent({
  name: "Step",
  description: "One step in a Steps list. status is done, active, or pending.",
  props: z.object({
    title: z.string().describe("Short step name."),
    detail: z.string().optional().describe("Optional one-line detail."),
    status: z.enum(["done", "active", "pending"]).optional().describe("Step state. Default 'pending'."),
  }),
  component: ({ props }) => {
    const status = props.status ?? "pending";
    return (
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0">
          {status === "done" ? (
            <CheckCircle2 className="h-4 w-4" style={{ color: GOLD }} />
          ) : status === "active" ? (
            <span className="flex h-4 w-4 items-center justify-center rounded-full border-2" style={{ borderColor: GOLD }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: GOLD }} />
            </span>
          ) : (
            <Circle className="h-4 w-4" style={{ color: DIM }} />
          )}
        </span>
        <div className="min-w-0">
          <div
            className={`text-[13px] leading-snug ${status === "done" ? "line-through opacity-70" : ""}`}
            style={{ color: TEXT }}
          >
            {renderInline(props.title)}
          </div>
          {props.detail && (
            <div className="mt-0.5 text-[11.5px] leading-snug" style={{ color: MUTED }}>
              {renderInline(props.detail)}
            </div>
          )}
        </div>
      </div>
    );
  },
});

const Steps = defineComponent({
  name: "Steps",
  description:
    "A plan, workflow, checklist, or set of instructions shown as ordered steps with status. Use for how-to guides, task plans, and progress.",
  props: z.object({
    items: z.array(Step.ref).describe("Ordered Step items."),
    title: z.string().optional().describe("Optional title above the steps."),
  }),
  component: ({ props, renderNode }) => (
    <div className={`${CARD_BASE} px-3 py-2.5`}>
      {props.title && (
        <div className="mb-2 text-[12.5px] font-semibold" style={{ color: TEXT }}>
          {props.title}
        </div>
      )}
      <div className="space-y-2.5">{renderNode(props.items)}</div>
    </div>
  ),
});

const CodeBlock = defineComponent({
  name: "CodeBlock",
  description:
    "A formatted code or command block. Use for code samples, terminal commands, JSON, formulas, or config. Put the exact text in code.",
  props: z.object({
    code: z.string().describe("The exact code or command text. Keep new lines."),
    language: z.string().optional().describe("Language name, e.g. 'ts', 'python', 'bash', 'json'."),
  }),
  component: ({ props }) => {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(props.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        // Clipboard not available
      }
    };
    return (
      <div className="overflow-hidden rounded-xl border" style={{ borderColor: BORDER, background: "var(--nf-field-bg)" }}>
        <div className="flex items-center justify-between border-b px-3 py-1.5" style={{ borderColor: BORDER }}>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.06em]" style={{ color: MUTED }}>
            {props.language || "code"}
          </span>
          <button
            type="button"
            onClick={() => void copy()}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] transition hover:opacity-80"
            style={{ color: GOLD }}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[11.5px] leading-relaxed" style={{ color: TEXT }}>
          <code>{props.code}</code>
        </pre>
      </div>
    );
  },
});

const Source = defineComponent({
  name: "Source",
  description: "One source link. Used only inside Sources.",
  props: z.object({
    title: z.string().describe("Page or source title."),
    url: z.string().describe("Full https link."),
  }),
  component: ({ props }) => {
    let host = "";
    try {
      host = new URL(props.url).hostname.replace(/^www\./, "");
    } catch {
      host = props.url;
    }
    return (
      <a
        href={props.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-start gap-2 rounded-lg border px-2.5 py-1.5 transition hover:opacity-85"
        style={{ borderColor: BORDER, background: SUBTLE }}
      >
        <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: GOLD }} />
        <span className="min-w-0">
          <span className="block truncate text-[12px] font-medium" style={{ color: TEXT }}>
            {props.title}
          </span>
          <span className="block truncate font-mono text-[10.5px]" style={{ color: DIM }}>
            {host}
          </span>
        </span>
      </a>
    );
  },
});

const Sources = defineComponent({
  name: "Sources",
  description:
    "A list of clickable source links. Use it when your answer uses web search, web pages, or any external links.",
  props: z.object({
    items: z.array(Source.ref).describe("Source links."),
    title: z.string().optional().describe("Optional title. Default 'Sources'."),
  }),
  component: ({ props, renderNode }) => (
    <div className="space-y-1.5">
      <div className="font-mono text-[10.5px] uppercase tracking-[0.06em]" style={{ color: MUTED }}>
        {props.title || "Sources"}
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2">{renderNode(props.items)}</div>
    </div>
  ),
});

const FollowUps = defineComponent({
  name: "FollowUps",
  description:
    "Short clickable follow-up questions the user can tap to continue the chat. Use at most 3 short options, only when a next question is likely.",
  props: z.object({
    options: z.array(z.string()).describe("Short follow-up questions or actions."),
  }),
  component: ({ props }) => {
    const ctx = useContext(OpenUIActionContext);
    return (
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {props.options.map((option, i) => (
          <button
            key={i}
            type="button"
            onClick={() => ctx.ask?.(option)}
            className="rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition hover:opacity-80"
            style={{ borderColor: "rgba(245,196,67,0.4)", background: "rgba(245,196,67,0.08)", color: GOLD }}
          >
            {option}
          </button>
        ))}
      </div>
    );
  },
});

/* ------------------------------------------------------------------ */
/* Containers                                                          */
/* ------------------------------------------------------------------ */

const LEAF_BLOCKS = [
  TextBlock.ref,
  Callout.ref,
  MetricRow.ref,
  BarChart.ref,
  LineChart.ref,
  DonutChart.ref,
  Table.ref,
  ListBlock.ref,
  Steps.ref,
  CodeBlock.ref,
  Sources.ref,
  FollowUps.ref,
] as const;

const Section = defineComponent({
  name: "Section",
  description: "A titled group of parts inside a Card or Stack. Cannot contain other Sections or Cards.",
  props: z.object({
    title: z.string().describe("Section heading."),
    items: z.array(z.union([...LEAF_BLOCKS])).describe("Parts inside this section."),
  }),
  component: ({ props, renderNode }) => (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="h-3 w-[3px] rounded-full" style={{ background: GOLD }} />
        <span className="text-[12.5px] font-semibold" style={{ color: TEXT }}>
          {props.title}
        </span>
      </div>
      <div className="space-y-2 pl-1">{renderNode(props.items)}</div>
    </div>
  ),
});

const CARD_CHILDREN = [...LEAF_BLOCKS, Section.ref] as const;

const CardBlock = defineComponent({
  name: "Card",
  description:
    "A bordered card that groups related parts under a title. Use for dashboards, product summaries, reports, or any rich answer. Do not nest Card inside Card.",
  props: z.object({
    title: z.string().describe("Card title."),
    items: z.array(z.union([...CARD_CHILDREN])).describe("Parts shown inside the card."),
    subtitle: z.string().optional().describe("Optional short line under the title."),
  }),
  component: ({ props, renderNode }) => (
    <div className={`${CARD_BASE} space-y-2.5 px-3 py-3`}>
      <div>
        <div className="text-[13.5px] font-semibold leading-snug" style={{ color: TEXT }}>
          {renderInline(props.title)}
        </div>
        {props.subtitle && (
          <div className="mt-0.5 text-[11.5px]" style={{ color: MUTED }}>
            {renderInline(props.subtitle)}
          </div>
        )}
      </div>
      <div className="space-y-2.5">{renderNode(props.items)}</div>
    </div>
  ),
});

const Stack = defineComponent({
  name: "Stack",
  description: "Root container. Holds the parts of the answer in order from top to bottom.",
  props: z.object({
    items: z.array(z.union([...CARD_CHILDREN, CardBlock.ref])).describe("Answer parts, top to bottom."),
  }),
  component: ({ props, renderNode }) => (
    <div className="flex flex-col gap-2.5">{renderNode(props.items)}</div>
  ),
});

/* ------------------------------------------------------------------ */
/* Library + prompt                                                    */
/* ------------------------------------------------------------------ */

export const openuiLibrary = createLibrary({
  root: "Stack",
  components: [
    Stack,
    CardBlock,
    Section,
    TextBlock,
    Callout,
    Metric,
    MetricRow,
    BarChart,
    LineChart,
    DonutChart,
    Table,
    ListBlock,
    Step,
    Steps,
    CodeBlock,
    Source,
    Sources,
    FollowUps,
  ],
  componentGroups: [
    {
      name: "Layout",
      components: ["Stack", "Card", "Section", "Text"],
      notes: [
        "Stack is always the root. Put the main written answer in Text parts.",
        "Never nest Card inside Card, and never nest Section inside Section.",
      ],
    },
    {
      name: "Data and charts",
      components: ["MetricRow", "Metric", "Table", "BarChart", "LineChart", "DonutChart"],
      notes: [
        "labels and values in charts must have the same length. rows in Table must match the columns count.",
        "Use BarChart for comparisons, LineChart for trends over time, DonutChart for shares of a whole, Table for mixed details, MetricRow for 1-4 key numbers.",
      ],
    },
    {
      name: "Content",
      components: ["List", "Steps", "Step", "CodeBlock", "Callout", "Sources", "Source", "FollowUps"],
      notes: [
        "Use Callout for warnings, errors, important notes, or tips.",
        "Use Sources for every link you used from tools or the web.",
        "Use FollowUps with 1-3 short next questions when useful.",
      ],
    },
  ],
});
