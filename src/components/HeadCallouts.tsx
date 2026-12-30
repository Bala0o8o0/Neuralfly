"use client";

import { AnimatePresence, motion } from "framer-motion";
import type {
  AgentMode,
  HeadCalloutPoints,
  ThemeMode,
} from "@/types/neuralfly";

interface HeadCalloutsProps {
  visible?: boolean;
  points: HeadCalloutPoints | null;
  mode: AgentMode;
  theme: ThemeMode;
  actionText: string;
  slotNumber: number;
  modelLabel: string;
  toolLabel?: string;
}

function clamp(v: number, min: number, max: number): number {
  if (max <= min) return min;
  return Math.max(min, Math.min(max, v));
}

function shortActionLabel(
  raw: string,
  mode: AgentMode,
  toolLabel?: string
): string {
  const upper = raw.trim().toUpperCase();
  if (mode === "FALLBACK") return "Switching backup…";
  if (upper === "CHECKING ANSWER") return "Checking answer…";
  if (upper === "WAITING FOR APPROVAL") return "Needs approval";
  if (mode === "REPLYING" || upper === "TRANSMITTING") return "Writing reply…";
  if (mode === "TOOL" && toolLabel) return toolLabel;
  if (upper.startsWith("TASK ")) {
    return `Step ${upper.slice(5).replace("/", " of ")}`;
  }
  return toolLabel || "Thinking…";
}

function shortModelLabel(raw: string): string {
  const cleaned = raw.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "AI Model";
  if (cleaned.toLowerCase() === "custom") return "Custom AI";
  return cleaned;
}

/**
 * Renders 2 compact architectural pointer callouts tucked cleanly near the left
 * side of the dragonfly's head (clear of eyes, wings, pedestal, dome socket, and wire).
 * Only appears while the AI is actively working and hides immediately on finish.
 */
export function HeadCallouts({
  visible = true,
  points,
  mode,
  theme,
  actionText,
  slotNumber,
  modelLabel,
  toolLabel,
}: HeadCalloutsProps) {
  const done = actionText.trim().toUpperCase() === "TASK COMPLETE";
  const active = visible && mode !== "IDLE" && !done && Boolean(points);
  const failed = mode === "FALLBACK";
  const isDark = theme === "dark";

  const w = points?.width ?? 0;
  const h = points?.height ?? 0;
  const scaleX = Math.max(0.65, Math.min(1, w / 480));
  const scaleY = Math.max(0.7, Math.min(1, h / 460));

  const actionLabel = shortActionLabel(actionText, mode, toolLabel);
  const compactModel = shortModelLabel(modelLabel);

  const statusDot = failed
    ? "bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.9)]"
    : mode === "REPLYING"
      ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
      : "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]";

  const lineColor = failed
    ? isDark
      ? "rgba(251, 146, 60, 0.9)"
      : "rgba(234, 88, 12, 0.9)"
    : isDark
      ? "rgba(245, 196, 67, 0.88)"
      : "rgba(180, 126, 8, 0.9)";

  const dotFill = failed
    ? isDark
      ? "#fed7aa"
      : "#ea580c"
    : isDark
      ? "#fef08a"
      : "#ca8a04";

  const ruleBorder = failed
    ? isDark
      ? "border-orange-400/90"
      : "border-orange-600/90"
    : isDark
      ? "border-[#f5c443]/90"
      : "border-amber-700/90";

  const tipDotBg = failed
    ? isDark
      ? "bg-orange-200"
      : "bg-orange-600"
    : isDark
      ? "bg-[#fef08a]"
      : "bg-amber-700";

  const callouts = points
    ? [
        {
          id: "status" as const,
          side: "left" as const,
          anchor: points.upperLeft,
          elbowX: clamp(
            points.upperLeft.x - 44 * scaleX,
            Math.min(136, w * 0.42),
            w - 24
          ),
          elbowY: clamp(points.upperLeft.y - 54 * scaleY, 40, h * 0.44),
          delay: 0,
          dotClass: statusDot,
          badge: undefined,
          text: actionLabel,
        },
        {
          id: "model" as const,
          side: "right" as const,
          anchor: points.lowerRight,
          elbowX: clamp(
            points.lowerRight.x + 56 * scaleX,
            24,
            Math.max(w - 136, w * 0.58)
          ),
          elbowY: clamp(
            points.lowerRight.y + 42 * scaleY,
            points.lowerRight.y + 24,
            h - 22
          ),
          delay: 0.06,
          dotClass: failed ? "bg-orange-400" : "bg-amber-400",
          badge: `#${slotNumber}`,
          text: compactModel,
        },
      ]
    : [];

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
      aria-hidden="true"
    >
      <AnimatePresence>
        {active && w > 0 && h > 0 && (
          <motion.div
            key="nf-head-callouts"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="relative h-full w-full"
          >
            <svg
              className="absolute inset-0 h-full w-full overflow-visible"
              shapeRendering="geometricPrecision"
            >
              {callouts.map((c) => (
                <g key={c.id}>
                  <motion.circle
                    cx={c.anchor.x}
                    cy={c.anchor.y}
                    r={5.5}
                    fill="none"
                    stroke={lineColor}
                    strokeWidth={1.1}
                    animate={{
                      scale: [1, 1.45, 1],
                      opacity: [0.85, 0.25, 0.85],
                    }}
                    transition={{
                      duration: 1.8,
                      repeat: Infinity,
                      delay: c.delay,
                      ease: "easeInOut",
                    }}
                  />
                  <circle cx={c.anchor.x} cy={c.anchor.y} r={2.3} fill={dotFill} />
                  <motion.line
                    x1={c.anchor.x}
                    y1={c.anchor.y}
                    x2={c.elbowX}
                    y2={c.elbowY}
                    stroke={lineColor}
                    strokeWidth={1.3}
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    exit={{ pathLength: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: c.delay,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </g>
              ))}
            </svg>

            {callouts.map((c) => {
              const isRight = c.side === "right";
              return (
                <motion.div
                  key={c.id}
                  initial={{ opacity: 0, x: isRight ? -6 : 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{
                    duration: 0.16,
                    delay: c.delay + 0.08,
                    ease: "easeOut",
                  }}
                  style={
                    isRight
                      ? {
                          left: c.elbowX,
                          bottom: h - c.elbowY,
                        }
                      : {
                          right: w - c.elbowX,
                          bottom: h - c.elbowY,
                        }
                  }
                  className={`absolute inline-flex items-center gap-1.5 whitespace-nowrap border-b-[1.5px] pb-1.5 ${
                    isRight ? "pl-2.5 pr-1" : "pl-1 pr-2.5"
                  } ${ruleBorder}`}
                >
                  <span
                    className={`absolute -bottom-[3.5px] ${
                      isRight ? "-right-0.5" : "-left-0.5"
                    } h-1.5 w-1.5 rounded-full ${tipDotBg}`}
                  />
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full animate-pulse ${c.dotClass}`}
                  />
                  {c.badge && (
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 font-mono text-[10px] font-semibold leading-none ${
                        isDark
                          ? "bg-amber-400/15 text-amber-300"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {c.badge}
                    </span>
                  )}
                  <span
                    className={`text-[12.5px] font-semibold leading-none ${
                      isDark
                        ? "text-zinc-50 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
                        : "text-slate-900"
                    }`}
                  >
                    {c.text}
                  </span>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
