"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { AgentMode, SocketPoint, ThemeMode } from "@/types/neuralfly";

interface WireOverlayProps {
  visible: boolean;
  source: SocketPoint | null;
  target: SocketPoint | null;
  mode: AgentMode;
  theme: ThemeMode;
  replyStartTick?: number;
  replyDoneTick?: number;
}

interface ConduitSegmentProps {
  d: string;
  failed: boolean;
  isDark: boolean;
  duration?: number;
  delay?: number;
}

/**
 * Renders one 4-layer glowing energy conduit path (halo, armored casing,
 * luminous core, and animated traveling current pulse).
 */
function ConduitSegment({
  d,
  failed,
  isDark,
  duration = 0.32,
  delay = 0,
}: ConduitSegmentProps) {
  return (
    <g>
      {/* Wide soft energy halo */}
      <motion.path
        d={d}
        fill="none"
        stroke={failed ? "#ef4444" : "#eab308"}
        strokeWidth={failed ? 9 : 7.5}
        strokeLinecap="round"
        opacity={isDark ? 0.52 : 0.4}
        filter="url(#nf-gold-bloom)"
        className={failed ? "nf-wire-flicker" : undefined}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        exit={{ pathLength: 0 }}
        transition={{
          duration,
          delay,
          ease: [0.22, 1, 0.36, 1],
        }}
      />
      {/* Outer armored conduit casing */}
      <motion.path
        d={d}
        fill="none"
        stroke={isDark ? "#291807" : "#78350f"}
        strokeWidth={3.8}
        strokeLinecap="round"
        opacity={isDark ? 0.72 : 0.36}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        exit={{ pathLength: 0 }}
        transition={{
          duration,
          delay,
          ease: [0.22, 1, 0.36, 1],
        }}
      />
      {/* Luminous energy core */}
      <motion.path
        d={d}
        fill="none"
        stroke={failed ? "url(#nf-stream-fail)" : "url(#nf-stream-grad)"}
        strokeWidth={2.3}
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        exit={{ pathLength: 0 }}
        transition={{
          duration,
          delay,
          ease: [0.22, 1, 0.36, 1],
        }}
      />
      {/* Traveling current pulse */}
      <motion.path
        d={d}
        fill="none"
        stroke={failed ? "#fecaca" : "#fefce8"}
        strokeWidth={1.3}
        strokeLinecap="round"
        strokeDasharray={failed ? "18 24" : "20 48"}
        className={failed ? "nf-wire-fail" : "nf-wire-surge"}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.24, delay: delay + 0.14 }}
      />
    </g>
  );
}

function filletPolyline(pts: SocketPoint[], radius = 10): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const parts: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const bcx = c.x - b.x;
    const bcy = c.y - b.y;
    const lenAB = Math.hypot(abx, aby);
    const lenBC = Math.hypot(bcx, bcy);
    if (lenAB < 2 || lenBC < 2) {
      parts.push(`L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
      continue;
    }
    const r = Math.min(radius, lenAB * 0.35, lenBC * 0.35);
    const inX = b.x - (abx / lenAB) * r;
    const inY = b.y - (aby / lenAB) * r;
    const outX = b.x + (bcx / lenBC) * r;
    const outY = b.y + (bcy / lenBC) * r;
    parts.push(
      `L ${inX.toFixed(1)} ${inY.toFixed(1)} Q ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${outX.toFixed(1)} ${outY.toFixed(1)}`
    );
  }
  const last = pts[pts.length - 1];
  parts.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return parts.join(" ");
}

function buildStraightConduitPath(
  sx: number,
  sy: number,
  ex: number,
  ey: number
): string {
  const dx = Math.max(40, ex - sx);
  const dy = sy - ey;

  if (dy > 24 && dx > 60) {
    const minStem = Math.min(44, dy * 0.35);
    const diag = Math.max(0, Math.min(dy - minStem, dx - 52));
    const stem = dy - diag;
    return filletPolyline([
      { x: sx, y: sy },
      { x: sx, y: sy - stem },
      { x: sx + diag, y: ey },
      { x: ex, y: ey },
    ]);
  }

  if (Math.abs(dy) <= 24) {
    return filletPolyline([
      { x: sx, y: sy },
      { x: sx + Math.min(28, dx * 0.3), y: ey },
      { x: ex, y: ey },
    ]);
  }

  const downDiag = Math.max(0, Math.min(-dy, dx - 40));
  return filletPolyline([
    { x: sx, y: sy },
    { x: sx + downDiag, y: ey },
    { x: ex, y: ey },
  ]);
}

/**
 * Renders the single luminous golden energy conduit flowing from the dragonfly's
 * 3D glass dome socket (`source`) via straight chamfered segments directly into
 * the machined connector mounted above the chat area (`target`).
 */
export function WireOverlay({
  visible,
  source,
  target,
  mode,
  theme,
  replyStartTick = 0,
  replyDoneTick = 0,
}: WireOverlayProps) {
  const [pulseKey, setPulseKey] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const prevStart = useRef(replyStartTick);
  const prevDone = useRef(replyDoneTick);

  // Real reply start -> one wire pulse wave
  useEffect(() => {
    if (replyStartTick !== prevStart.current) {
      prevStart.current = replyStartTick;
      setPulseKey((k) => k + 1);
    }
  }, [replyStartTick]);

  // Real reply done -> one spark burst at the card connector
  useEffect(() => {
    if (replyDoneTick !== prevDone.current) {
      prevDone.current = replyDoneTick;
      setBurstKey((k) => k + 1);
    }
  }, [replyDoneTick]);

  if (!visible || !source || !target) {
    return null;
  }

  const active =
    mode === "THINKING" ||
    mode === "TOOL" ||
    mode === "REPLYING" ||
    mode === "FALLBACK";
  const failed = mode === "FALLBACK";

  const isDark = theme === "dark";
  const centerSrc = source;
  const endX = target.x - 10;
  const endY = target.y;

  // Straight machined segments (vertical stem -> 45-degree climb -> horizontal entry)
  const d = buildStraightConduitPath(centerSrc.x, centerSrc.y, endX, endY);

  const sparks = [
    { x: -11, y: -11, d: 0 },
    { x: -15, y: 2, d: 0.18 },
    { x: -9, y: 12, d: 0.36 },
  ];

  return (
    <svg
      className="pointer-events-none fixed inset-0 z-[25] hidden h-full w-full lg:block"
      aria-hidden="true"
    >
      <defs>
        <filter id="nf-gold-bloom" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation={isDark ? "5.5" : "4"} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="nf-stream-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.98" />
          <stop offset="48%" stopColor="#facc15" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#eab308" stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id="nf-stream-fail" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fca5a5" stopOpacity="0.98" />
          <stop offset="45%" stopColor="#ef4444" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id="nf-chrome-housing" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={isDark ? "#94a3b8" : "#f1f5f9"} />
          <stop offset="40%" stopColor={isDark ? "#475569" : "#cbd5e1"} />
          <stop offset="78%" stopColor={isDark ? "#1e293b" : "#64748b"} />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <radialGradient id="nf-socket-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fefce8" />
          <stop offset="48%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>
        <radialGradient id="nf-socket-core-fail" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fee2e2" />
          <stop offset="48%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </radialGradient>
        <radialGradient id="nf-socket-aura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(250,204,21,0.58)" />
          <stop offset="100%" stopColor="rgba(250,204,21,0)" />
        </radialGradient>
        <radialGradient id="nf-socket-aura-fail" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(239,68,68,0.62)" />
          <stop offset="58%" stopColor="rgba(245,158,11,0.3)" />
          <stop offset="100%" stopColor="rgba(239,68,68,0)" />
        </radialGradient>
      </defs>

      <AnimatePresence>
        {active && (
          <motion.g
            key="nf-active-wires"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <ConduitSegment
              d={d}
              failed={failed}
              isDark={isDark}
              duration={0.34}
              delay={0}
            />

            {/* Seamless glowing energy seat inside the center 3D dome socket */}
            <circle
              cx={centerSrc.x}
              cy={centerSrc.y}
              r={6.0}
              fill={
                failed ? "url(#nf-socket-aura-fail)" : "url(#nf-socket-aura)"
              }
              filter="url(#nf-gold-bloom)"
            />
            <circle
              cx={centerSrc.x}
              cy={centerSrc.y}
              r={3.4}
              fill={
                failed ? "url(#nf-socket-core-fail)" : "url(#nf-socket-core)"
              }
            />

            {/* Reply start: pulse rings at the dome socket and chat feed connector */}
            {pulseKey > 0 && (
              <motion.g key={`nf-reply-pulse-${pulseKey}`}>
                <motion.circle
                  cx={centerSrc.x}
                  cy={centerSrc.y}
                  r={12}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth={3}
                  initial={{ scale: 0.5, opacity: 0.9 }}
                  animate={{ scale: 2.6, opacity: 0 }}
                  transition={{ duration: 0.65, ease: "easeOut" }}
                  filter="url(#nf-gold-bloom)"
                />
                <motion.circle
                  cx={target.x - 10}
                  cy={target.y}
                  r={10}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth={4}
                  initial={{ scale: 0.4, opacity: 0.95 }}
                  animate={{ scale: 3.2, opacity: 0 }}
                  transition={{ duration: 0.7, delay: 0.1, ease: "easeOut" }}
                  filter="url(#nf-gold-bloom)"
                />
              </motion.g>
            )}

            {/* Reply done: one gold spark burst at the card connector */}
            {burstKey > 0 && (
              <motion.g
                key={`nf-done-burst-${burstKey}`}
                transform={`translate(${target.x.toFixed(1)}, ${target.y.toFixed(1)})`}
              >
                {[
                  { x: -8, y: -18, r: 3.2, c: "#fef08a" },
                  { x: -14, y: -6, r: 2.4, c: "#fde047" },
                  { x: -16, y: 7, r: 3.0, c: "#facc15" },
                  { x: -9, y: 18, r: 2.6, c: "#fefce8" },
                  { x: -4, y: -9, r: 2.2, c: "#fde047" },
                ].map((s, i) => (
                  <motion.circle
                    key={i}
                    cx={s.x}
                    cy={s.y}
                    r={s.r}
                    fill={s.c}
                    filter="url(#nf-gold-bloom)"
                    initial={{ opacity: 1, scale: 0.4 }}
                    animate={{ opacity: 0, scale: 2.6 }}
                    transition={{
                      duration: 0.9,
                      delay: i * 0.05,
                      ease: "easeOut",
                    }}
                  />
                ))}
              </motion.g>
            )}

            {/* Machined single-nozzle connector mounted flush on the LEFT edge of the chat card */}
            <motion.g
              transform={`translate(${target.x.toFixed(1)}, ${target.y.toFixed(1)})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, delay: 0.12 }}
            >
              <ellipse
                cx="-4"
                cy="0"
                rx={16}
                ry={26}
                fill={
                  failed ? "url(#nf-socket-aura-fail)" : "url(#nf-socket-aura)"
                }
                opacity={0.95}
                className={failed ? "nf-wire-flicker" : undefined}
              />
              <rect
                x="-2"
                y="-16"
                width="7"
                height="32"
                rx="2.5"
                fill="#1e293b"
                stroke="#0f172a"
                strokeWidth="1.2"
              />
              <path
                d="M -2 -14 L -12 -9 V 9 L -2 14 Z"
                fill="url(#nf-chrome-housing)"
                stroke="#0f172a"
                strokeWidth="1.25"
              />
              <line
                x1="-9.8"
                y1="-7"
                x2="-9.8"
                y2="7"
                stroke={isDark ? "#cbd5e1" : "#f8fafc"}
                strokeWidth="0.9"
                opacity="0.75"
              />
              <g transform="translate(-6, 0)">
                <rect
                  x="-5.2"
                  y="-4.8"
                  width="5.2"
                  height="9.6"
                  rx="1.2"
                  fill="#334155"
                  stroke="#0f172a"
                  strokeWidth="1"
                />
                <rect
                  x="-6.8"
                  y="-3.2"
                  width="2.2"
                  height="6.4"
                  rx="0.6"
                  fill="#e2e8f0"
                  stroke="#0f172a"
                  strokeWidth="0.7"
                />
                <ellipse
                  cx="-5.4"
                  cy="0"
                  rx={1.6}
                  ry={2.8}
                  fill={
                    failed
                      ? "url(#nf-socket-core-fail)"
                      : "url(#nf-socket-core)"
                  }
                  filter="url(#nf-gold-bloom)"
                />
              </g>
              <circle
                cx="1.5"
                cy="-10"
                r="1.1"
                fill="#94a3b8"
                stroke="#0f172a"
                strokeWidth="0.6"
              />
              <circle
                cx="1.5"
                cy="10"
                r="1.1"
                fill="#94a3b8"
                stroke="#0f172a"
                strokeWidth="0.6"
              />

              {/* Small sparks at the connector while the brain is working */}
              {sparks.map((s, i) => (
                <g
                  key={i}
                  className="nf-spark"
                  style={{ animationDelay: `${s.d}s` }}
                >
                  <circle
                    cx={s.x}
                    cy={s.y}
                    r="2.6"
                    fill={failed ? "#fca5a5" : "#fde047"}
                    opacity="0.55"
                    filter="url(#nf-gold-bloom)"
                  />
                  <circle
                    cx={s.x}
                    cy={s.y}
                    r="1.1"
                    fill={failed ? "#fecaca" : "#fefce8"}
                  />
                </g>
              ))}
            </motion.g>
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  );
}
