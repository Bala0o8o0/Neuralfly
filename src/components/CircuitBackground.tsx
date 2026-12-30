"use client";

import type { ThemeMode } from "@/types/neuralfly";

interface CircuitBackgroundProps {
  theme: ThemeMode;
}

/**
 * Dual-mode studio backdrop matching NeuralFly's obsidian dark and alabaster light themes:
 * - Subtle concentric arc & circuit traces behind the 3D dragonfly stage
 * - Warm golden ambient light pool beneath the launch pad pedestal
 * - Soft studio vignette for clear panel separation
 */
export function CircuitBackground({ theme }: CircuitBackgroundProps) {
  const isDark = theme === "dark";

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-300 ${
        isDark
          ? "bg-black"
          : "bg-[linear-gradient(145deg,#f2f2f2_0%,#e7e7e7_52%,#dedede_100%)]"
      }`}
      aria-hidden="true"
    >
      {/* Subtle studio radial ambient */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: isDark
            ? "radial-gradient(ellipse 75% 70% at 22% 54%, rgba(234, 179, 8, 0.11) 0%, rgba(245, 158, 11, 0.03) 36%, rgba(0, 0, 0, 0) 68%)"
            : "radial-gradient(ellipse 70% 65% at 22% 54%, rgba(250, 204, 21, 0.22) 0%, rgba(255, 255, 255, 0.55) 45%, rgba(230, 230, 230, 0) 75%)",
        }}
      />

      {/* Fine orbital & circuit geometry lines behind the dragonfly stage */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g
          opacity={isDark ? 0.24 : 0.34}
          stroke={isDark ? "#facc15" : "#9a9a9a"}
          strokeWidth="0.9"
        >
          {/* Orbit rings rotate slowly around the dragonfly stage */}
          <g className="nf-orbit-spin">
            <circle cx="320" cy="460" r="240" strokeDasharray="3 9" />
            <circle cx="320" cy="460" r="340" strokeOpacity="0.45" />
            <circle cx="320" cy="460" r="460" strokeDasharray="8 16" strokeOpacity="0.35" />
          </g>
          <path d="M 40 310 H 150 L 210 370" strokeOpacity="0.5" />
          <path d="M 70 620 H 170 L 230 560" strokeOpacity="0.45" />
          <path d="M 460 220 L 530 150 H 680" strokeOpacity="0.4" />
        </g>

        {/* Subtle golden particle motes that drift and twinkle */}
        <g
          className="nf-dust-drift"
          fill={isDark ? "#fde047" : "#eab308"}
          opacity={isDark ? 0.55 : 0.4}
        >
          {[
            { cx: 155, cy: 280, r: 1.6 },
            { cx: 245, cy: 230, r: 1.2 },
            { cx: 430, cy: 295, r: 1.8 },
            { cx: 110, cy: 540, r: 1.4 },
            { cx: 490, cy: 520, r: 1.5 },
            { cx: 395, cy: 645, r: 1.3 },
            { cx: 195, cy: 690, r: 1.6 },
            { cx: 545, cy: 390, r: 1.2 },
          ].map((mote, i) => (
            <circle
              key={i}
              cx={mote.cx}
              cy={mote.cy}
              r={mote.r}
              className="nf-dust-twinkle"
              style={{ animationDelay: `${i * 0.45}s` }}
            />
          ))}
        </g>
      </svg>

      {/* Warm pedestal pool light on floor */}
      <div
        className="absolute left-[21%] top-[69%] h-[280px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-opacity duration-300"
        style={{
          background: isDark
            ? "radial-gradient(ellipse at center, rgba(250, 204, 21, 0.28) 0%, rgba(234, 179, 8, 0.08) 48%, rgba(0, 0, 0, 0) 75%)"
            : "radial-gradient(ellipse at center, rgba(250, 204, 21, 0.36) 0%, rgba(234, 179, 8, 0.12) 48%, rgba(255, 255, 255, 0) 75%)",
        }}
      />

      {/* Edge vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? "radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, rgba(0,0,0,0.8) 100%)"
            : "radial-gradient(ellipse at center, rgba(255,255,255,0) 60%, rgba(120,120,120,0.2) 100%)",
        }}
      />
    </div>
  );
}
